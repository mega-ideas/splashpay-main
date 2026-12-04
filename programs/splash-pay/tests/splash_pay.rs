//! LiteSVM tests for the splash_pay program, run against the real SBF build
//! (`target/deploy/splash_pay.so`). Every guarantee in `lib.rs` has a test
//! that tries to break it.
//!
//! Keys here are throwaway in-memory test fixtures, never real keys.

use anchor_lang::{
    prelude::{pubkey, Clock, Pubkey},
    solana_program::instruction::Instruction,
    AccountDeserialize, InstructionData, ToAccountMetas,
};
use ed25519_dalek::{Signer as _, SigningKey};
use litesvm::{
    types::{FailedTransactionMetadata, TransactionMetadata},
    LiteSVM,
};
use solana_account::Account;
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;
use splash_pay::{
    constants::{risk, INTENT_LEN, ORDERS_PER_PAGE},
    error::SplashPayError,
    intent::{PaymentIntent, ED25519_PROGRAM_ID},
    state::{Config, OrderLedger, Shop},
};

const TOKEN_PROGRAM: Pubkey = pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022: Pubkey = pubkey!("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
const ATA_PROGRAM: Pubkey = pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const LOADER_V3: Pubkey = pubkey!("BPFLoaderUpgradeab1e11111111111111111111111");
const SYSTEM_PROGRAM: Pubkey = pubkey!("11111111111111111111111111111111");
const SYSVAR_INSTRUCTIONS: Pubkey = pubkey!("Sysvar1nstructions1111111111111111111111111");

const DECIMALS: u8 = 6;
const RM: u64 = 1_000_000; // one MYRC in base units
const CAP: u64 = 100 * RM;
const NOW: i64 = 1_765_000_000;

// ------------------------------------------------------------------ harness

struct Env {
    svm: LiteSVM,
    admin: Keypair,
    intent_key: SigningKey,
    fee_recipient: Keypair,
    config: Pubkey,
}

struct ShopFixture {
    shop: Pubkey,
    owner: Keypair,
    ledger0: Pubkey,
}

struct MintFixture {
    mint: Pubkey,
    token_program: Pubkey,
    rule: Pubkey,
}

fn program_id() -> Pubkey {
    splash_pay::id()
}

fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &program_id()).0
}

fn ata(owner: &Pubkey, mint: &Pubkey, token_program: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), token_program.as_ref(), mint.as_ref()],
        &ATA_PROGRAM,
    )
    .0
}

fn rent(svm: &LiteSVM, len: usize) -> u64 {
    svm.minimum_balance_for_rent_exemption(len)
}

/// Deploys the program through loader v3 with `authority` as upgrade
/// authority, so `initialize` can check the real ProgramData account.
fn deploy_upgradeable(svm: &mut LiteSVM, authority: &Pubkey) {
    let elf = include_bytes!("../../../target/deploy/splash_pay.so");
    let program_id = program_id();
    let programdata = Pubkey::find_program_address(&[program_id.as_ref()], &LOADER_V3).0;

    let mut pd = Vec::with_capacity(45 + elf.len());
    pd.extend_from_slice(&3u32.to_le_bytes()); // UpgradeableLoaderState::ProgramData
    pd.extend_from_slice(&0u64.to_le_bytes()); // slot
    pd.push(1); // Some(authority)
    pd.extend_from_slice(authority.as_ref());
    pd.extend_from_slice(elf);
    let lamports = rent(svm, pd.len());
    svm.set_account(
        programdata,
        Account { lamports, data: pd, owner: LOADER_V3, executable: false, rent_epoch: 0 },
    )
    .unwrap();

    let mut p = Vec::with_capacity(36);
    p.extend_from_slice(&2u32.to_le_bytes()); // UpgradeableLoaderState::Program
    p.extend_from_slice(programdata.as_ref());
    let lamports = rent(svm, p.len());
    svm.set_account(
        program_id,
        Account { lamports, data: p, owner: LOADER_V3, executable: true, rent_epoch: 0 },
    )
    .unwrap();
}

fn programdata_address() -> Pubkey {
    Pubkey::find_program_address(&[program_id().as_ref()], &LOADER_V3).0
}

fn send(
    svm: &mut LiteSVM,
    ixs: &[Instruction],
    signers: &[&Keypair],
) -> Result<TransactionMetadata, FailedTransactionMetadata> {
    let blockhash = svm.latest_blockhash();
    let msg = Message::new_with_blockhash(ixs, Some(&signers[0].pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), signers).unwrap();
    let res = svm.send_transaction(tx);
    svm.expire_blockhash();
    res
}

fn custom_code(res: &Result<TransactionMetadata, FailedTransactionMetadata>) -> Option<u32> {
    use solana_transaction_error::TransactionError;
    match res {
        Err(f) => match &f.err {
            TransactionError::InstructionError(_, solana_instruction::error::InstructionError::Custom(c)) => Some(*c),
            _ => None,
        },
        Ok(_) => None,
    }
}

#[track_caller]
fn assert_err(res: &Result<TransactionMetadata, FailedTransactionMetadata>, e: SplashPayError) {
    let want: u32 = e.into();
    assert_eq!(
        custom_code(res),
        Some(want),
        "expected {:?} ({want}); got {:?}",
        e,
        res.as_ref().err().map(|f| (&f.err, &f.meta.logs))
    );
}

#[track_caller]
fn assert_anchor_err(
    res: &Result<TransactionMetadata, FailedTransactionMetadata>,
    e: anchor_lang::error::ErrorCode,
) {
    let want: u32 = e.into();
    assert_eq!(
        custom_code(res),
        Some(want),
        "expected anchor {:?}; got {:?}",
        e,
        res.as_ref().err().map(|f| (&f.err, &f.meta.logs))
    );
}

