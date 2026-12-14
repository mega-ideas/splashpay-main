#!/usr/bin/env bash
# One command to put splash_pay on devnet, so the café flow can be shown
# paying for real: `pnpm devnet:deploy`.
#
# WHO RUNS THIS: you do. Everything that touches a key happens here, on your
# machine, under your hand. The keys it makes live in .keys/, which git
# ignores, and nothing in this script prints a secret or sends one anywhere.
#
# DEVNET ONLY, and the guard below is not a formality: it refuses to run
# against mainnet even if you ask it to. Mainnet deploys go through
# docs/MAINNET_RUNBOOK.md, where every transaction is signed by hand in a
# wallet you control. Real money does not get a convenience script.
#
# Needs Docker running. Everything else - Rust, Solana, Anchor - comes from
# the pinned image, so there is nothing else to install.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

image="solanafoundation/anchor:v1.0.2"
keys=".keys"
env_file=".env.local"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

# --- Refuse anything but devnet ------------------------------------------
cluster="$(grep -E '^NEXT_PUBLIC_SOLANA_CLUSTER=' "$env_file" 2>/dev/null | cut -d= -f2- | tr -d '"'"'"' \r' || true)"
[ -z "$cluster" ] && cluster="devnet"
if [ "$cluster" != "devnet" ]; then
  die "NEXT_PUBLIC_SOLANA_CLUSTER is '$cluster'. This script only ever runs on devnet.
For mainnet follow docs/MAINNET_RUNBOOK.md and sign each transaction yourself."
fi

docker info >/dev/null 2>&1 || die "Docker isn't running. Start Docker Desktop and try again."

mkdir -p "$keys"
chmod 700 "$keys" 2>/dev/null || true

# Run a command inside the pinned image, with the repo mounted.
in_docker() {
  MSYS_NO_PATHCONV=1 docker run --rm \
    -v "$root:/work" \
    -v splashpay-cargo-registry:/root/.cargo/registry \
    -w /work "$image" bash -lc "$1"
}

# --- 1. Keys -------------------------------------------------------------
# Two throwaway devnet keys. The deployer pays for and owns the program; the
# program key only fixes the program's address. Neither is worth anything:
# devnet SOL is free. Keep them anyway - losing the program key means the
# program can never be upgraded at that address again.
say "1/7  Keys"
in_docker '
  set -e
  for k in deployer program; do
    if [ -f .keys/$k.json ]; then
      echo "  $k: already there"
    else
      solana-keygen new --no-bip39-passphrase --silent -o .keys/$k.json >/dev/null
      echo "  $k: made"
    fi
  done
  echo "  deployer address: $(solana-keygen pubkey .keys/deployer.json)"
  echo "  program address:  $(solana-keygen pubkey .keys/program.json)"
'

program_id="$(in_docker 'solana-keygen pubkey .keys/program.json' | tr -d '\r\n')"
deployer="$(in_docker 'solana-keygen pubkey .keys/deployer.json' | tr -d '\r\n')"

# --- 2. Devnet SOL -------------------------------------------------------
# A program this size costs a few SOL of rent to deploy. The faucet hands out
# small amounts and rate-limits hard, so ask repeatedly and stop as soon as
# there is enough.
# An upgradeable program reserves twice its own size, so a 429 KB build needs
# about 2.21 SOL of rent plus fees and the temporary buffer account. 2.6 gives
# headroom without asking the faucet for more than one grant's worth - the
# whole reason the first version wanted 4 and then could not get it.
say "2/7  Devnet SOL for the deployer"
in_docker '
  set -e
  solana config set --url devnet >/dev/null
  need=2.6
  for i in $(seq 1 6); do
    bal=$(solana balance .keys/deployer.json --url devnet 2>/dev/null | cut -d" " -f1 || echo 0)
    ok=$(awk -v b="$bal" -v n="$need" "BEGIN{print (b+0>=n)?1:0}")
    if [ "$ok" = "1" ]; then echo "  balance: $bal SOL - enough"; exit 0; fi
    echo "  balance: $bal SOL, asking the faucet (try $i)"
    # Show what the faucet says. Hiding this cost a diagnostic round once:
    # ten identical "balance: 0" lines look like bad luck, where
    # "rate limit reached" tells you to stop retrying and go to the web one.
    solana airdrop 2 --keypair .keys/deployer.json --url devnet 2>&1 | sed "s/^/        /" || true
    sleep 3
  done
  bal=$(solana balance .keys/deployer.json --url devnet 2>/dev/null | cut -d" " -f1 || echo 0)
  ok=$(awk -v b="$bal" -v n="$need" "BEGIN{print (b+0>=n)?1:0}")
  if [ "$ok" != "1" ]; then
    echo ""
    echo "  The faucet would not give enough (have $bal SOL, need about $need)."
    echo "  The RPC faucet rate-limits by IP and does not recover quickly."
    echo "  Fastest fix: the web faucet, which asks for a captcha, so a person"
    echo "  has to do it. Paste this address into https://faucet.solana.com"
    echo "  (pick devnet, ask for 5 SOL), then run this script again - it"
    echo "  picks up exactly where it stopped:"
    echo ""
    echo "    DEPLOYER_ADDRESS_PLACEHOLDER"
    echo ""
    exit 1
  fi
