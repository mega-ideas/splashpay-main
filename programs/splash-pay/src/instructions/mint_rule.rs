use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenInterface};

use crate::constants::*;
use crate::error::SplashPayError;
use crate::events::MintRuleUpdated;
use crate::state::*;
use crate::token_policy;

#[derive(Accounts)]
pub struct RegisterMint<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ SplashPayError::Unauthorized,
    )]
    pub config: Account<'info, Config>,

    #[account(mint::token_program = token_program)]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = admin,
        space = 8 + MintRule::INIT_SPACE,
        seeds = [MINT_RULE_SEED, mint.key().as_ref()],
        bump,
    )]
    pub mint_rule: Account<'info, MintRule>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn process_register_mint(
    ctx: Context<RegisterMint>,
    max_payment: u64,
    acknowledged_risks: u16,
) -> Result<()> {
    require!(acknowledged_risks & !risk::ALL == 0, SplashPayError::InvalidRiskFlags);
    require!(max_payment > 0, SplashPayError::ZeroAmount);

    let mint_info = ctx.accounts.mint.to_account_info();
    let risks = token_policy::require_acknowledged(&mint_info.try_borrow_data()?, acknowledged_risks)?;

    let rule = &mut ctx.accounts.mint_rule;
    rule.mint = ctx.accounts.mint.key();
    rule.token_program = ctx.accounts.token_program.key();
    rule.decimals = ctx.accounts.mint.decimals;
    rule.max_payment = max_payment;
    rule.enabled = true;
    rule.acknowledged_risks = acknowledged_risks;
    rule.bump = ctx.bumps.mint_rule;

    emit!(MintRuleUpdated {
        mint: rule.mint,
        max_payment,
        enabled: true,
        risks,
        acknowledged_risks,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateMint<'info> {
    pub admin: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ SplashPayError::Unauthorized,
    )]
    pub config: Account<'info, Config>,

    #[account(mint::token_program = mint_rule.token_program)]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        seeds = [MINT_RULE_SEED, mint.key().as_ref()],
        bump = mint_rule.bump,
        has_one = mint,
    )]
    pub mint_rule: Account<'info, MintRule>,
}

pub fn process_update_mint(
    ctx: Context<UpdateMint>,
    max_payment: Option<u64>,
    enabled: Option<bool>,
    acknowledged_risks: Option<u16>,
) -> Result<()> {
    let rule = &mut ctx.accounts.mint_rule;
    if let Some(m) = max_payment {
        require!(m > 0, SplashPayError::ZeroAmount);
        rule.max_payment = m;
    }
    if let Some(a) = acknowledged_risks {
        require!(a & !risk::ALL == 0, SplashPayError::InvalidRiskFlags);
        rule.acknowledged_risks = a;
    }
    if let Some(e) = enabled {
        rule.enabled = e;
    }

    // Re-classify now: an enabled rule must always cover the mint's current risks.
    let mint_info = ctx.accounts.mint.to_account_info();
    let data = mint_info.try_borrow_data()?;
    let risks = if rule.enabled {
        token_policy::require_acknowledged(&data, rule.acknowledged_risks)?
    } else {
        token_policy::mint_risks(&data).unwrap_or(0)
    };

    emit!(MintRuleUpdated {
        mint: rule.mint,
        max_payment: rule.max_payment,
        enabled: rule.enabled,
        risks,
        acknowledged_risks: rule.acknowledged_risks,
    });
    Ok(())
}