fn set_clock(svm: &mut LiteSVM, unix: i64) {
    let mut clock: Clock = svm.get_sysvar();
    clock.unix_timestamp = unix;
    svm.set_sysvar(&clock);
}

fn read<T: AccountDeserialize>(svm: &LiteSVM, key: &Pubkey) -> T {
    let acc = svm.get_account(key).expect("account exists");
    T::try_deserialize(&mut acc.data.as_slice()).unwrap()
}

fn ledger(svm: &LiteSVM, key: &Pubkey) -> OrderLedger {
    let acc = svm.get_account(key).expect("ledger exists");
    *bytemuck::from_bytes::<OrderLedger>(&acc.data[8..8 + core::mem::size_of::<OrderLedger>()])
}

// ----------------------------------------------------------- token packing

/// Classic SPL mint (82 bytes) or the base of a Token-2022 mint.
fn pack_mint(authority: &Pubkey, freeze: Option<&Pubkey>, supply: u64) -> Vec<u8> {
    let mut d = vec![0u8; 82];
    d[0..4].copy_from_slice(&1u32.to_le_bytes());
    d[4..36].copy_from_slice(authority.as_ref());
    d[36..44].copy_from_slice(&supply.to_le_bytes());
    d[44] = DECIMALS;
    d[45] = 1; // initialized
    if let Some(f) = freeze {
        d[46..50].copy_from_slice(&1u32.to_le_bytes());
        d[50..82].copy_from_slice(f.as_ref());
    }
    d
}

/// Token-2022 mint with TLV extensions: base, padding to 165, account type, TLVs.
fn pack_mint_2022(authority: &Pubkey, exts: &[(u16, Vec<u8>)]) -> Vec<u8> {
    let mut d = pack_mint(authority, None, 0);
    if exts.is_empty() {
        return d;
    }
    d.resize(165, 0);
    d.push(1); // AccountType::Mint
    for (ty, value) in exts {
        d.extend_from_slice(&ty.to_le_bytes());
        d.extend_from_slice(&(value.len() as u16).to_le_bytes());
        d.extend_from_slice(value);
    }
    d
}

fn pack_token_account(mint: &Pubkey, owner: &Pubkey, amount: u64) -> Vec<u8> {
    let mut d = vec![0u8; 165];
    d[0..32].copy_from_slice(mint.as_ref());
    d[32..64].copy_from_slice(owner.as_ref());
    d[64..72].copy_from_slice(&amount.to_le_bytes());
    d[108] = 1; // AccountState::Initialized
    d
}

fn set_raw(svm: &mut LiteSVM, key: Pubkey, owner: Pubkey, data: Vec<u8>) {
    let lamports = rent(svm, data.len());
    svm.set_account(key, Account { lamports, data, owner, executable: false, rent_epoch: 0 })
        .unwrap();
}

fn token_balance(svm: &LiteSVM, key: &Pubkey) -> u64 {
    let acc = svm.get_account(key).unwrap();
    u64::from_le_bytes(acc.data[64..72].try_into().unwrap())
}

fn fund_token(svm: &mut LiteSVM, mint: &MintFixture, owner: &Pubkey, amount: u64) -> Pubkey {
    let key = ata(owner, &mint.mint, &mint.token_program);
    set_raw(svm, key, mint.token_program, pack_token_account(&mint.mint, owner, amount));
    key
}

// ------------------------------------------------------------ instructions

fn ix_initialize(admin: &Pubkey, intent_signer: Pubkey, fee_recipient: Pubkey) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::Initialize {
            admin: *admin,
            config: pda(&[b"config"]),
            program: program_id(),
            program_data: programdata_address(),
            system_program: SYSTEM_PROGRAM,
        }
        .to_account_metas(None),
        data: splash_pay::instruction::Initialize { intent_signer, fee_recipient }.data(),
    }
}

fn ix_admin_only(admin: &Pubkey, data: Vec<u8>) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::AdminOnly { admin: *admin, config: pda(&[b"config"]) }
            .to_account_metas(None),
        data,
    }
}

fn ix_register_mint(admin: &Pubkey, mint: &Pubkey, token_program: &Pubkey, cap: u64, ack: u16) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::RegisterMint {
            admin: *admin,
            config: pda(&[b"config"]),
            mint: *mint,
            mint_rule: pda(&[b"mint_rule", mint.as_ref()]),
            token_program: *token_program,
            system_program: SYSTEM_PROGRAM,
        }
        .to_account_metas(None),
        data: splash_pay::instruction::RegisterMint { max_payment: cap, acknowledged_risks: ack }.data(),
    }
}

fn ix_update_mint(admin: &Pubkey, mint: &Pubkey, enabled: Option<bool>, ack: Option<u16>) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::UpdateMint {
            admin: *admin,
            config: pda(&[b"config"]),
            mint: *mint,
            mint_rule: pda(&[b"mint_rule", mint.as_ref()]),
        }
        .to_account_metas(None),
        data: splash_pay::instruction::UpdateMint { max_payment: None, enabled, acknowledged_risks: ack }.data(),
    }
}

fn ix_register_shop(admin: &Pubkey, shop_id: [u8; 32], wallet: Pubkey, fee_bps: u16) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::RegisterShop {
            admin: *admin,
            config: pda(&[b"config"]),
            shop: pda(&[b"shop", &shop_id]),
            system_program: SYSTEM_PROGRAM,
        }
        .to_account_metas(None),
        data: splash_pay::instruction::RegisterShop {
            shop_id,
            settlement_wallet: wallet,
            fee_bps,
            is_demo: false,
        }
        .data(),
    }
}

