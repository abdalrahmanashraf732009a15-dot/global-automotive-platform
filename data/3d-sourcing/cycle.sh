#!/bin/bash
# one work cycle, hard-capped by the caller: keep the model backlog short, else keep searching cars
cd /home/sandbox/work/3d
exec 9>/tmp/pipe.lock
flock -w 110 9
COOL=$(python3 -c "
import json,time
s=json.load(open('state.json'))
u=s.get('cooldownUntil') or 0
print(1 if u*1 > time.time()*1000 else 0)")
if [ "$COOL" = "1" ]; then
  node pipeline.mjs --stage A --deadline 25 --max 40 2>>logs/cycle.log | tail -1
  node lods.mjs --deadline 70 2>>logs/lods.log | tail -1
  exit 0
fi
PEND=$(python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for m in s['models'].values() if m['status']=='pending'))")
if [ "$PEND" -lt 6 ]; then
  node pipeline.mjs --stage A --deadline 26 --max 3 2>>logs/cycle.log | tail -1
fi
node pipeline.mjs --stage B --deadline 78 --max 20 2>>logs/cycle.log | tail -1
