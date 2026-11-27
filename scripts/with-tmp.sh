#!/bin/sh
# Run a render command with every Remotion bundle and Chrome profile kept in ONE known temp folder.
# Each bundle copies public/ (~1.3 GB once the world assets are in) and Remotion never deletes them,
# so they go to $REMOTION_TMP where scripts/clean-tmp.sh can sweep them.
# Usage: scripts/with-tmp.sh <command...>     (npm run render / stills / studio use it already)
: "${REMOTION_TMP:=$HOME/.cache/remotion-tmp}"
MIN_FREE_GB="${MIN_FREE_GB:-15}"
mkdir -p "$REMOTION_TMP"
export REMOTION_TMP TMPDIR="$REMOTION_TMP" TEMP="$REMOTION_TMP" TMP="$REMOTION_TMP"
free_gb=$(df -g "$REMOTION_TMP" | awk 'NR==2 {print $4}')
used=$(du -sh "$REMOTION_TMP" 2>/dev/null | cut -f1)
echo "[with-tmp] REMOTION_TMP=$REMOTION_TMP (holds $used), disk free ${free_gb} GB" >&2
if [ "$free_gb" -lt "$MIN_FREE_GB" ]; then
  echo "[with-tmp] REFUSING: under ${MIN_FREE_GB} GB free. Run scripts/clean-tmp.sh first (or set MIN_FREE_GB)." >&2
  exit 2
fi
exec "$@"
