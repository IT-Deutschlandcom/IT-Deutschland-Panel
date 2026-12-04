#!/usr/bin/env bash
cd "$(dirname "$0")/.."

# Vorschau-Token; für echten Betrieb als Codespaces-Secret PANEL_ADMIN_TOKEN setzen.
export PANEL_ADMIN_TOKEN="${PANEL_ADMIN_TOKEN:-preview-admin-token-0123456789abcdef0123}"
export PANEL_TRUST_PROXY=1

pkill -f "node server.js" 2>/dev/null || true
nohup node server.js >/tmp/panel.log 2>&1 &
echo "Panel läuft auf Port 8000. Admin-Token (Einrichtung + /admin): $PANEL_ADMIN_TOKEN"
