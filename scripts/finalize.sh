#!/bin/bash
# Final render + mux + frame QA for one short (SKILL.md step 10), failing fast at each step.
# Usage: scripts/finalize.sh <id> <comp> [scale] [--frames=a-b] [--outdir=dir]
#   <id>     out/<id>/ is where everything goes; shorts/<id> or the unique shorts/<id>_* holds audio/mix.wav
#            (e.g. heist_001 -> shorts/heist_001_chicken_tax_vans, src/videos/heist_001_chicken_tax_vans)
#   <comp>   Remotion composition id, e.g. heist-001-chicken-tax-vans
#   [scale]  default 1.3333 (1440x2560)
#   --frames=a-b   test mode: render only frames a..b (inclusive), trim the mix to match, default outdir out/<id>/tooltest
#   --outdir=dir   override the output folder
# Steps: (0) preflight (tools, mix.wav, disk >= 15 GB, mix length vs composition TOTAL)
#        (a) npm run render -> video.mp4 (h264 crf 16), frame count checked
#        (b) mux mix.wav -> final.mp4 (-c:v copy, aac 256k), video/audio durations must match within 1 frame
#        (c) scripts/short_shots.py -> shots.json   (d) scripts/short_qa.py -> qa/   (e) npm run clean-tmp
set -u
cd "$(dirname "$0")/.." || exit 1
ROOT=$(pwd)
FPS=30
MIN_FREE_GB=15

die() { echo "[finalize] FAILED at $1" >&2; exit 1; }
say() { echo "[finalize] $*"; }

ID="" COMP="" SCALE="1.3333" FRAMES="" OUTDIR="" n=0
for arg in "$@"; do
  case "$arg" in
    --frames=*) FRAMES="${arg#--frames=}" ;;
    --outdir=*) OUTDIR="${arg#--outdir=}" ;;
    --*) die "args: unknown flag $arg" ;;
    *) n=$((n + 1)); case $n in 1) ID="$arg" ;; 2) COMP="$arg" ;; 3) SCALE="$arg" ;; *) die "args: too many ($arg)" ;; esac ;;
  esac
done
[ -n "$ID" ] && [ -n "$COMP" ] || { echo "usage: scripts/finalize.sh <id> <comp> [scale] [--frames=a-b] [--outdir=dir]" >&2; exit 2; }
case "$SCALE" in ''|*[!0-9.]*) die "args: scale must be a number, got '$SCALE'" ;; esac

# ---------------- (0) preflight ----------------
for t in npm node python3 ffmpeg ffprobe; do command -v "$t" >/dev/null || die "preflight: '$t' not on PATH"; done
if [ -d "shorts/$ID" ]; then SHORT="$ID"; else
  set -- shorts/"$ID"_*/
  [ $# -eq 1 ] && [ -d "$1" ] || die "preflight: need exactly one shorts/$ID or shorts/${ID}_* folder (found: $*)"
  SHORT=$(basename "$1")
fi
MIX="shorts/$SHORT/audio/mix.wav"
[ -f "$MIX" ] || die "preflight: missing $MIX"

: "${REMOTION_TMP:=$HOME/.cache/remotion-tmp}"
for d in "$ROOT" "$(dirname "$REMOTION_TMP")"; do
  free=$(df -g "$d" | awk 'NR==2 {print $4}')
  [ "$free" -ge "$MIN_FREE_GB" ] || die "preflight: only ${free} GB free on the disk holding $d (need >= ${MIN_FREE_GB} GB). Run npm run clean-tmp when no render is running."
done
say "disk free ${free} GB"
if pgrep -f "remotion (render|still)|@remotion/renderer" >/dev/null 2>&1; then
  say "WARNING: another Remotion render is running; this one will compete for CPU and disk, and clean-tmp will be skipped."
fi

TOTAL=$(python3 scripts/short_shots.py "$SHORT" --print-total) || die "preflight: could not evaluate src/videos/$SHORT/story.ts for TOTAL"
if [ -n "$FRAMES" ]; then
  case "$FRAMES" in *-*) LO=${FRAMES%-*}; HI=${FRAMES#*-} ;; *) LO=x HI= ;; esac
  case "$LO$HI" in ''|*[!0-9]*) die "args: --frames must be a-b (inclusive), got '$FRAMES'" ;; esac
  [ "$LO" -le "$HI" ] && [ "$HI" -lt "$TOTAL" ] || die "args: --frames $FRAMES outside 0..$((TOTAL - 1))"
  : "${OUTDIR:=out/$ID/tooltest}"
else
  LO=0; HI=$((TOTAL - 1)); : "${OUTDIR:=out/$ID}"
