#!/usr/bin/env sh
# Rebuilds public/samples/piano/ (P4-T10, P4-T15) from Splendid Grand Piano (public domain) and
# Salamander Grand Piano (CC BY 3.0, below; both in src/assets/LICENSES.md). Splendid: its Mp and
# MF layers, each sample's first 4 s (prompts hold a note 2 s at most, plus a 0.7 s release) with
# a 0.5 s fade out, MP3 at 128 kbps, named by its MIDI note. Each note's file is the one the layer's SFZ map (Data/<layer>.txt) gives its pitch_keycenter,
# as the file names' octaves read one low and MF.txt mixes `MF` and `Mf` names.
# The FLACs are downloaded to a temp folder and never kept. Needs curl, awk and ffmpeg.
# Run from the repo root: sh scripts/encode-piano.sh
set -eu
SHA=1c595d827b7fd7f0be3134aaed0f90b3662a09cf
RAW=https://raw.githubusercontent.com/sfzinstruments/SplendidGrandPiano/$SHA
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
# Keycenters putting every key of 36-96 within a semitone of one; keep in step with PIANO_NOTES
# in src/audio/presets/index.ts.
NOTES="37 40 43 45 48 50 53 56 59 62 65 67 69 72 74 77 80 83 86 89 92 95"
for layer in MP:mp MF:mf; do
  sfz=${layer%%:*}
  out=public/samples/piano/${layer#*:}
  mkdir -p "$out"
  curl -sfL "$RAW/Data/$sfz.txt" -o "$TMP/$sfz.txt"
  for midi in $NOTES; do
    name=$(awk -v n="$midi" '{
      for (i = 1; i <= NF; i++) if ($i ~ /^pitch_keycenter=/) k = substr($i, 17) + 0
      if (k == n && match($0, /sample=[^.]*/)) { print substr($0, RSTART + 7, RLENGTH - 7); exit }
    }' "$TMP/$sfz.txt")
    [ -n "$name" ] || { echo "no $sfz sample for $midi" >&2; exit 1; }
    url=$(printf %s "$name" | sed 's/#/%23/; s/ /%20/g')
    curl -sfL "$RAW/Samples/$url.flac" -o "$TMP/$midi.flac"
    len=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/$midi.flac")
    end=$(awk -v d="$len" 'BEGIN { print (d < 4 ? d : 4) - 0.5 }')
    ffmpeg -loglevel error -y -i "$TMP/$midi.flac" -t 4 -af "afade=t=out:st=$end:d=0.5" \
      -b:a 128k "$out/$midi.mp3"
    echo "$out/$midi.mp3 <- $name"
  done
done

# Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0, src/assets/LICENSES.md, P4-T15): its
# sample every minor third over 36-96 (named in scientific pitch, C4 = 60, at natural tuning: no
# tune offsets), layers v10 and v13, the SFZ's own for velocities 73-80 and 97-104, where the
# prompts' 0.6 and 0.8 fall. Same trim, fade and bitrate; kept at its own 48 kHz.
SAL=https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/3382bf9496bba2486f5ab0de55a264d1dfc38404
# keep in step with SALAMANDER_NOTES in src/audio/presets/index.ts
SAL_NOTES="36 39 42 45 48 51 54 57 60 63 66 69 72 75 78 81 84 87 90 93 96"
for vel in 10 13; do
  out=public/samples/piano/salamander/v$vel
  mkdir -p "$out"
  for midi in $SAL_NOTES; do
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
