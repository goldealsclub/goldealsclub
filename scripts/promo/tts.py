#!/usr/bin/env python3
"""
Voix off de la vidéo de présentation (Piper, voix française « siwis », CC BY 4.0).

Entrée (stdin) : JSON [{"id": "s1", "text": "..."}, ...]
Sortie : un WAV par phrase dans <dossier>, et sur stdout le JSON {"s1": durée_en_s, ...}.

Usage : python3 tts.py <modele.onnx> <dossier> [length_scale]
"""
import json
import os
import sys
import wave

from piper import PiperVoice, SynthesisConfig


def main() -> None:
    model, out_dir = sys.argv[1], sys.argv[2]
    length_scale = float(sys.argv[3]) if len(sys.argv) > 3 else 0.95
    os.makedirs(out_dir, exist_ok=True)
    voice = PiperVoice.load(model)
    cfg = SynthesisConfig(length_scale=length_scale, noise_scale=0.6, noise_w_scale=0.7)
    durations = {}
    for line in json.load(sys.stdin):
        path = os.path.join(out_dir, f"{line['id']}.wav")
        with wave.open(path, "wb") as w:
            voice.synthesize_wav(line["text"], w, syn_config=cfg)
        with wave.open(path, "rb") as r:
            durations[line["id"]] = r.getnframes() / r.getframerate()
    print(json.dumps(durations))


if __name__ == "__main__":
    main()
