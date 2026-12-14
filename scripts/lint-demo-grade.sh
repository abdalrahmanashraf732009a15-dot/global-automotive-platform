#!/usr/bin/env bash
# A demo-grade 3D model may never be published (order 015 B.3).
#
# The supervisor graded the WP7 selections: Honda Civic Type R 2023 is catalog-grade and
# may be published; the Lexus RX500h and the Nissan Patrol VTC 2019 are demo-grade and may
# only appear in an internal demo. This lint reads apps/web/src/data/3d/models.json and
# fails when a demo-grade model is marked published, or when a model carries a grade or a
# use value that is not one of the two allowed.
set -euo pipefail

MODELS="apps/web/src/data/3d/models.json"

if [ ! -f "$MODELS" ]; then
  echo "lint-demo-grade: $MODELS is missing" >&2
  exit 1
fi

python3 - "$MODELS" <<'PY'
import json
import sys
from pathlib import Path

path = Path(sys.argv[1])
data = json.loads(path.read_text())
models = data.get("models") or []
if not models:
    print(f"lint-demo-grade: {path} lists no models", file=sys.stderr)
    sys.exit(1)

GRADES = {"catalog-grade", "demo-grade"}
USES = {"published", "internal-demo"}

problems = []
for model in models:
    label = f"{model.get('brand')} {model.get('model')} ({model.get('uid', 'no uid')})"
    grade = model.get("grade")
    use = model.get("use")
    if grade not in GRADES:
        problems.append(f"{label}: grade {grade!r} is not one of {sorted(GRADES)}")
    if use not in USES:
        problems.append(f"{label}: use {use!r} is not one of {sorted(USES)}")
    if grade == "demo-grade" and use == "published":
        problems.append(f"{label}: demo-grade model marked published - a demo model may not ship")

for line in problems:
    print(f"lint-demo-grade: {line}", file=sys.stderr)
if problems:
    sys.exit(1)

published = [m for m in models if m.get("use") == "published"]
demo = [m for m in models if m.get("grade") == "demo-grade"]
print(
    f"lint-demo-grade: ok - {len(models)} models, {len(published)} published, "
    f"{len(demo)} demo-grade (none published)"
)
PY
