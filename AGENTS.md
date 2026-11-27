# Studio rules: finance-loophole animated Shorts

Every agent on this project (Claude, Codex, Antigravity/Gemini) follows this file. `CLAUDE.md` and `GEMINI.md` are links to it.
The full pipeline, measured look targets and gotchas are in `SKILL.md` and `references/`. Those are the source of truth;
this file adds the studio's own rules on top. If something here conflicts with a measured number in `references/reports/`,
stop and ask the coordinator.

## Niche and script formula
Legal corporate exploits, financial heists, tax loopholes and economic glitches. Formula measured from 20 reference shorts
(`references/STYLE_BIBLE.md`):
1. **Hook:** a paradox stated as fact in sentence 1, 10-16 words. No intro, logo, setup or call to action. Voice starts by frame 1-4.
2. **Setting:** 1-2 lines, present tense, a named everyman, concrete numbers.
3. **Escalation:** 3-6 beats. Doubters speak in short in-character lines. 1-2 exaggeration jokes.
4. **Mystery beat:** one "Wait...?" question.
5. **"You see,"** then the real mechanism, explained through an everyday analogy.
6. **Ironic payoff:** 1-2 short sentences. The video ends on the last word.
- Pace: ~3.7 words/s (3.5-4.1), word gaps under 1 s in total, 55-70 s (about 200-260 words).
- Every sentence is illustrated literally. Never narrate what the viewer can already see.
- Facts: every claim is sourced at the top of `SCRIPT.md`. Jokes are real, researched facts. Legal and tax claims need a
  primary source (statute, court ruling, filing, regulator release). Describe what happened; never give tax or legal advice.
- No captions or labels in the video unless the user asks. English only.

## One folder per short, with anti-duplication
- Code and data for short `<id>` (e.g. `heist_001_bank_glitch`) live in `src/videos/<id>/`. That folder holds the copied
  template files, `SCRIPT.md` and `metadata.json`. Register it in `src/Root.tsx`. Composition ids allow only letters,
  digits and `-`, so use the id with `_` replaced by `-`.
- `metadata.json` keys: `id`, `topic`, `paradox_hook` (the exact opening line), `status` (`planned` | `scripted` | `coded` | `rendered`).
- **Before proposing any topic**, read every `src/videos/*/metadata.json` and reject anything with the same story,
  company or mechanism. Also search for existing viral Shorts on the same story and say what you found.
- Voice and audio for a short live in `shorts/<id>/` (`voice.wav`, `words.json`, `audio/`). Renders go to `out/<id>/`.

