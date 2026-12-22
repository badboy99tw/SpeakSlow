#!/bin/bash
# Build and install this fork on an Apple silicon Mac. Read AGENTS.md first.
# --build-only: build the application, but do not install it and do not change settings.
set -euo pipefail
cd "$(dirname "$0")/.."

APP=/Applications/SpeakSlow.app
MODELS="${SPEAKSLOW_MODELS:-$HOME/Library/Application Support/speakslow/models}"
DB="$HOME/Library/Application Support/聲聲慢/transcriptions.db"
BUILD_ONLY=${1:-}
say() { printf '\n==> %s\n' "$*"; }
fail() { echo "ERROR: $*" >&2; exit 1; }

say "1/6 Check the tools"
[ "$(uname -sm)" = "Darwin arm64" ] || fail "This script is for Apple silicon Macs only."
xcode-select -p >/dev/null 2>&1 || fail "Run: xcode-select --install"
command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || fail "Install Node.js 22 or later."
command -v uv >/dev/null || fail "Install uv: brew install uv"
[ "$(df -g . | awk 'NR==2 {print $4}')" -ge 12 ] || fail "The build needs 12 GB of free disk space."
if [ -z "$BUILD_ONLY" ] && pgrep -f "$APP/Contents/MacOS" >/dev/null; then fail "Quit SpeakSlow first."; fi

say "2/6 Install the packages"
npm ci --no-audit --no-fund
[ -x .venv/bin/python ] || uv venv --quiet --seed --python 3.11 .venv
uv pip install --quiet --python .venv/bin/python -r requirements.txt

say "3/6 Download the base models"
.venv/bin/python download_all_models.py

say "4/6 Prepare the Whisper and punctuation models"
uv run --quiet --no-project --python 3.11 --with torch==2.16.0 --with transformers==5.27.1 \
  --with onnx==1.24.0 --with onnxruntime==1.32.0 scripts/setup_models.py "$MODELS"

say "5/6 Build the application"
npm run build:backend
npm run build:renderer
# Use a folder target, and no update source: the original project must not replace this fork.
node -e '
  const { build } = require("./package.json");
  const config = { ...build, publish: null, mac: { ...build.mac, target: ["dir"] } };
  require("fs").writeFileSync("build_pyi/builder.json", JSON.stringify(config));'
npx electron-builder --mac --arm64 --dir --publish never --config build_pyi/builder.json
BUILT=dist/mac-arm64/SpeakSlow.app
[ -d "$BUILT" ] || fail "The build did not make $BUILT."
if [ -n "$BUILD_ONLY" ]; then say "Done: $PWD/$BUILT"; exit 0; fi

say "6/6 Install"
if [ -d "$APP" ]; then mv "$APP" "$HOME/.Trash/SpeakSlow-$(date +%Y%m%d-%H%M%S).app"; fi
ditto "$BUILT" "$APP"
if [ ! -f "$DB" ]; then
  # First installation: start one time to make the database, then set the usual options.
  open "$APP"
  for _ in $(seq 60); do sqlite3 "$DB" "select 1 from settings limit 1" >/dev/null 2>&1 && break; sleep 1; done
  sleep 3
  osascript -e 'tell application id "com.speakslow.app" to quit'
  for _ in $(seq 20); do pgrep -f "$APP/Contents/MacOS" >/dev/null || break; sleep 1; done
  sqlite3 "$DB" "insert or replace into settings(key, value) values
    ('asr_profile', '\"whisper-turbo-gpu\"'), ('typeless_trigger', '\"fn\"'),
    ('restore_punctuation', 'true'), ('space_chinese_english', 'true');"
fi
open "$APP"
say "Done. Now do the manual steps in AGENTS.md (microphone and Accessibility)."
