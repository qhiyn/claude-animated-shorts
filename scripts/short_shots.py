# Writes out/<id>/shots.json for scripts/short_qa.py from a short's own TypeScript (no hand-copied numbers):
#   shots   SHOTS (frames from beats.ts via layout.ts)          xfade   [s.a, s.a + XFADE[id]] per crossfaded shot
#   flash   [FLASH_AT, FLASH_AT + 4] (Bridge.tsx white frames)   planned camera kicks (frames where kickAt != 0, i.e.
#   SLAM_PANEL / SLAM_LEDGER + 7 f) plus the black tail [last word fe, TOTAL]  (Bridge.tsx: f >= WORDS[-1].fe is black)
# The TS is evaluated, not regex-parsed: the project's local esbuild bundles story.ts (three is type-only) and node runs it.
# Usage: python3 scripts/short_shots.py <id> [--frames=a-b] [--out=path] [--print-total]
#   <id>        e.g. heist_001 (matches src/videos/heist_001_* uniquely) or the full folder name
#   --frames    shift/clip everything to a partial render that starts at frame a (frame a -> 0 in the clip)
#   --out=path  default out/<id>/shots.json
#   --print-total  only print TOTAL (frames) and exit
import glob, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def die(msg):
    sys.exit(f"[short_shots] ERROR: {msg}")


def resolve(base, sid):
    """Full folder name, or a short id resolved through shorts/ (one folder per short; src/videos also holds the
    _cam/_world/... sandbox copies, which must never match)."""
    if os.path.isdir(os.path.join(base, sid)):
        return os.path.join(base, sid)
    hits = [os.path.basename(p) for p in glob.glob(os.path.join(ROOT, "shorts", sid + "_*")) if os.path.isdir(p)]
    if len(hits) != 1:
        die(f"need exactly one folder shorts/{sid} or shorts/{sid}_*, found {hits}")
    if not os.path.isdir(os.path.join(base, hits[0])):
        die(f"no {os.path.relpath(base, ROOT)}/{hits[0]}")
    return os.path.join(base, hits[0])


def evaluate(src):
    for f in ("story.ts", "layout.ts", "beats.ts"):
        if not os.path.isfile(os.path.join(src, f)):
            die(f"missing {src}/{f}")
    esbuild = os.path.join(ROOT, "node_modules", ".bin", "esbuild")
    if not os.access(esbuild, os.X_OK):
        die("node_modules/.bin/esbuild not found (it ships with Remotion; run npm ci in the project, not here)")
    entry = f"""
import * as S from {json.dumps(os.path.join(src, "story.ts"))};
import * as L from {json.dumps(os.path.join(src, "layout.ts"))};
import {{ WORDS }} from {json.dumps(os.path.join(src, "beats.ts"))};
const kick = [];
for (let f = 0; f < S.TOTAL; f++) if (S.kickAt && S.kickAt(f / 30) !== 0) kick.push(f);
console.log(JSON.stringify({{
  TOTAL: S.TOTAL, FLASH_AT: S.FLASH_AT, XFADE: S.XFADE,
  SHOTS: S.SHOTS.map((s) => ({{ id: s.id, a: s.a, b: s.b }})),
  slams: {{ SLAM_PANEL: L.SLAM_PANEL ? L.SLAM_PANEL() : null, SLAM_LEDGER: L.SLAM_LEDGER ? L.SLAM_LEDGER() : null }},
  kickFrames: kick, lastWordEnd: WORDS[WORDS.length - 1].fe,
}}));
"""
    b = subprocess.run([esbuild, "--bundle", "--platform=node", "--format=esm", "--log-level=error",
                        "--external:three", "--external:react", "--external:remotion", "--sourcefile=shots_entry.ts",
                        "--loader=ts"], input=entry, capture_output=True, text=True, cwd=ROOT)
    if b.returncode:
        die("esbuild could not bundle story.ts:\n" + b.stderr)
    r = subprocess.run(["node", "--input-type=module"], input=b.stdout, capture_output=True, text=True, cwd=ROOT)
    if r.returncode:
        die("node could not evaluate story.ts:\n" + r.stderr[-3000:])
    return json.loads(r.stdout.strip().splitlines()[-1])


