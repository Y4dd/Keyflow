#!/usr/bin/env sh
# Rebuilds public/samples/piano/ (P4-T10, P4-T15) from Salamander Grand Piano V3 by Alexander Holm
# (CC BY 3.0, src/assets/LICENSES.md): its sample every minor third over 36-96 (named in scientific
# pitch, C4 = 60, at natural tuning: no tune offsets), layers v10 and v13, the SFZ's own for
# velocities 73-80 and 97-104, where the prompts' 0.6 and 0.8 fall. Each sample's first 4 s
# (prompts hold a note 2 s at most, plus a 1 s release) with a 0.5 s fade out, MP3 at 128 kbps,
# kept at its own 48 kHz and named by its MIDI note.
# The FLACs are downloaded to a temp folder and never kept. Needs curl, awk and ffmpeg.
# Run from the repo root: sh scripts/encode-piano.sh
set -eu
SAL=https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/3382bf9496bba2486f5ab0de55a264d1dfc38404
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
# keep in step with GRAND_PIANO's notes in src/audio/presets/index.ts
NOTES="36 39 42 45 48 51 54 57 60 63 66 69 72 75 78 81 84 87 90 93 96"
for vel in 10 13; do
  out=public/samples/piano/salamander/v$vel
  mkdir -p "$out"
  for midi in $NOTES; do
    name=$(awk -v n="$midi" 'BEGIN {
      split("A C D# F#", names, " "); print names[(n - 21) % 12 / 3 + 1] int(n / 12) - 1 }')
    curl -sfL "$SAL/Samples/$(printf %s "$name" | sed 's/#/%23/')v$vel.flac" -o "$TMP/$midi.flac"
    len=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/$midi.flac")
    end=$(awk -v d="$len" 'BEGIN { print (d < 4 ? d : 4) - 0.5 }')
    ffmpeg -loglevel error -y -i "$TMP/$midi.flac" -t 4 -af "afade=t=out:st=$end:d=0.5" \
      -b:a 128k "$out/$midi.mp3"
    echo "$out/$midi.mp3 <- ${name}v$vel"
  done
done