fn ix_update_shop(admin: &Pubkey, shop: &Pubkey, status: Option<u8>, fee_bps: Option<u16>) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::UpdateShop { admin: *admin, config: pda(&[b"config"]), shop: *shop }
            .to_account_metas(None),
        data: splash_pay::instruction::UpdateShop { settlement_wallet: None, status, fee_bps, is_demo: None }
            .data(),
    }
}

fn ix_open_ledger(admin: &Pubkey, shop: &Pubkey, page: u16) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::OpenLedgerPage {
            admin: *admin,
            config: pda(&[b"config"]),
            shop: *shop,
            ledger: pda(&[b"ledger", shop.as_ref(), &page.to_le_bytes()]),
            system_program: SYSTEM_PROGRAM,
        }
        .to_account_metas(None),
        data: splash_pay::instruction::OpenLedgerPage {}.data(),
    }
}

struct PayAccounts {
    payer: Pubkey,
    shop: Pubkey,
    ledger: Pubkey,
    mint: Pubkey,
    token_program: Pubkey,
    payer_token: Pubkey,
    shop_token: Pubkey,
    fee_token: Option<Pubkey>,
}

fn ix_pay(a: &PayAccounts) -> Instruction {
    Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::Pay {
            payer: a.payer,
            config: pda(&[b"config"]),
            shop: a.shop,
            ledger: a.ledger,
            mint_rule: pda(&[b"mint_rule", a.mint.as_ref()]),
            mint: a.mint,
            payer_token: a.payer_token,
            shop_token: a.shop_token,
            fee_token: a.fee_token,
            token_program: a.token_program,
            associated_token_program: ATA_PROGRAM,
            instructions_sysvar: SYSVAR_INSTRUCTIONS,
        }
        .to_account_metas(None),
        data: splash_pay::instruction::Pay {}.data(),
    }
}

/// Ed25519 verify instruction with all offsets pointing at its own data.
fn ix_ed25519(key: &SigningKey, msg: &[u8]) -> Instruction {
    let sig = key.sign(msg).to_bytes();
    let pk = key.verifying_key().to_bytes();
    ed25519_raw(&pk, &sig, msg, [u16::MAX; 3], 1)
}

fn ed25519_raw(pk: &[u8; 32], sig: &[u8; 64], msg: &[u8], ix_idx: [u16; 3], count: u8) -> Instruction {
    let pk_off: u16 = 16;
    let sig_off: u16 = pk_off + 32;
    let msg_off: u16 = sig_off + 64;
    let mut d = vec![count, 0];
    d.extend_from_slice(&sig_off.to_le_bytes());
    d.extend_from_slice(&ix_idx[0].to_le_bytes());
    d.extend_from_slice(&pk_off.to_le_bytes());
    d.extend_from_slice(&ix_idx[1].to_le_bytes());
    d.extend_from_slice(&msg_off.to_le_bytes());
    d.extend_from_slice(&(msg.len() as u16).to_le_bytes());
    d.extend_from_slice(&ix_idx[2].to_le_bytes());
    d.extend_from_slice(pk);
    d.extend_from_slice(sig);
    d.extend_from_slice(msg);
    Instruction { program_id: ED25519_PROGRAM_ID, accounts: vec![], data: d }
}

// -------------------------------------------------------------- fixtures

fn setup() -> Env {
    let mut svm = LiteSVM::new();
    let admin = Keypair::new();
    let fee_recipient = Keypair::new();
    svm.airdrop(&admin.pubkey(), 100_000_000_000).unwrap();
    deploy_upgradeable(&mut svm, &admin.pubkey());
    set_clock(&mut svm, NOW);

    let intent_key = SigningKey::from_bytes(&[7u8; 32]);
    let intent_signer = Pubkey::new_from_array(intent_key.verifying_key().to_bytes());
    let res = send(
        &mut svm,
        &[ix_initialize(&admin.pubkey(), intent_signer, fee_recipient.pubkey())],
        &[&admin],
    );
    assert!(res.is_ok(), "initialize failed: {:?}", res.err().map(|f| f.meta.logs));
    Env { svm, admin, intent_key, fee_recipient, config: pda(&[b"config"]) }
}

fn classic_mint(env: &mut Env, ack: u16) -> MintFixture {
    let mint = Keypair::new().pubkey();
    let issuer = Keypair::new().pubkey();
    set_raw(&mut env.svm, mint, TOKEN_PROGRAM, pack_mint(&issuer, Some(&issuer), 1_000_000 * RM));
    let res = send(
        &mut env.svm,
        &[ix_register_mint(&env.admin.pubkey(), &mint, &TOKEN_PROGRAM, CAP, ack)],
        &[&env.admin],
    );
    assert!(res.is_ok(), "register_mint failed: {:?}", res.err().map(|f| f.meta.logs));
    MintFixture { mint, token_program: TOKEN_PROGRAM, rule: pda(&[b"mint_rule", mint.as_ref()]) }
}

fn shop(env: &mut Env, slug: &str, fee_bps: u16) -> ShopFixture {
    let owner = Keypair::new();
    let mut shop_id = [0u8; 32];
    shop_id[..slug.len()].copy_from_slice(slug.as_bytes());
    let shop = pda(&[b"shop", &shop_id]);
    let admin = env.admin.pubkey();
    let res = send(
        &mut env.svm,
        &[ix_register_shop(&admin, shop_id, owner.pubkey(), fee_bps), ix_open_ledger(&admin, &shop, 0)],
        &[&env.admin],
    );
    assert!(res.is_ok(), "register_shop failed: {:?}", res.err().map(|f| f.meta.logs));
    ShopFixture { shop, owner, ledger0: pda(&[b"ledger", shop.as_ref(), &0u16.to_le_bytes()]) }
}

