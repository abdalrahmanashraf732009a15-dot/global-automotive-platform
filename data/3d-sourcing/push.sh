#!/bin/bash
set -e
R=/home/sandbox/repo
D=$R/data/3d-sourcing
mkdir -p $D/tools/lib $R/tools/3d-sourcing/render
cp /home/sandbox/work/3d/{gen-audit.json,generation-fix.json,gen-audit.mjs,apply-gen.mjs,visual-audit.mjs,cars.json,state.json,pipeline.mjs,build-cars.mjs,cycle.sh,push.sh,RUNNING.md,lods.mjs,manifest.mjs,report.mjs,upload.mjs,notfound.mjs,stats.mjs,prioritise.mjs,fixscale.mjs,throttle-observations.md,catalogue-manifest.json,report.json,not-found.json,not-found.md,stats.json,egypt-demand.json,gates.json,gates-table.md,disk-manifest.json,inventory.mjs,audit-gates.mjs,finalreport.mjs,final-report.md,gate.mjs,brand.mjs,licence.mjs,score.mjs} $D/ 2>/dev/null || true
mkdir -p $D/renders && cp /home/sandbox/work/3d/out/*_hero.jpg /home/sandbox/work/3d/out/*_inside.jpg $D/renders/ 2>/dev/null || true
cp /home/sandbox/work/3d/lib/*.mjs $D/tools/lib/
cp /home/sandbox/work/3d/render/{page.html,render.mjs} $R/tools/3d-sourcing/render/
cd $R
git add -A data/3d-sourcing tools/3d-sourcing
git commit -qm "data(3d): sourcing state ${1:-update}" || exit 0
GH="$(cat /home/sandbox/.vault/github-fine-grained-token-global-automotive-platform-d42ca0/password)"
git push -q "https://x-access-token:${GH}@github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform.git" HEAD:feat/m2-3d-catalogue-1000 2>&1 | sed "s/${GH}/***/g"
echo pushed
