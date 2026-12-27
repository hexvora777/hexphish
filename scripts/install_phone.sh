#!/usr/bin/env bash
# HexPhish phone setup — installs PyPhisher dependencies, clones PyPhisher,
# installs the bridge, writes files/cloud.json and patches pyphisher.py.
#
# Usage:
#   bash scripts/install_phone.sh <WORKER_URL> <INGEST_TOKEN> [CAMPAIGN] [TARGET]
set -euo pipefail
cd "$(dirname "$0")/.."

WORKER_URL="${1:-}"
INGEST_TOKEN="${2:-}"
CAMPAIGN="${3:-camp-1}"
TARGET="${4:-demo}"

if [ -z "$WORKER_URL" ] || [ -z "$INGEST_TOKEN" ]; then
  echo "Usage: bash scripts/install_phone.sh <WORKER_URL> <INGEST_TOKEN> [CAMPAIGN] [TARGET]" >&2
  exit 1
fi

if command -v pkg >/dev/null 2>&1; then
  echo "[*] Installing phone packages (git, python, php, openssh)…"
  pkg install -y git python php openssh >/dev/null 2>&1 || true
fi

if [ ! -f pyphisher/pyphisher.py ]; then
  echo "[*] Cloning PyPhisher…"
  git clone --depth 1 https://github.com/KasRoudra2/PyPhisher.git pyphisher
fi

echo "[*] Installing HexPhish bridge + patching pyphisher.py…"
python3 hexphish.py integrate \
  --pyphisher-dir ./pyphisher \
  --worker-url "$WORKER_URL" \
  --ingest-token "$INGEST_TOKEN" \
  --campaign "$CAMPAIGN" \
  --target "$TARGET"

echo "[*] Preparing PyPhisher website templates (~/.websites)…"
if [ -f pyphisher/files/version.txt ]; then
  python3 hexphish.py websites --pyphisher-dir ./pyphisher || \
    echo "[!] Template download failed — run 'python3 hexphish.py websites' again when online."
fi

echo
echo "[✓] Setup complete."
echo "    Run HexPhish:   python3 hexphish.py run      (starts PyPhisher + cloud sync)"
echo "    Or PyPhisher:   cd pyphisher && python3 pyphisher.py --noupdate"
echo "    Dashboard:      ${WORKER_URL%/}/admin?token=<ADMIN_TOKEN>"
echo "    Local check:    python3 hexphish.py status"
