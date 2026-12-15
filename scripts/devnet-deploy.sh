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
    -v splashpay-platform-tools:/root/.cache/solana \
    -v splashpay-agave:/root/.local/share/solana \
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

# --- 3. Point the program at its own address -----------------------------
say "2/7  anchor keys sync"
in_docker "
  set -e
  mkdir -p target/deploy
  cp .keys/program.json target/deploy/splash_pay-keypair.json
  anchor keys sync --provider.cluster devnet
  grep -n 'declare_id' programs/splash-pay/src/lib.rs | head -1
"

# --- 4. Build ------------------------------------------------------------
say "3/7  Build"
# Built twice, on purpose, and not with the image's default toolchain.
#
# Solana now refuses to deploy anything older than SBPFv3. Checked against the
# chain on 15 Dec 2026, by reading the feature accounts directly rather than
# trusting `solana feature status` (the CLI in this image still looks up a
# superseded pubkey for SBPFv3 and reports it inactive when it is not):
#
#   SBPFv3 enabled              5cC3foj77CWun58pC51ebHFUWavHWKarWyR5UUik7dnC
#     devnet  active, slot 461808000      mainnet  active, slot 428976000
#   SIMD-0500, which disables deployment of SBPFv0, v1 and v2
#                               B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g
#     devnet  active, slot 528768000      mainnet  active, slot 479952000
#
# So v3 is the only version either network will take, and a v0 build fails with
# "Detected sbpf_version required by the executable which are not enabled".
# The image's platform-tools v1.52 cannot emit v3, so the program binary is
# built with v1.58, kept in a named volume so it is downloaded once.
#
# `anchor build` does not pass --arch through and pins its own platform-tools,
# so the first pass exists only to generate the IDL; the second builds the
# binary that actually gets deployed, and overwrites the first one's output.
in_docker '
  set -e
  anchor build
  mkdir -p programs/splash-pay/idl
  cp target/idl/splash_pay.json programs/splash-pay/idl/
  cargo-build-sbf --manifest-path programs/splash-pay/Cargo.toml \
    --tools-version v1.58 --arch v3 --sbf-out-dir target/deploy
  flags=$(readelf -h target/deploy/splash_pay.so | awk "/Flags:/ {print \$2}")
  if [ "$flags" != "0x3" ]; then
    echo "Program ELF is $flags, expected 0x3 (SBPFv3). The chain will refuse it." >&2
    exit 1
  fi
  ls -la target/deploy/splash_pay.so
'

# --- 4. Devnet SOL -------------------------------------------------------
# This is the part people misread, so plainly: SOL here is not gas. Paying a
# bill costs a fraction of a cent in fees and Privy sponsors that anyway.
# This is the one-off deposit Solana charges to KEEP the program on-chain -
# rent exemption - and it comes back if the program is ever closed.
#
# A deploy holds two accounts at once: a temporary buffer the size of the
# program, and the program account itself. So the balance has to cover BOTH
# at the peak, even though the buffer is refunded at the end. Budgeting for
# only one is how the first version asked for 2.6 and could not finish.
#
# --max-len below pins the program account to the build's own size instead of
# the default double, which halves the peak. The cost is that a later upgrade
# must fit in the same space; on devnet, redeploying fresh is no loss.
say "4/7  Devnet SOL for the deployer"
# Ask the chain what this costs, rather than carrying a number that goes stale
# when the program grows. `solana rent` runs in the image, so this needs no
# curl on the host - the first attempt did, and died on a TLS quirk of one
# machine, which is exactly the sort of thing a deploy script should not care
# about.
size=$(wc -c < target/deploy/splash_pay.so | tr -d ' ')
need="$(in_docker "solana rent $((size + 45)) --url devnet --output json 2>/dev/null \
  | grep rentExemptMinimumLamports \
  | tr -cd '0-9' \
  | awk '{printf \"%.2f\", (\$1*2)/1e9 + 0.1}'" | tr -d '\r\n')"
case "$need" in ''|*[!0-9.]*) need="2.40" ;; esac
echo "  program is $size bytes"
echo "  peak needed: $need SOL (about half comes back when the buffer closes)"

in_docker "
  set -e
  solana config set --url devnet >/dev/null
  need=$need
  for i in \$(seq 1 6); do
    bal=\$(solana balance .keys/deployer.json --url devnet 2>/dev/null | cut -d' ' -f1 || echo 0)
    ok=\$(awk -v b=\"\$bal\" -v n=\"\$need\" 'BEGIN{print (b+0>=n)?1:0}')
    if [ \"\$ok\" = '1' ]; then echo \"  balance: \$bal SOL - enough\"; exit 0; fi
    echo \"  balance: \$bal SOL, asking the faucet (try \$i)\"
    # Show what the faucet says. Hiding it once cost a whole diagnostic round:
    # six identical 'balance: 0' lines look like bad luck, where 'rate limit
    # reached' tells you to stop retrying and go to the web faucet.
    solana airdrop 2 --keypair .keys/deployer.json --url devnet 2>&1 | sed 's/^/        /' || true
    sleep 3
  done
  bal=\$(solana balance .keys/deployer.json --url devnet 2>/dev/null | cut -d' ' -f1 || echo 0)
  ok=\$(awk -v b=\"\$bal\" -v n=\"\$need\" 'BEGIN{print (b+0>=n)?1:0}')
  if [ \"\$ok\" != '1' ]; then
    echo ''
    echo \"  The faucet would not give enough (have \$bal SOL, need about \$need).\"
    echo '  The RPC faucet rate-limits by IP and does not recover quickly, and'
    echo '  the web faucet allows only a couple of claims before an 8-hour wait.'
    echo '  When one of them will pay out, send it here and run this again -'
    echo '  every step checks whether it is already done, so nothing repeats:'
    echo ''
    echo '    DEPLOYER_ADDRESS_PLACEHOLDER'
    echo ''
    exit 1
  fi
" 2>&1 | sed "s/DEPLOYER_ADDRESS_PLACEHOLDER/$deployer/"

# --- 5. Deploy -----------------------------------------------------------
say "5/7  Deploy to devnet"
# The image's own solana 3.1.10 cannot parse a v3 ELF: it refuses the file
# locally, before anything reaches the network, with the same "Detected
# sbpf_version ..." wording the chain uses. So the deploy runs under Agave
# 4.5.0, installed once into the splashpay-agave volume, which matches the
# validator devnet is running. It is deliberately NOT on the PATH during the
# build: anchor 1.0.2 refuses to build against a 4.3+ CLI.
in_docker '
  set -e
  if [ ! -x /root/.local/share/solana/install/active_release/bin/solana ]; then
    sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)" >/dev/null 2>&1
  fi
  export PATH="/root/.local/share/solana/install/active_release/bin:$PATH"
  solana --version
  solana program deploy target/deploy/splash_pay.so \
    --max-len $(wc -c < target/deploy/splash_pay.so | tr -d " ") \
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

// `node -e` puts the first argument at argv[1], not argv[2]: there is no
// script path in between. Reading argv[2] wrote the literal "undefined".
const programId = process.argv[1];
if (!programId) { console.error("  no program id passed"); process.exit(1); }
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
