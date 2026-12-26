#!/usr/bin/env bash
# Deploy the HexPhish Cloud Worker + D1 database.
#
# Required env:
#   CLOUDFLARE_API_TOKEN   API token with Workers Scripts:Edit + D1:Edit
#   CLOUDFLARE_ACCOUNT_ID  Cloudflare account ID
#   ADMIN_TOKEN            dashboard password (pick a long random string)
# Optional env:
#   INGEST_TOKEN           write-only token for POST /api/ingest
#                          (defaults to ADMIN_TOKEN when unset)
set -euo pipefail
cd "$(dirname "$0")"

: "${CLOUDFLARE_API_TOKEN:?export CLOUDFLARE_API_TOKEN first}"
: "${CLOUDFLARE_ACCOUNT_ID:?export CLOUDFLARE_ACCOUNT_ID first}"
: "${ADMIN_TOKEN:?export ADMIN_TOKEN first (dashboard password)}"

WRANGLER="npx --yes wrangler@latest"

if ! grep -q "PUT_YOUR_DATABASE_ID_HERE" wrangler.toml; then
  echo "Using existing database_id from wrangler.toml"
else
  echo "Creating D1 database 'hexphish'..."
  set +e
  CREATE_OUT="$($WRANGLER d1 create hexphish 2>&1)"
  CREATE_STATUS=$?
  set -e
  echo "$CREATE_OUT"
  DB_ID="$(printf '%s' "$CREATE_OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -n1 || true)"
  if [ -z "$DB_ID" ]; then
    echo
    echo "Could not auto-detect database_id."
    echo "If the database already exists, run: $WRANGLER d1 list"
    echo "and paste its uuid into wrangler.toml as database_id, then re-run."
    exit 1
  fi
  sed -i.bak "s/PUT_YOUR_DATABASE_ID_HERE/$DB_ID/" wrangler.toml && rm -f wrangler.toml.bak
  echo "Saved database_id=$DB_ID in wrangler.toml"
fi

echo "Uploading ADMIN_TOKEN secret..."
printf '%s' "$ADMIN_TOKEN" | $WRANGLER secret put ADMIN_TOKEN

if [ -n "${INGEST_TOKEN:-}" ]; then
  echo "Uploading INGEST_TOKEN secret..."
  printf '%s' "$INGEST_TOKEN" | $WRANGLER secret put INGEST_TOKEN
else
  echo "INGEST_TOKEN not set — /api/ingest will accept ADMIN_TOKEN."
fi

echo "Deploying Worker..."
DEPLOY_OUT="$($WRANGLER deploy 2>&1)"
echo "$DEPLOY_OUT"

URL="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[A-Za-z0-9._-]+\.workers\.dev' | head -n1 || true)"
echo
if [ -n "$URL" ]; then
  echo "Deployed: $URL"
  echo "Dashboard: $URL/admin?token=$ADMIN_TOKEN"
  echo "Test page: $URL/login?c=test&u=demo"
else
  echo "Deployed. Open the Workers dashboard to find your workers.dev URL."
  echo "Dashboard: https://<your-worker>.workers.dev/admin?token=$ADMIN_TOKEN"
fi
