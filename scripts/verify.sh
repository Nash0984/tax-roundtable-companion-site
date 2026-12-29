#!/usr/bin/env bash
set -euo pipefail

# Unified local verification script for Nash0984/tax-roundtable-companion-site.
# Usage: ./scripts/verify.sh [--fast]

FAST=0
for arg in "$@"; do
  case "$arg" in
    --fast) FAST=1 ;;
    -h|--help) echo "Usage: ./scripts/verify.sh [--fast]"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
pnpm run audit:deps
pnpm run validate:gitbook
pnpm run typecheck
if [[ "$FAST" -eq 0 ]]; then
  pnpm run test
  NODE_ENV=production pnpm --filter @workspace/api-server run build
  NODE_ENV=production BASE_PATH="${BASE_PATH:-/}" pnpm --filter @workspace/tax-roundtable run build
fi
echo "==> tax-roundtable-companion-site verification passed."
