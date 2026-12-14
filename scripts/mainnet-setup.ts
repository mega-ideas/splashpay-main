// Mainnet setup helper for the splash_pay program. It reads the chain and
// prints what's done and what's missing. For each missing step it can print
// an UNSIGNED transaction for the deployer to review and sign with their own
// wallet. This script reads no keypair, signs nothing and sends nothing.
//
//   pnpm mainnet:setup check --shop kopi-corner
//   pnpm mainnet:setup tx initialize   --admin <UPGRADE_AUTHORITY> --fee-recipient <ADDRESS>
//   pnpm mainnet:setup tx register-mint --admin <ADMIN> --symbol MYRC
//   pnpm mainnet:setup tx register-shop --admin <ADMIN> --shop kopi-corner --wallet <SHOP_WALLET>
//   pnpm mainnet:setup tx open-ledger   --admin <ADMIN> --shop kopi-corner
//   pnpm mainnet:setup tx shop-account  --payer <ANY_FUNDED_ADDRESS> --wallet <SHOP_WALLET>
//
// Env (from .env.local or the shell): NEXT_PUBLIC_SOLANA_CLUSTER,
// NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID, HELIUS_RPC_URL (or FALLBACK_RPC_URL).
// `check` also derives the intent signer's PUBLIC key from
// SPLASH_INTENT_SIGNER_SECRET to compare with the on-chain config; the secret
// itself is never printed.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { ed25519 } from "@noble/curves/ed25519.js";
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getAddressDecoder,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  getU16Encoder,
  getU64Encoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type KeyPairSigner,
  type Address,
  type Instruction,
} from "@solana/kit";
import {
  ASSOCIATED_TOKEN_PROGRAM,
  associatedTokenAddress,
  configPda,
  ledgerPda,
  mintRulePda,
  shopIdFromSlug,
  shopPda,
} from "../src/lib/solana/splash-pay";
import {
  SYSTEM_PROGRAM,
  decodeConfigAccount,
  decodeShopAccount,
  openLedgerPageInstruction,
  registerShopInstruction,
} from "../src/lib/solana/shop-admin";
import { settlementToken, tokenBySymbol, type TokenSymbol } from "../src/lib/solana/tokens";

for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
  } catch {
    /* no such file */
  }
}

const UPGRADEABLE_LOADER = address("BPFLoaderUpgradeab1e11111111111111111111111");
/** RM 200, the per-order cap in src/server/orders.ts, in 6-decimal MYRC base units. */
const MIN_MAX_PAYMENT_MYRC = 200_000_000n;
/** Risk flag the program needs acknowledged for mints with a freeze authority (constants.rs). */
const RISK_FREEZE_AUTHORITY = 1;

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function need(name: string): string {
  return arg(name) ?? fail(`Missing --${name}.`);
}

const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta" ? "mainnet-beta" : "devnet";
const rpcUrl = process.env.HELIUS_RPC_URL || process.env.FALLBACK_RPC_URL || fail("Set HELIUS_RPC_URL (or FALLBACK_RPC_URL).");
const rpc = createSolanaRpc(rpcUrl);
const programIdRaw = process.env.NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID || fail("Set NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID (after `anchor keys sync` and deploy).");
const programId = address(programIdRaw);
const enc = getAddressEncoder();

function anchorDiscriminator(name: string): Uint8Array {
  return Uint8Array.from(createHash("sha256").update(`global:${name}`).digest().subarray(0, 8));
}

async function programDataAddress(): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({ programAddress: UPGRADEABLE_LOADER, seeds: [enc.encode(programId)] });
  return pda;
}

async function readAccount(a: Address): Promise<Uint8Array | null> {
  const r = await rpc.getAccountInfo(a, { encoding: "base64", commitment: "confirmed" }).send();
  return r.value ? new Uint8Array(Buffer.from(r.value.data[0], "base64")) : null;
}

