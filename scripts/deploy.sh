#!/usr/bin/env bash
# deploy.sh: push src/ to your Apps Script project with clasp.
#
# gmail-organizer-kit
# Shannon Eldridge-Kuehn, 2026-12-07
#
# One-time prep:
#   1. npm install -g @google/clasp
#   2. Turn on the Apps Script API: https://script.google.com/home/usersettings
#   3. clasp login
#   4. Create an empty project at script.google.com, copy its Script ID
#      (Project Settings > IDs), then:  cp .clasp.json.example .clasp.json
#      and paste the ID in.
#
# Then any time you change Config.gs:
#   ./scripts/deploy.sh            push the code
#   ./scripts/deploy.sh --open     push, then open the editor in your browser

set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v clasp >/dev/null 2>&1; then
  echo "clasp isn't installed. Run: npm install -g @google/clasp" >&2
  exit 1
fi

if [[ ! -f .clasp.json ]]; then
  echo "No .clasp.json yet. Run: cp .clasp.json.example .clasp.json" >&2
  echo "Then paste your Script ID into it (Project Settings > IDs in the editor)." >&2
  exit 1
fi

if grep -q "PASTE_YOUR_SCRIPT_ID_HERE" .clasp.json; then
  echo ".clasp.json still has the placeholder Script ID. Paste your real one in." >&2
  exit 1
fi

echo "Pushing src/ to Apps Script..."
clasp push --force

echo
echo "Done. Next, in the Apps Script editor:"
echo "  1. Run previewCounts to see what each rule would move (nothing changes)."
echo "  2. Run setup to start the weekly schedule."
echo "Re-run setup any time you change the schedule settings."

if [[ "${1:-}" == "--open" ]]; then
  clasp open-script 2>/dev/null || clasp open
fi
