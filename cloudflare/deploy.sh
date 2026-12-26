#!/usr/bin/env bash
# Deploy the HexPhish Cloud v2 Worker + D1 database.
#
# Required env:
#   CLOUDFLARE_API_TOKEN   API token with Workers Scripts:Edit + D1:Edit
#   CLOUDFLARE_ACCOUNT_ID  Cloudflare account ID
#   ADMIN_TOKEN            dashboard password (pick a long random string)
# Optional env (all uploaded as Worker secrets when set):
#   INGEST_TOKEN             write-only token for POST /api/ingest
#                            (defaults to ADMIN_TOKEN when unset)
#   VIEWER_TOKEN             read-only dashboard/API token
#   DATA_KEY                 base64 32-byte key -> AES-256-GCM encryption at rest
#                            (generate: openssl rand -base64 32)
#   TELEGRAM_BOT_TOKEN       Telegram bot token for alerts + /commands
#   TELEGRAM_CHAT_ID         allowed Telegram chat id
#   TELEGRAM_WEBHOOK_SECRET  secret validated on /telegram/webhook
#   NOTIFY_WEBHOOK           Discord/Slack/Sheets/generic webhook URL
#   TURNSTILE_SECRET         Cloudflare Turnstile server secret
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

put_secret() {
  local name="$1" value="$2"
  echo "Uploading $name secret..."
  printf '%s' "$value" | $WRANGLER secret put "$name" >/dev/null
}

put_secret ADMIN_TOKEN "$ADMIN_TOKEN"

if [ -n "${INGEST_TOKEN:-}" ]; then
  put_secret INGEST_TOKEN "$INGEST_TOKEN"
else
  echo "INGEST_TOKEN not set — /api/ingest will accept ADMIN_TOKEN."
fi

for name in VIEWER_TOKEN DATA_KEY TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID \
            TELEGRAM_WEBHOOK_SECRET NOTIFY_WEBHOOK TURNSTILE_SECRET; do
  value="${!name:-}"
  if [ -n "$value" ]; then
    put_secret "$name" "$value"
  fi
done

echo "Deploying Worker..."
DEPLOY_OUT="$($WRANGLER deploy 2>&1)"
echo "$DEPLOY_OUT"

URL="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[A-Za-z0-9._-]+\.workers\.dev' | head -n1 || true)"
echo
if [ -n "$URL" ]; then
  echo "Deployed: $URL"
  echo "Dashboard: $URL/admin?token=$ADMIN_TOKEN"
  echo "Test page: $URL/login?c=test&u=demo"
  echo
  echo "Next steps:"
  echo "  1. Open the dashboard, rotate the viewer token (Settings) if you want read-only access."
  echo "  2. Create a campaign in the dashboard or: hexphish campaigns create --name payroll-q1"
  echo "  3. Wire PyPhisher: hexphish init --worker-url $URL --ingest-token <INGEST_TOKEN>"
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ]; then
    echo "  4. Point Telegram to the bot: hexphish telegram set --worker-url $URL --bot-token <token> --secret <secret>"
  fi
else
  echo "Deployed. Open the Workers dashboard to find your workers.dev URL."
  echo "Dashboard: https://<your-worker>.workers.dev/admin?token=$ADMIN_TOKEN"
fi
