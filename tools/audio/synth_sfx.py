#!/usr/bin/env python3
"""Synthesise Pinefall's sound effects and ambience from scratch.

    python tools/audio/synth_sfx.py public/world/sfx

No samples or services: everything is built from noise and sine waves. Loops are
periodic and written with a short repeat on the end, so the player can loop the
region [LEAD, LEAD + period] without a click whatever delay the MP3 encoder adds.
Needs numpy, scipy and soundfile (libsndfile 1.1+ for MP3).
"""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

SR = 22050
TAU = 2 * np.pi


def times(seconds):
    return np.arange(int(SR * seconds)) / SR


def noise(rng, n):
    return rng.standard_normal(n)


def band(x, low, high, order=2):
    return sosfilt(butter(order, [low, high], "bandpass", fs=SR, output="sos"), x)


def low(x, cut, order=2):
    return sosfilt(butter(order, cut, "lowpass", fs=SR, output="sos"), x)


def periodic_noise(rng, n, centre, width):
    """Noise shaped in the frequency domain, which makes it loop exactly."""
    spectrum = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spectrum *= 1 / (1 + ((f - centre) / width) ** 4)
    spectrum[f < 40] = 0
    y = np.fft.irfft(spectrum, n)
    return y / np.abs(y).max()


def swell(rng, n, cycles=(1, 2, 3, 5)):
    """Slow 0..1 movement that returns to where it started at the loop point."""
    phase = np.arange(n) / n
    y = sum(np.sin(TAU * (k * phase + rng.random())) / k for k in cycles)
    return (y - y.min()) / (y.max() - y.min())


def place(bed, clip, at):
    """Mix a clip into a loop, wrapping anything that runs past the end."""
    idx = (np.arange(clip.size) + int(at * SR)) % bed.size
    np.add.at(bed, idx, clip)


def chirp(start, end, length, warble=0.0, rate=30.0):
    t = times(length)
    freq = start * (end / start) ** (t / length) * (1 + warble * np.sin(TAU * rate * t))
    env = np.sin(np.pi * np.minimum(1, t / length)) ** 1.7
    phase = TAU * np.cumsum(freq) / SR
    return (np.sin(phase) + .18 * np.sin(2 * phase)) * env


def bird(rng, kind):
    """A short phrase from one of four made-up songbirds."""
    out = np.zeros(int(SR * 2.2))

    def add(clip, at):
        i = int(at * SR)
        out[i:i + clip.size] += clip[:out.size - i]

    base = rng.uniform(.93, 1.08)
    if kind == 0:
        for k in range(rng.integers(2, 5)):
            add(chirp(3900 * base, 2900 * base, .09), k * .15)
    elif kind == 1:
        add(chirp(2350 * base, 2420 * base, .24), 0)
        add(chirp(1880 * base, 1830 * base, .34), .32)
    elif kind == 2:
        add(chirp(3100 * base, 4300 * base, .55, .07, 27), 0)
    else:
        for k in range(rng.integers(5, 9)):
            add(chirp((4600 + 250 * (k % 2)) * base, 3800 * base, .045), k * .072)
    return out


def meadow(rng, period=32.0):
    n = int(SR * period)
    bed = periodic_noise(rng, n, 260, 260) * (.05 + .09 * swell(rng, n))
    bed += periodic_noise(rng, n, 1500, 900) * .022 * swell(rng, n, (2, 3, 7)) ** 2
    bed += periodic_noise(rng, n, 5200, 1500) * .007 * swell(rng, n, (3, 4))
    for _ in range(26):
        kind = int(rng.integers(0, 4))
        gain = rng.uniform(.025, .1)
        song = bird(rng, kind) * gain
        at = rng.uniform(0, period)
        place(bed, song, at)
        place(bed, low(song, 3200) * .28, at + .21)  # a distant echo
    return bed


def shore(rng, period=16.0):
    n = int(SR * period)
    bed = periodic_noise(rng, n, 420, 380) * (.04 + .1 * swell(rng, n, (3, 5, 8)) ** 2)
    bed += periodic_noise(rng, n, 2300, 1100) * .05 * swell(rng, n, (4, 6, 9)) ** 3
    for _ in range(70):  # small laps against the bank
        length = rng.uniform(.04, .11)
        t = times(length)
        f = rng.uniform(380, 1100)
        drop = np.sin(TAU * f * t * (1 + 2.4 * t)) * np.exp(-t * 42) * np.minimum(1, t / .004)
        place(bed, drop * rng.uniform(.01, .045), rng.uniform(0, period))
    return bed


def engine(rng, period=2.0):
    """Idle of a small four-cylinder; the game raises playback rate with speed."""
    n = int(SR * period)
    t = times(period)
    fire = 44.0  # whole cycles per loop
    wobble = 1 + .12 * np.sin(TAU * 7 * t) + .06 * np.sin(TAU * 13 * t + 1.3)
    tone = sum(np.sin(TAU * fire * k * t + k * k * .7) / k ** 1.15 for k in range(1, 12))
    pulse = .55 + .45 * np.clip(np.sin(TAU * fire / 2 * t), 0, 1) ** 2
    bed = tone * pulse * wobble * .13
    bed += periodic_noise(rng, n, 180, 180) * .14 * pulse
    return bed


