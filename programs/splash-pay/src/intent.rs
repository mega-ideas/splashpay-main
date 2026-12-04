//! Signed payment intents.
//!
//! The Splash server prices an order (CoinGecko quote, liquidity check) and
//! signs a 132-byte intent with its intent-signer key. The client puts an
//! Ed25519 signature-verify instruction carrying that intent directly before
//! `pay`. The runtime verifies the signature (the whole transaction fails if
//! it is wrong); `pay` then reads the verified bytes back through the
//! instructions sysvar. The intent therefore never travels twice in the
//! transaction, which keeps room for a Jupiter swap in the same transaction.

use anchor_lang::prelude::*;
use solana_instructions_sysvar::{load_current_index_checked, load_instruction_at_checked};

use crate::constants::*;
use crate::error::SplashPayError;

/// Ed25519 signature-verify precompile.
pub const ED25519_PROGRAM_ID: Pubkey = pubkey!("Ed25519SigVerify111111111111111111111111111");

/// Ed25519 instruction header: count (u8) + padding (u8) + one 14-byte offsets struct.
const ED25519_HEADER_LEN: usize = 2 + 14;
/// Offsets that reference "this instruction's own data".
const THIS_INSTRUCTION: u16 = u16::MAX;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PaymentIntent {
    pub shop: Pubkey,
    pub order_seq: u32,
    pub mint: Pubkey,
    pub amount: u64,
    pub fee: u64,
    /// `Pubkey::default()` means any payer may settle it.
    pub payer: Pubkey,
    pub expires_at: i64,
}

impl PaymentIntent {
    pub fn page(&self) -> u16 {
        // ORDERS_PER_PAGE = 65,536, so u32 / 65,536 always fits in u16.
        (self.order_seq / ORDERS_PER_PAGE) as u16
    }

    pub fn bit(&self) -> u32 {
        self.order_seq % ORDERS_PER_PAGE
    }

    pub fn to_bytes(&self) -> [u8; INTENT_LEN] {
        let mut out = [0u8; INTENT_LEN];
        out[0..8].copy_from_slice(&INTENT_TAG);
        out[8..40].copy_from_slice(self.shop.as_ref());
        out[40..44].copy_from_slice(&self.order_seq.to_le_bytes());
        out[44..76].copy_from_slice(self.mint.as_ref());
        out[76..84].copy_from_slice(&self.amount.to_le_bytes());
        out[84..92].copy_from_slice(&self.fee.to_le_bytes());
        out[92..124].copy_from_slice(self.payer.as_ref());
        out[124..132].copy_from_slice(&self.expires_at.to_le_bytes());
        out
    }

    pub fn from_bytes(b: &[u8]) -> Result<Self> {
        require!(b.len() == INTENT_LEN, SplashPayError::MalformedIntent);
        require!(b[0..8] == INTENT_TAG, SplashPayError::MalformedIntent);
        Ok(Self {
            shop: read_pubkey(b, 8),
            order_seq: u32::from_le_bytes(b[40..44].try_into().unwrap()),
            mint: read_pubkey(b, 44),
            amount: u64::from_le_bytes(b[76..84].try_into().unwrap()),
            fee: u64::from_le_bytes(b[84..92].try_into().unwrap()),
            payer: read_pubkey(b, 92),
            expires_at: i64::from_le_bytes(b[124..132].try_into().unwrap()),
        })
    }
}

fn read_pubkey(b: &[u8], at: usize) -> Pubkey {
    let mut k = [0u8; 32];
    k.copy_from_slice(&b[at..at + 32]);
    Pubkey::new_from_array(k)
}

fn read_u16(d: &[u8], at: usize) -> u16 {
    u16::from_le_bytes([d[at], d[at + 1]])
}

/// Reads the intent from the Ed25519 instruction immediately before the
/// current one and checks it was signed by `expected_signer`.
///
/// Hardening, each item a known way these checks have failed in the wild:
/// - the instruction must belong to the Ed25519 precompile;
/// - it must carry exactly one signature;
/// - signature, key and message offsets must all point into that same
///   instruction (index `u16::MAX`), so an attacker cannot make the runtime
///   verify one message while we read another;
/// - every offset is bounds-checked and the message length must be exact.
pub fn load_verified_intent(
    instructions_sysvar: &AccountInfo,
    expected_signer: &Pubkey,
) -> Result<PaymentIntent> {
    let current = load_current_index_checked(instructions_sysvar)? as usize;
    require!(current > 0, SplashPayError::MissingIntentSignature);

    let ix = load_instruction_at_checked(current - 1, instructions_sysvar)
        .map_err(|_| error!(SplashPayError::MissingIntentSignature))?;
    require_keys_eq!(
        ix.program_id,
        ED25519_PROGRAM_ID,
        SplashPayError::MissingIntentSignature
    );
    require!(ix.accounts.is_empty(), SplashPayError::MalformedIntentSignature);

    let d = ix.data.as_slice();
    require!(d.len() >= ED25519_HEADER_LEN, SplashPayError::MalformedIntentSignature);
    require!(d[0] == 1, SplashPayError::MalformedIntentSignature);

    let sig_off = read_u16(d, 2) as usize;
    let sig_ix = read_u16(d, 4);
    let key_off = read_u16(d, 6) as usize;
    let key_ix = read_u16(d, 8);
    let msg_off = read_u16(d, 10) as usize;
    let msg_len = read_u16(d, 12) as usize;
    let msg_ix = read_u16(d, 14);

    require!(
        sig_ix == THIS_INSTRUCTION && key_ix == THIS_INSTRUCTION && msg_ix == THIS_INSTRUCTION,
        SplashPayError::MalformedIntentSignature
    );
    require!(msg_len == INTENT_LEN, SplashPayError::MalformedIntent);
    require!(
        sig_off.checked_add(64).is_some_and(|end| end <= d.len())
            && key_off.checked_add(32).is_some_and(|end| end <= d.len())
            && msg_off.checked_add(msg_len).is_some_and(|end| end <= d.len()),
        SplashPayError::MalformedIntentSignature
    );

    let signer = read_pubkey(d, key_off);
    require_keys_eq!(signer, *expected_signer, SplashPayError::IntentSignerMismatch);

    PaymentIntent::from_bytes(&d[msg_off..msg_off + msg_len])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn intent_round_trips() {
        let intent = PaymentIntent {
            shop: Pubkey::new_from_array([1; 32]),
            order_seq: 70_000,
            mint: Pubkey::new_from_array([2; 32]),
            amount: 18_500_000,
            fee: 0,
            payer: Pubkey::default(),
            expires_at: 1_765_000_000,
        };
        let bytes = intent.to_bytes();
        assert_eq!(bytes.len(), INTENT_LEN);
        assert_eq!(PaymentIntent::from_bytes(&bytes).unwrap(), intent);
        assert_eq!(intent.page(), 1);
        assert_eq!(intent.bit(), 70_000 - 65_536);
    }

    #[test]
    fn rejects_wrong_tag_and_length() {
        let mut bytes = PaymentIntent {
            shop: Pubkey::default(),
            order_seq: 0,
            mint: Pubkey::default(),
            amount: 1,
            fee: 0,
            payer: Pubkey::default(),
            expires_at: 0,
        }
        .to_bytes();
        assert!(PaymentIntent::from_bytes(&bytes[..131]).is_err());
        bytes[7] = b'2';
        assert!(PaymentIntent::from_bytes(&bytes).is_err());
    }
}
