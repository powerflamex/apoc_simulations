#!/usr/bin/env bash
# check.sh out.png cols video t1 t2 ... : pulls the frames at those video times from the rendered video and tiles them
# (270x480 each) into one sheet, for checking the render itself rather than stills.
out=$1; cols=$2; vid=$3; shift 3
tmp=$(mktemp -d)
i=0
for t in "$@"; do ffmpeg -loglevel error -y -nostdin -ss "$t" -i "$vid" -frames:v 1 -vf scale=270:480 "$tmp/f$(printf %03d $i).png"; i=$((i+1)); done
n=$i; rows=$(( (n + cols - 1) / cols ))
ffmpeg -loglevel error -y -nostdin -framerate 1 -i "$tmp/f%03d.png" -vf "tile=${cols}x${rows}" -frames:v 1 "$out"
rm -rf "$tmp"
