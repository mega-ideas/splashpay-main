use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::SplashPayError;
use crate::events::*;
use crate::program::SplashPay;
use crate::state::*;

// ---------------------------------------------------------------- initialize

/// Creates the config. Only the program's upgrade authority can call it, so
/// nobody can front-run the deployer and take admin.
#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Account<'info, Config>,

    #[account(
        constraint = program.programdata_address()? == Some(program_data.key())
            @ SplashPayError::InvalidProgramData,
    )]
    pub program: Program<'info, SplashPay>,

    #[account(
        constraint = program_data.upgrade_authority_address == Some(admin.key())
            @ SplashPayError::NotUpgradeAuthority,
    )]
    pub program_data: Account<'info, ProgramData>,

    pub system_program: Program<'info, System>,
}

pub fn process_initialize(
    ctx: Context<Initialize>,
    intent_signer: Pubkey,
    fee_recipient: Pubkey,
) -> Result<()> {
    require_keys_neq!(intent_signer, Pubkey::default(), SplashPayError::ZeroAddress);
    require_keys_neq!(fee_recipient, Pubkey::default(), SplashPayError::ZeroAddress);

    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.pending_admin = Pubkey::default();
    config.intent_signer = intent_signer;
    config.fee_recipient = fee_recipient;
    config.paused = false;
    config.bump = ctx.bumps.config;

    emit!(ConfigUpdated {
        admin: config.admin,
        intent_signer,
        fee_recipient,
        paused: false,
    });
    Ok(())
}

// ---------------------------------------------------------------- config

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ SplashPayError::Unauthorized,
    )]
    pub config: Account<'info, Config>,
}

pub fn process_set_config(
    ctx: Context<AdminOnly>,
    intent_signer: Option<Pubkey>,
    fee_recipient: Option<Pubkey>,
    paused: Option<bool>,
) -> Result<()> {
    let config = &mut ctx.accounts.config;
    if let Some(k) = intent_signer {
        require_keys_neq!(k, Pubkey::default(), SplashPayError::ZeroAddress);
        config.intent_signer = k;
    }
    if let Some(k) = fee_recipient {
        require_keys_neq!(k, Pubkey::default(), SplashPayError::ZeroAddress);
        config.fee_recipient = k;
    }
    if let Some(p) = paused {
        config.paused = p;
    }
    emit!(ConfigUpdated {
        admin: config.admin,
        intent_signer: config.intent_signer,
        fee_recipient: config.fee_recipient,
        paused: config.paused,
    });
    Ok(())
}

/// Step one of a two-step admin handover. Passing the default key cancels.
pub fn process_propose_admin(ctx: Context<AdminOnly>, proposed: Pubkey) -> Result<()> {
    let config = &mut ctx.accounts.config;
    config.pending_admin = proposed;
    emit!(AdminTransferProposed { admin: config.admin, proposed });
    Ok(())
}

#[derive(Accounts)]
pub struct AcceptAdmin<'info> {
    pub new_admin: Signer<'info>,

    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
}

/// Step two: the proposed admin signs to accept, proving they hold the key.
pub fn process_accept_admin(ctx: Context<AcceptAdmin>) -> Result<()> {
    let config = &mut ctx.accounts.config;
    let new_admin = ctx.accounts.new_admin.key();
    require_keys_neq!(config.pending_admin, Pubkey::default(), SplashPayError::NoPendingAdmin);
    require_keys_eq!(config.pending_admin, new_admin, SplashPayError::NoPendingAdmin);
    let previous = config.admin;
    config.admin = new_admin;
    config.pending_admin = Pubkey::default();
    emit!(AdminTransferred { previous, admin: new_admin });
    Ok(())
}
