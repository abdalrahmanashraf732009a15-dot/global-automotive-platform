#!/bin/bash
# one work cycle, hard-capped to ~105s: search cars, then download+render pending models
cd /home/sandbox/work/3d
exec 9>/tmp/pipe.lock
flock -w 110 9
start=$(date +%s)
node pipeline.mjs --stage A --deadline 24 --max 4 2>>logs/cycle.log | tail -1
el=$(($(date +%s)-start))
B=$((100-el)); [ $B -lt 45 ] && B=45
node pipeline.mjs --stage B --deadline $B --max 20 2>>logs/cycle.log | tail -1
