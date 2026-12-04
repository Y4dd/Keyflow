#!/usr/bin/env sh
# Rebuilds public/samples/piano/ (P4-T10) from Splendid Grand Piano's Mp layer (public domain,
# src/assets/LICENSES.md): each sample's first 8 s, a 1 s fade out, MP3 at 96 kbps, named by its
# MIDI note (the SFZ's pitch_keycenter in Data/MP.txt; the file names' octaves read one low).
# The FLACs are downloaded to a temp folder and never kept. Needs curl and ffmpeg.
# Run from the repo root: sh scripts/encode-piano.sh
set -eu
SHA=1c595d827b7fd7f0be3134aaed0f90b3662a09cf
OUT=public/samples/piano
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
# MIDI note:sample name. A note every 3 semitones or so over the keyboard's 36-96 (the nearest
# keycenter Mp has); keep in step with GRAND_PIANO.notes in src/audio/presets/index.ts.
for pair in 37:C#1 40:E1 43:G1 47:B1 50:D2 53:F2 56:G#2 59:B2 62:D3 65:F3 69:A3 72:C4 76:E4 \
  79:G4 82:A#4 85:C#5 88:E5 91:G5 94:A#5; do
  midi=${pair%%:*}
  name=$(printf %s "${pair#*:}" | sed 's/#/%23/')
  curl -sfL "https://raw.githubusercontent.com/sfzinstruments/SplendidGrandPiano/$SHA/Samples/Mp%20$name.flac" -o "$TMP/$midi.flac"
  ffmpeg -loglevel error -y -i "$TMP/$midi.flac" -t 8 -af afade=t=out:st=7:d=1 -b:a 96k "$OUT/$midi.mp3"
done
ls -l "$OUT"