function intentSignerFromEnv(): Address | null {
  const raw = process.env.SPLASH_INTENT_SIGNER_SECRET;
  if (!raw) return null;
  const seed = Buffer.from(raw, "base64");
  if (seed.length !== 32) fail("SPLASH_INTENT_SIGNER_SECRET must be 32 bytes, base64.");
  return getAddressDecoder().decode(ed25519.getPublicKey(new Uint8Array(seed)));
}

function token(symbol: string) {
  const t = tokenBySymbol(cluster, symbol as TokenSymbol);
  if (!t) fail(`${symbol} isn't a known token on ${cluster}.`);
  return t;
}

// ---- instruction builders (accounts in IDL order) ---------------------------

async function initializeIx(admin: Address, intentSigner: Address, feeRecipient: Address): Promise<Instruction> {
  const data = new Uint8Array(8 + 32 + 32);
  data.set(anchorDiscriminator("initialize"), 0);
  data.set(enc.encode(intentSigner), 8);
  data.set(enc.encode(feeRecipient), 40);
  return {
    programAddress: programId,
    accounts: [
      { address: admin, role: AccountRole.WRITABLE_SIGNER },
      { address: await configPda(programId), role: AccountRole.WRITABLE },
      { address: programId, role: AccountRole.READONLY },
      { address: await programDataAddress(), role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
    ],
    data,
  };
}

async function registerMintIx(admin: Address, mint: Address, tokenProgram: Address, maxPayment: bigint, risks: number): Promise<Instruction> {
  const data = new Uint8Array(8 + 8 + 2);
  data.set(anchorDiscriminator("register_mint"), 0);
  data.set(getU64Encoder().encode(maxPayment) as Uint8Array, 8);
  data.set(getU16Encoder().encode(risks) as Uint8Array, 16);
  return {
    programAddress: programId,
    accounts: [
      { address: admin, role: AccountRole.WRITABLE_SIGNER },
      { address: await configPda(programId), role: AccountRole.READONLY },
      { address: mint, role: AccountRole.READONLY },
      { address: await mintRulePda(programId, mint), role: AccountRole.WRITABLE },
      { address: tokenProgram, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
    ],
    data,
  };
}

/** Associated Token Program `CreateIdempotent` (instruction 1): safe to repeat. */
async function createAtaIx(payer: Address, owner: Address, mint: Address, tokenProgram: Address): Promise<Instruction> {
  return {
    programAddress: ASSOCIATED_TOKEN_PROGRAM,
    accounts: [
      { address: payer, role: AccountRole.WRITABLE_SIGNER },
      { address: await associatedTokenAddress(owner, mint, tokenProgram), role: AccountRole.WRITABLE },
      { address: owner, role: AccountRole.READONLY },
      { address: mint, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM, role: AccountRole.READONLY },
      { address: tokenProgram, role: AccountRole.READONLY },
    ],
    data: Uint8Array.from([1]),
  };
}

async function printUnsigned(label: string, feePayer: Address, instructions: Instruction[]) {
  const { value: latest } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latest, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const wire = getBase64EncodedWireTransaction(compileTransaction(msg));
  const sim = await rpc.simulateTransaction(wire, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true }).send();
  console.log(`\n${label} (${cluster})`);
  console.log(`Fee payer and signer: ${feePayer}`);
  console.log(`Test run: ${sim.value.err === null ? "passed" : `FAILED ${JSON.stringify(sim.value.err, (_, v) => (typeof v === "bigint" ? Number(v) : v))}`}`);
  if (sim.value.err !== null) for (const l of (sim.value.logs ?? []).slice(-8)) console.log(`  ${l}`);
  console.log(`Expires: about 60-90 s after this blockhash. Re-run for a fresh one.`);
  console.log(`Unsigned transaction (base64), sign with your own wallet and send:\n${wire}`);
}

// ---- check --------------------------------------------------------------------

async function check() {
  const lines: Array<[boolean | null, string]> = [];
  const ok = (good: boolean | null, text: string) => lines.push([good, text]);

  ok(cluster === "mainnet-beta", `Cluster: ${cluster}`);
  const prog = await rpc.getAccountInfo(programId, { encoding: "base64" }).send();
  ok(Boolean(prog.value?.executable), `Program ${programId} deployed`);

  const cfg = await readAccount(await configPda(programId));
  const config = cfg ? decodeConfigAccount(cfg) : null;
  ok(Boolean(config), "initialize: Config account exists");
  if (config) {
    console.log(`  program admin: ${config.admin}${config.paused ? " (PAUSED)" : ""}`);
    const envSigner = intentSignerFromEnv();
    if (envSigner) ok(envSigner === config.intentSigner, "Intent signer on-chain matches SPLASH_INTENT_SIGNER_SECRET");
    else ok(null, "SPLASH_INTENT_SIGNER_SECRET not set here, so the intent signer can't be compared");
    ok(!config.paused, "Program not paused");
  }

  const settle = settlementToken(cluster);
  const rule = await readAccount(await mintRulePda(programId, address(settle.mint)));
  ok(Boolean(rule), `register_mint: ${settle.symbol} allowlisted`);
  if (rule) {
    const view = new DataView(rule.buffer, rule.byteOffset, rule.byteLength);
    const maxPayment = view.getBigUint64(73, true);
    const enabled = rule[81] === 1;
    ok(enabled, `${settle.symbol} rule enabled`);
    ok(maxPayment >= MIN_MAX_PAYMENT_MYRC, `${settle.symbol} max_payment (${maxPayment}) covers the RM 200 order cap`);
  }

  const slug = arg("shop");
  if (slug) {
    const pda = await shopPda(programId, shopIdFromSlug(slug));
    const shop = await readAccount(pda);
    const onchain = shop ? decodeShopAccount(shop) : null;
    ok(Boolean(onchain), `register_shop: ${slug}`);
    if (onchain) {
      console.log(`  settlement wallet: ${onchain.settlementWallet}, status ${onchain.status}, demo ${onchain.isDemo}`);
      ok(onchain.ledgerPages >= 1, "open_ledger_page: page 0 open");
      const ledger = await readAccount(await ledgerPda(programId, pda, 0));
      ok(Boolean(ledger), "Ledger page 0 account exists");
      const ata = await associatedTokenAddress(address(onchain.settlementWallet), address(settle.mint), address(settle.tokenProgram));
      ok(Boolean(await readAccount(ata)), `Shop wallet has a ${settle.symbol} token account (${ata})`);
    }
  } else {
    ok(null, "No --shop given, so the shop checks were skipped");
  }

  console.log("");
  for (const [good, text] of lines) console.log(`${good === null ? "  ?" : good ? " OK" : "  X"}  ${text}`);
  if (lines.some(([g]) => g === false)) process.exitCode = 2;
}

// ---- tx -------------------------------------------------------------------------

async function tx(step: string) {
  switch (step) {
    case "initialize": {
      const admin = address(need("admin"));
      const signer = intentSignerFromEnv() ?? fail("Set SPLASH_INTENT_SIGNER_SECRET so the matching public key goes on-chain.");
      const feeRecipient = address(need("fee-recipient"));
      return printUnsigned("initialize(intent_signer, fee_recipient). The signer must be the program's upgrade authority.", admin, [
        await initializeIx(admin, signer, feeRecipient),
      ]);
    }
    case "register-mint": {
      const admin = address(need("admin"));
      const t = token(need("symbol"));
      // RM 200 in this token's base units (MYRC at par); USDC gets the same number of base units as a ceiling.
      const max = BigInt(arg("max-payment") ?? MIN_MAX_PAYMENT_MYRC.toString());
      return printUnsigned(`register_mint(${t.symbol}, max_payment ${max}, acknowledged FREEZE_AUTHORITY)`, admin, [
        await registerMintIx(admin, address(t.mint), address(t.tokenProgram), max, RISK_FREEZE_AUTHORITY),
      ]);
    }
    case "register-shop": {
      const admin = address(need("admin"));
      const slug = need("shop");
      const isDemo = arg("demo") === "true";
      return printUnsigned(`register_shop(${slug}) + open_ledger_page(0)`, admin, [
        await registerShopInstruction({ programId, admin, shopId: shopIdFromSlug(slug), settlementWallet: address(need("wallet")), feeBps: 0, isDemo }),
        await openLedgerPageInstruction({ programId, admin, shop: await shopPda(programId, shopIdFromSlug(slug)), page: 0 }),
      ]);
    }
    case "open-ledger": {
      const admin = address(need("admin"));
      const slug = need("shop");
      const page = Number(arg("page") ?? "0");
      return printUnsigned(`open_ledger_page(${page}) for ${slug}`, admin, [
        await openLedgerPageInstruction({ programId, admin, shop: await shopPda(programId, shopIdFromSlug(slug)), page }),
      ]);
    }
    case "shop-account": {
      const payer = address(need("payer"));
      const s = settlementToken(cluster);
      return printUnsigned(`Create the shop wallet's ${s.symbol} token account (about 0.002 SOL rent, from the payer)`, payer, [
        await createAtaIx(payer, address(need("wallet")), address(s.mint), address(s.tokenProgram)),
      ]);
    }
    default:
      fail("Steps: initialize, register-mint, register-shop, open-ledger, shop-account.");
  }
}

// ---- devnet-apply ---------------------------------------------------------------

/**
 * Read a Solana CLI keypair file (the 64-byte JSON array `solana-keygen`
 * writes) and turn it into a signer. Only devnet-apply calls this, and only
 * on a key the operator made for the demo. The bytes never leave this
 * process and are never printed.
 */
async function loadKeypair(path: string): Promise<KeyPairSigner> {
  const raw = await readFile(path, "utf8").catch(() => fail(`No keypair at ${path}.`));
  let bytes: Uint8Array;
  try {
    const parsed = JSON.parse(raw) as number[];
    if (!Array.isArray(parsed) || parsed.length !== 64) throw new Error("not 64 bytes");
    bytes = Uint8Array.from(parsed);
  } catch {
    return fail(`${path} isn't a Solana CLI keypair (a JSON array of 64 numbers).`);
  }
  return createKeyPairSignerFromBytes(bytes);
}

/** Sign one transaction with that key and wait for it to confirm. */
async function signAndSend(signer: KeyPairSigner, instructions: Instruction[]): Promise<string> {
  const { value: latest } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    // The signer, not just its address: signTransactionMessageWithSigners only
    // signs with signers attached to the message, so passing the bare address
    // built a transaction nothing could sign.
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latest, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signed = await signTransactionMessageWithSigners(msg);
  const wire = getBase64EncodedWireTransaction(signed);

  // Simulate first: a clear error here beats a failed signature on-chain.
  const sim = await rpc.simulateTransaction(wire, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true }).send();
  if (sim.value.err !== null) {
    for (const l of (sim.value.logs ?? []).slice(-10)) console.log(`      ${l}`);
    fail(`Test run failed: ${JSON.stringify(sim.value.err, (_, v) => (typeof v === "bigint" ? Number(v) : v))}`);
  }

  const sig = await rpc.sendTransaction(wire, { encoding: "base64", preflightCommitment: "confirmed" }).send();
  for (let i = 0; i < 40; i++) {
    const st = await rpc.getSignatureStatuses([sig]).send();
    const got = st.value[0];
    if (got?.err) fail(`Transaction ${sig} failed: ${JSON.stringify(got.err, (_, v) => (typeof v === "bigint" ? Number(v) : v))}`);
    if (got?.confirmationStatus === "confirmed" || got?.confirmationStatus === "finalized") return sig;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return fail(`Transaction ${sig} didn't confirm in 40 s.`);
}

/**
 * Run the whole setup in one go, signing with a local keypair file.
 *
 * DEVNET ONLY, and the guard is the point of the command, not decoration.
 * Everything above prints an unsigned transaction precisely so that a human
 * reads it and signs it in their own wallet; that is how real money should
 * always be moved, and the mainnet runbook keeps it that way. This exists
 * because a devnet demo needs the same six transactions with throwaway keys
 * and free SOL, and doing that by hand six times before a deadline is how
 * mistakes get made.
 *
 * If you are reading this because you want to point it at mainnet: don't.
 * Use `tx` and sign each one yourself.
 */
async function devnetApply() {
  if (cluster !== "devnet") {
    fail(`devnet-apply refuses to run on ${cluster}. Real money goes through \`tx\`, signed by hand. See docs/MAINNET_RUNBOOK.md.`);
  }

  const keypairPath = need("keypair");
  const signer = await loadKeypair(keypairPath);
  const admin = signer.address;
  const slug = arg("shop") ?? "kopi-corner";
  const wallet = arg("wallet") ?? process.env.DEMO_SHOP_WALLET ?? fail("Set DEMO_SHOP_WALLET or pass --wallet.");
  const intentSigner = intentSignerFromEnv() ?? fail("Set SPLASH_INTENT_SIGNER_SECRET first.");
  const settle = settlementToken(cluster);
  const shop = await shopPda(programId, shopIdFromSlug(slug));

  console.log(`\nApplying setup on devnet as ${admin}`);
  console.log(`  program ${programId}`);
  console.log(`  shop    ${slug} -> ${wallet}\n`);

  // Each step says how to tell it is already done, so re-running is safe:
  // the demo gets re-run, interrupted and re-run again, and a step that
  // blows up on "already exists" would make that painful.
  const steps: Array<{ name: string; done: () => Promise<boolean>; ixs: () => Promise<Instruction[]> }> = [
    {
      name: "initialize",
      done: async () => Boolean(await readAccount(await configPda(programId))),
      ixs: async () => [await initializeIx(admin, intentSigner, address(arg("fee-recipient") ?? admin))],
    },
    {
      name: `register_mint(${settle.symbol})`,
      done: async () => Boolean(await readAccount(await mintRulePda(programId, address(settle.mint)))),
      ixs: async () => [
        await registerMintIx(admin, address(settle.mint), address(settle.tokenProgram), MIN_MAX_PAYMENT_MYRC, RISK_FREEZE_AUTHORITY),
      ],
    },
    {
      name: `register_shop(${slug}) + open_ledger_page(0)`,
      done: async () => Boolean(await readAccount(shop)),
      ixs: async () => [
        await registerShopInstruction({ programId, admin, shopId: shopIdFromSlug(slug), settlementWallet: address(wallet), feeBps: 0, isDemo: true }),
        await openLedgerPageInstruction({ programId, admin, shop, page: 0 }),
      ],
    },
    {
      name: `${settle.symbol} token account for the shop wallet`,
      done: async () =>
        Boolean(await readAccount(await associatedTokenAddress(address(wallet), address(settle.mint), address(settle.tokenProgram)))),
      ixs: async () => [await createAtaIx(admin, address(wallet), address(settle.mint), address(settle.tokenProgram))],
    },
  ];

  for (const st of steps) {
    if (await st.done()) {
      console.log(`  skip  ${st.name} - already done`);
      continue;
    }
    const sig = await signAndSend(signer, await st.ixs());
    console.log(`  sent  ${st.name}\n        ${sig}`);
  }

  console.log("");
  await check();
}

const [cmd, step] = process.argv.slice(2);
if (cmd === "check") await check();
else if (cmd === "tx" && step) await tx(step);
else if (cmd === "devnet-apply") await devnetApply();
else fail("Usage: pnpm mainnet:setup check [--shop <slug>] | tx <step> [...] | devnet-apply --keypair <file>. See the top of scripts/mainnet-setup.ts.");
