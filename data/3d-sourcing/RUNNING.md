# 3D catalogue — run notes (live)

Working dir: `/home/sandbox/work/3d` (workspace box). Repo clone: `/home/sandbox/repo`, branch
`feat/m2-3d-catalogue-1000`, pushed with `./push.sh "msg"`.

## Loop
    cd /home/sandbox/work/3d && ./cycle.sh        # ~95s: stage A (search cars) then stage B (download/render models)
- `state.json` is written after every model (atomic rename). `cars.json` is the target list (500 main + 35 enthusiast).
- Stage A: 3 Sketchfab queries per car, licence + name gate, GLB sizes for the top 10 by face count,
  then one or two generation buckets (split at the largest year gap >= 3 with >= 2 candidates on each side).
- Stage B: candidates sorted by (not a performance variant, then size desc), so the largest file wins among
  the cars that are the model people actually drive. Download, GLB JSON check (textures, livery names),
  render (1600x1000 studio hero + interior view), pixel gates, accept or step down.

## Rules encoded
- Licences: CC0, CC Attribution, CC Attribution-ShareAlike only.
- Geometry-only exports (0 textures) are rejected before any render.
- Performance variants (AMG, GR, M, Type R, Nismo, TRD, Z71, Trail Boss, Raptor, STI...) sort last.
- Model years 2010-2027 for the main tier; undated models stay eligible.
- Enthusiast tier (pre-2010) is single-generation, ordered by scene strength.

## Known issues / next
- A cycle sometimes overruns its 92s budget (a render that starts late runs to its own timeout). State is
  always saved, so nothing is lost; the next cycle resumes. Do not chase this before throughput matters.
- Not built yet: LOD builder (gltf-transform), manifest builder (id, licence, attribution, tier, render,
  baseUrl/URL, sha256), HF Hub upload, studio wiring.
- Hosting decision: Hugging Face public dataset repo; manifest supports a configured baseUrl or absolute URL
  plus sha256 per file. Full meshes stay local. Needs a HF write token (requested from the owner).

## LODs and manifest
    node lods.mjs --deadline 80        # builds <id>.high/.medium/.low.glb into models/ for accepted models
    node manifest.mjs                  # writes catalogue-manifest.json (licence, attribution, renders, sha256)
- LODs are meshopt-compressed, centred with the wheels on y=0, textures as WebP (2048/1024/512).
- Verified: toyota-camry--new.low.glb (17.7k tris, 1.0 MB) still renders as a correct Camry with interior.
- Hosting: Hugging Face public dataset repo; CATALOGUE_BASE_URL env var sets the manifest baseUrl.
