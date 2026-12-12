"""Original 48 kHz stereo score and practical sounds, built from the animation clock.

Run from the checkout after npm ci. Only NumPy, SciPy and the JS shot data are used.
There are no samples, music files or network requests.
"""

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[1]
FS = 48_000
TAU = np.pi * 2
rng = np.random.default_rng(7431)


def cue_sheet():
    # Keep heel strikes and traction in lockstep with the rig. Positions are
    # sampled on the render clock, then interpolated to the audio clock.
    return json.loads(
        subprocess.check_output(
            [
                "node",
                "--import",
                "tsx",
                "--input-type=module",
                "-e",
                """
        import { steps, duration, frameRate, service } from './src/arrival/performance.ts'
        import { sampleTrain } from './src/diorama/paths.js'
        import { sampleCloth } from './src/arrival/scarf.ts'
        const motion=Array.from({length:duration*frameRate+1},(_,i)=>{
          const s=i/frameRate
          const t=sampleTrain(s*service.speed+service.phase)
          return [s,t.x,t.velocity*service.speed,t.doors,...sampleCloth(s)[0].slice(-3)]
        })
        console.log(JSON.stringify({steps,duration,motion}))
        """,
            ],
            cwd=ROOT,
        )
    )


def ramp(x, start, end):
    u = np.clip((x - start) / (end - start), 0, 1)
    return u * u * (3 - 2 * u)


def env(x, a, b, c, d):
    return ramp(x, a, b) * (1 - ramp(x, c, d))


def sine(hz, t, offset=0):
    return np.sin(TAU * hz * t + offset)


def oscillator(freq):
    return np.sin(TAU / FS * np.cumsum(freq))


def unit(x):
    return x / np.sqrt(np.mean(x * x) + 1e-14)


def band(n, low, high):
    # Pre-roll allows narrow resonances to build ahead of each attack.
    pad = min(16_000, round(FS * 3 / low))
    filt = signal.butter(2, [low, high], btype="bandpass", fs=FS, output="sos")
    return unit(signal.sosfilt(filt, rng.standard_normal(n + pad))[pad:])


def clock(seconds):
    return np.arange(round(seconds * FS)) / FS


class Stage:
    def __init__(self, length):
        self.t = clock(length)
        self.direct = np.zeros((len(self.t), 2))
        self.wet = np.zeros_like(self.direct)

    def put(self, sound, start=0, pan=0, room=0):
        i = round(start * FS)
        n = min(len(self.t) - i, len(sound))
        if n <= 0:
            return
        angle = (np.clip(pan, -1, 1) + 1) * np.pi * 0.25
        for channel, gain in enumerate((np.cos(angle), np.sin(angle))):
            mono = (sound * gain)[:n]
            self.direct[i : i + n, channel] += mono
            if room:
                self.wet[i : i + n, channel] += mono * room

    def wide(self, low, high, gain, width=0.75, room=0):
        for p in [-width, width]:
            self.put(gain * band(len(self.t), low, high), pan=p, room=room)

    def mix(self):
        # A low ceiling, a row of pillars, then a late diffuse return down
        # the tiled platform. Each ear sees different early reflections.
        h = clock(1.95)
        for c in range(2):
            ir = np.zeros_like(h)
            for ms, level in [
                (9, 0.26),
                (16, -0.19),
                (29, 0.18),
                (53, 0.14),
                (67, -0.10),
                (91, 0.073),
                (139, 0.052),
                (204, -0.045),
            ]:
                ir[round(FS * (ms + rng.uniform(-2.2, 2.2)) * 0.001)] = level
            late = ramp(h, 0.027, 0.077) * np.exp(-h * 4.85)
            ir += 0.52 * late * band(len(h), 95, 4600) / np.linalg.norm(late)
            ir += 0.16 * late * band(len(h), 72, 500) / np.linalg.norm(late)
            filtered = signal.sosfilt(signal.butter(2, 6200, fs=FS, output="sos"), ir)
            feed = 0.78 * self.wet[:, c] + 0.45 * self.wet[:, 1 - c]
            self.direct[:, c] += signal.fftconvolve(feed, filtered)[: len(feed)]
        out = signal.sosfilt(
            signal.butter(2, [30, 16500], btype="bandpass", fs=FS, output="sos"),
            self.direct,
            axis=0,
        )
        out *= env(self.t, 0, 0.2, self.t[-1] - 0.37, self.t[-1])[:, None]
        # Soft knees keep the individual contacts clear over the passing train.
        out = np.tanh(0.16 * out / np.sqrt(np.mean(out * out)))
        return (
            min(0.845 / np.max(np.abs(out)), 0.127 / np.sqrt(np.mean(out * out))) * out
        )


