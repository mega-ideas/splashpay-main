//! Seeds, limits and the signed-intent wire format.

pub const CONFIG_SEED: &[u8] = b"config";
pub const MINT_RULE_SEED: &[u8] = b"mint_rule";
pub const SHOP_SEED: &[u8] = b"shop";
pub const LEDGER_SEED: &[u8] = b"ledger";

/// Bytes of order bitmap per ledger page. 8,192 bytes = 65,536 orders per page,
/// so one page covers a busy café for well over a year. The page is paid for
/// once by the admin; customers never pay rent to settle an order.
pub const LEDGER_BYTES: usize = 8192;
pub const ORDERS_PER_PAGE: u32 = (LEDGER_BYTES as u32) * 8;

/// Hard ceiling on the Splash fee a shop can be configured with (1%).
pub const MAX_FEE_BPS: u16 = 100;
pub const BPS_DENOMINATOR: u128 = 10_000;

/// A signed intent may be valid for at most 15 minutes. The server re-quotes
/// every 60 s, so a long-lived intent is always a bug or an attack.
pub const MAX_INTENT_TTL_SECS: i64 = 15 * 60;

/// Domain tag at the start of every signed intent. Bump the version digit
/// whenever the layout changes so old signatures can never be reinterpreted.
pub const INTENT_TAG: [u8; 8] = *b"SPLPAY01";

/// Intent layout (little endian), 132 bytes:
///
/// | off | len | field                                   |
/// |-----|-----|-----------------------------------------|
/// |   0 |   8 | tag `SPLPAY01`                           |
/// |   8 |  32 | shop PDA                                 |
/// |  40 |   4 | order sequence number (u32)              |
/// |  44 |  32 | mint                                     |
/// |  76 |   8 | amount to the shop, base units (u64)     |
/// |  84 |   8 | Splash fee, base units (u64)             |
/// |  92 |  32 | payer (all zeroes = any payer)           |
/// | 124 |   8 | expires_at, unix seconds (i64)           |
pub const INTENT_LEN: usize = 132;

/// Mint risk flags. A mint can be enabled only when every risk it carries
/// has been explicitly acknowledged by the admin, and `pay` re-checks this
/// on every payment because authorities and fees can change after listing.
pub mod risk {
    /// A freeze authority can freeze the payer's or the shop's account.
    pub const FREEZE_AUTHORITY: u16 = 1 << 0;
    /// Token-2022 permanent delegate: can move or burn from any account.
    pub const PERMANENT_DELEGATE: u16 = 1 << 1;
    /// Token-2022 pausable: the issuer can stop all transfers.
    pub const PAUSABLE: u16 = 1 << 2;
    /// Token-2022 default account state is frozen.
    pub const DEFAULT_FROZEN: u16 = 1 << 3;
    /// Token-2022 mint close authority.
    pub const CLOSE_AUTHORITY: u16 = 1 << 4;
    /// Token-2022 confidential transfers / confidential mint-burn.
    pub const CONFIDENTIAL: u16 = 1 << 5;
    /// Token-2022 interest-bearing or scaled UI amount (display differs from raw).
    pub const UI_AMOUNT_SCALING: u16 = 1 << 6;

    pub const ALL: u16 = FREEZE_AUTHORITY
        | PERMANENT_DELEGATE
        | PAUSABLE
        | DEFAULT_FROZEN
        | CLOSE_AUTHORITY
        | CONFIDENTIAL
        | UI_AMOUNT_SCALING;
}
