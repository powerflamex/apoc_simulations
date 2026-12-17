#!/usr/bin/env bash
# sheet.sh out.png cols t1 t2 ... : tiles stills/t_*.png (by video time) into one contact sheet, 270x480 each
out=$1; cols=$2; shift 2
args=(); n=0
for t in "$@"; do f=$(ls stills | grep -E "^t_0*${t}\.png$" | head -1); [ -n "$f" ] && args+=(-i "stills/$f") && n=$((n+1)); done
f=""; for i in $(seq 0 $((n-1))); do f="$f[$i:v]scale=270:480[s$i];"; done
ins=""; for i in $(seq 0 $((n-1))); do ins="$ins[s$i]"; done
rows=$(( (n + cols - 1) / cols ))
lay=""; for i in $(seq 0 $((n-1))); do c=$((i % cols)); r=$((i / cols)); lay="$lay${lay:+|}$((c*270))_$((r*480))"; done
ffmpeg -loglevel error -y "${args[@]}" -filter_complex "${f}${ins}xstack=inputs=$n:layout=$lay:fill=black" "$out"