struct Payment {
    payer: Keypair,
    accounts: PayAccounts,
    intent: PaymentIntent,
}

/// A customer with 50 MYRC paying `amount` for order `seq`.
fn payment(env: &mut Env, s: &ShopFixture, m: &MintFixture, seq: u32, amount: u64) -> Payment {
    let payer = Keypair::new();
    env.svm.airdrop(&payer.pubkey(), 1_000_000_000).unwrap();
    let payer_token = fund_token(&mut env.svm, m, &payer.pubkey(), 50 * RM);
    let shop_token = ata(&s.owner.pubkey(), &m.mint, &m.token_program);
    if env.svm.get_account(&shop_token).is_none() {
        fund_token(&mut env.svm, m, &s.owner.pubkey(), 0);
    }
    let page = (seq / ORDERS_PER_PAGE) as u16;
    let intent = PaymentIntent {
        shop: s.shop,
        order_seq: seq,
        mint: m.mint,
        amount,
        fee: 0,
        payer: payer.pubkey(),
        expires_at: NOW + 120,
    };
    Payment {
        accounts: PayAccounts {
            payer: payer.pubkey(),
            shop: s.shop,
            ledger: pda(&[b"ledger", s.shop.as_ref(), &page.to_le_bytes()]),
            mint: m.mint,
            token_program: m.token_program,
            payer_token,
            shop_token,
            fee_token: None,
        },
        payer,
        intent,
    }
}

fn pay(env: &mut Env, p: &Payment) -> Result<TransactionMetadata, FailedTransactionMetadata> {
    let ed = ix_ed25519(&env.intent_key, &p.intent.to_bytes());
    send(&mut env.svm, &[ed, ix_pay(&p.accounts)], &[&p.payer])
}

/// Standard world: one listed classic mint (freeze authority acknowledged)
/// and one live shop with ledger page 0.
fn world() -> (Env, ShopFixture, MintFixture) {
    let mut env = setup();
    let m = classic_mint(&mut env, risk::FREEZE_AUTHORITY);
    let s = shop(&mut env, "kopi-corner", 0);
    (env, s, m)
}

// =================================================================== tests

#[test]
fn initialize_sets_config() {
    let env = setup();
    let cfg: Config = read(&env.svm, &env.config);
    assert_eq!(cfg.admin, env.admin.pubkey());
    assert_eq!(cfg.fee_recipient, env.fee_recipient.pubkey());
    assert_eq!(cfg.intent_signer.to_bytes(), env.intent_key.verifying_key().to_bytes());
    assert!(!cfg.paused);
}

#[test]
fn initialize_rejects_non_upgrade_authority() {
    let mut svm = LiteSVM::new();
    let authority = Keypair::new();
    let squatter = Keypair::new();
    svm.airdrop(&squatter.pubkey(), 10_000_000_000).unwrap();
    deploy_upgradeable(&mut svm, &authority.pubkey());
    let res = send(
        &mut svm,
        &[ix_initialize(&squatter.pubkey(), Keypair::new().pubkey(), Keypair::new().pubkey())],
        &[&squatter],
    );
    assert_err(&res, SplashPayError::NotUpgradeAuthority);
}

#[test]
fn initialize_only_once() {
    let mut env = setup();
    let res = send(
        &mut env.svm,
        &[ix_initialize(&env.admin.pubkey(), Keypair::new().pubkey(), Keypair::new().pubkey())],
        &[&env.admin],
    );
    assert!(res.is_err());
}

#[test]
fn happy_path_moves_exact_amount_to_shop_ata() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 418, 18_500_000); // RM 18.50
    let res = pay(&mut env, &p).expect("pay succeeds");

    assert_eq!(token_balance(&env.svm, &p.accounts.payer_token), 50 * RM - 18_500_000);
    assert_eq!(token_balance(&env.svm, &p.accounts.shop_token), 18_500_000);

    let l = ledger(&env.svm, &s.ledger0);
    assert!(l.is_paid(418));
    assert!(!l.is_paid(417));
    assert_eq!(l.paid, 1);
    let shop: Shop = read(&env.svm, &s.shop);
    assert_eq!(shop.paid_count, 1);

    // OrderPaid event is emitted.
    assert!(res.logs.iter().any(|l| l.starts_with("Program data: ")), "{:?}", res.logs);
    println!("pay compute units: {}", res.compute_units_consumed);
    assert!(res.compute_units_consumed < 60_000);
}

#[test]
fn the_same_order_cannot_be_paid_twice() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 7, 5 * RM);
    pay(&mut env, &p).expect("first payment");
    let res = pay(&mut env, &p);
    assert_err(&res, SplashPayError::OrderAlreadyPaid);
    assert_eq!(token_balance(&env.svm, &p.accounts.shop_token), 5 * RM);
}

#[test]
fn orders_on_a_second_page_need_that_page() {
    let (mut env, s, m) = world();
    let seq = ORDERS_PER_PAGE + 3;
    let p = payment(&mut env, &s, &m, seq, RM);
    // Page 1 not opened: the ledger account does not exist.
    assert!(pay(&mut env, &p).is_err());

    let admin = env.admin.pubkey();
    send(&mut env.svm, &[ix_open_ledger(&admin, &s.shop, 1)], &[&env.admin]).expect("open page 1");
    pay(&mut env, &p).expect("pay on page 1");

    // Passing page 0 for an order on page 1 is refused.
    let mut wrong = payment(&mut env, &s, &m, seq + 1, RM);
    wrong.accounts.ledger = s.ledger0;
    assert_err(&pay(&mut env, &wrong), SplashPayError::LedgerPageMismatch);
}