def street(s):
    t = s.t
    above = 1 - ramp(t, 3.15, 4.52)
    s.wide(70, 235, 0.022 * above)
    s.wide(960, 9500, 0.0058 * above)
    s.wide(315, 1800, 0.009 * above)
    for start, side in [(0, 0.75), (1.78, -0.84)]:
        u = clock(2.35)
        e = env(u, 0, 0.91, 1.08, 2.35) * (
            0.44 + 0.56 * np.exp(-(((u - 1.10) / 0.32) ** 2))
        )
        pan = side * (2 * ramp(u, 0.25, 1.96) - 1)
        engine = oscillator(119 - 19 * ramp(u, 0.7, 1.4) + 7 * u)
        skid = 0.015 * band(len(u), 430, 2200) + 0.009 * band(len(u), 2300, 7600)
        s.put(e * (0.022 * engine + skid + 0.015 * band(len(u), 100, 330)), start, pan)
    # A distant cab two blocks away.
    u = clock(1.15)
    note = env(u, 0, 0.055, 0.21, 0.53) + 0.53 * env(u, 0.34, 0.39, 0.45, 0.87)
    for hz in [371, 439]:
        h = TAU * (u * hz - 2 * u * u)
        s.put(
            0.0082 * note * (np.sin(h) + 0.45 * np.sin(2 * h) + 0.21 * np.sin(3 * h)),
            1.18,
            0.43,
            0.75,
        )


def thud(s, at, gain, pan, pitch=1, metal=1):
    u = clock(0.42)
    body = oscillator(pitch * (86 + 99 * np.exp(-u * 78))) * np.exp(-u * 25)
    hit = band(len(u), 380, 2450) * np.exp(-u * 120)
    hollow = band(len(u), 103, 367) * np.exp(-u * 37)
    over = sine(654 * pitch, u) + 0.53 * sine(1435 * pitch, u)
    s.put(
        gain
        * ramp(u, 0, 0.0013)
        * (body + 0.45 * hollow + metal * (0.35 * hit + 0.12 * over * np.exp(-u * 23))),
        at,
        pan,
        0.83,
    )


