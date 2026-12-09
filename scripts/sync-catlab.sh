#!/usr/bin/env bash
# Recopie les modules de chats depuis un clone local de CatLab.
# Usage : bash scripts/sync-catlab.sh ../catlab
set -euo pipefail
SRC="${1:?chemin du dépôt catlab}"
DST="$(cd "$(dirname "$0")/.." && pwd)/src/cats"
for f in genetics.js catModel.js shaders.js views.js; do cp "$SRC/src/$f" "$DST/$f"; done
echo "Copié depuis $(git -C "$SRC" rev-parse --short HEAD 2>/dev/null || echo "$SRC")"
