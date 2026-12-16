#!/usr/bin/env bash
# Generate a self-signed TLS certificate for local Open Sky (HTTPS LAN access).
# Usage: bash scripts/gen-cert.sh        (or: make cert)
#        FORCE=1 bash scripts/gen-cert.sh  (regenerate an existing certificate)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CERT_DIR="${CERT_DIR:-$ROOT/certs}"
KEY="$CERT_DIR/server.key"
CRT="$CERT_DIR/server.crt"
DAYS="${CERT_DAYS:-825}"

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl is required to generate a self-signed certificate (e.g. sudo apt install openssl)." >&2
  exit 1
fi

mkdir -p "$CERT_DIR"

if [ -f "$KEY" ] && [ -f "$CRT" ] && [ "${FORCE:-0}" != "1" ]; then
  if openssl x509 -checkend $((7 * 24 * 3600)) -noout -in "$CRT" >/dev/null 2>&1; then
    echo "Using existing certificate: $CRT (FORCE=1 to regenerate)"
    exit 0
  fi
fi

SAN="DNS:localhost,IP:127.0.0.1,IP:::1"
HOST="$(hostname 2>/dev/null || true)"
if [ -n "$HOST" ]; then
  SAN="$SAN,DNS:$HOST,DNS:$HOST.local"
fi
if command -v hostname >/dev/null 2>&1; then
  for ip in $(hostname -I 2>/dev/null || true); do
    case "$ip" in
      *:*|127.*|169.254.*) continue ;;
    esac
    SAN="$SAN,IP:$ip"
  done
fi

umask 077
openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days "$DAYS" \
  -keyout "$KEY" -out "$CRT" \
  -subj "/CN=Open Sky Local Dev" \
  -addext "subjectAltName=$SAN" \
  -addext "basicConstraints=critical,CA:FALSE" \
  -addext "keyUsage=critical,digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth" >/dev/null 2>&1
chmod 600 "$KEY"
chmod 644 "$CRT"

echo "Generated self-signed certificate:"
echo "  certificate: $CRT"
echo "  private key: $KEY"
echo "  names:       $SAN"
echo "  valid until: $(openssl x509 -enddate -noout -in "$CRT" | cut -d= -f2)"
echo "Phones will show a certificate warning once; accept it to continue."