#[test]
fn ledger_pages_open_in_order() {
    let (mut env, s, _m) = world();
    let admin = env.admin.pubkey();
    // Page 0 exists; trying to open page 5 derives the wrong PDA.
    let res = send(&mut env.svm, &[ix_open_ledger(&admin, &s.shop, 5)], &[&env.admin]);
    assert_anchor_err(&res, anchor_lang::error::ErrorCode::ConstraintSeeds);
}

#[test]
fn a_ledger_from_another_shop_is_refused() {
    let (mut env, s, m) = world();
    let other = shop(&mut env, "teh-tarik-place", 0);
    let mut p = payment(&mut env, &s, &m, 1, RM);
    p.accounts.ledger = other.ledger0;
    assert_err(&pay(&mut env, &p), SplashPayError::LedgerShopMismatch);
}

#[test]
fn money_cannot_be_redirected_to_a_non_shop_account() {
    let (mut env, s, m) = world();
    let mut p = payment(&mut env, &s, &m, 1, RM);
    let attacker = Keypair::new().pubkey();
    p.accounts.shop_token = fund_token(&mut env.svm, &m, &attacker, 0);
    assert_anchor_err(&pay(&mut env, &p), anchor_lang::error::ErrorCode::ConstraintTokenOwner);
    assert_eq!(token_balance(&env.svm, &p.accounts.payer_token), 50 * RM);
}

#[test]
fn intent_for_one_shop_cannot_pay_another() {
    let (mut env, s, m) = world();
    let other = shop(&mut env, "restoran-selera", 0);
    let mut p = payment(&mut env, &s, &m, 1, RM);
    // Intent says shop `s`; accounts point at `other`.
    p.accounts.shop = other.shop;
    p.accounts.ledger = other.ledger0;
    p.accounts.shop_token = fund_token(&mut env.svm, &m, &other.owner.pubkey(), 0);
    assert_err(&pay(&mut env, &p), SplashPayError::IntentShopMismatch);
}

#[test]
fn intent_must_be_signed_by_the_configured_signer() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, RM);
    let forger = SigningKey::from_bytes(&[9u8; 32]);
    let ed = ix_ed25519(&forger, &p.intent.to_bytes());
    let res = send(&mut env.svm, &[ed, ix_pay(&p.accounts)], &[&p.payer]);
    assert_err(&res, SplashPayError::IntentSignerMismatch);
}

#[test]
fn a_bad_signature_fails_the_whole_transaction() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, RM);
    let good = p.intent.to_bytes();
    let sig = env.intent_key.sign(&good).to_bytes();
    let pk = env.intent_key.verifying_key().to_bytes();
    // Raise the amount after signing.
    let mut tampered = p.intent;
    tampered.amount = 2 * RM;
    let ed = ed25519_raw(&pk, &sig, &tampered.to_bytes(), [u16::MAX; 3], 1);
    let res = send(&mut env.svm, &[ed, ix_pay(&p.accounts)], &[&p.payer]);
    assert!(res.is_err(), "tampered intent must not land");
    assert_eq!(token_balance(&env.svm, &p.accounts.shop_token), 0);
}

#[test]
fn pay_without_signature_instruction_is_refused() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, RM);
    let res = send(&mut env.svm, &[ix_pay(&p.accounts)], &[&p.payer]);
    assert_err(&res, SplashPayError::MissingIntentSignature);
}

#[test]
fn signature_offsets_must_point_at_their_own_instruction() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, RM);
    let msg = p.intent.to_bytes();
    let sig = env.intent_key.sign(&msg).to_bytes();
    let pk = env.intent_key.verifying_key().to_bytes();
    // Message index points at instruction 0 instead of u16::MAX.
    let ed = ed25519_raw(&pk, &sig, &msg, [u16::MAX, u16::MAX, 0], 1);
    let res = send(&mut env.svm, &[ed, ix_pay(&p.accounts)], &[&p.payer]);
    assert!(res.is_err());
    assert_eq!(token_balance(&env.svm, &p.accounts.shop_token), 0);
}

#[test]
fn expired_intent_is_refused() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, RM);
    set_clock(&mut env.svm, NOW + 121);
    assert_err(&pay(&mut env, &p), SplashPayError::IntentExpired);
}

#[test]
fn long_lived_intent_is_refused() {
    let (mut env, s, m) = world();
    let mut p = payment(&mut env, &s, &m, 1, RM);
    p.intent.expires_at = NOW + 16 * 60;
    assert_err(&pay(&mut env, &p), SplashPayError::IntentTtlTooLong);
}

#[test]
fn intent_bound_to_a_payer_cannot_be_used_by_another() {
    let (mut env, s, m) = world();
    let mut p = payment(&mut env, &s, &m, 1, RM);
    p.intent.payer = Keypair::new().pubkey();
    assert_err(&pay(&mut env, &p), SplashPayError::IntentPayerMismatch);
}

#[test]
fn open_intent_can_be_paid_by_anyone() {
    let (mut env, s, m) = world();
    let mut p = payment(&mut env, &s, &m, 1, RM);
    p.intent.payer = Pubkey::default();
    pay(&mut env, &p).expect("any payer");
}

#[test]
fn amount_over_cap_is_refused() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, CAP + 1);
    assert_err(&pay(&mut env, &p), SplashPayError::AmountOverCap);
}

#[test]
fn zero_amount_is_refused() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, 0);
    assert_err(&pay(&mut env, &p), SplashPayError::ZeroAmount);
}

#[test]
fn intent_mint_must_match_paid_mint() {
    let (mut env, s, m) = world();
    let other = classic_mint(&mut env, risk::FREEZE_AUTHORITY);
    let mut p = payment(&mut env, &s, &other, 1, RM);
    p.intent.mint = m.mint;
    assert_err(&pay(&mut env, &p), SplashPayError::IntentMintMismatch);
}

