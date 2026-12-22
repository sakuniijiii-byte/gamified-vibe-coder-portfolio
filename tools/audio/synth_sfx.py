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


def burst(rng, length, lo, hi, decay, attack=.0015):
    t = times(length)
    return band(noise(rng, t.size), lo, hi) * np.exp(-t * decay) * np.minimum(1, t / attack)


def thump(f0, f1, length, decay, attack=.003):
    """A drum-like hit whose pitch drops from f0 to f1."""
    t = times(length)
    freq = f1 + (f0 - f1) * np.exp(-t * 30)
    return np.sin(TAU * np.cumsum(freq) / SR) * np.exp(-t * decay) * np.minimum(1, t / attack)


def pistol(rng):
    shot = burst(rng, .35, 900, 7000, 38) * .9 + burst(rng, .35, 200, 2200, 16) * .5 + thump(170, 60, .35, 18) * .8
    return room(shot, .55)


def smg(rng):
    return room(burst(rng, .18, 1000, 7500, 55) * .8 + burst(rng, .18, 300, 2500, 28) * .45 + thump(200, 80, .18, 30) * .55, .3)


def shotgun(rng):
    t = times(.7)
    blast = burst(rng, .7, 500, 5000, 14) * .75 + low(noise(rng, t.size), 900) * np.exp(-t * 9) * .6
    return room(blast + thump(130, 42, .7, 8) * .95, .8)


def spud(rng):
    """The hollow cough of a compressed-air potato launcher."""
    t = times(.4)
    air = band(noise(rng, t.size), 500, 2600) * np.exp(-t * 16) * np.minimum(1, t / .006) * .35
    tube = np.sin(TAU * 145 * t) * np.exp(-t * 12) * .3
    return room(thump(320, 90, .4, 13) * .85 + air + tube, .35)


def swing(rng):
    t = times(.28)
    x = noise(rng, t.size)
    return band(x, 350, 1100) * np.exp(-((t - .09) / .05) ** 2) * .5 + band(x, 1100, 3200) * np.exp(-((t - .15) / .045) ** 2) * .42


def punch(rng):
    return burst(rng, .2, 160, 1700, 34) * .75 + thump(150, 70, .2, 28) * .85 + burst(rng, .2, 1800, 4500, 90) * .25


def thud(rng):
    return thump(110, 48, .35, 13) + burst(rng, .35, 90, 700, 22) * .5


def click(rng):
    t = times(.09)
    return burst(rng, .09, 1800, 6500, 110, .0008) * .7 + np.sin(TAU * 2300 * t) * np.exp(-t * 140) * .25


def reload(rng):
    return score([(0, click(rng) * .8), (.24, click(rng)), (.26, thump(190, 90, .12, 40) * .3),
                  (.46, burst(rng, .14, 1200, 5200, 30) * .45), (.55, click(rng) * .9)], .7)


def explosion(rng):
    t = times(1.9)
    roar = low(noise(rng, t.size), 800) * np.exp(-t * 2.6) * np.minimum(1, t / .004)
    roar /= np.abs(roar).max()
    debris = np.zeros(t.size)
    for _ in range(60):
        at = rng.uniform(.12, 1.3)
        n = int(rng.uniform(.004, .02) * SR)
        i = int(at * SR)
        debris[i:i + n] += band(noise(rng, n), 900, 6000) * np.linspace(1, 0, n) * rng.uniform(.03, .14) * (1 - at / 1.5)
    return room(roar * .9 + thump(90, 28, 1.9, 3.2) * .9 + burst(rng, 1.9, 700, 5000, 16) * .55 + debris, .7)


def crash(rng):
    t = times(.7)
    crunch = burst(rng, .7, 300, 4200, 11) * .6 + burst(rng, .7, 2500, 8000, 22) * .3
    metal = sum(np.sin(TAU * f * t + i) * np.exp(-t * (9 + i * 3)) for i, f in enumerate([212, 367, 589, 941, 1433])) * .12
    return room(crunch + metal + thump(120, 50, .7, 14) * .7, .4)


def cash(rng):
    coins = [(.02 + k * .035 + rng.uniform(0, .01), bell(rng.uniform(1500, 2000), .12, 38) * rng.uniform(.08, .16)) for k in range(7)]
    return room(score(coins + [(.12, bell(midi(88), .75, 6) * .3), (.2, bell(midi(95), .7, 6) * .24)], .95), .35)


