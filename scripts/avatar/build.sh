#!/usr/bin/env bash
# Rebuilds public/models/avatar.glb from avatar.py.
# Needs Blender (set BLENDER, defaults to the macOS app path).
set -euo pipefail
cd "$(dirname "$0")"
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
tmp="$(mktemp -d)"
"$BLENDER" --background --factory-startup --python avatar.py -- "$tmp" | grep -E "DONE|Error" || true
npx -y @gltf-transform/cli@4.5.1 optimize "$tmp/avatar.glb" ../../public/models/avatar.glb --compress meshopt --texture-compress false --join false --flatten false --instance false --simplify false --palette false  # keep named joints for posing
echo "preview: $tmp/preview.png"
ls -l ../../public/models/avatar.glb