#[test]
fn unlisted_mint_cannot_be_paid() {
    let (mut env, s, _m) = world();
    let fake = Keypair::new().pubkey();
    let issuer = Keypair::new().pubkey();
    set_raw(&mut env.svm, fake, TOKEN_PROGRAM, pack_mint(&issuer, None, 0));
    let fixture = MintFixture { mint: fake, token_program: TOKEN_PROGRAM, rule: pda(&[b"mint_rule", fake.as_ref()]) };
    let p = payment(&mut env, &s, &fixture, 1, RM);
    // The mint rule PDA does not exist.
    assert_anchor_err(&pay(&mut env, &p), anchor_lang::error::ErrorCode::AccountNotInitialized);
    let _ = fixture.rule;
}

#[test]
fn fee_is_capped_by_shop_rate_and_paid_to_fee_account() {
    let mut env = setup();
    let m = classic_mint(&mut env, risk::FREEZE_AUTHORITY);
    let s = shop(&mut env, "kopi-corner", 30); // 0.30%
    let fee_owner = env.fee_recipient.pubkey();
    let fee_token = fund_token(&mut env.svm, &m, &fee_owner, 0);

    // 0.30% of RM 10 = 30,000 base units.
    let mut p = payment(&mut env, &s, &m, 1, 10 * RM);
    p.intent.fee = 30_001;
    p.accounts.fee_token = Some(fee_token);
    assert_err(&pay(&mut env, &p), SplashPayError::FeeTooHigh);

    p.intent.fee = 30_000;
    pay(&mut env, &p).expect("fee within rate");
    assert_eq!(token_balance(&env.svm, &p.accounts.shop_token), 10 * RM);
    assert_eq!(token_balance(&env.svm, &fee_token), 30_000);
    assert_eq!(token_balance(&env.svm, &p.accounts.payer_token), 50 * RM - 10 * RM - 30_000);
}

#[test]
fn non_zero_fee_needs_the_fee_account() {
    let mut env = setup();
    let m = classic_mint(&mut env, risk::FREEZE_AUTHORITY);
    let s = shop(&mut env, "kopi-corner", 30);
    let mut p = payment(&mut env, &s, &m, 1, 10 * RM);
    p.intent.fee = 1;
    assert_err(&pay(&mut env, &p), SplashPayError::FeeAccountMissing);
}

#[test]
fn fee_cannot_go_to_someone_else() {
    let mut env = setup();
    let m = classic_mint(&mut env, risk::FREEZE_AUTHORITY);
    let s = shop(&mut env, "kopi-corner", 30);
    let mut p = payment(&mut env, &s, &m, 1, 10 * RM);
    p.intent.fee = 1;
    let thief = Keypair::new().pubkey();
    p.accounts.fee_token = Some(fund_token(&mut env.svm, &m, &thief, 0));
    assert_anchor_err(&pay(&mut env, &p), anchor_lang::error::ErrorCode::ConstraintTokenOwner);
}

#[test]
fn shop_fee_rate_is_capped_at_one_percent() {
    let mut env = setup();
    let admin = env.admin.pubkey();
    let res = send(
        &mut env.svm,
        &[ix_register_shop(&admin, [3u8; 32], Keypair::new().pubkey(), 101)],
        &[&env.admin],
    );
    assert_err(&res, SplashPayError::FeeBpsTooHigh);
}

#[test]
fn pause_suspend_and_disable_all_block_payment() {
    let (mut env, s, m) = world();
    let admin = env.admin.pubkey();

    // Global pause.
    let data = splash_pay::instruction::SetConfig { intent_signer: None, fee_recipient: None, paused: Some(true) }.data();
    send(&mut env.svm, &[ix_admin_only(&admin, data)], &[&env.admin]).unwrap();
    let p = payment(&mut env, &s, &m, 1, RM);
    assert_err(&pay(&mut env, &p), SplashPayError::Paused);
    let data = splash_pay::instruction::SetConfig { intent_signer: None, fee_recipient: None, paused: Some(false) }.data();
    send(&mut env.svm, &[ix_admin_only(&admin, data)], &[&env.admin]).unwrap();

    // Shop suspended.
    send(&mut env.svm, &[ix_update_shop(&admin, &s.shop, Some(2), None)], &[&env.admin]).unwrap();
    assert_err(&pay(&mut env, &p), SplashPayError::ShopNotLive);
    send(&mut env.svm, &[ix_update_shop(&admin, &s.shop, Some(1), None)], &[&env.admin]).unwrap();

    // Mint disabled.
    send(&mut env.svm, &[ix_update_mint(&admin, &m.mint, Some(false), None)], &[&env.admin]).unwrap();
    assert_err(&pay(&mut env, &p), SplashPayError::MintDisabled);
    send(&mut env.svm, &[ix_update_mint(&admin, &m.mint, Some(true), None)], &[&env.admin]).unwrap();

    pay(&mut env, &p).expect("works again");
}

#[test]
fn shop_status_code_zero_is_invalid() {
    let (mut env, s, _m) = world();
    let admin = env.admin.pubkey();
    let res = send(&mut env.svm, &[ix_update_shop(&admin, &s.shop, Some(0), None)], &[&env.admin]);
    assert_err(&res, SplashPayError::InvalidShopStatus);
}

#[test]
fn admin_actions_need_the_admin() {
    let (mut env, _s, m) = world();
    let rando = Keypair::new();
    env.svm.airdrop(&rando.pubkey(), 1_000_000_000).unwrap();
    let data = splash_pay::instruction::SetConfig { intent_signer: None, fee_recipient: None, paused: Some(true) }.data();
    let res = send(&mut env.svm, &[ix_admin_only(&rando.pubkey(), data)], &[&rando]);
    assert_err(&res, SplashPayError::Unauthorized);

    let res = send(&mut env.svm, &[ix_register_shop(&rando.pubkey(), [5u8; 32], rando.pubkey(), 0)], &[&rando]);
    assert_err(&res, SplashPayError::Unauthorized);

    let res = send(&mut env.svm, &[ix_update_mint(&rando.pubkey(), &m.mint, Some(false), None)], &[&rando]);
    assert_err(&res, SplashPayError::Unauthorized);
}