def hurt(rng):
    """A short grunt, built from a buzzy tone through two vowel-like bands."""
    t = times(.26)
    phase = TAU * np.cumsum(165 * (1 - .9 * t)) / SR
    buzz = sum(np.sin(k * phase) / k for k in range(1, 14))
    voice = band(buzz, 450, 900) * 1.1 + band(buzz, 1000, 1500) * .5 + band(noise(rng, t.size), 500, 2500) * .12
    return voice * np.minimum(1, t / .02) * np.exp(-t * 11) + thump(110, 60, .26, 30) * .4


def wanted(rng):
    def stab(root, length):
        t = times(length)
        tone = sum(np.sin(TAU * midi(root + s) * k * t) / k ** 1.4 for s in (0, 7, 13) for k in range(1, 6))
        return tone * np.minimum(1, t / .012) * np.exp(-t * 5) * .12

    return room(score([(0, stab(50, .5) + thump(95, 45, .5, 9) * .5), (.24, stab(49, .8) + thump(85, 40, .8, 7) * .6)], 1.1), .6)


def wasted(rng):
    notes = [(0, thump(80, 30, 1.6, 2.6) * .7)]
    for at, length, chord, gain in [(0, 1.5, (45, 52, 57, 60), .42), (.55, 1.5, (43, 50, 55, 58), .36), (1.1, 2.1, (38, 45, 50, 53), .42)]:
        notes.append((at, pad([midi(m) for m in chord], length) * gain))
    notes += [(i * .55, bell(midi(m), 1.4, 3.5) * .12) for i, m in enumerate([72, 70, 65])]
    return room(score(notes, 3.2), 1.0)


def splash(rng):
    t = times(.55)
    wash = (band(noise(rng, t.size), 600, 4500) * np.exp(-((t - .1) / .09) ** 2) * .35
            + band(noise(rng, t.size), 250, 1200) * np.exp(-t * 9) * np.minimum(1, t / .01) * .25)
    for _ in range(22):
        i = int(rng.uniform(.04, .4) * SR)
        d = times(rng.uniform(.02, .05))
        drop = np.sin(TAU * rng.uniform(600, 1900) * d * (1 + 3 * d)) * np.exp(-d * 80) * np.minimum(1, d / .002)
        wash[i:i + d.size] += drop * rng.uniform(.04, .14)
    return wash


def eat(rng):
    notes = []
    for k in range(4):
        grains = np.zeros(times(.09).size)
        for _ in range(14):
            i = int(rng.uniform(0, .06) * SR)
            n = int(rng.uniform(.002, .008) * SR)
            grains[i:i + n] += noise(rng, n) * np.linspace(1, 0, n) * rng.uniform(.3, 1)
        notes.append((k * .16 + rng.uniform(0, .02), band(grains, 900, 5000) * (.6 - k * .08)))
    return score(notes, .75)


def siren(rng, period=4.8):
    """A slow police wail, tuned so a whole number of cycles fits the loop."""
    sweep = (1 - np.cos(TAU * times(period) / period)) / 2
    freq = 620 * (1450 / 620) ** sweep
    cycles = freq.sum() / SR
    phase = TAU * np.cumsum(freq * round(cycles) / cycles) / SR
    tone = np.sin(phase) + .45 * np.sin(2 * phase) + .22 * np.sin(3 * phase) + .08 * np.sin(4 * phase)
    return tone * (.85 + .15 * sweep)


def chopper(rng, period=2.0):
    """Rotor blades passing eleven times a second over a turbine whine."""
    n = int(SR * period)
    t = times(period)
    blade = np.exp(-(((t * 11.0) % 1 - .18) / .09) ** 2)
    bed = periodic_noise(rng, n, 140, 160) * (.25 + .9 * blade)
    bed += periodic_noise(rng, n, 900, 500) * .18 * blade
    bed += np.sin(TAU * 46 * t) * blade * .5
    bed += np.sin(TAU * 610 * t) * .03 + periodic_noise(rng, n, 2800, 700) * .04
    return bed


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
    # Fights, farming and the law. Keep new sounds after the old ones so their random draws never change.
    for make, peak in [(pistol, .72), (smg, .6), (shotgun, .8), (spud, .65), (swing, .4), (punch, .65), (thud, .7),
                       (click, .4), (reload, .45), (explosion, .85), (crash, .7), (cash, .55), (hurt, .5),
                       (wanted, .6), (wasted, .65), (splash, .5), (eat, .45)]:
        write(folder, make.__name__, make(rng), peak=peak)
    for name, make, peak in [("siren", siren, .5), ("chopper", chopper, .6)]:
        loop = make(rng)
        write(folder, name, np.concatenate([loop, loop[:int(SR * lead * 2)]]), peak=peak)


if __name__ == "__main__":
    main()
