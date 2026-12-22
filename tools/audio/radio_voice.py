#!/usr/bin/env python3
"""Turn clean speech recordings into Pinefall's field-radio "Dispatch" clips.

    python tools/audio/radio_voice.py RAW_DIR public/world/voices

Every RAW_DIR/<name>.mp3 becomes <out>/dispatch-<name>.mp3: band-limited like a
handheld, lightly overdriven, with a static bed and squelch tones either side.
Needs numpy, scipy and soundfile (libsndfile 1.1+ for MP3).
"""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

SR = 22050


def band(x, low=330, high=3300, order=4):
    return sosfilt(butter(order, [low, high], "bandpass", fs=SR, output="sos"), x)


def radio(voice, rng):
    voice = band(voice)
    voice /= np.abs(voice).max() or 1
    voice = np.tanh(2.6 * voice) / np.tanh(2.6)
    voice = band(voice, 300, 3600, 2) * .62

    def seconds(s):
        return np.zeros(int(SR * s))

    t = np.arange(int(SR * .075)) / SR
    beep = np.sin(2 * np.pi * 1320 * t) * np.minimum(1, np.minimum(t, t[::-1]) / .006) * .2
    click = band(rng.standard_normal(int(SR * .03)), 900, 4000) * np.linspace(1, 0, int(SR * .03)) * .35
    tail = np.arange(int(SR * .2)) / SR
    squelch = band(rng.standard_normal(tail.size), 700, 4200) * np.minimum(1, tail / .008) * np.exp(-tail * 17) * .34
    out = np.concatenate([click, beep, seconds(.07), voice, seconds(.05), squelch, seconds(.05)])
    hiss = band(rng.standard_normal(out.size), 500, 3200) * .0085
    crackle = np.zeros(out.size)
    spots = rng.integers(0, out.size, max(1, out.size // 2600))
    crackle[spots] = rng.uniform(-.09, .09, spots.size)
    out = out + hiss + band(crackle, 800, 4000)
    return out * (.82 / np.abs(out).max())


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    for path in sorted(source.glob("*.mp3")):
        x, rate = sf.read(path, always_2d=True)
        x = x.mean(axis=1)
        loud = np.flatnonzero(np.abs(x) > .012)
        x = x[max(0, loud[0] - rate // 20): loud[-1] + rate // 8]
        x = resample_poly(x, SR, rate)
        out = radio(x, np.random.default_rng(sum(path.stem.encode())))
        name = target / f"dispatch-{path.stem}.mp3"
        sf.write(name, out, SR, format="MP3", subtype="MPEG_LAYER_III", compression_level=.6)
        print(f"{name.name:28} {out.size / SR:5.1f}s {name.stat().st_size / 1024:6.1f} KB")


if __name__ == "__main__":
    main()