#[test]
fn admin_handover_is_two_step() {
    let mut env = setup();
    let admin = env.admin.pubkey();
    let next = Keypair::new();
    env.svm.airdrop(&next.pubkey(), 1_000_000_000).unwrap();

    let accept = Instruction {
        program_id: program_id(),
        accounts: splash_pay::accounts::AcceptAdmin { new_admin: next.pubkey(), config: env.config }
            .to_account_metas(None),
        data: splash_pay::instruction::AcceptAdmin {}.data(),
    };
    // Cannot accept before a proposal.
    assert_err(&send(&mut env.svm, &[accept.clone()], &[&next]), SplashPayError::NoPendingAdmin);

    let data = splash_pay::instruction::ProposeAdmin { proposed: next.pubkey() }.data();
    send(&mut env.svm, &[ix_admin_only(&admin, data)], &[&env.admin]).unwrap();
    // Still the old admin until accepted.
    assert_eq!(read::<Config>(&env.svm, &env.config).admin, admin);

    send(&mut env.svm, &[accept], &[&next]).expect("accept");
    let cfg: Config = read(&env.svm, &env.config);
    assert_eq!(cfg.admin, next.pubkey());
    assert_eq!(cfg.pending_admin, Pubkey::default());
}

#[test]
fn rotating_the_intent_signer_invalidates_old_intents() {
    let (mut env, s, m) = world();
    let p = payment(&mut env, &s, &m, 1, RM);
    let new_key = SigningKey::from_bytes(&[11u8; 32]);
    let admin = env.admin.pubkey();
    let data = splash_pay::instruction::SetConfig {
        intent_signer: Some(Pubkey::new_from_array(new_key.verifying_key().to_bytes())),
        fee_recipient: None,
        paused: None,
    }
    .data();
    send(&mut env.svm, &[ix_admin_only(&admin, data)], &[&env.admin]).unwrap();
    assert_err(&pay(&mut env, &p), SplashPayError::IntentSignerMismatch);
    env.intent_key = new_key;
    pay(&mut env, &p).expect("new signer works");
}

#[test]
fn freeze_authority_must_be_acknowledged() {
    let mut env = setup();
    let mint = Keypair::new().pubkey();
    let issuer = Keypair::new().pubkey();
    set_raw(&mut env.svm, mint, TOKEN_PROGRAM, pack_mint(&issuer, Some(&issuer), 0));
    let admin = env.admin.pubkey();
    let res = send(&mut env.svm, &[ix_register_mint(&admin, &mint, &TOKEN_PROGRAM, CAP, 0)], &[&env.admin]);
    assert_err(&res, SplashPayError::UnacknowledgedMintRisk);
    let res = send(
        &mut env.svm,
        &[ix_register_mint(&admin, &mint, &TOKEN_PROGRAM, CAP, risk::FREEZE_AUTHORITY)],
        &[&env.admin],
    );
    assert!(res.is_ok());
}

#[test]
fn unknown_risk_bits_are_refused() {
    let mut env = setup();
    let mint = Keypair::new().pubkey();
    set_raw(&mut env.svm, mint, TOKEN_PROGRAM, pack_mint(&Keypair::new().pubkey(), None, 0));
    let admin = env.admin.pubkey();
    let res = send(&mut env.svm, &[ix_register_mint(&admin, &mint, &TOKEN_PROGRAM, CAP, 1 << 15)], &[&env.admin]);
    assert_err(&res, SplashPayError::InvalidRiskFlags);
}

fn register_2022(env: &mut Env, exts: &[(u16, Vec<u8>)], ack: u16) -> (Pubkey, Result<TransactionMetadata, FailedTransactionMetadata>) {
    let mint = Keypair::new().pubkey();
    set_raw(&mut env.svm, mint, TOKEN_2022, pack_mint_2022(&Keypair::new().pubkey(), exts));
    let admin = env.admin.pubkey();
    let res = send(&mut env.svm, &[ix_register_mint(&admin, &mint, &TOKEN_2022, CAP, ack)], &[&env.admin]);
    (mint, res)
}

fn transfer_fee_ext(bps: u16) -> (u16, Vec<u8>) {
    let mut v = vec![0u8; 108];
    // older fee at 72..90 (epoch, max fee, bps); newer fee at 90..108.
    v[88..90].copy_from_slice(&bps.to_le_bytes());
    v[106..108].copy_from_slice(&bps.to_le_bytes());
    (1, v)
}

#[test]
fn token_2022_transfer_fee_is_refused() {
    let mut env = setup();
    let (_, res) = register_2022(&mut env, &[transfer_fee_ext(50)], risk::ALL);
    assert_err(&res, SplashPayError::TransferFeeNotSupported);
    // A zero-rate fee config is harmless.
    let (_, res) = register_2022(&mut env, &[transfer_fee_ext(0)], 0);
    assert!(res.is_ok(), "{:?}", res.err().map(|f| f.meta.logs));
}

#[test]
fn token_2022_transfer_hook_is_refused() {
    let mut env = setup();
    let mut v = vec![0u8; 64];
    v[32..64].copy_from_slice(Keypair::new().pubkey().as_ref());
    let (_, res) = register_2022(&mut env, &[(14, v)], risk::ALL);
    assert_err(&res, SplashPayError::TransferHookNotSupported);
}

