use anchor_lang::prelude::*;

/// Emitted once per settled order. Together with the ledger bit this is the
/// public receipt: anyone can check an order was paid without trusting
/// Splash's database.
#[event]
pub struct OrderPaid {
    pub shop: Pubkey,
    pub order_seq: u32,
    pub payer: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub fee: u64,
    pub settlement_wallet: Pubkey,
    pub paid_at: i64,
}

#[event]
pub struct ConfigUpdated {
    pub admin: Pubkey,
    pub intent_signer: Pubkey,
    pub fee_recipient: Pubkey,
    pub paused: bool,
}

#[event]
pub struct AdminTransferProposed {
    pub admin: Pubkey,
    pub proposed: Pubkey,
}

#[event]
pub struct AdminTransferred {
    pub previous: Pubkey,
    pub admin: Pubkey,
}

#[event]
pub struct MintRuleUpdated {
    pub mint: Pubkey,
    pub max_payment: u64,
    pub enabled: bool,
    pub risks: u16,
    pub acknowledged_risks: u16,
}

#[event]
pub struct ShopRegistered {
    pub shop: Pubkey,
    pub shop_id: [u8; 32],
    pub settlement_wallet: Pubkey,
    pub fee_bps: u16,
    pub is_demo: bool,
}

#[event]
pub struct ShopUpdated {
    pub shop: Pubkey,
    pub settlement_wallet: Pubkey,
    pub status: u8,
    pub fee_bps: u16,
    pub is_demo: bool,
}

#[event]
pub struct LedgerPageOpened {
    pub shop: Pubkey,
    pub page: u16,
}