def metro(s, motion):
    t = s.t
    n = len(t)
    stamp, pos, vel, doors = motion[:4]
    speed = np.interp(t, stamp, vel)
    traction = speed / 12.14
    down = ramp(t, 2.05, 4.71)
    close = 0.17 + 0.83 * down
    run = close * (0.76 * env(t, -0.5, 2.56, 4.94, 6.17) + 0.76 * ramp(t, 11.58, 15.85))
    # The low rolling bed is mono below the first track resonance.
    s.put(0.091 * band(n, 39, 103) * run, room=0.37)
    s.wide(81, 410, 0.046 * run, room=0.26)
    s.wide(349, 1790, 0.019 * run * (0.74 + 0.26 * traction), room=0.27)
    s.wide(2200, 6860, 0.009 * run * (0.38 + 0.62 * traction))
    s.wide(260, 1520, 0.009 * down)
    s.put(0.015 * down * (sine(59.98, t) + 0.7 * sine(119.96, t)), pan=0.18)
    # Variable-frequency traction with harmonics under the rail noise.
    phase = np.cumsum(53 + 21.4 * speed + 1.6 * sine(0.46, t)) / FS * TAU
    motor = (
        0.8 * np.sin(phase)
        + 0.36 * np.sin(phase * 2.013)
        + 0.17 * np.sin(phase * 3.06)
        + 0.12 * np.sin(phase * 5.96)
    )
    pan = 0.32 * ramp(t, 11.3, 15.97) - 0.21 * (1 - ramp(t, 1.76, 5.3))
    s.put(0.044 * motor * run, pan=pan, room=0.75)
    # Expansion joints repeat in distance, including each bogie's two axles.
    for start in np.arange(-22.8, 53, 7.935):
        for offset in (0, 1.73):
            x = start + offset
            when = np.interp(x, pos, stamp)
            if not (0 < when < stamp[-1]):
                continue
            gain = np.interp(when, t, run) * (
                0.47 + 0.53 * np.interp(when, t, traction)
            )
            thud(
                s,
                when,
                0.217 * gain,
                rng.uniform(-0.42, 0.51),
                rng.uniform(0.63, 0.99),
                1.04,
            )
    # Iron-on-iron harmonics bloom as the camera passes the headlights.
    scrub = env(t, 2.29, 4.36, 5.32, 6.038)
    fret = 0.005 * band(n, 4, 36)
    rub = (1 + 0.29 * sine(4.5, t) + 0.16 * band(n, 5, 21)) * scrub
    for hz, vol, p in [(556, 0.016, -0.3), (1106, 0.010, 0.23), (2030, 0.004, 0.39)]:
        freq = hz * (1 + 0.012 * speed + fret + 0.004 * sine(8.7, t))
        s.put(vol * rub * oscillator(freq), pan=p, room=0.84)
    s.put(0.014 * scrub * band(n, 1480, 3270), pan=0.1, room=0.42)
    u = clock(1.32)
    hiss = env(u, 0, 0.056, 0.17, 1.28) * np.exp(-u * 1.67)
    s.put(
        hiss * (0.036 * band(len(u), 820, 5900) + 0.021 * band(len(u), 304, 1300)),
        5.68,
        -0.25,
        0.78,
    )
    thud(s, 6.10, 0.096, 0.03, 0.69)
    # Each leaf starts and stops from the actual travel curve.
    travel = np.gradient(doors, stamp)
    for sign in [1, -1]:
        slide = np.maximum(0, sign * travel)
        span = stamp[slide > 0.012]
        amplitude = np.interp(t, stamp, slide / np.max(slide))
        shift = -0.05 if sign == 1 else 0.41
        gain = 1 if sign == 1 else 0.69
        thud(s, span[0] - 0.028, 0.096 * gain, shift, 1.38)
        for side in (-1, 1):
            p = shift + side * 0.19
            door = (
                0.023 * band(n, 190, 576)
                + 0.013 * band(n, 1160, 3850)
                + 0.021 * oscillator(214 + 114 * amplitude + side * 2)
            )
            s.put(gain * door * amplitude**0.7, pan=p, room=0.57)
            thud(
                s, span[-1] - 0.032 + 0.016 * side, 0.143 * gain, p, 0.96 + side * 0.08
            )
    # A soft, descending two-note door warning heard behind the lead.
    for begin, hz in [(8.86, 987.77), (9.243, 783.99)]:
        u = clock(1.21)
        e = ramp(u, 0, 0.008) * np.exp(-u * 4.2)
        ch = (
            sine(hz, u)
            + 0.27 * sine(hz * 1.003, u)
            + 0.175 * sine(hz * 2.006, u) * np.exp(-u * 7)
        )
        s.put(0.048 * e * ch, begin, 0.34, 1.1)
    for begin in (14.69, 16.527, 17.74):
        u = clock(0.62)
        e = env(u, 0, 0.22, 0.29, 0.615)
        s.put(
            (0.031 * band(len(u), 135, 596) + 0.019 * band(len(u), 625, 3840)) * e,
            begin,
            0.47 - 1.17 * u,
            0.52,
        )


