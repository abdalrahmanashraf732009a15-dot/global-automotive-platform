#!/bin/bash
# one work cycle, hard-capped by the caller: keep the model backlog short, else keep searching cars
cd /home/sandbox/work/3d
exec 9>/tmp/pipe.lock
flock -w 110 9
PEND=$(python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for m in s['models'].values() if m['status']=='pending'))")
if [ "$PEND" -lt 6 ]; then
  node pipeline.mjs --stage A --deadline 26 --max 3 2>>logs/cycle.log | tail -1
fi
node pipeline.mjs --stage B --deadline 78 --max 20 2>>logs/cycle.log | tail -1
