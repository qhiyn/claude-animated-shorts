# heist_001 Assets

Foreground framing props exported as compact binary GLBs (`KIT_FILES` in `build.ts`, keyed by basename):
- `fg_bollard.glb` — cast-iron mooring bollard with coiled hemp rope (~58 KB)
- `fg_crate.glb` — wooden shipping crate with battens, diagonal braces & iron corners (~45 KB)
- `fg_pallet.glb` — 3 stacked wooden shipping pallets (~98 KB)
- `fg_cone.glb` — safety orange & white reflective traffic cone (~38 KB)

Port set geometry (concrete quay, bollards, cranes, containers, lamp posts, 72 m ro-ro cargo ship + stern ramp, 64 generic white cargo vans, processing shed, 40-seat pile, customs booth/barrier, desk) is built procedurally in `src/videos/heist_001_chicken_tax_vans_mat/build.ts` with hand-painted Canvas2D textures in `paint.ts`.

Total `public/heist_001/` size is ~244 KB (well under the 30 MB budget). All geometry and textures are original studio assets (no third-party copyrighted material or logos).