def lead(s, steps, motion):
    # The first contact lands on a slightly raised metal plate. The others
    # are on the station tiles. Each foot stays on its side of the image.
    for i, (start, end, side, *_) in enumerate(steps):
        if end >= s.t[-1]:
            break
        gain = [0.161, 0.169, 0.167, 0.190, 0.114, 0.164][min(i, 5)] * (
            1 if i < 9 else 0.91 - 0.043 * (i - 9)
        )
        p = (side - 0.5) * 0.13 + (0.04 if i < 5 else -0.08)
        pitch = (1.03 if side else 0.924) * rng.uniform(0.96, 1.04)
        u = clock(0.27)
        contact = oscillator(pitch * (77 + 129 * np.exp(-u * 51))) * np.exp(-u * 23)
        sole = band(len(u), 137, 415) * np.exp(-u * 34) + 0.5 * band(
            len(u), 710, 2650
        ) * np.exp(-u * 65)
        edge = band(len(u), 1840, 8530) * np.exp(-u * 99)
        s.put(
            gain * ramp(u, 0, 0.0013) * (0.73 * contact + 0.68 * sole + 0.41 * edge),
            end,
            p,
            0.56,
        )
        s.put(
            gain * 0.38 * ramp(u, 0, 0.0015) * (sole + 0.19 * edge),
            end + rng.uniform(0.042, 0.069),
            p,
            0.47,
        )
        toe = env(u, 0, 0.085, 0.116, 0.22) * band(len(u), 510, 4510)
        s.put(gain * 0.071 * toe, start - 0.03, p, 0.56)
        if i == 0:
            s.put(
                0.044
                * ramp(u, 0, 0.002)
                * np.exp(-u * 15)
                * (sine(417, u) + 0.56 * sine(1325, u)),
                end,
                p,
                1.0,
            )
    # The torn ends have a wide, soft sound. Flutter intensity follows the
    # tip speed in actor space, so the hold has its own perceptible quiet.
    t = s.t
    stamp = motion[0]
    speed = np.linalg.norm(np.gradient(motion[4:], stamp, axis=1), axis=0)
    whip = np.interp(t, stamp, np.minimum(1, speed / 4.2))
    texture = np.clip(0.68 + 0.28 * band(len(t), 8, 24), 0.03, 1.53)
    cloth = whip * (0.32 + 0.68 * texture) * env(t, 6.53, 7.88, 17.41, 18)
    spread = np.interp(t, stamp, motion[4]) * (-0.22)
    s.put(
        cloth * (0.025 * band(len(t), 140, 770) + 0.011 * band(len(t), 1600, 4470)),
        pan=spread,
        room=0.3,
    )
    for begin, gain, pan in [
        (8.66, 0.018, 0.02),
        (10.04, 0.031, 0.33),
        (11.51, 0.024, 0.22),
        (13.28, 0.031, -0.05),
        (14.20, 0.023, 0.34),
    ]:
        u = clock(0.44)
        scrape = env(u, 0.02, 0.129, 0.15, 0.41) * (
            0.46 + 0.36 * np.abs(band(len(u), 11, 51))
        )
        s.put(
            scrape
            * gain
            * 0.62
            * (band(len(u), 619, 1980) + 0.72 * band(len(u), 2805, 8720)),
            begin,
            pan,
            0.41,
        )
    gust = (
        env(t, 8.35, 9.21, 9.28, 10.48)
        + 1.2 * env(t, 11.44, 12.41, 12.52, 13.97)
        + 0.88 * env(t, 13.53, 14.23, 14.54, 15.78)
    )
    s.wide(86, 289, 0.029 * gust, 0.68, 0.49)
    s.wide(520, 1760, 0.008 * gust, 0.84, 0.42)


