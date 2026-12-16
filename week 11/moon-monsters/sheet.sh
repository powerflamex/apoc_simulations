#!/bin/bash
# usage: bash sheet.sh out.png cols a.png b.png ... (in stills/): a contact sheet, each frame 360x640
out=$1; cols=$2; shift 2
n=$#; args=(); fc=""; lay=""
i=0
for f in "$@"; do args+=(-i "$f"); fc+="[$i]scale=360:640[v$i];"; lay+="$(( (i % cols) * 360 ))_$(( (i / cols) * 640 ))|"; i=$((i+1)); done
for ((j=0;j<n;j++)); do fc+="[v$j]"; done
fc+="xstack=inputs=$n:layout=${lay%|}"
ffmpeg -y -loglevel error "${args[@]}" -filter_complex "$fc" "$out"
