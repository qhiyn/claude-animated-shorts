#!/bin/sh
# Delete the Remotion bundles and Chrome profiles collected in $REMOTION_TMP.
# Refuses while any remotion/chrome render is running, because a live render reads its bundle.
# Only touches $REMOTION_TMP (never the shared system temp folder).
: "${REMOTION_TMP:=$HOME/.cache/remotion-tmp}"
[ -d "$REMOTION_TMP" ] || { echo "[clean-tmp] nothing at $REMOTION_TMP"; exit 0; }
if pgrep -f "remotion (render|still|studio)|bridge-stills.mjs|@remotion/renderer" >/dev/null 2>&1; then
  echo "[clean-tmp] a render is running; not cleaning." >&2; exit 1
fi
before=$(du -sh "$REMOTION_TMP" | cut -f1)
find "$REMOTION_TMP" -mindepth 1 -maxdepth 1 \( -name 'remotion-*' -o -name 'react-motion-*' -o -name 'puppeteer_dev_chrome_profile-*' \) -exec rm -rf {} +
after=$(du -sh "$REMOTION_TMP" | cut -f1)
echo "[clean-tmp] $REMOTION_TMP: $before -> $after; disk free $(df -h "$REMOTION_TMP" | awk 'NR==2 {print $4}')"