def score(s):
    t = s.t
    # Two short clusters of natural harmonics wind up to the turn.
    # Their decay leaves space for the double warning chime in the car.
    for at, hz, gain, p in [
        (0.23, 293.66, 0.018, -0.22),
        (1.72, 440, 0.010, 0.52),
        (3.04, 554.36, 0.009, -0.46),
        (6.49, 587.33, 0.012, -0.24),
        (7.705, 440, 0.013, 0.35),
        (10.32, 587.33, 0.019, 0.23),
        (11.3, 523.25, 0.014, -0.33),
        (12.47, 440, 0.012, 0.27),
        (13.932, 329.63, 0.023, -0.4),
        (16.0, 293.66, 0.019, 0.25),
    ]:
        u = clock(4.05)
        ring = (
            sine(hz, u)
            + 0.42 * sine(hz * 1.004, u)
            + 0.22 * sine(hz * 2.004, u) * np.exp(-u * 2.6)
        )
        s.put(gain * ring * ramp(u, 0, 0.026) * np.exp(-u * 1.3), at, p, 1.58)
    # Bare fifths above a low D. Briefly leave the ground note behind the
    # brake release, then restore it on the first step and let it ring out.
    ground = (
        env(t, -0.6, 2.38, 4.81, 6.79)
        + env(t, 7.09, 7.84, 10.13, 11.87)
        + 0.86 * env(t, 11.64, 13.39, 16.98, 18.42)
    )
    s.put(
        ground
        * (
            0.061 * sine(36.708, t) + 0.025 * sine(73.416, t) + 0.011 * sine(110.124, t)
        ),
        room=0.38,
    )
    bow1 = env(t, -0.5, 2.9, 4.2, 6.5)
    bow2 = env(t, 5.43, 8.54, 10.2, 12.44)
    bow3 = env(t, 11.22, 14.84, 16.48, 18.39)
    for f, level, p in [
        (146.832, 0.011 * (bow1 + bow2 + bow3), -0.24),
        (220, 0.009 * (bow2 + bow3), 0.45),
        (277.182, 0.006 * bow1, 0.26),
        (349.228, 0.007 * bow2, -0.55),
        (329.628, 0.009 * bow3, 0.22),
        (440, 0.005 * (bow1 + bow3), 0.54),
    ]:
        for i in [-1, 1]:
            freq = f * (
                1
                + i * 0.0018
                + 0.0012 * sine(4.28 + i * 0.38, t)
                + 0.00092 * band(len(t), 0.4, 6)
            )
            phase = np.cumsum(freq) / FS * TAU
            part = np.sin(phase) + 0.28 * np.sin(phase * 2) + 0.18 * np.sin(phase * 3)
            s.put(1.48 * level * part, pan=p + i * 0.25, room=1.28)
    for at, hz, level, p in [
        (2.36, 220, 0.028, 0.37),
        (5.16, 164.81, 0.033, -0.31),
        (7.7, 146.83, 0.069, 0.17),
        (9.48, 220, 0.052, -0.38),
        (10.44, 293.66, 0.039, 0.41),
        (13.923, 110, 0.066, -0.16),
        (16.59, 164.81, 0.045, 0.36),
    ]:
        u = clock(4.3)
        tone = (
            sine(hz, u)
            + 0.32 * sine(2.004 * hz, u) * np.exp(-u * 2.7)
            + 0.15 * sine(3.018 * hz, u) * np.exp(-u * 4.2)
        )
        s.put(
            1.27 * level * (1 - np.exp(-u * 93)) * np.exp(-u * 1.35) * tone, at, p, 1.24
        )
    u = clock(2.85)
    for at, amp in [(3.38, 0.059), (7.704, 0.115), (9.48, 0.136), (13.92, 0.106)]:
        drop = oscillator(38 + 52 * np.exp(-u * 15))
        s.put(amp * ramp(u, 0, 0.042) * np.exp(-u * 2.8) * drop, at, 0, 0.68)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "renders/arrival/mix.wav")
    parser.add_argument("--no-score", action="store_true")
    args = parser.parse_args()
    cues = cue_sheet()
    motion = np.asarray(cues["motion"]).T
    stage = Stage(cues["duration"])
    street(stage)
    metro(stage, motion)
    lead(stage, cues["steps"], motion)
    if not args.no_score:
        score(stage)
    out = stage.mix()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    wavfile.write(args.out, FS, (np.rint(out * 32767)).astype(np.int16))
    print(
        f"{len(out) / FS:.3f}s stereo at {FS} Hz. Peak {20 * np.log10(abs(out).max()):.1f} dBFS. RMS {20 * np.log10(np.mean(out**2)) * 0.5:.1f} dBFS."
    )


if __name__ == "__main__":
    main()