fi
N=$((HI - LO + 1))
MIXDUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$MIX")
python3 - "$MIXDUR" "$TOTAL" "$FPS" <<'EOF' || die "preflight: $MIX length does not match the composition (TOTAL frames). Re-mix or fix beats.ts first."
import sys
d, T, fps = float(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
ok = abs(d - T / fps) <= 1 / fps
print(f"[finalize] mix.wav {d:.3f} s vs composition {T} f = {T / fps:.3f} s: {'ok' if ok else 'MISMATCH'}")
sys.exit(0 if ok else 1)
EOF
mkdir -p "$OUTDIR" || die "preflight: cannot create $OUTDIR"
say "id $ID (short $SHORT), comp $COMP, scale $SCALE, frames $LO-$HI ($N f), out $OUTDIR"

# ---------------- (a) render ----------------
VIDEO="$OUTDIR/video.mp4"; FINAL="$OUTDIR/final.mp4"
rm -f "$VIDEO" "$FINAL"
RARGS=("$COMP" "$VIDEO" --codec h264 --crf 16 --scale "$SCALE")
[ -n "$FRAMES" ] && RARGS+=("--frames=$LO-$HI")
say "(a) npm run render -- ${RARGS[*]}"
T0=$(date +%s)
npm run render -- "${RARGS[@]}" || die "(a) render: npm run render exited non-zero (see Remotion output above)"
[ -s "$VIDEO" ] || die "(a) render: $VIDEO was not written"
VF=$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$VIDEO")
[ "$VF" = "$N" ] || die "(a) render: $VIDEO has $VF frames, expected $N"
say "(a) ok: $VIDEO, $VF frames, $(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 "$VIDEO"), $(( $(date +%s) - T0 )) s"

# ---------------- (b) mux ----------------
TRIM=()
[ -n "$FRAMES" ] && TRIM=(-ss "$(python3 -c "print($LO / $FPS)")" -t "$(python3 -c "print($N / $FPS)")")
say "(b) mux $MIX ${TRIM[*]:-} -> $FINAL"
ffmpeg -nostdin -y -v error -i "$VIDEO" ${TRIM[@]+"${TRIM[@]}"} -i "$MIX" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 256k \
  -movflags +faststart "$FINAL" || die "(b) mux: ffmpeg exited non-zero"
DURS=$(ffprobe -v error -show_entries stream=codec_type,duration -of csv=p=0 "$FINAL")
python3 - "$N" "$FPS" "$DURS" <<'EOF' || die "(b) mux: video/audio durations differ by more than 1 frame in $FINAL"
import sys
N, fps = int(sys.argv[1]), int(sys.argv[2])
d = {}
for line in sys.argv[3].split():
    kind, dur = line.split(",")[:2]
    d.setdefault(kind, float(dur))
v, a = d.get("video"), d.get("audio")
if v is None or a is None:
    print(f"[finalize] streams found: {d}"); sys.exit(1)
ok = abs(v - a) <= 1 / fps and abs(v - N / fps) <= 1 / fps
print(f"[finalize] (b) durations: video {v:.3f} s, audio {a:.3f} s, diff {abs(v - a) * 1000:.1f} ms "
      f"(limit {1000 / fps:.1f} ms), expected {N / fps:.3f} s: {'ok' if ok else 'MISMATCH'}")
sys.exit(0 if ok else 1)
EOF

# ---------------- (c) shots.json ----------------
SHOTSJ="$OUTDIR/shots.json"
SARGS=("$SHORT" "--out=$SHOTSJ")
[ -n "$FRAMES" ] && SARGS+=("--frames=$LO-$HI")
python3 scripts/short_shots.py "${SARGS[@]}" || die "(c) shots: scripts/short_shots.py failed"

# ---------------- (d) frame QA ----------------
rm -rf "$OUTDIR/qa"
say "(d) python3 scripts/short_qa.py $FINAL $OUTDIR/qa $SHOTSJ"
python3 scripts/short_qa.py "$FINAL" "$OUTDIR/qa" "$SHOTSJ" || die "(d) qa: scripts/short_qa.py failed"
say "(d) ok: report $OUTDIR/qa/report.md, $(ls "$OUTDIR"/qa/sheet_*.jpg 2>/dev/null | wc -l | tr -d ' ') contact sheets"
python3 - "$SHOTSJ" <<'EOF'
import json, sys
m = json.load(open(sys.argv[1]))
if m.get("black_tail"):
    a, b = m["black_tail"]
    print(f"[finalize] note: frames {a}-{b - 1} are the planned black tail (short_qa lists them under 'black'; that is expected)")
EOF

# ---------------- (e) clean temp bundles ----------------
if npm run clean-tmp; then say "(e) ok"; else
  say "(e) WARNING: clean-tmp refused (a render is running). Outputs are complete; run npm run clean-tmp later."
fi
say "DONE: $FINAL"
