#!/bin/bash
# sheet.sh out.png a.png b.png ... : side by side at half size (540 wide each)
out=$1; shift; n=$#; inputs=(); f=""
for i in $(seq 0 $((n-1))); do inputs+=(-i "$1"); f+="[$i:v]scale=540:-1[s$i];"; shift; done
for i in $(seq 0 $((n-1))); do f+="[s$i]"; done
ffmpeg -v error -y "${inputs[@]}" -filter_complex "${f}hstack=inputs=$n" "$out" < /dev/null
