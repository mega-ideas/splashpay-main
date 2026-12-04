#!/usr/bin/env bash
# Build or test the splash_pay program inside the pinned Anchor image, so
# nobody needs a local Solana toolchain. Usage: scripts/anchor.sh build|test
#
# The build never keeps a program keypair: `anchor build` generates
# target/deploy/splash_pay-keypair.json when none exists, and we delete it.
# The deployer runs `anchor keys sync` with their own key.
set -euo pipefail

cmd="${1:-build}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image="solanafoundation/anchor:v1.0.2"

case "$cmd" in
  build)
    inner="anchor build --ignore-keys && mkdir -p programs/splash-pay/idl && cp target/idl/splash_pay.json programs/splash-pay/idl/ && rm -f target/deploy/*-keypair.json"
    ;;
  test)
    inner="cargo test -p splash-pay"
    ;;
  *)
    echo "usage: $0 build|test" >&2
    exit 2
    ;;
esac

MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$root:/work" \
  -v splashpay-cargo-registry:/root/.cargo/registry \
  -w /work \
  "$image" \
  bash -lc "$inner"
