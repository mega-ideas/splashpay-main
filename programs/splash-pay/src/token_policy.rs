//! Mint inspection. Every mint is classified before it can be listed and
//! again on every payment, because Token-2022 authorities and fees can change
//! after listing. Unknown extensions fail closed.

use anchor_lang::prelude::*;
use spl_token_2022_interface::extension::{
    default_account_state::DefaultAccountState, mint_close_authority::MintCloseAuthority,
    permanent_delegate::PermanentDelegate, transfer_fee::TransferFeeConfig,
    transfer_hook::TransferHook, BaseStateWithExtensions, ExtensionType, StateWithExtensions,
};
use spl_token_2022_interface::state::{AccountState, Mint as SplMint};

use crate::constants::risk;
use crate::error::SplashPayError;

/// Returns the risk flags the mint carries, or an error if the mint has a
/// property Splash Pay refuses outright (transfer fees, transfer hooks,
/// non-transferable, unknown extensions).
pub fn mint_risks(mint_data: &[u8]) -> Result<u16> {
    let state = StateWithExtensions::<SplMint>::unpack(mint_data)
        .map_err(|_| error!(SplashPayError::InvalidMintData))?;

    let mut flags = 0u16;
    if state.base.freeze_authority.is_some() {
        flags |= risk::FREEZE_AUTHORITY;
    }

    let types = state
        .get_extension_types()
        .map_err(|_| error!(SplashPayError::InvalidMintData))?;

    for ext in types {
        match ext {
            // Purely descriptive; no effect on transfers.
            ExtensionType::MetadataPointer
            | ExtensionType::TokenMetadata
            | ExtensionType::GroupPointer
            | ExtensionType::TokenGroup
            | ExtensionType::GroupMemberPointer
            | ExtensionType::TokenGroupMember => {}

            ExtensionType::TransferFeeConfig => {
                let cfg = state
                    .get_extension::<TransferFeeConfig>()
                    .map_err(|_| error!(SplashPayError::InvalidMintData))?;
                let older: u16 = cfg.older_transfer_fee.transfer_fee_basis_points.into();
                let newer: u16 = cfg.newer_transfer_fee.transfer_fee_basis_points.into();
                require!(older == 0 && newer == 0, SplashPayError::TransferFeeNotSupported);
            }
            ExtensionType::TransferHook => {
                let hook = state
                    .get_extension::<TransferHook>()
                    .map_err(|_| error!(SplashPayError::InvalidMintData))?;
                let program: Option<Pubkey> = Option::<Pubkey>::from(hook.program_id)
                    .map(|k| Pubkey::new_from_array(k.to_bytes()));
                require!(program.is_none(), SplashPayError::TransferHookNotSupported);
            }
            ExtensionType::NonTransferable => {
                return err!(SplashPayError::NonTransferableMint);
            }
            ExtensionType::PermanentDelegate => {
                let pd = state
                    .get_extension::<PermanentDelegate>()
                    .map_err(|_| error!(SplashPayError::InvalidMintData))?;
                if Option::<Pubkey>::from(pd.delegate).is_some() {
                    flags |= risk::PERMANENT_DELEGATE;
                }
            }
            ExtensionType::MintCloseAuthority => {
                let mca = state
                    .get_extension::<MintCloseAuthority>()
                    .map_err(|_| error!(SplashPayError::InvalidMintData))?;
                if Option::<Pubkey>::from(mca.close_authority).is_some() {
                    flags |= risk::CLOSE_AUTHORITY;
                }
            }
            ExtensionType::DefaultAccountState => {
                let das = state
                    .get_extension::<DefaultAccountState>()
                    .map_err(|_| error!(SplashPayError::InvalidMintData))?;
                if das.state == AccountState::Frozen as u8 {
                    flags |= risk::DEFAULT_FROZEN;
                }
            }
            ExtensionType::Pausable => flags |= risk::PAUSABLE,
            ExtensionType::ConfidentialTransferMint
            | ExtensionType::ConfidentialTransferFeeConfig
            | ExtensionType::ConfidentialMintBurn => flags |= risk::CONFIDENTIAL,
            ExtensionType::InterestBearingConfig | ExtensionType::ScaledUiAmount => {
                flags |= risk::UI_AMOUNT_SCALING
            }

            // Anything else, including account-level extensions that should
            // never appear on a mint, is refused.
            _ => return err!(SplashPayError::UnknownMintExtension),
        }
    }

    Ok(flags)
}

/// Fails unless every risk the mint carries is in `acknowledged`.
pub fn require_acknowledged(mint_data: &[u8], acknowledged: u16) -> Result<u16> {
    let flags = mint_risks(mint_data)?;
    require!(flags & !acknowledged == 0, SplashPayError::UnacknowledgedMintRisk);
    Ok(flags)
}