#[test]
fn token_2022_non_transferable_is_refused() {
    let mut env = setup();
    let (_, res) = register_2022(&mut env, &[(9, vec![])], risk::ALL);
    assert_err(&res, SplashPayError::NonTransferableMint);
}

#[test]
fn token_2022_permanent_delegate_needs_acknowledgement() {
    let mut env = setup();
    let delegate = Keypair::new().pubkey().to_bytes().to_vec();
    let (_, res) = register_2022(&mut env, &[(12, delegate.clone())], 0);
    assert_err(&res, SplashPayError::UnacknowledgedMintRisk);
    let (_, res) = register_2022(&mut env, &[(12, delegate)], risk::PERMANENT_DELEGATE);
    assert!(res.is_ok());
}

#[test]
fn token_2022_account_extension_on_a_mint_is_refused() {
    let mut env = setup();
    // ImmutableOwner (7) is an account extension; it never belongs on a mint.
    let (_, res) = register_2022(&mut env, &[(7, vec![])], risk::ALL);
    assert_err(&res, SplashPayError::UnknownMintExtension);
}

#[test]
fn token_2022_mint_pays_end_to_end() {
    let mut env = setup();
    let issuer = Keypair::new().pubkey();
    let mint = Keypair::new().pubkey();
    set_raw(&mut env.svm, mint, TOKEN_2022, pack_mint_2022(&issuer, &[]));
    let admin = env.admin.pubkey();
    send(&mut env.svm, &[ix_register_mint(&admin, &mint, &TOKEN_2022, CAP, 0)], &[&env.admin]).expect("list");
    let m = MintFixture { mint, token_program: TOKEN_2022, rule: pda(&[b"mint_rule", mint.as_ref()]) };
    let s = shop(&mut env, "kopi-corner", 0);
    let p = payment(&mut env, &s, &m, 1, 3 * RM);
    let res = pay(&mut env, &p);
    assert!(res.is_ok(), "{:?}", res.err().map(|f| f.meta.logs));
    assert_eq!(token_balance(&env.svm, &p.accounts.shop_token), 3 * RM);
}

#[test]
fn risk_added_after_listing_blocks_payment() {
    let (mut env, s, m) = world();
    // The issuer adds nothing new, but the admin narrows acknowledged risks:
    // pay re-checks the live mint against the rule on every payment.
    let admin = env.admin.pubkey();
    let res = send(&mut env.svm, &[ix_update_mint(&admin, &m.mint, None, Some(0))], &[&env.admin]);
    assert_err(&res, SplashPayError::UnacknowledgedMintRisk);

    // Simulate the mint gaining a freeze authority after listing a mint without one.
    let clean = Keypair::new().pubkey();
    let issuer = Keypair::new().pubkey();
    set_raw(&mut env.svm, clean, TOKEN_PROGRAM, pack_mint(&issuer, None, 0));
    send(&mut env.svm, &[ix_register_mint(&admin, &clean, &TOKEN_PROGRAM, CAP, 0)], &[&env.admin]).unwrap();
    let cm = MintFixture { mint: clean, token_program: TOKEN_PROGRAM, rule: pda(&[b"mint_rule", clean.as_ref()]) };
    let p = payment(&mut env, &s, &cm, 1, RM);
    set_raw(&mut env.svm, clean, TOKEN_PROGRAM, pack_mint(&issuer, Some(&issuer), 0));
    assert_err(&pay(&mut env, &p), SplashPayError::UnacknowledgedMintRisk);
}

#[test]
fn self_payment_is_refused() {
    let (mut env, s, m) = world();
    // The shop owner tries to "pay" an order from its own takings account.
    let owner = s.owner.insecure_clone();
    env.svm.airdrop(&owner.pubkey(), 1_000_000_000).unwrap();
    let shop_token = fund_token(&mut env.svm, &m, &owner.pubkey(), 10 * RM);
    let intent = PaymentIntent {
        shop: s.shop,
        order_seq: 1,
        mint: m.mint,
        amount: RM,
        fee: 0,
        payer: owner.pubkey(),
        expires_at: NOW + 60,
    };
    let accounts = PayAccounts {
        payer: owner.pubkey(),
        shop: s.shop,
        ledger: s.ledger0,
        mint: m.mint,
        token_program: m.token_program,
        payer_token: shop_token,
        shop_token,
        fee_token: None,
    };
    let ed = ix_ed25519(&env.intent_key, &intent.to_bytes());
    let res = send(&mut env.svm, &[ed, ix_pay(&accounts)], &[&owner]);
    // Anchor's duplicate-mutable-account guard fires first; the program's own
    // SelfPayment check stays as defence in depth.
    assert_anchor_err(&res, anchor_lang::error::ErrorCode::ConstraintDuplicateMutableAccount);
    assert_eq!(token_balance(&env.svm, &shop_token), 10 * RM);
}

#[test]
fn intent_layout_is_stable() {
    // The TypeScript client signs this exact layout; changing it is a breaking change.
    assert_eq!(INTENT_LEN, 132);
    let intent = PaymentIntent {
        shop: Pubkey::new_from_array([1; 32]),
        order_seq: 0x0102_0304,
        mint: Pubkey::new_from_array([2; 32]),
        amount: 0x1122_3344_5566_7788,
        fee: 9,
        payer: Pubkey::new_from_array([3; 32]),
        expires_at: -1,
    };
    let b = intent.to_bytes();
    assert_eq!(&b[0..8], b"SPLPAY01");
    assert_eq!(&b[40..44], &[4, 3, 2, 1]);
    assert_eq!(&b[76..84], &0x1122_3344_5566_7788u64.to_le_bytes());
    assert_eq!(&b[124..132], &[0xff; 8]);
}
