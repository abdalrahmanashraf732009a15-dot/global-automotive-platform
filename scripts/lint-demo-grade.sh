#!/usr/bin/env bash
# A published 3D model needs a grade decision on file, and a demo-grade model may never
# be published (orders 014 and 023 B.3).
#
# The supervisor graded the WP7 selections: Honda Civic Type R 2023 is catalog-grade and
# may be published; the Lexus RX500h and the Nissan Patrol VTC 2019 are demo-grade and may
# only appear in an internal demo. This lint reads apps/web/src/data/3d/models.json and
# cross-checks it against docs/licenses/3d-decisions.json:
#
#   * a model marked published with grade catalog-grade must have a matching decision
#     record with the same uid, grade and use, or the lint fails;
#   * a demo-grade model marked published always fails;
#   * a model with a grade or a use that is not one of the two allowed values fails;
#   * a decision record with no model, or a model with no decision record, fails.
#
# apps/web/src/data/3d/models.json is a review manifest for this gate, not the publish
# switch itself: the studio page does not read it yet, so nothing ships on the strength of
# this file alone.
set -euo pipefail

MODELS="apps/web/src/data/3d/models.json"
DECISIONS="docs/licenses/3d-decisions.json"

for file in "$MODELS" "$DECISIONS"; do
  if [ ! -f "$file" ]; then
    echo "lint-demo-grade: $file is missing" >&2
    exit 1
  fi
done

python3 - "$MODELS" "$DECISIONS" <<'PY'
import json
import sys
from pathlib import Path

models_path, decisions_path = Path(sys.argv[1]), Path(sys.argv[2])
models = json.loads(models_path.read_text()).get("models") or []
decisions = json.loads(decisions_path.read_text()).get("decisions") or []

GRADES = {"catalog-grade", "demo-grade"}
USES = {"published", "internal-demo"}

if not models:
    print(f"lint-demo-grade: {models_path} lists no models", file=sys.stderr)
    sys.exit(1)

by_uid = {record.get("uid"): record for record in decisions}
problems = []

for model in models:
    label = f"{model.get('brand')} {model.get('model')} ({model.get('uid', 'no uid')})"
    grade, use, uid = model.get("grade"), model.get("use"), model.get("uid")
    if grade not in GRADES:
        problems.append(f"{label}: grade {grade!r} is not one of {sorted(GRADES)}")
    if use not in USES:
        problems.append(f"{label}: use {use!r} is not one of {sorted(USES)}")
    if grade == "demo-grade" and use == "published":
        problems.append(f"{label}: demo-grade model marked published - a demo model may not ship")
    record = by_uid.get(uid)
    if record is None:
        problems.append(f"{label}: no record in {decisions_path} for this uid")
        continue
    if record.get("grade") != grade:
        problems.append(
            f"{label}: models.json says grade {grade!r} but the decision says {record.get('grade')!r}"
        )
    if record.get("use") != use:
        problems.append(
            f"{label}: models.json says use {use!r} but the decision says {record.get('use')!r}"
        )
    if use == "published" and grade != "catalog-grade":
        problems.append(f"{label}: only a catalog-grade model may be published")

model_uids = {model.get("uid") for model in models}
for uid, record in by_uid.items():
    if uid not in model_uids:
        problems.append(f"{record.get('brand')} {record.get('model')} ({uid}): decision with no model entry")

for line in problems:
    print(f"lint-demo-grade: {line}", file=sys.stderr)
if problems:
    sys.exit(1)

published = [m for m in models if m.get("use") == "published"]
demo = [m for m in models if m.get("grade") == "demo-grade"]
print(
    f"lint-demo-grade: ok - {len(models)} models, {len(decisions)} decisions, "
    f"{len(published)} published, {len(demo)} demo-grade (none published)"
)
PY