' 2>&1 | sed "s/DEPLOYER_ADDRESS_PLACEHOLDER/$deployer/"

# --- 3. Point the program at its own address -----------------------------
say "3/7  anchor keys sync"
in_docker "
  set -e
  mkdir -p target/deploy
  cp .keys/program.json target/deploy/splash_pay-keypair.json
  anchor keys sync --provider.cluster devnet
  grep -n 'declare_id' programs/splash-pay/src/lib.rs | head -1
"

# --- 4. Build ------------------------------------------------------------
say "4/7  Build"
in_docker '
  set -e
  anchor build
  mkdir -p programs/splash-pay/idl
  cp target/idl/splash_pay.json programs/splash-pay/idl/
  ls -la target/deploy/splash_pay.so
'

# --- 5. Deploy -----------------------------------------------------------
say "5/7  Deploy to devnet"
in_docker '
  set -e
  solana program deploy target/deploy/splash_pay.so \
    --program-id .keys/program.json \
    --keypair .keys/deployer.json \
    --upgrade-authority .keys/deployer.json \
    --url devnet
  # The build leaves a copy of the program key here; the real one lives in
  # .keys/. Take the copy away so nothing picks it up by accident.
  rm -f target/deploy/*-keypair.json
'

# --- 6. Environment ------------------------------------------------------
# The intent signer is a server-side key that signs payment intents. It holds
# no funds and cannot move any: the customer still signs and pays. Generated
# here, written straight to .env.local, never printed.
say "6/7  Environment"
node -e '
const fs = require("fs"), crypto = require("crypto");
const file = ".env.local";
let s = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
const nl = s.includes("\r\n") ? "\r\n" : "\n";

function put(key, value) {
  const re = new RegExp("^" + key + "=.*$", "m");
  if (re.test(s)) s = s.replace(re, key + "=" + value);
  else s = s.replace(/\s*$/, "") + nl + key + "=" + value + nl;
}

const [, , programId] = process.argv;
put("NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID", programId);

// Keep an intent signer that is already there: changing it would orphan
// every intent the running server has already signed.
const has = /^SPLASH_INTENT_SIGNER_SECRET=.+$/m.test(s);
if (!has) put("SPLASH_INTENT_SIGNER_SECRET", crypto.randomBytes(32).toString("base64"));

fs.writeFileSync(file, s);
console.log("  NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID = " + programId);
console.log("  SPLASH_INTENT_SIGNER_SECRET       = " + (has ? "kept the one already set" : "made a new one (not shown)"));
' "$program_id"

# --- 7. On-chain setup ---------------------------------------------------
say "7/7  On-chain setup"
pnpm mainnet:setup devnet-apply --keypair "$keys/deployer.json" --shop kopi-corner

say "Done"
cat <<EOF

  Program:  $program_id
  Deployer: $deployer   (also the program admin and upgrade authority)

  NEXT_PUBLIC_* is baked in at build time, so the app needs a rebuild:

      pnpm build && pnpm start

  Then the payer wallet needs devnet USDC before it can buy anything:
  https://faucet.circle.com (pick Solana Devnet), paste your Splashz address.

EOF