def runs(frames):
    out = []
    for f in frames:
        if out and f == out[-1][1] + 1:
            out[-1][1] = f
        else:
            out.append([f, f])
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) if "=" in a else (a[2:], "1") for a in sys.argv[1:] if a.startswith("--"))
    if len(args) != 1:
        die("usage: short_shots.py <id> [--frames=a-b] [--out=path] [--print-total]")
    sid = args[0]
    src = resolve(os.path.join(ROOT, "src", "videos"), sid)
    v = evaluate(src)
    T = int(v["TOTAL"])
    if "print-total" in opts:
        print(T)
        return

    shots = [{"id": s["id"], "a": int(s["a"]), "b": int(s["b"])} for s in v["SHOTS"]]
    if shots[0]["a"] != 0 or shots[-1]["b"] != T or any(p["b"] != q["a"] for p, q in zip(shots, shots[1:])):
        die(f"SHOTS do not tile 0..TOTAL={T}: {[(s['a'], s['b']) for s in shots]}")
    xf = {int(k): int(n) for k, n in v["XFADE"].items()}
    xfade = [[s["a"], s["a"] + xf[s["id"]]] for s in shots if xf.get(s["id"])]
    flash = [int(v["FLASH_AT"]), int(v["FLASH_AT"]) + 4]
    kicks = [[a, b + 1] for a, b in runs(v["kickFrames"])]  # [start, start+7]
    slams = {k: x for k, x in v["slams"].items() if x is not None}
    for name, f in slams.items():
        if not any(a == f for a, _ in kicks):
            print(f"[short_shots] WARNING: {name}={f} has no camera kick in kickAt (kicks {kicks})", file=sys.stderr)
    tail = [int(v["lastWordEnd"]), T]
    planned = kicks + [tail]

    lo, hi = 0, T - 1
    if "frames" in opts:
        try:
            lo, hi = (int(x) for x in opts["frames"].split("-"))
        except ValueError:
            die(f"--frames must be a-b, got {opts['frames']!r}")
        if not 0 <= lo <= hi < T:
            die(f"--frames {lo}-{hi} outside 0..{T - 1}")

    def clip(r):  # shift a [a, b] window into clip frames; drop it if it misses the clip
        a, b = r[0] - lo, r[1] - lo
        return None if b < 0 or a > hi - lo else [max(a, 0), min(b, hi - lo + 1)]

    meta = {
        "id": os.path.basename(src), "total": T, "range": [lo, hi], "offset": lo,
        "shots": [{"id": s["id"], "a": max(s["a"] - lo, 0), "b": min(s["b"] - lo, hi - lo + 1)}
                  for s in shots if s["b"] > lo and s["a"] <= hi],
        "xfade": [c for c in map(clip, xfade) if c],
        "planned": [c for c in map(clip, planned) if c],
        "kicks": [c for c in map(clip, kicks) if c],
        "black_tail": clip(tail),
        "slams": slams,
    }
    fl = clip(flash)
    if fl:
        meta["flash"] = fl
    out = opts.get("out") or os.path.join(ROOT, "out", sid, "shots.json")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    json.dump(meta, open(out, "w"), indent=1)
    shown = os.path.relpath(out, ROOT) if os.path.abspath(out).startswith(ROOT + os.sep) else out
    print(f"[short_shots] {shown}: TOTAL {T}, range {lo}-{hi}, {len(meta['shots'])} shots, "
          f"xfade {meta['xfade']}, flash {meta.get('flash')}, kicks {meta['kicks']} {slams}, black tail {meta['black_tail']}")


main()
