"""Last Stop, Home. Original 118-second orchestral cue for The Last Fight.

Run python3 scripts/score/last_stop.py from a checkout with npm ci, NumPy,
SciPy and ffmpeg. Missing CC0 instrument samples are verified on first use.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from desk import FS, Desk, clock, fenv, gate, hz, ptone, sweep
from performance import perform
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[2]
MASTER = ROOT / "renders/score"
PUBLIC = ROOT / "public/sound"
d = Desk()
n, kit, boom, sub, low = d.n, d.kit, d.hit, d.sub, d.low
notes = []
CONTACTS = json.loads(
    subprocess.check_output(
        ["node", "--import", "tsx", "scripts/score/contacts.mjs"], cwd=ROOT, text=True
    )
)
LAST_HITS = CONTACTS["lastHits"]


def mark(t, name):
    # The editor seeks the first exposure at or after a contact. Preserve
    # the exact sample used by Desk.send too, without quantizing the mix.
    notes.append(
        {"frame": int(np.ceil(t * 60 - 1e-7)), "sample": round(t * FS), "event": name}
    )


def line(key, start, pulse, melody, dur, level):
    """Each element is (beat number, MIDI pitch [, length in beats, gain])."""
    for beat, p, *args in melody:
        span, v = (args + [dur, 1])[0:2] if not args else (args + [1])[:2]
        n(start + pulse * beat, key, p, pulse * span, v * level)


def chord(t, dur, pitches, v, kind="violins", fade=0.091):
    for j, p in enumerate(pitches):
        n(
            t + 0.012 * j,
            kind,
            p,
            dur,
            0.76 * v if j == 0 else 0.58 * v,
            -0.45 + (0.643 * j / max(1, len(pitches) - 1)),
            fade=fade,
            slur=min(0.389, dur * 0.32),
        )


def call(t, p, v=1):
    for key, pitch, dur, a in [
        ("tuba", p, 0.736, 0.071),
        ("trombone", p + 12, 0.576, 0.051),
        ("fan", p + 19, 0.71, 0.041),
    ]:
        n(t, key, pitch, dur, v * a)


def bed(t, dur, p, v=1):
    n(t, "legato", p + 12, dur, 0.033 * v, fade=0.141)
    low(t, p, dur, 0.109 * v)


def run(t, beat, root, pattern, v=1, answer=False):
    for j, delta in enumerate(pattern):
        if delta is None:
            continue
        pos = t + beat * 0.5 * j
        amount = [1, 0.47, 0.71, 0.66, 0.91, 0.46, 0.61, 0.41][j % 8]
        n(pos, "cello", root + 12 + delta, 0.284, 0.054 * amount * v)
        if answer:
            n(pos + beat * 0.25, "spic", root + 36 + delta, 0.231, 0.033 * amount * v)


def way_home():
    # Tunnel / door / hand at the scarf. The descent of the door chime
    # (B to G) keeps returning, first to the cat, finally on the brass.
    mark(0, "The 6")
    bed(0.14, 5.621, 26, 0.68)
    chord(0.77, 5.29, [69, 76], 0.012, fade=1.96)
    n(3.21, "horn", 45, 3.98, 0.017, fade=1.081)
    n(5.83, "bass", 26, 1.31, 0.062)
    low(6.372, 26, 2.156, 0.083)
    n(6.46, "harp", 62, 2.158, 0.032)
    line("harp", 7.385, 0.319, [(0, 71), (1, 67), (4, 62), (6, 57)], 6, 0.031)
    chord(8.273, 6.553, [62, 69, 76], 0.021, fade=1.04)
    bed(9.33, 5.18, 26, 0.608)
    for t, p in [(10.511, 41), (11.716, 45), (12.817, 48), (13.926, 50)]:
        n(t, "pluck", p, 0.726, 0.049)
    d.rush(14.71, 0.89, 0.013, -0.6)
    mark(15, "Two taps")
    n(14.94, "bass", 31, 1.5, 0.063)
    line("harp", 15.58, 0.385, [(0, 83), (1, 79), (2.87, 74)], 5.73, 0.062)
    n(15.58, "glock", 95, 1.46, 0.012)
    n(15.965, "glock", 91, 1.66, 0.012)
    chord(15.417, 2.26, [71, 74], 0.014, fade=0.52)
    # Phase into the first 5/4 by dropping a half-beat under each footfall.
    mark(16.5, "Last passenger out")
    for j, p in enumerate([26, 38, 26, 33, 26, 36, 33, 38, 26, 38, 31, 33]):
        at = 16.5 + j * 0.375
        n(at, "bass" if j % 2 == 0 else "pluck", p, 0.482, 0.061 - j % 2 * 0.027)
        if j % 2 == 0:
            low(at, 26, 0.39, 0.066)
        kit(at + 0.185, "block", 0.012 + j * 0.0015, -7 + j * 0.87, 0.15)
    n(18.933, "tremolo", 62, 2.278, 0.036, fade=1.431)
    for j, s in enumerate([0, 0.164, 0.322, 0.483, 0.649, 1.141]):
        kit(19.561 + s, "side", 0.041, 5 - j * 1.78, -0.59 + 0.214 * j)
    d.rise(21, 1.479, 0.052)


def inspection():
    mark(21, "Inspectors in 5/4")
    step = 0.45
    for bar, root in enumerate([26, 24, 26, 29]):
        t = 21 + 5 * step * bar
        # 3+2 accented groups. The fan repeats the first phrase backwards.
        for j, s in enumerate([0, 2, 3, 5, 6, 8, 9]):
            q = t + s * step * 0.5
            v = (1, 0.72, 0.52, 0.45, 0.93, 0.58, 0.41)[j]
            delta = [0, 7, 12, 10, 7, 5, 3][j]
            n(
                q,
                "bass" if j in [0, 4] else "pluck",
                root + delta + (12 if j not in [0, 4] else 0),
                0.38,
                0.096 * v,
            )
            if bar >= 2:
                n(q, "wood", root + 24 + delta, 0.437, 0.066 * v)
            kit(q + 0.014, "brush", 0.041 * v, -3 + j * 0.26, -0.306)
        for j in range(10):
            kit(
                t + j * step * 0.5,
                "side" if j in [2, 6] else "brush",
                0.013 if j % 2 else 0.025,
                3 - j * 0.715,
                0.371,
                0.21,
            )
        for i in [0, 3]:
            q = t + step * i
            low(q, root, step * 1.92, 0.133)
            kit(q, "softkick", 0.072, -0.98)
        motif = [(0, 59), (1, 55), (1.5, 50), (3, 57), (4, 53)]
        if bar % 2:
            motif = [(0, 55), (1, 57), (1.5, 59), (3, 62), (3.5, 60), (4.5, 57)]
        line(
            "bassoon" if bar < 2 else "spic",
            t,
            step,
            [(b, p + (12 if bar >= 2 else 0)) for b, p in motif],
            0.83,
            0.045,
        )
    for i, t in enumerate(CONTACTS["platformContacts"]):
        mark(t, "Platform contact " + str(i + 1))
        pan = (0.32, -0.37, 0.14, 0.22)[i]
        if i in (0, 2):
            kit(t, "rim", 0.14, 2.8 - 1.32 * i, pan, 0.25, wet=0.16)
            kit(t + 0.009, "block", 0.066, -6.2 + i * 0.7, pan)
            sub(t, 0.096, 33 - i)
        else:
            boom(t, 0.76 if i == 1 else 0.94)
        d.rush(t, 0.211, 0.034, pan)
    # The grade of the stairway changes the timbre of each planted foot.
    # A couple of rattling rail bolts follow the heel, then fall behind.
    for i, t in enumerate(CONTACTS["steps"]):
        if i in (0, 10):
            mark(t, "First tread" if i == 0 else "Back on the street")
        pan = 0.34 - 0.048 * i
        kit(
            t,
            "block",
            0.063 if i % 2 else 0.077,
            -6.6 + i * 0.816,
            pan,
            0.143,
            wet=0.32,
        )
        kit(t + 0.007, "softkick", 0.052, 0.11 * i, pan, 0.17)
        if i in (1, 4, 9):
            kit(t + 0.037, "rim", 0.024, 1.436 * i, pan + 0.08, 0.153, wet=0.28)
    n(CONTACTS["steps"][1], "glock", 86, 1.326, 0.024)
    call(28.88, 33, 0.93)
    d.rise(29.974, 1.13, 0.052)
    n(29.061, "tremolo", 69, 1.283, 0.028, fade=0.652)


def express():
    mark(30, "Yellow / six bars, 144")
    beat = 10 / 24
    for bar, root in enumerate([26, 26, 29, 31, 24, 33]):
        t = 30 + bar * beat * 4
        pattern = (
            [0, 0, 7, 0, 3, 7, 5, 7] if bar % 2 == 0 else [0, 12, 10, 7, 12, 7, 5, 0]
        )
        if bar == 3:
            pattern = [0, None, 7, None, 12, None, None, None]
        if bar != 4:
            run(t, beat, root, pattern, 0.94, bar < 2)
        if bar == 4:
            run(t + 2 * beat, beat, root, [0, 3, 7, 12], 1.11, True)
        v = 0.47 if bar in [2, 3] else 1
        if bar == 3:
            v = 0.27
        if bar != 4:
            bed(t, beat * 4, root, v)
        for s in (0, 1.5, 3):
            if bar in [2, 3, 4] and s:
                continue
            kit(t + beat * s, "floor", 0.064 * v, 0.41, -0.138, 0.749)
            n(t + beat * s, "low", root, 0.437, 0.061 * v)
            if not s:
                kit(t, "kick", 0.107 * v, -2.61)
        if bar < 2 or bar == 5:
            for j in (0, 2, 3, 4, 6, 7):
                kit(
                    t + beat * 0.5 * j,
                    "snare" if j == 4 else "brush",
                    0.024 + (j == 4) * 0.042,
                    -2.5 + j * 0.59,
                    0.147,
                    0.38,
                )
            call(t, root + 7 if root < 30 else root, 0.71)
            line("fan", t, beat, [(0, 59), (1.5, 55), (2, 57), (3, 62)], 1.35, 0.055)
    for i, t in enumerate(CONTACTS["clashTimes"]):
        mark(t, "Street contact " + str(i + 1))
        # Main landings already have their own scored drum accents.
        if i in (2, 4, 5):
            continue
        pan = (-0.21, 0.12, 0, -0.16, 0, 0, 0.24, 0.31)[i]
        d.rush(t, 0.123 + i * 0.009, 0.039, pan)
        kit(t, "side", 0.103, 1.38 - 0.38 * i, pan, 0.27, wet=0.121)
        if i in (3, 7):
            boom(t, 0.701, 28)
        else:
            sub(t + 0.006, 0.119, 31)
    for i, t in enumerate(CONTACTS["catchTimes"]):
        mark(t, "Catch " + ("Daybreak", "Sundown", "Afterburn")[i])
        pan = (-0.146, 0.22, -0.13)[i]
        d.rush(t, 0.247 - i * 0.033, 0.029, -pan, 367)
        kit(t, "block", 0.076, 2.977, pan, 0.11, wet=0.12)
        n(t + 0.007, "glock", [86, 88, 93][i], 0.54, 0.043, pan)
    boom(CONTACTS["throwAt"], 0.89)
    mark(33.333, "Five cabs")
    for j, cab in enumerate(CONTACTS["cabs"]):
        t = cab["roof"]
        if j < 4:
            mark(t, "Taxi roof " + str(j + 1))
            kit(t, "block", 0.134, [-4, 1, -1, 5][j], -0.475 + 0.21 * j)
            n(t + 0.011, "wood", [50, 57, 59, 62][j], 0.642, 0.094)
            sub(t, 0.115, 26 + 2 * j, 8.52)
        else:
            mark(t, "Stuck spring")
            u = clock(0.303)
            whistle = sweep(
                621 + 364 * np.sin(np.pi * u / 0.277) + 28 * ptone(u, 37) - 733 * u
            )
            d.send(
                t,
                (whistle + 0.52 * whistle**3) * gate(u, 0.039, 0.155, 0.141),
                0.071,
                0.41,
                0.37,
            )
    mark(CONTACTS["cabs"][-1]["kick"], "Taxi recoil 5")
    boom(CONTACTS["cabs"][-1]["kick"], 1.03)
    for j in range(4):
        t = CONTACTS["cabs"][3 - j]["kick"]
        mark(t, "Taxi recoil " + str(4 - j))
        kit(t, "block", 0.12, [5, -1, 1, -4][j], 0.516 - 0.25 * j)
        n(t, "wood", [62, 59, 57, 50][j], 0.53, 0.061)
    d.rise(40, 1.671, 0.081)
    mark(40, "Express service / eight bars, 160")
    beat = 0.375
    for bar, root in enumerate([26, 29, 24, 31, 26, 29, 31, 33]):
        t = 40 + bar * 4 * beat
        v = [1, 0.79, 0.92, 1, 1.12, 0.91, 0.5, 0.49][bar]
        run(
            t,
            beat,
            root,
            [0, 7, 0, 3, 7, 12, 7, 10] if bar % 2 == 0 else [0, 0, 12, 7, 0, 7, 12, 15],
            v,
            bar in [2, 3, 4, 5],
        )
        if bar < 6:
            bed(t, beat * 4, root, v)
            for s in [0, 1.5, 3]:
                kit(t + beat * s, "softkick", 0.084 * v, -0.68)
                n(t + beat * s, "low", root, 0.39, 0.053 * v)
                if bar == 0 or bar == 3:
                    call(t + beat * s, root + 7 if root < 29 else root, 0.87)
            for j in [1, 2.5, 3, 3.5]:
                kit(
                    t + beat * j,
                    "snare" if j == 3 else "brush",
                    0.051 if j == 3 else 0.029,
                    -3,
                    0.29,
                    0.49,
                )
        if bar in [1, 3, 4, 5]:
            a = [59, 55, 57, 62][(bar - 1) % 4]
            n(t, "horn", a, 1.621, 0.051, fade=0.116)
            chord(t, 1.58, [a + 12, a + 19], 0.029)
    for t in CONTACTS["clashTimes"][4:6]:
        boom(t, 1.14)
        kit(t, "crash", 0.081, -3.69, -0.22)
        d.rush(t, 0.415, 0.052, 0.23)
    n(42.681, "glock", 91, 1.973, 0.038, 0.472)
    line(
        "harp",
        49,
        beat,
        [(0, 62), (1, 69), (2, 71), (3, 79), (4.91, 83), (5.63, 79)],
        4.35,
        0.046,
    )
    for i, t in enumerate(CONTACTS["ledges"]):
        mark(t, ("Shop canopy", "Fire escape", "At the window", "Blue lands")[i])
        pan = -0.21 if i < 3 else 0.34
        kit(t, "floor", 0.073 if i < 3 else 0.12, -0.451 + 0.572 * i, pan, 0.49)
        u = clock(0.35)
        steel = ptone(u, 184 + 39 * i) + 0.42 * ptone(u, 562 + 117 * i)
        d.send(t + 0.012, steel * fenv(u, 0, 0.002) * np.exp(-u * 16), 0.048, pan, 0.37)
        kit(t + 0.062, "rim", 0.021, 1.4 * i, pan, 0.153, wet=0.29)
    n(50.84, "glock", 95, 1.31, 0.022)
    n(49.223, "tremolo", 81, 3.02, 0.024, fade=1.01)
    d.rush(51.951, 1.646, 0.026, -0.49, 167)


def echoes():
    mark(52, "Half-time / the rain")
    p = 0.375

    # Sparse eighth-note returns. The second reflection is on the other
    # side of the stereo field and about as far behind as the blue copies.
    def repeat(t, key, pitch, v):
        for j in range(3):
            n(
                t + p * j * 0.5,
                key,
                pitch,
                1.71,
                v * 0.57**j,
                (-1) ** j * 0.51,
                wet=0.98,
            )

    low(52, 26, 3.012, 0.12, 0.27)
    n(52.14, "legato", 45, 3.294, 0.037, fade=0.339)
    chord(52, 4.528, [64, 69, 71], 0.031, fade=1.192)
    for i, k in enumerate([86, 83, 79, 81, 76, 79, 74]):
        repeat(52 + p * i, "glock", k, 0.021)
    for i in [0, 2, 4, 5, 6]:
        kit(52 + p * i, "tom", 0.047, -1.7 + 0.61 * i, -0.268)
    mark(54.83, "One bead of rain")
    repeat(54.83, "glock", 86, 0.038)
    u = clock(2.851)
    d.send(
        54.763,
        (ptone(u, hz(86)) + 0.35 * ptone(u, hz(86) * 1.0043))
        * gate(u, 0.17, 2.127, 0.724),
        0.024,
        -0.087,
        0.97,
    )
    n(54.788, "tremolo", 74, 2.913, 0.024, fade=1.02)
    # The first six ticks lose speed as the orbit breaks loose. A long
    # bowed note retains the door chime's interval under the slowdown.
    heel = CONTACTS["streetContact"]
    mark(heel, "Heel meets the road")
    kit(heel, "floor", 0.077, -1.81)
    sub(heel, 0.141, 26)
    for i, t in enumerate(CONTACTS["silver"]):
        mark(t, "Mercury " + str(i + 1))
        d.rush(t + 0.12, 0.122, 0.022, 0.42 - 0.28 * i, 612)
        n(t, "glock", [90, 93, 98][i], 1.3, 0.023, 0.51 - 0.416 * i)
    for i, t in enumerate(
        [55.18, 55.353, 55.539, 55.743, 55.978, 56.311, 56.804, 57.556]
    ):
        kit(t, "block", 0.061 - 0.004 * i, 9.318 - i * 1.926, -0.713 + i * 0.201)
        kit(t + 0.037, "brush", 0.037, 1.77 - i * 0.73, 0.244)
    run(54.895, p, 26, [0, 0, 7, 0, 12, 10, 7, 0], 0.85, True)
    n(55.291, "tremolo", 74, 1.793, 0.041, fade=0.62)
    n(55.122, "roll", 60, 2.117, 0.067, -0.271, fade=1.741, slur=0.161)
    mark(57.125, "Closing circle")
    u = clock(5.641)
    down = hz(50) - (hz(50) - hz(26)) * fenv(u, 0.019, 1.341)
    bedtone = sweep(down) + 0.316 * sweep(down * 2.013) + 0.217 * sweep(down * 3)
    d.send(56.017, bedtone * gate(u, 0.643, 3.376, 2.261), 0.098, -0.041, 0.42)
    n(57.189, "legato", 38, 4.114, 0.042, 0.286, fade=0.541)
    n(57.246, "violins", 83, 3.012, 0.025, -0.36, fade=0.841, slur=1.479)
    n(58.327, "violins", 79, 3.311, 0.026, 0.419, fade=0.841, slur=1.49)
    for j, k in enumerate([86, 81, 83, 79, 71, 67]):
        t = 57.38 + j * 0.323 + j * j * 0.0741
        n(t, "harp", k, 2.481, 0.027, 0.643 * np.cos((t - 57.4) * 1.128))
    d.rush(59.342, 0.504, 0.039, -0.671, 112)
    d.rush(59.541, 0.438, 0.017, 0.452, 374)
    mark(60.3, "The far curb")
    low(60.083, 23, 3.81, 0.076, 0.24)
    chord(60.673, 3.386, [59, 66, 74, 79], 0.043, fade=2.79)
    for i in range(3):
        length = 2.936 - i * 0.297
        u = clock(length)
        frequency = hz([71, 67, 86][i])
        # Each chime harmonic moves from the opposite pavement toward
        # the hand. Its envelope runs backwards and stops abruptly.
        d.send(
            64.005 - length,
            (ptone(u, frequency) + 0.38 * ptone(u, frequency * 1.997))
            * gate(u, length - 0.071, length - 0.055, 0.055)
            * np.exp(1.47 * (u - length)),
            0.026,
            (-1) ** i * 0.321,
            0.36,
        )
    mark(64.417, "Fingers cross")
    # Dry click followed by 2/3 s of almost silent pressure.
    kit(64.412, "rim", 0.078, -0.54, -0.061, 0.193, wet=0.021)
    kit(64.427, "block", 0.069, 2.44, 0.146, 0.119, wet=0.012)
    low(64.497, 27, 0.804, 0.071, 0.38)
    d.rush(65.256, 0.394, 0.071, 0.038, 84)
    mark(CONTACTS["outward"], "The white edge breaks free")
    boom(CONTACTS["outward"], 1.42, 24)
    sub(65.331, 0.264, 26, 1.92)
    kit(65.268, "gong", 0.086, -10.714, 0.142, 3.374)
    kit(65.372, "crash", 0.094, -6.883, -0.361)
    n(65.421, "trombone", 45, 2.287, 0.073, -0.171, fade=0.127)
    n(65.499, "tuba", 26, 2.052, 0.063, 0.071, fade=0.212)
    n(65.784, "legato", 50, 2.216, 0.061, fade=0.201)
    chord(65.378, 2.228, [62, 69, 74, 76], 0.049, fade=0.661)
    for i, delay in enumerate([0.164, 0.286, 0.413, 0.567, 0.806, 1.284, 1.851]):
        t = CONTACTS["outward"] + delay
        kit(
            t,
            "floor" if i % 2 else "tom",
            0.088 - 0.004 * i,
            -3.212 + i * 0.713,
            (-1) ** i * 0.516,
        )
        sub(t, 0.127 if i < 4 else 0.092, 31 - i, 5.01)
    mark(67.756, "The slabs come down")
    boom(67.756, 1.1, 26)
    for j, k in enumerate([74, 71, 69, 67, 64, 62]):
        repeat(67.812 + p * j, "harp", k, 0.033)
    n(68.119, "legato", 38, 2.981, 0.043, fade=0.491)
    n(69.74, "roll", 60, 2.372, 0.076, -0.26, fade=1.981, slur=0.096)
    chord(70.004, 2.108, [62, 69, 74, 76], 0.036, fade=1.544)
    d.rise(72, 1.863, 0.073)
    d.rush(72, 0.657, 0.063, 0.17)
    check = CONTACTS["blueCheck"]
    mark(check, "Blue wrist lock")
    kit(check, "rim", 0.159, -0.47, -0.19, 0.243, wet=0.114)
    kit(check + 0.011, "side", 0.094, -3.1, -0.06, 0.371)
    sub(check, 0.135, 32, 6.12)
    mark(CONTACTS["blueFinish"], "Pressure at the hem")
    boom(CONTACTS["blueFinish"], 1.24)
    sub(72.071, 0.169, 26, 1.58)
    kit(72.013, "gong", 0.101, -6, 0.39, 3.554)
    kit(72.003, "crash", 0.089, -8.821, -0.28)
    n(72.31, "horn", 38, 1.921, 0.048, fade=0.41)
    kit(73.527, "floor", 0.084, -0.5, -0.4)
    kit(73.59, "block", 0.047, -7, -0.41)
    d.rush(73.606, 0.286, 0.034, -0.48, 236)
    n(73.845, "harp", 52, 2.031, 0.037)
    repeat(74.18, "glock", 83, 0.018)


def crown():
    mark(76, "Black Crown / nine bars, 180")
    step = 1 / 3
    for j, p in enumerate([47, 43]):
        t = 76.381 + j * step * 1.5
        n(t, "horn", p, 1.418, 0.062)
        n(t, "trombone", p, 0.758, 0.051)
        n(t, "tuba", p - 12, 0.716, 0.058)
        low(t, p - 24, 1.07, 0.147, 0.31)
    for j in range(10):
        t = 77.59 + j / 6
        kit(
            t,
            ["high", "tom", "tom", "floor", "high"][j % 5],
            0.038 + j * 0.006,
            3.6 - j * 0.78,
            -0.31 + 0.068 * j,
            0.499,
        )
        if j % 3 == 0:
            kit(t, "snare", 0.042, -2.636, 0.27)
    crossing = CONTACTS["crossingHit"]
    d.rush(crossing, 0.62, 0.057, 0.379)
    boom(crossing, 1.15)
    kit(crossing, "crash", 0.061, -6.47, -0.277)
    mark(crossing, "The crosswalk lets go")
    for bar, root in enumerate([26, 23]):
        t = 79 + 1 / 3 + bar * step * 4
        run(t, step, root, [0, 0, 7, 0, 12, 10, 7, 0], 0.99, True)
        bed(t, 4 * step, root, 1.21)
        for j in (0, 1.5, 2.5):
            n(t + step * j, "low", root, 0.376, 0.071)
            kit(t + step * j, "kick", 0.084, -0.92)
        call(t, root + 7, 0.89)
    for i, t in enumerate(CONTACTS["duelHits"]):
        p = [31, 29, 26, 28, 25, 26][i]
        mark(t, "Reflection " + str(i + 1))
        boom(t, 0.68 + i * 0.061, p)
        call(t, p + 7, 0.83 + i * 0.037)
        for j, k in enumerate([0, 7, 12]):
            n(t + 0.114 + j * 0.092, "cello", p + 12 + k, 0.253, 0.061)
            if i >= 3:
                n(t + 0.092 + j * 0.081, "spic", p + 36 + k, 0.262, 0.042)
        kit(t - 0.043, "snare", 0.036, -4, 0.47, 0.29)
    chord(85.31, 2.717, [62, 65, 68, 71], 0.053, fade=1.301)
    n(85.394, "roll", 60, 2.657, 0.089, -0.24, fade=2.372, slur=0.068)
    n(85.68, "tremolo", 74, 2.394, 0.04, fade=1.07)
    crown_at = CONTACTS["crownHit"]
    mark(crown_at, "Ink crown")
    boom(crown_at, 1.12, 25)
    call(crown_at, 32, 1.194)
    low(86.47, 25, 1.788, 0.166, 0.39)
    d.rise(87.992, 1.175, 0.118)
    for j in range(12):
        kit(87 + j / 12, "snare", 0.013 + j * 0.005, -4.271 + j * 0.32, -0.176, 0.182)
    mark(88, "The orbit / 240 frames")


def six():
    # The meter at 192 lasts exactly twelve bars. Hold the first two
    # beats clear for the charge, then let all four orchestral colors stack.
    beat = 5 / 16
    mark(92, "192 / twelve bars")
    d.rush(92.782, 0.819, 0.071, 0.091, 76)
    n(92.085, "roll", 60, 0.715, 0.092, -0.46, fade=0.563, slur=0.064)
    burst, catch = CONTACTS["burstAt"], CONTACTS["catchAt"]
    mark(burst, "The edge of the picture breaks")
    for at, v in [
        (burst, 1.31),
        (95.75, 0.91),
        (99.5, 1.05),
        (100.839, 1.18),
        (103.25, 0.84),
        (catch, 1.52),
    ]:
        boom(at, v)
        kit(at, "crash", v * 0.08, -3.681, -0.31)
        kit(at + 0.04, "gong", v * 0.047, -0.663, 0.376, 2.44)
    roots = [26, 22, 24, 26, 29, 31, 34, 24, 33, 26, 31, 26]
    for i, root in enumerate(roots):
        t = 92 + 4 * beat * i
        if i == 0:
            call(burst, 33, 1.251)
            continue
        if i == 10:
            break
        v = 1.02 if i < 6 else 1.14
        bed(t, 4 * beat, root, 0.941)
        # 3+3+2 strings. The inner voice changes mode as the crest turns gold.
        third = 3 if i in (3, 5, 8, 9) else 4
        pattern = [0, 7, 12, 0, 7, 12, third, 7]
        run(t, beat, root, pattern, 0.95 * v, i >= 3)
        for j in (0, 3, 6):
            pos = t + beat * 0.5 * j
            n(pos, "low", root, 0.409, 0.065)
            kit(
                pos,
                "kick" if j == 0 else "floor",
                0.104 if not j else 0.052,
                -2.11 if not j else 0.64,
                0.101,
                0.777,
            )
        for j in (1, 2.5, 3.5):
            kit(
                t + beat * j,
                "snare" if j == 1 else "brush",
                0.052 if j == 1 else 0.043,
                -2.17,
                0.23,
                0.293,
            )
        if i in (1, 2, 6, 7, 8, 9):
            call(t, root + 7 if root < 31 else root, v)
            call(t + beat * 2.5, root + 7 if root < 31 else root, 0.61)
    # First four notes are the same descent as the train door, shifted
    # down to mid-brass. Each fifth receives a real breath between swells.
    brass = [
        (0, 59, 1.82),
        (1.54, 55, 1.53),
        (3, 57, 1.68),
        (4.5, 62, 2.29),
        (6.56, 60, 1.77),
        (8, 57, 2.27),
        (10, 60, 2.18),
        (12, 62, 2.22),
        (14, 65, 2.4),
        (16, 67, 2.3),
        (18, 70, 2.1),
        (20, 69, 3.45),
        (23, 67, 1.95),
        (24.5, 64, 1.89),
        (26, 69, 2.49),
        (28, 71, 1.69),
        (29.5, 69, 2.06),
        (31, 74, 1.639),
    ]
    for beatN, p, span in brass:
        q = 92.851 + beatN * beat
        n(q, "horn", p if p < 64 else p - 12, span * beat, 0.064)
        n(q, "violins", p + 12, span * beat + 0.129, 0.04, -0.424, fade=0.039)
        if beatN >= 8:
            n(q + 0.021, "legato", p - 12, span * beat + 0.044, 0.041)
    for j, p in enumerate([50, 57, 62, 65, 67, 69, 70, 72, 76, 81, 83, 86]):
        q = CONTACTS["pulses"][j]["at"]
        mark(q, "Transfer " + str(j + 1))
        n(
            q,
            "wood" if j < 6 else "glock",
            p,
            0.571,
            0.056 if j < 6 else 0.024,
            -0.5 + j * 0.093,
        )
        kit(q, "block" if j < 6 else "rim", 0.051, -7 + j * 0.819, -0.5 + j * 0.093)
        if j % 3 == 0:
            sub(q, 0.159, roots[j // 4 + 3])
    mark(100.839, "Street peels off")
    for i in range(13):
        kit(
            99.551 + i * 0.099,
            "snare",
            0.022 + i * 0.0037,
            -5 + i * 0.53,
            -0.42 + 0.062 * i,
            0.324,
        )
    line("glock", 101.014, beat, [(0, 95), (1, 91)], 4, 0.032)
    chord(100.812, 1.546, [64, 69, 76], 0.036)
    chord(102.068, 1.396, [67, 71, 79], 0.041)
    n(102.08, "roll", 60, 2.394, 0.085, -0.33, fade=2.127, slur=0.119)
    d.rise(catch, 2.212, 0.082)
    d.rush(catch, 0.589, 0.059, 0.412)
    mark(catch, "Catch the window")
    sub(104.531, 0.19, 26, 1.73)
    for p in (38, 45, 50, 59):
        n(104.421, "horn", p, 2.58, 0.033, fade=0.063, slur=1.626)
    chord(104.431, 2.802, [62, 69, 74, 83], 0.04)
    for j, p in enumerate([86, 81, 79, 74, 71, 69, 67, 62]):
        n(104.868 + 0.141 * j, "harp", p, 2.16, 0.031)


def coda():
    mark(107, "Two tails, one window")
    line("harp", 107, 0.375, [(0.04, 71), (0.92, 67)], 3.81, 0.057)
    bed(107.125, 1.019, 31, 0.571)
    d.rush(108.11, 0.481, 0.064, 0.412, 142)
    # Phrasing follows the feet, not the bar. Leave a clean hole before
    # the long hit-stop and then let the metal fall without the orchestra.
    angles = [26, 33, 26, 29, 25, 26, 29, 26, 31, 26]
    # The second beat is a miss. Mute the drum accent, preserving the
    # sampler's round-robin draw and the strings under the passing air.
    gains = [1.32, 0, 1.17, 0.83, 0.974, 1.19, 0.826, 1.647, 0.887, 1.103]
    for i, offset in enumerate(LAST_HITS[:-1]):
        t = 107 + offset
        p, v = angles[i], gains[i]
        mark(
            t,
            [
                "Red lands",
                "Slip",
                "Return",
                "First bounce",
                "Red counters",
                "Back to the edge",
                "Second bounce",
                "Ring out",
                "Skip",
                "Over the rim",
            ][i],
        )
        boom(t, v, p)
        if i < 7:
            if i in (0, 2, 4, 5):
                call(t, p + 7, v * 0.87)
            for j, delta in enumerate([0, 7, 12, 7]):
                n(
                    t + 0.133 * j,
                    "cello",
                    p + 12 + delta,
                    0.283,
                    0.057 if j == 0 else 0.039,
                )
                n(t + 0.063 + 0.133 * j, "spic", p + 36 + delta, 0.207, 0.036)
            kit(t + 0.254, "brush", 0.041, -0.96, -0.234)
        if i == 7:
            kit(t + 0.067, "crash", 0.094, -8.47, -0.381)
            sub(t + 0.075, 0.223, 26, 2.513)
            call(t, 33, 1.281)
            n(t, "horn", 59, 0.944, 0.066)
            n(t + 0.744, "horn", 55, 0.834, 0.053)
        if i in (8, 9):
            kit(t + 0.042, "floor", 0.118, 1 - i * 0.447, 0.37)
            kit(t + 0.077, "block", 0.078, -3.124, 0.467)
    chord(108.17, 2.524, [57, 62, 69], 0.033, fade=0.541)
    chord(110.694, 2.961, [59, 65, 68, 71], 0.046, fade=0.99)
    n(112.233, "roll", 60, 1.742, 0.074, -0.271, fade=1.54, slur=0.097)
    d.rise(113.991, 1.262, 0.073)
    mark(107 + LAST_HITS[-1], "Crown snaps")
    n(107 + LAST_HITS[-1], "glock", 88, 0.861, 0.027, 0.441, wet=0.1)
    mark(116.8, "Title")
    boom(116.8, 1.711)
    kit(116.8, "gong", 0.124, -5, -0.483, 1.96)
    kit(116.818, "tom", 0.171, 0.61, 0.143)
    call(116.8, 33, 1.452)
    n(116.801, "glock", 91, 0.952, 0.041)


def foley():
    d.effects = True
    platform = MASTER / "platform.wav"
    subprocess.run(
        [
            sys.executable,
            str(ROOT / "scripts/sound.py"),
            "--no-score",
            "--out",
            str(MASTER / "arrival-fx.wav"),
        ],
        check=True,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(MASTER / "arrival-fx.wav"),
            "-af",
            "atempo=1.2,apad",
            "-t",
            "15",
            str(platform),
        ],
        check=True,
    )
    sr, a = wavfile.read(platform)
    assert sr == FS
    d.send(0, a.astype(float) / 32768, 0.52)
    # Rain falling on a small plastic roof is a different sound from the
    # last few droplets free in the air. Let the rain die with the brass.
    rng = d.rng
    for begin, end, v in [
        (13.91, 20.87, 0.008),
        (29.54, 51.25, 0.006),
        (51.011, 54.938, 0.014),
        (54.62, 57.51, 0.009),
        (65.28, 75.75, 0.012),
        (76.38, 80.18, 0.007),
        (89.16, 91.89, 0.0017),
        (106.32, 116.63, 0.0038),
    ]:
        u = clock(end - begin)
        for side in (-0.717, 0.717):
            e = gate(u, 0.388, u[-1] - 0.436, 0.436)
            d.send(
                begin,
                (d.noise(u, 110, 371) + 0.339 * d.noise(u, 2600, 9600)) * e,
                v,
                side,
            )

    # The underground is still there. Reprise the opening traction
    # harmonics as a distant train coasts away below the tabletop.
    u = clock(1.34)
    phase = 2 * np.pi * np.cumsum(53 + 13.4 * np.exp(-2.01 * u) + 1.6 * ptone(u, 0.46)) / FS
    hum = 0.8 * np.sin(phase) + 0.36 * np.sin(phase * 2.013) + 0.17 * np.sin(phase * 3.06)
    hum *= gate(u, 0.366, 0.682, 0.624)
    d.send(115.347, hum, 0.019, -0.07)
    d.send(115.366, hum, 0.006, 0.63)

    def tick(t, v, pan, base=560):
        u = clock(0.141)
        thwack = d.noise(u, base * 0.42, base * 4.316) * np.exp(-u * 119)
        plate = ptone(u, base) * np.exp(-u * 76) + 0.65 * ptone(
            u, base * 2.71
        ) * np.exp(-u * 45)
        d.send(t, (thwack + plate) * fenv(u, 0, 0.0013), v, pan, 0.51)

    for count, s in enumerate([15.58, 15.985, 50.84, 91.376, 91.611, 107.297]):
        tick(
            s,
            0.063 if count in (3, 4) else 0.044,
            0.32 if count < 5 else -0.41,
            1354 - 133 * (count % 2),
        )
    for j in range(10):
        at = 16.48 + rng.uniform(0.082, 1.127)
        pace = rng.uniform(0.177, 0.272)
        sign = (-1) ** j
        for i in range(9):
            tick(
                at + pace * i + rng.uniform(-0.027, 0.023),
                0.013 + rng.random() * 0.025,
                sign * (0.09 + 0.087 * i),
                rng.uniform(204, 402),
            )
    for j in range(6):
        tick(16.816 + j * 0.421, 0.069, 0.29, 537 + 309 * (j % 2))
    # Very short vinyl lifts and a second, deeper fabric sound following
    # each direction change. Similar gestures repeat at different scales.
    for i, at in enumerate(
        [
            19.627,
            20.223,
            21.252,
            21.916,
            22.641,
            23.875,
            24.791,
            25.182,
            26.253,
            27.163,
            28.374,
            30.189,
            30.618,
            31.102,
            31.614,
            32.617,
            33.342,
            34.431,
            35.501,
            36.891,
            38.892,
            39.44,
            40.31,
            41.633,
            43.026,
            45.624,
            46.833,
            48.752,
            50.327,
            53.42,
            54.373,
            55.624,
            57.263,
            59.317,
            62.76,
            63.768,
            65.466,
            65.854,
            66.273,
            67.552,
            69.751,
            70.386,
            71.413,
            72.272,
            72.781,
            73.85,
            76.609,
            77.739,
            78.583,
            79.544,
            80.413,
            81.881,
            82.162,
            82.78,
            83.364,
            83.919,
            84.423,
            84.939,
            85.566,
            86.224,
            87.569,
            92.33,
            93.146,
            94.43,
            95.831,
            97.43,
            98.12,
            99.63,
            100.611,
            102.491,
            103.719,
            104.831,
        ]
    ):
        side = (-1) ** i * rng.uniform(0.16, 0.783)
        d.rush(
            at,
            rng.uniform(0.093, 0.243),
            rng.uniform(0.011, 0.026),
            side,
            rng.uniform(140, 391),
        )
        d.rush(
            at + 0.107,
            rng.uniform(0.047, 0.132),
            rng.uniform(0.006, 0.011),
            -side * 0.65,
            rng.uniform(357, 836),
        )
    for q in (
        23.11,
        25.07,
        27.583,
        31.148,
        37.88,
        41.913,
        46.894,
        65.279,
        65.927,
        67.766,
        73.943,
        79.426,
        86.571,
        92.864,
        99.604,
        100.977,
        103.248,
        104.561,
        108.159,
        110.565,
        113.485,
        114.21,
        115.376,
    ):
        scatter = 1.61 if q >= 92 or 65 < q < 68 else 0.78
        pieces = 61 if q >= 92 or 65 < q < 68 or abs(q - 41.913) < 0.1 else 18
        for _ in range(pieces):
            r = rng.random()
            t = q + r * r * scatter
            x = rng.uniform(-0.895, 0.895)
            base = rng.uniform(213, 2261)
            v = (1 - 0.63 * r) * rng.uniform(0.009, 0.051)
            tick(t, v, x, base)
            if r > 0.59:
                tick(t + 0.061, v * 0.54, x, base * 0.89)
    for j in range(14):
        s = 54.47 + j * 0.052
        tick(s, 0.027, -0.75 + 0.11 * j, rng.uniform(1820, 3041))
    # Orbit. The low room tone and taps are un-gated by the music rest.
    u = clock(4.703)
    d.send(
        87.643,
        (ptone(u, hz(26)) + 0.491 * ptone(u, hz(38))) * gate(u, 0.744, 3.985, 0.713),
        0.013,
    )
    for i in range(3):
        at = 88.33 + i * 0.824
        d.rush(at, 0.441, 0.0037, 0.37 * (-1) ** i, 297)
    d.rush(90.924, 0.297, 0.0067, 0.487, 348)
    # Time-stretched rain becomes tiny pitched glass spheres. Sweep their
    # positions with the camera, with the last one held near the left ear.
    for j in range(19):
        u = clock(0.38)
        base = hz(76 + (j * 7) % 17)
        grain = sweep(base * (1 + 0.169 * np.exp(-56 * u)))
        grain += 0.286 * sweep(2.011 * base * (1 + 0.163 * np.exp(-61 * u)))
        at = 55.983 + 0.047 * j + 0.0074 * j * j
        pan = 0.785 * np.sin((at - 57.142) * 2.71)
        d.send(
            at, grain * gate(u, 0.002, 0.033, 0.345) * np.exp(-u * 12), 0.026, pan, 0.83
        )
    tick(64.412, 0.061, 0.146, 1866)
    for i, offset in enumerate(LAST_HITS):
        t = 107 + offset
        # The last hit is a few grams of ink. Let the falling pitch of the
        # crown come through instead of the broad rush of a tumbling body.
        gain = 0.004 if i == len(LAST_HITS) - 1 else (0.023 if i < 7 else 0.034)
        d.rush(t, 0.121 + 0.104 * (i % 3), gain, 0.331 * (-1) ** i)
        tick(t + 0.009, 0 if i == 1 else 0.064, 0.148 * (-1) ** i, 452 + 143 * (i % 4))
    # Crown spins independently before it strikes the board on its edge.
    clink = 107 + LAST_HITS[-1]
    thrown = 107 + LAST_HITS[7] + 0.056
    for j in range(11):
        u = j / 10
        t = thrown + (clink - 0.103 - thrown) * (0.891 * u + 0.109 * u * u)
        tick(t, 0.018 + 0.007 * (j / 10), 0.047 + 0.075 * j, 1146 - 73 * j)
    for j in range(8):
        tick(
            clink + 0.011 * j * j,
            0.063 * np.exp(-0.221 * j * j),
            0.28 + j * 0.079,
            rng.uniform(871, 2267),
        )


def bodywork():
    """Panel flex, road contact, the shoe on the M6 and the collapsing bays."""
    d.effects = True
    mark(CONTACTS["touchBus"], "Foot on the M6")
    mark(CONTACTS["returnAt"], "Back on the curb")
    mark(CONTACTS["implosion"], "M6 folds")
    # Keep one audible body pitch per chassis. The strike point chooses
    # the stereo position and the collision impulse controls the overtone.
    for event in CONTACTS["events"]:
        t = event["time"]
        x, y, _ = event["point"]
        force = min(1.0, event["force"] / 1.91) ** 0.71
        pan = 0.71 * np.tanh((x + 3.6) / 9.0)
        base = [118, 127, 105, 134, 101][event["cab"]]
        u = clock(0.61)
        rim = sweep(base * (1 + 0.63 * np.exp(-u * 47)))
        rim += 0.49 * ptone(u, 2.732 * base) * np.exp(-u * 7.3)
        rim += 0.21 * ptone(u, 6.271 * base) * np.exp(-u * 15)
        thud = d.noise(u, 70, 256) * 0.65 + rim
        scrape = d.noise(u, 611, 4612) * np.exp(-u * 31)
        envelope = gate(u, 0.0013, 0.19, 0.387) * np.exp(-u * (12.7 - 3.4 * force))
        amplitude = 0.084 if t < CONTACTS["outward"] else 0.059
        d.send(
            t,
            (thud + (0.32 + min(0.48, abs(y))) * scrape) * envelope,
            amplitude * force,
            pan,
            0.41,
        )
    for i, t in enumerate(CONTACTS["loose"]):
        u = clock(0.253)
        spring = sweep(315 + i * 27 + 352 * np.exp(-u * 19)) * np.exp(-u * 18)
        d.send(
            t,
            (spring + d.noise(u, 460, 3150) * np.exp(-u * 71))
            * gate(u, 0.001, 0.037, 0.21),
            0.043,
            0.45 - 0.45 * i,
            0.29,
        )
    # A thin metal drum under the toe and a much darker curb on landing.
    for t, f, level, pan in [
        (CONTACTS["touchBus"], 198, 0.137, -0.07),
        (CONTACTS["toeOff"], 244, 0.054, -0.069),
        (CONTACTS["returnAt"], 86, 0.079, 0.47),
    ]:
        u = clock(0.483)
        ring = ptone(u, f) + 0.26 * ptone(u, f * 1.737) + 0.23 * ptone(u, f * 3.93)
        toe = d.noise(u, 134, 1447) * np.exp(-u * 71)
        d.send(
            t,
            (toe + ring * np.exp(-u * 13.8)) * gate(u, 0.001, 0.12, 0.325),
            level,
            pan,
            0.33,
        )
    # The rail complains under compression, followed by several permanent
    # folds at different points along the coach and one rebound on its springs.
    u = clock(1.31)
    strain = sweep(116 + 47 * np.sin(u * 8.15) + 8 * ptone(u, 21) + 39 * np.exp(-u * 9))
    strain += 0.46 * sweep(448 - 186 * u + 10 * ptone(u, 22))
    drag = strain * (0.15 + 0.51 * d.noise(u, 14, 73)) + 0.49 * d.noise(u, 105, 446)
    d.send(
        CONTACTS["implosion"] + 0.041,
        drag * gate(u, 0.077, 0.542, 0.763),
        0.052,
        -0.066,
        0.5,
    )
    for t, level, pan, f in [
        (0.063, 0.091, 0.012, 168),
        (0.139, 0.061, -0.19, 234),
        (0.218, 0.058, 0.164, 186),
        (0.31, 0.071, -0.26, 288),
        (0.444, 0.061, 0.215, 196),
        (0.672, 0.074, -0.1, 82),
        (0.834, 0.049, 0.218, 127),
        (1.19, 0.027, -0.17, 157),
    ]:
        u = clock(0.42)
        folded = sweep(f * (1.9 - 0.84 * fenv(u, 0, 0.074))) + 0.81 * d.noise(
            u, 243, 2355
        )
        d.send(
            CONTACTS["implosion"] + t,
            folded * np.exp(-u * 21) * gate(u, 0.001, 0.064, 0.33),
            level,
            pan,
            0.41,
        )


def porcelain():
    """Group chips landing within one auditory transient and voice the heaviest."""
    d.effects = True
    clusters = {}
    for chip in CONTACTS["ceramic"]:
        if chip["time"] < 85.94:
            clusters.setdefault(round(40 * chip["time"]), []).append(chip)
    u = clock(0.17)
    for k, batch in clusters.items():
        chip = max(batch, key=lambda c: c["fall"])
        t = chip["time"]
        pan = 0.79 * np.tanh((chip["x"] - (3.31 if t < 30 else 0.18)) / 4.5)
        note = 810 + (k * 983 % 2111)
        ceramic = (
            ptone(u, note)
            + 0.471 * ptone(u, 1.643 * note)
            + 0.17 * ptone(u, 2.38 * note)
        )
        body = ceramic * np.exp(-47 * u) + 0.62 * d.noise(u, 387, 4463) * np.exp(
            -193 * u
        )
        level = (
            0.008
            * min(2.4, len(batch) ** 0.46)
            * min(1.34, 0.39 + 0.41 * np.sqrt(chip["fall"]))
        )
        d.send(t, body * gate(u, 0.00031, 0.062, 0.1), level, pan, 0.51)
    for t, pan in [(25.147, 0.418), (81.396, -0.218), (84.748, 0.216)]:
        u = clock(0.482)
        buzz = (ptone(u, 120) + 0.42 * ptone(u, 360) + 0.21 * ptone(u, 1080)) * 0.43
        hum = (buzz + 0.23 * d.noise(u, 680, 3769)) * (0.5 + 0.5 * ptone(u, 60))
        d.send(t, hum * gate(u, 0.019, 0.212, 0.27), 0.038, pan, 0.13)


def main():
    MASTER.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    for section in (
        way_home,
        inspection,
        express,
        echoes,
        crown,
        six,
        coda,
        foley,
        bodywork,
        porcelain,
    ):
        print(section.__name__, flush=True)
        section()
    perform(d, CONTACTS, mark)
    out = d.bounce()
    peak = float(np.max(np.abs(out)))
    assert np.isfinite(peak) and peak < 1
    print(f"{d.events} events / peak {20 * np.log10(peak):.2f} dBFS")
    for a, b in [
        (0, 15),
        (15, 21),
        (21, 30),
        (30, 40),
        (40, 52),
        (52, 57),
        (57, 65),
        (65, 70),
        (70, 76),
        (76, 88),
        (88, 92),
        (92, 107),
        (107, 116),
        (116, 118),
    ]:
        x = out[FS * a : FS * b]
        print(
            f"{a:3d}–{b:3d}  RMS {10 * np.log10(np.mean(x * x)):.2f} dBFS, corr {np.corrcoef(x.T)[0, 1]:.3f}"
        )
    wav = MASTER / "last-stop.wav"
    wavfile.write(wav, FS, np.int16(np.rint(32767 * out)))
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-i",
            str(wav),
            "-c:a",
            "aac",
            "-b:a",
            "256k",
            "-movflags",
            "+faststart",
            "-metadata",
            "title=Last Stop, Home",
            "-metadata",
            "album=The Last Fight",
            "-metadata",
            "artist=Spring St",
            str(PUBLIC / "last-stop.m4a"),
        ],
        check=True,
    )
    (PUBLIC / "cues.json").write_text(
        json.dumps(sorted(notes, key=lambda x: x["sample"]), indent=2) + "\n"
    )


if __name__ == "__main__":
    main()
