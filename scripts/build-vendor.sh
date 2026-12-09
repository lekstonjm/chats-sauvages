#!/usr/bin/env bash
# Reconstruit js/vendor/ à partir de npm (three.js réduit aux classes utilisées, jsQR, qrcode-generator).
# Usage : bash scripts/build-vendor.sh      (nécessite Node.js / npx)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
cd "$TMP"
npm init -y >/dev/null
npm i --silent three jsqr qrcode-generator esbuild
NAMES=$(grep -oE "THREE\.[A-Za-z0-9]+" "$ROOT/js/claude3d.js" | sort -u | sed 's/THREE\.//' | paste -sd, -)
echo "export { $NAMES } from 'three';" > e-three.js
echo "import jsQR from 'jsqr'; export default jsQR;" > e-jsqr.js
echo "import qrcode from 'qrcode-generator'; export default qrcode;" > e-qr.js
for f in three:e-three jsqr:e-jsqr qrcode:e-qr; do
  npx esbuild "${f#*:}.js" --bundle --format=esm --minify --legal-comments=inline --outfile="$ROOT/js/vendor/${f%%:*}.min.js"
done
rm -rf "$TMP"