## Look (measured; numbers in SKILL.md "Look targets")
- **Characters:** 2D cards lit by the scene. Head is a near-round superellipse (h/w ~0.93-0.94) with a plum outline (#241726),
  about 3x thicker on the shadow side. Adults are **3.5 head-heights** tall, legs 1.4 HH, stick limbs ~0.055 W, ink-dot hands.
  Default eyes are lidded and deadpan. No blush, no catchlights. Faces come from the 14 `Expr` entries in toon.ts.
  Perfect circles, chunky bodies or thick limbs read as clip art: do not use them.
- **World:** real 3D geometry with black ink lines on silhouettes, creases and depth jumps. Ink is its own pass BEFORE blur.
  Painted textures with dark seams. Saturated colour, no pure black (non-ink p5 ~0.23), cool or violet shadows (never brown).
- **Lighting follows the story:** warm and bright during the setup, then deep night-blue from "You see". Only `day` and
  `golden` exist in lights.ts so far; a `night` preset is owned by the world sandbox.
- **Camera:** it moves in ~65% of frames. Holds creep in at 0.15-0.35 %/f (0.6 %/f on punch words). Moves are smootherstep
  glides of 18-40 f (~23 f typical), peak <= 25 px/f at 720p. 0-1 hard cuts per video; the camera travels into the next
  moment instead. Impact shakes flip sign every frame and decay over 7 f. Never fly past or inside the subject.
- **Mascot:** Brock Margin, VP of Synergy. Navy puffer vest, white shirt, oversized red tie (#E2452F), chinos, slicked hair,
  aviators. His "You see..." gag is pushing the aviators up. He is built on the measured proportions above.

## Agents split FILES, not just jobs
Each owner works only in its own sandbox copy `src/videos/<id>_<box>/` (entry `src/sandboxes/<box>/index.tsx`) and edits
only its own files:

| box | owner | files |
|---|---|---|
| cam | Lynee (Codex) | story.ts (camera keys, cuts, kicks, DOF table, foreground props) |
| post | Lynee (Codex) | ink.ts, Bridge.tsx, lensblur.ts |
| world | Gemimi (Antigravity) | world.ts, lights.ts, shade.ts, grade.ts |
| mat | Qiqi (Antigravity) | paint.ts, build.ts, public/ assets |
| char | Lychee (Claude) | toon.ts, cast.ts, cardshade.ts |
| script, facts, audio, merges, verification | coordinator | SCRIPT.md, metadata.json, shorts/<id>/, src/Root.tsx |

- Only the coordinator merges, with `python3 scripts/bridge_merge.py <boxes>`. It backs main up to `backup/` and copies
  owned files only. After every merge: `npm run typecheck`, then re-sync every sandbox from main.
- Contracts between owners are exported constants (`NOINK`, `dofAt`, `FOREGROUND`, `LIGHTS`, `LOOK`, ...). Changing one
  means telling every owner that reads it.
- Never commit, push or merge on your own. Report what you changed, which files, and the stills that prove it.

## Measure, don't opine
- Stills before any video: `npm run stills -- out/<id>/<box>/x_ 100,400 0.5`
  (`BRIDGE_ENTRY=src/sandboxes/<box>/index.tsx` for a sandbox).
- Side-by-side with the reference: `python3 scripts/sbs_sheet.py out.jpg --ours a.jpg b.jpg --ref references/frames/...`
- Frame QA after a render: `python3 scripts/short_qa.py <mp4> out/<id>/qa out/<id>/shots.json`
- Report numbers (luma, saturation, px/f, frame numbers), not adjectives. Reference frames under `references/` are
  private study material: never upload or publish them, and never copy their stories, characters or shots.

## Commands and disk
- `npm run typecheck` | `npm run compositions` | `npm run render -- <Comp> out/<id>/x.mp4 [--frames=a-b] [--scale=0.5]`
  | `npm run stills -- ...` | `npm run studio` | `npm run clean-tmp`
- All of them run through `scripts/with-tmp.sh`, which keeps Remotion bundles in `$REMOTION_TMP`
  (default `~/.cache/remotion-tmp`) and refuses to start under 15 GB free. Each bundle copies `public/`, so run
  `npm run clean-tmp` when no render is running. The disk is small (about 40 GB free).
- WebGL renders use ANGLE and system Chrome (`remotion.config.ts`; override with `CHROME_PATH`).
- Final export: `--scale 1.3333` (1440x2560), `--codec h264 --crf 16`, then mux the audio with `-map 0:v:0 -map 1:a:0`.

## Voice
ElevenLabs through the ElevenLabs MCP server (user scope, signed in; no API key in files). The **default narrator is in
`shorts/voice_preset.json`**: Mark (voice_id `3jR9BuQAOPMWUjWpi0ll`) on `eleven_v4`, stability 0.35, a few audio tags,
then post: cap pauses (silenceremove 0.15 s -> 0.08 s) and a pitch-preserving atempo toward 3.7 words/s, capped at x1.15 (clarity first: the client rejected a x1.24 stretch).
Word timings (`words.json`) are taken from the FINAL processed `voice.wav` (speech-to-text with word timestamps), never
from the raw take, then hand-checked. Everything visual is timed to `words.json`. Mix: music +3 dB, SFX -6 dB, voice
unchanged, about -14 LUFS.
