use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::SplashPayError;
use crate::events::*;
use crate::state::*;

#[derive(Accounts)]
#[instruction(shop_id: [u8; 32])]
pub struct RegisterShop<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ SplashPayError::Unauthorized,
    )]
    pub config: Account<'info, Config>,

    #[account(
        init,
        payer = admin,
        space = 8 + Shop::INIT_SPACE,
        seeds = [SHOP_SEED, shop_id.as_ref()],
        bump,
    )]
    pub shop: Account<'info, Shop>,

    pub system_program: Program<'info, System>,
}

pub fn process_register_shop(
    ctx: Context<RegisterShop>,
    shop_id: [u8; 32],
    settlement_wallet: Pubkey,
    fee_bps: u16,
    is_demo: bool,
) -> Result<()> {
    require_keys_neq!(settlement_wallet, Pubkey::default(), SplashPayError::ZeroAddress);
    require!(fee_bps <= MAX_FEE_BPS, SplashPayError::FeeBpsTooHigh);

    let shop = &mut ctx.accounts.shop;
    shop.shop_id = shop_id;
    shop.settlement_wallet = settlement_wallet;
    shop.status = ShopStatus::Live;
    shop.is_demo = is_demo;
    shop.fee_bps = fee_bps;
    shop.ledger_pages = 0;
    shop.paid_count = 0;
    shop.bump = ctx.bumps.shop;

    emit!(ShopRegistered {
        shop: shop.key(),
        shop_id,
        settlement_wallet,
        fee_bps,
        is_demo,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateShop<'info> {
    pub admin: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ SplashPayError::Unauthorized,
    )]
    pub config: Account<'info, Config>,

    #[account(mut, seeds = [SHOP_SEED, shop.shop_id.as_ref()], bump = shop.bump)]
    pub shop: Account<'info, Shop>,
}

pub fn process_update_shop(
    ctx: Context<UpdateShop>,
    settlement_wallet: Option<Pubkey>,
    status: Option<u8>,
    fee_bps: Option<u16>,
    is_demo: Option<bool>,
) -> Result<()> {
    let shop = &mut ctx.accounts.shop;
    if let Some(w) = settlement_wallet {
        require_keys_neq!(w, Pubkey::default(), SplashPayError::ZeroAddress);
        shop.settlement_wallet = w;
    }
    if let Some(s) = status {
        shop.status = ShopStatus::from_code(s)?;
    }
    if let Some(f) = fee_bps {
        require!(f <= MAX_FEE_BPS, SplashPayError::FeeBpsTooHigh);
        shop.fee_bps = f;
    }
    if let Some(d) = is_demo {
        shop.is_demo = d;
    }
    emit!(ShopUpdated {
        shop: shop.key(),
        settlement_wallet: shop.settlement_wallet,
        status: shop.status.as_code(),
        fee_bps: shop.fee_bps,
        is_demo: shop.is_demo,
    });
    Ok(())
}

/// Opens the next exactly-once ledger page for a shop. Pages are sequential,
/// so the admin pays one page of rent per 65,536 orders and customers pay none.
#[derive(Accounts)]
pub struct OpenLedgerPage<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ SplashPayError::Unauthorized,
    )]
    pub config: Account<'info, Config>,

    #[account(mut, seeds = [SHOP_SEED, shop.shop_id.as_ref()], bump = shop.bump)]
    pub shop: Account<'info, Shop>,

    #[account(
        init,
        payer = admin,
        space = OrderLedger::SPACE,
        seeds = [LEDGER_SEED, shop.key().as_ref(), &shop.ledger_pages.to_le_bytes()],
        bump,
    )]
    pub ledger: AccountLoader<'info, OrderLedger>,

    pub system_program: Program<'info, System>,
}

pub fn process_open_ledger_page(ctx: Context<OpenLedgerPage>) -> Result<()> {
    let shop_key = ctx.accounts.shop.key();
    let page = ctx.accounts.shop.ledger_pages;

    let mut ledger = ctx.accounts.ledger.load_init()?;
    ledger.shop = shop_key;
    ledger.page = page;
    ledger.paid = 0;
    ledger.bump = ctx.bumps.ledger;

    let shop = &mut ctx.accounts.shop;
    shop.ledger_pages = page.checked_add(1).ok_or(SplashPayError::LedgerPagesExhausted)?;

    emit!(LedgerPageOpened { shop: shop_key, page });
    Ok(())
}
