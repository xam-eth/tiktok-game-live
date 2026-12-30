#!/usr/bin/env python3
"""Embed model .glb + audio sebagai base64 di file .js teks.

Jalur push GitHub connector hanya menerima file teks UTF-8, jadi aset
biner ditanam sebagai base64 (pola art-data.js v0.2). Sumber aset tetap
versi Godot/Blender di ~/workspace/monster-raid-live-godot/ (tidak diubah).
SFX WAV dikompresi ke OGG mono agar ukuran halaman wajar untuk Browser Source.
"""
import base64, pathlib, subprocess, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
GODOT = pathlib.Path.home() / "workspace/monster-raid-live-godot"

def b64(p: pathlib.Path) -> str:
    return base64.b64encode(p.read_bytes()).decode()

models = {
    "arena": GODOT / "assets/models/arena.glb",
    "dragon": GODOT / "assets/models/shadow_dragon.glb",
    "guardian": GODOT / "assets/models/guardian.glb",
    "minion": GODOT / "assets/models/minion.glb",
}
for k, pth in models.items():
    (ROOT / f"js/model-{k}.js").write_text(
        f"// Model Blender {k} base64 .glb — tools/embed_assets.py\n"
        f"window.MRL_MODELS = window.MRL_MODELS || {{}};\n"
        f'window.MRL_MODELS.{k} = "{b64(pth)}";\n')

music = {n: GODOT / f"assets/audio/music/music_{n}_loop.ogg"
         for n in ("summoning", "battle", "rage")}
sfx = {}
with tempfile.TemporaryDirectory() as td:
    for wav in sorted((GODOT / "assets/audio/sfx").glob("*.wav")):
        ogg = pathlib.Path(td) / (wav.stem + ".ogg")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav),
                        "-ac", "1", "-c:a", "libvorbis", "-q:a", "3", str(ogg)],
                       check=True)
        sfx[wav.stem.replace("sfx_", "")] = b64(ogg)

for k, pth in music.items():
    (ROOT / f"js/audio-music-{k}.js").write_text(
        f"// Musik {k} base64 OGG — tools/embed_assets.py\n"
        "window.MRL_AUDIO = window.MRL_AUDIO || {music:{},sfx:{}};\n"
        f'window.MRL_AUDIO.music.{k} = "{b64(pth)}";\n')
body = "".join(f'  {k}: "{v}",\n' for k, v in sfx.items())
(ROOT / "js/audio-sfx.js").write_text(
    "// SFX base64 OGG — tools/embed_assets.py\n"
    "window.MRL_AUDIO = window.MRL_AUDIO || {music:{},sfx:{}};\n"
    "Object.assign(window.MRL_AUDIO.sfx, {\n" + body + "});\n")
print("embed terpecah per file <1MB selesai")
