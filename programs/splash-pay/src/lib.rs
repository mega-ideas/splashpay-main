//! # Splash Pay
//!
//! Non-custodial, pass-through settlement for Splash Menus café orders.
//!
//! What the program guarantees that a plain token transfer cannot:
//! 1. **Exactly once.** Each order number flips one bit in the shop's ledger
//!    page; a second payment of the same order fails.
//! 2. **Right shop.** Money can only land in the canonical token account of the
//!    wallet a Splash admin registered for that shop. A swapped QR sticker or a
//!    tampered client cannot redirect it.
//! 3. **Right amount.** The amount, token, fee and expiry come from an intent
//!    signed by the Splash server after its CoinGecko quote, verified on-chain
//!    with the Ed25519 precompile. The shop must receive exactly that amount.
//! 4. **Safe tokens only.** Mints are allowlisted with a per-payment cap, and
//!    Token-2022 extensions are classified on listing and on every payment;
//!    transfer fees, transfer hooks and unknown extensions are refused.
//! 5. **Public receipts.** Every settlement emits `OrderPaid`; the ledger bit
//!    proves payment without trusting Splash's database.
//!
//! What it never does: own a token account, hold funds, take delegate
//! authority, or move tokens without the payer's own signature.

use anchor_lang::prelude::*;

pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod intent;
pub mod state;
pub mod token_policy;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("AptZmeXqyaNeLEcLrBqer7nU8kRob6zYNvFsuGM8DPA7");

#[program]
pub mod splash_pay {
    use super::*;

    /// One-time setup, callable only by the program's upgrade authority.
    pub fn initialize(
        ctx: Context<Initialize>,
        intent_signer: Pubkey,
        fee_recipient: Pubkey,
    ) -> Result<()> {
        instructions::admin::process_initialize(ctx, intent_signer, fee_recipient)
    }

    pub fn set_config(
        ctx: Context<AdminOnly>,
        intent_signer: Option<Pubkey>,
        fee_recipient: Option<Pubkey>,
        paused: Option<bool>,
    ) -> Result<()> {
        instructions::admin::process_set_config(ctx, intent_signer, fee_recipient, paused)
    }

    pub fn propose_admin(ctx: Context<AdminOnly>, proposed: Pubkey) -> Result<()> {
        instructions::admin::process_propose_admin(ctx, proposed)
    }

    pub fn accept_admin(ctx: Context<AcceptAdmin>) -> Result<()> {
        instructions::admin::process_accept_admin(ctx)
    }

    pub fn register_mint(
        ctx: Context<RegisterMint>,
        max_payment: u64,
        acknowledged_risks: u16,
    ) -> Result<()> {
        instructions::mint_rule::process_register_mint(ctx, max_payment, acknowledged_risks)
    }

    pub fn update_mint(
        ctx: Context<UpdateMint>,
        max_payment: Option<u64>,
        enabled: Option<bool>,
        acknowledged_risks: Option<u16>,
    ) -> Result<()> {
        instructions::mint_rule::process_update_mint(ctx, max_payment, enabled, acknowledged_risks)
    }

    pub fn register_shop(
        ctx: Context<RegisterShop>,
        shop_id: [u8; 32],
        settlement_wallet: Pubkey,
        fee_bps: u16,
        is_demo: bool,
    ) -> Result<()> {
        instructions::shop::process_register_shop(ctx, shop_id, settlement_wallet, fee_bps, is_demo)
    }

    pub fn update_shop(
        ctx: Context<UpdateShop>,
        settlement_wallet: Option<Pubkey>,
        status: Option<u8>,
        fee_bps: Option<u16>,
        is_demo: Option<bool>,
    ) -> Result<()> {
        instructions::shop::process_update_shop(ctx, settlement_wallet, status, fee_bps, is_demo)
    }

    pub fn open_ledger_page(ctx: Context<OpenLedgerPage>) -> Result<()> {
        instructions::shop::process_open_ledger_page(ctx)
    }

    /// Settles one order. Must directly follow an Ed25519 verify instruction
    /// carrying the Splash-signed intent.
    pub fn pay(ctx: Context<Pay>) -> Result<()> {
        instructions::pay::process_pay(ctx)
    }
}
