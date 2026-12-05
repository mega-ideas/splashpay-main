use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::SplashPayError;

/// Global settings. One per deployment, PDA `["config"]`.
#[account]
#[derive(InitSpace)]
pub struct Config {
    /// Can list mints, register shops and change settings.
    pub admin: Pubkey,
    /// Proposed new admin; `Pubkey::default()` when none is pending.
    pub pending_admin: Pubkey,
    /// Ed25519 key whose signature every payment intent must carry. It holds
    /// no funds: a leaked signer can only produce intents that a customer
    /// must still sign and pay for.
    pub intent_signer: Pubkey,
    /// Owner of the token accounts that receive the (optional) Splash fee.
    pub fee_recipient: Pubkey,
    pub paused: bool,
    pub bump: u8,
}

/// Per-mint payment rule, PDA `["mint_rule", mint]`.
#[account]
#[derive(InitSpace)]
pub struct MintRule {
    pub mint: Pubkey,
    /// Token program that owns the mint (SPL Token or Token-2022).
    pub token_program: Pubkey,
    pub decimals: u8,
    /// Largest single payment, in base units.
    pub max_payment: u64,
    pub enabled: bool,
    /// Risk flags (see `constants::risk`) the admin has accepted for this mint.
    pub acknowledged_risks: u16,
    pub bump: u8,
}

/// Borsh stores the variant index (Live = 0, Suspended = 1). The public,
/// instruction-level code is 1 / 2 (`as_code`, `from_code`) so a zeroed
/// argument can never mean "live".
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ShopStatus {
    Live,
    Suspended,
}

impl ShopStatus {
    pub fn as_code(self) -> u8 {
        match self {
            ShopStatus::Live => 1,
            ShopStatus::Suspended => 2,
        }
    }

    pub fn from_code(v: u8) -> Result<Self> {
        match v {
            1 => Ok(ShopStatus::Live),
            2 => Ok(ShopStatus::Suspended),
            _ => err!(SplashPayError::InvalidShopStatus),
        }
    }
}

/// A shop approved by a Splash admin, PDA `["shop", shop_id]`.
/// `shop_id` is the shop's slug as UTF-8, zero-padded to 32 bytes (the app's
/// `shopIdFromSlug`). Slugs are at most 32 bytes.
#[account]
#[derive(InitSpace)]
pub struct Shop {
    pub shop_id: [u8; 32],
    /// The shop owner's own wallet. Takings land in its associated token
    /// accounts and nowhere else.
    pub settlement_wallet: Pubkey,
    pub status: ShopStatus,
    /// Demo shops are labelled "Demo shop by Move Labs" in every client.
    pub is_demo: bool,
    pub fee_bps: u16,
    /// Number of ledger pages opened so far (pages are 0..ledger_pages).
    pub ledger_pages: u16,
    pub paid_count: u64,
    pub bump: u8,
}

impl Shop {
    pub fn is_live(&self) -> bool {
        self.status == ShopStatus::Live
    }
}

/// Exactly-once bitmap for a shop's orders, PDA `["ledger", shop, page_le]`.
/// Bit `n` of page `p` is order number `p * ORDERS_PER_PAGE + n`.
#[account(zero_copy)]
#[repr(C)]
pub struct OrderLedger {
    pub shop: Pubkey,
    pub paid: u64,
    pub page: u16,
    pub bump: u8,
    pub _reserved: [u8; 5],
    pub bits: [u8; LEDGER_BYTES],
}

impl OrderLedger {
    pub const SPACE: usize = 8 + core::mem::size_of::<OrderLedger>();

    pub fn is_paid(&self, bit: u32) -> bool {
        let (byte, mask) = Self::locate(bit);
        self.bits[byte] & mask != 0
    }

    /// Marks the order paid. Fails if it already was.
    pub fn mark_paid(&mut self, bit: u32) -> Result<()> {
        let (byte, mask) = Self::locate(bit);
        require!(self.bits[byte] & mask == 0, SplashPayError::OrderAlreadyPaid);
        self.bits[byte] |= mask;
        self.paid = self.paid.checked_add(1).ok_or(SplashPayError::Overflow)?;
        Ok(())
    }

    fn locate(bit: u32) -> (usize, u8) {
        debug_assert!(bit < ORDERS_PER_PAGE);
        ((bit / 8) as usize, 1u8 << (bit % 8))
    }
}
