use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{get_stack_height, TRANSACTION_LEVEL_STACK_HEIGHT};
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::constants::*;
use crate::error::SplashPayError;
use crate::events::OrderPaid;
use crate::intent::load_verified_intent;
use crate::state::*;
use crate::token_policy;

/// Settles one Splash Menus order.
///
/// Pass-through by construction: tokens move in a single `transfer_checked`
/// from the payer's own account to the shop's own associated token account,
/// signed by the payer. The program owns no token accounts and never holds
/// funds, even for an instant.
#[derive(Accounts)]
pub struct Pay<'info> {
    /// Owner of `payer_token`; signs the transfer.
    pub payer: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(mut, seeds = [SHOP_SEED, shop.shop_id.as_ref()], bump = shop.bump)]
    pub shop: Box<Account<'info, Shop>>,

    /// Ownership and discriminator are checked by the loader; shop and page
    /// are checked against the intent in the handler.
    #[account(mut)]
    pub ledger: AccountLoader<'info, OrderLedger>,

    #[account(
        seeds = [MINT_RULE_SEED, mint.key().as_ref()],
        bump = mint_rule.bump,
        has_one = mint,
        has_one = token_program,
    )]
    pub mint_rule: Box<Account<'info, MintRule>>,

    #[account(mint::token_program = token_program)]
    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = payer,
        token::token_program = token_program,
    )]
    pub payer_token: Box<InterfaceAccount<'info, TokenAccount>>,

    /// Must be the canonical ATA of the shop's registered wallet, so a
    /// swapped QR code or a tampered client cannot redirect the money.
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = shop.settlement_wallet,
        associated_token::token_program = token_program,
    )]
    pub shop_token: Box<InterfaceAccount<'info, TokenAccount>>,

    /// Required only when the intent carries a non-zero fee.
    #[account(
        mut,
        token::mint = mint,
        token::authority = config.fee_recipient,
        token::token_program = token_program,
    )]
    pub fee_token: Option<Box<InterfaceAccount<'info, TokenAccount>>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,

    /// CHECK: address-constrained to the instructions sysvar.
    #[account(address = solana_instructions_sysvar::ID)]
    pub instructions_sysvar: UncheckedAccount<'info>,
}

pub fn process_pay(ctx: Context<Pay>) -> Result<()> {
    // Top-level only: the Ed25519 check reads the transaction's instruction
    // list, which only lines up with this call when it is not a CPI.
    require!(
        get_stack_height() == TRANSACTION_LEVEL_STACK_HEIGHT,
        SplashPayError::CpiNotAllowed
    );

    let accounts = &ctx.accounts;
    require!(!accounts.config.paused, SplashPayError::Paused);
    require!(accounts.shop.is_live(), SplashPayError::ShopNotLive);
    require!(accounts.mint_rule.enabled, SplashPayError::MintDisabled);

    // Mint risks can change after listing (new freeze authority, fee change).
    {
        let mint_info = accounts.mint.to_account_info();
        let data = mint_info.try_borrow_data()?;
        token_policy::require_acknowledged(&data, accounts.mint_rule.acknowledged_risks)?;
    }

    let intent = load_verified_intent(
        &accounts.instructions_sysvar.to_account_info(),
        &accounts.config.intent_signer,
    )?;

    let shop_key = accounts.shop.key();
    let payer_key = accounts.payer.key();
    require_keys_eq!(intent.shop, shop_key, SplashPayError::IntentShopMismatch);
    require_keys_eq!(intent.mint, accounts.mint.key(), SplashPayError::IntentMintMismatch);
    if intent.payer != Pubkey::default() {
        require_keys_eq!(intent.payer, payer_key, SplashPayError::IntentPayerMismatch);
    }

    let now = Clock::get()?.unix_timestamp;
    require!(now <= intent.expires_at, SplashPayError::IntentExpired);
    let ttl = intent
        .expires_at
        .checked_sub(now)
        .ok_or(SplashPayError::Overflow)?;
    require!(ttl <= MAX_INTENT_TTL_SECS, SplashPayError::IntentTtlTooLong);

    require!(intent.amount > 0, SplashPayError::ZeroAmount);
    require!(
        intent.amount <= accounts.mint_rule.max_payment,
        SplashPayError::AmountOverCap
    );
    let max_fee = (intent.amount as u128)
        .checked_mul(accounts.shop.fee_bps as u128)
        .ok_or(SplashPayError::Overflow)?
        / BPS_DENOMINATOR;
    require!((intent.fee as u128) <= max_fee, SplashPayError::FeeTooHigh);

    require_keys_neq!(
        accounts.payer_token.key(),
        accounts.shop_token.key(),
        SplashPayError::SelfPayment
    );

    // Exactly once: flip the order's bit before moving money. If anything
    // below fails, the whole transaction (and this write) is rolled back.
    {
        let mut ledger = accounts.ledger.load_mut()?;
        require_keys_eq!(ledger.shop, shop_key, SplashPayError::LedgerShopMismatch);
        require!(ledger.page == intent.page(), SplashPayError::LedgerPageMismatch);
        ledger.mark_paid(intent.bit())?;
    }

    let decimals = accounts.mint.decimals;
    let shop_before = accounts.shop_token.amount;

    transfer_checked(
        CpiContext::new(
            accounts.token_program.key(),
            TransferChecked {
                from: accounts.payer_token.to_account_info(),
                mint: accounts.mint.to_account_info(),
                to: accounts.shop_token.to_account_info(),
                authority: accounts.payer.to_account_info(),
            },
        ),
        intent.amount,
        decimals,
    )?;

    if intent.fee > 0 {
        let fee_token = accounts
            .fee_token
            .as_ref()
            .ok_or(SplashPayError::FeeAccountMissing)?;
        transfer_checked(
            CpiContext::new(
                accounts.token_program.key(),
                TransferChecked {
                    from: accounts.payer_token.to_account_info(),
                    mint: accounts.mint.to_account_info(),
                    to: fee_token.to_account_info(),
                    authority: accounts.payer.to_account_info(),
                },
            ),
            intent.fee,
            decimals,
        )?;
    }

    // Belt and braces: the shop must have received exactly the order amount.
    ctx.accounts.shop_token.reload()?;
    let received = ctx
        .accounts
        .shop_token
        .amount
        .checked_sub(shop_before)
        .ok_or(SplashPayError::SettlementMismatch)?;
    require!(received == intent.amount, SplashPayError::SettlementMismatch);

    let shop = &mut ctx.accounts.shop;
    shop.paid_count = shop.paid_count.checked_add(1).ok_or(SplashPayError::Overflow)?;

    emit!(OrderPaid {
        shop: shop_key,
        order_seq: intent.order_seq,
        payer: payer_key,
        mint: intent.mint,
        amount: intent.amount,
        fee: intent.fee,
        settlement_wallet: shop.settlement_wallet,
        paid_at: now,
    });
    Ok(())
}
