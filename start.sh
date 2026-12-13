#!/usr/bin/env bash
# Start the Wynncraft dashboard on macOS or Linux.
set -e
cd "$(dirname "$0")"

if ! command -v bun >/dev/null 2>&1; then
  echo "Bun is not installed. Install it from https://bun.sh, then run this file again."
  exit 1
fi

echo "Starting the dashboard. Keep this window open."
echo "Open http://127.0.0.1:5173 in your browser."

# Open the browser in the background if the system has a opener.
(
  sleep 2
  if command -v xdg-open >/dev/null 2>&1; then xdg-open http://127.0.0.1:5173 >/dev/null 2>&1 || true
  elif command -v open >/dev/null 2>&1; then open http://127.0.0.1:5173 >/dev/null 2>&1 || true
  fi
) &

exec bun server.js
