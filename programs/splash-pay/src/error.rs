use anchor_lang::prelude::*;

#[error_code]
pub enum SplashPayError {
    // Authority
    #[msg("Only the admin can do this")]
    Unauthorized,
    #[msg("Signer is not the program's upgrade authority")]
    NotUpgradeAuthority,
    #[msg("Program data account does not belong to this program")]
    InvalidProgramData,
    #[msg("No admin transfer is pending for this signer")]
    NoPendingAdmin,
    #[msg("Address must not be the default (all zero) key")]
    ZeroAddress,

    // Global state
    #[msg("Splash Pay is paused")]
    Paused,
    #[msg("pay must be called directly, not through another program")]
    CpiNotAllowed,

    // Shops
    #[msg("Shop is not live")]
    ShopNotLive,
    #[msg("Unknown shop status")]
    InvalidShopStatus,
    #[msg("Fee is above the 1% ceiling")]
    FeeBpsTooHigh,
    #[msg("Ledger page does not belong to this shop")]
    LedgerShopMismatch,
    #[msg("Ledger page does not match the order number")]
    LedgerPageMismatch,
    #[msg("Too many ledger pages")]
    LedgerPagesExhausted,
    #[msg("This order is already paid")]
    OrderAlreadyPaid,

    // Mints
    #[msg("This token is not enabled for payments")]
    MintDisabled,
    #[msg("Token carries a risk the admin has not acknowledged")]
    UnacknowledgedMintRisk,
    #[msg("Token charges a transfer fee; not supported")]
    TransferFeeNotSupported,
    #[msg("Token has a transfer hook; not supported")]
    TransferHookNotSupported,
    #[msg("Token is non-transferable")]
    NonTransferableMint,
    #[msg("Token has an extension Splash Pay does not know")]
    UnknownMintExtension,
    #[msg("Could not read the mint")]
    InvalidMintData,
    #[msg("Acknowledged risk flags contain unknown bits")]
    InvalidRiskFlags,

    // Intent
    #[msg("Missing the Splash signature instruction before pay")]
    MissingIntentSignature,
    #[msg("Splash signature instruction is malformed")]
    MalformedIntentSignature,
    #[msg("Intent was not signed by the Splash intent signer")]
    IntentSignerMismatch,
    #[msg("Intent has the wrong length or tag")]
    MalformedIntent,
    #[msg("Intent is for a different shop")]
    IntentShopMismatch,
    #[msg("Intent is for a different token")]
    IntentMintMismatch,
    #[msg("Intent is bound to a different payer")]
    IntentPayerMismatch,
    #[msg("Intent has expired; ask for a new quote")]
    IntentExpired,
    #[msg("Intent is valid for too long")]
    IntentTtlTooLong,

    // Amounts
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Amount is above the per-payment cap for this token")]
    AmountOverCap,
    #[msg("Fee is above the shop's fee rate")]
    FeeTooHigh,
    #[msg("Fee account is required when the fee is not zero")]
    FeeAccountMissing,
    #[msg("Payer and shop accounts must differ")]
    SelfPayment,
    #[msg("Shop did not receive exactly the order amount")]
    SettlementMismatch,
    #[msg("Arithmetic overflow")]
    Overflow,
}
