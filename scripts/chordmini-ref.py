# P9-T3: librosa's reference for the chord-model spike (tests/e2e/chord-model-local.spec.ts):
# librosa.load at 22050 Hz (mean downmix), librosa.cqt as the model was trained, ChordNet on ORT CPU.
# Writes <out>/<stem>.{pcm,feat,logits}.f32 and .idx.i32, local only (never committed). Run:
#   uv run --no-project --python 3.12 --with librosa==0.11.0 --with onnxruntime python -I \
#     scripts/chordmini-ref.py local/songs local/chordmini/ref local/chordmini
import sys, os, json
import numpy as np, librosa, onnxruntime as ort
songs, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
sess = ort.InferenceSession(os.path.join(model, 'chordnet.onnx'), providers=['CPUExecutionProvider'])
def chords(F):
    T = F.shape[0]; W = -(-T // 108); R = -(-W // 16)
    x = np.zeros((R * 16 * 108, 144), np.float32); x[:T] = F
    x = x.reshape(R * 16, 108, 144)
    L = np.concatenate([sess.run(None, {'features': x[r*16:(r+1)*16]})[0] for r in range(R)]).reshape(-1, 108, 170)
    S = np.zeros_like(L)
    for o in range(-4, 5):
        lo, hi = max(0, -o), min(108, 108 - o)
        S[:, lo:hi] += L[:, lo + o:hi + o]
    return S.reshape(-1, 170)[:T].argmax(1).astype(np.int32), L.reshape(-1, 170)[:T]
for name in json.load(open(os.path.join(songs, 'songs.json'))):
    f = name['file']; stem = os.path.splitext(f)[0]
    y, sr = librosa.load(os.path.join(songs, f), sr=22050, mono=True)
    C = librosa.cqt(y, sr=22050, hop_length=2048, fmin=librosa.note_to_hz('C1'), n_bins=144, bins_per_octave=24)
    F = np.log(np.abs(C) + 1e-6).T.astype(np.float32)
    idx, L = chords(F)
    y.astype(np.float32).tofile(os.path.join(out, stem + '.pcm.f32'))
    F.tofile(os.path.join(out, stem + '.feat.f32'))
    idx.tofile(os.path.join(out, stem + '.idx.i32'))
    L.astype(np.float32).tofile(os.path.join(out, stem + '.logits.f32'))
    print(stem, len(y), F.shape)