def step(rng, surface):
    t = times(.2)
    attack = np.minimum(1, t / .004)
    thud = np.sin(TAU * rng.uniform(75, 100) * t) * np.exp(-t * 46) * attack * .42
    grains = np.zeros(t.size)
    count = 26 if surface == "grass" else 18
    for _ in range(count):
        at = int(rng.beta(1.4, 3.6) * .13 * SR)
        length = int(rng.uniform(.004, .016) * SR)
        burst = noise(rng, length) * np.linspace(1, 0, length) ** 2
        grains[at:at + length] += burst * rng.uniform(.2, 1)
    if surface == "grass":
        body = band(grains, 1500, 7200) * .5 + band(noise(rng, t.size), 2400, 8000) * np.exp(-t * 28) * attack * .09
    else:
        body = band(grains, 320, 3000) * .62 + band(noise(rng, t.size), 200, 900) * np.exp(-t * 36) * attack * .24
    return thud * (.75 if surface == "grass" else 1) + body


def hoof(rng):
    t = times(.22)
    attack = np.minimum(1, t / .002)
    f = rng.uniform(620, 760)
    knock = (np.sin(TAU * f * t) + .6 * np.sin(TAU * f * 1.83 * t)) * np.exp(-t * 55) * attack * .36
    thud = np.sin(TAU * rng.uniform(68, 84) * t) * np.exp(-t * 34) * attack * .5
    grit = band(noise(rng, t.size), 1100, 4200) * np.exp(-t * 60) * attack * .28
    return knock + thud + grit


def bell(freq, length=1.3, decay=4.2):
    t = times(length)
    parts = [(1, 1, 1), (2.0, .42, 1.6), (2.76, .25, 2.4), (5.4, .1, 3.6)]
    y = sum(a * np.sin(TAU * freq * r * t) * np.exp(-t * decay * d) for r, a, d in parts)
    return y * np.minimum(1, t / .004)


def room(x, tail=.9):
    out = np.concatenate([x, np.zeros(int(SR * tail))])
    for delay, gain in [(.067, .27), (.103, .2), (.151, .14), (.233, .1), (.347, .06)]:
        d = int(delay * SR)
        out[d:] += low(out[:-d], 3600) * gain
    return out


def score(notes, length):
    out = np.zeros(int(SR * length))
    for at, clip in notes:
        i = int(at * SR)
        out[i:i + clip.size] += clip[:out.size - i]
    return out


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def pad(freqs, length):
    t = times(length)
    env = np.minimum(1, t / .35) * np.minimum(1, (length - t) / .9)
    voice = sum(np.sin(TAU * f * t + i) + .3 * np.sin(TAU * f * 2.003 * t) + .12 * np.sin(TAU * f * 3.001 * t)
                for i, f in enumerate(freqs))
    return voice / len(freqs) * env * (1 + .06 * np.sin(TAU * 5 * t))


def relay_online(rng):
    notes = [(i * .11, bell(midi(m)) * .26) for i, m in enumerate([76, 80, 83, 88])]
    return room(score(notes, 1.7))


def restored(rng):
    notes = [(0, pad([midi(m) for m in (52, 59, 64, 68)], 2.6) * .38)]
    notes += [(.2 + i * .17, bell(midi(m), 1.6, 3.2) * .17) for i, m in enumerate([71, 76, 80, 83, 88, 92])]
    return room(score(notes, 3.0), 1.2)


def harvest(rng):
    t = times(.18)
    pop = np.sin(TAU * np.cumsum(180 + 900 * t / .18) / SR) * np.exp(-t * 20) * np.minimum(1, t / .003) * .45
    rustle = band(noise(rng, t.size), 1200, 5000) * np.exp(-t * 26) * .16
    return room(score([(0, pop + rustle), (.09, bell(midi(79), .7, 7) * .2), (.17, bell(midi(86), .7, 7) * .18)], 1.0), .4)


def plant(rng):
    t = times(.3)
    thud = np.sin(TAU * 110 * t * (1 - t)) * np.exp(-t * 26) * np.minimum(1, t / .004) * .55
    soil = band(noise(rng, t.size), 280, 1700) * np.exp(-((t - .09) / .055) ** 2) * .3
    return thud + soil


def journal(rng):
    t = times(.3)
    flip = band(noise(rng, t.size), 1500, 7000) * (np.exp(-((t - .07) / .03) ** 2) + .6 * np.exp(-((t - .18) / .045) ** 2)) * .22
    return room(score([(0, flip), (.2, bell(midi(84), .8, 6) * .17), (.29, bell(midi(91), .8, 6) * .12)], 1.1), .4)


def write(folder, name, x, peak=None, level=.55):
    x = np.asarray(x, dtype="float64")
    if peak:
        x = x * (peak / np.abs(x).max())
    x = np.clip(x, -.98, .98)
    path = folder / f"{name}.mp3"
    sf.write(path, x, SR, format="MP3", subtype="MPEG_LAYER_III", compression_level=level)
    print(f"{path.name:18} {x.size / SR:5.2f}s peak={np.abs(x).max():.2f} {path.stat().st_size / 1024:6.1f} KB")


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(1404)
    lead = .3
    for name, make, peak in [("meadow", meadow, .5), ("shore", shore, .45), ("engine", engine, .6)]:
        loop = make(rng)
        repeat = int(SR * lead * 2)
        write(folder, name, np.concatenate([loop, loop[:repeat]]), peak=peak)
    for i in range(1, 5):
        write(folder, f"grass-{i}", step(rng, "grass"), peak=.5)
        write(folder, f"dirt-{i}", step(rng, "dirt"), peak=.55)
    for i in range(1, 4):
        write(folder, f"hoof-{i}", hoof(rng), peak=.6)
    write(folder, "relay", relay_online(rng), peak=.6)
    write(folder, "restored", restored(rng), peak=.62)
    write(folder, "harvest", harvest(rng), peak=.55)
    write(folder, "plant", plant(rng), peak=.5)
    write(folder, "journal", journal(rng), peak=.45)


if __name__ == "__main__":
    main()
