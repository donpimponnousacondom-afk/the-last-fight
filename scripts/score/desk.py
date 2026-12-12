"""Orchestral and miniature sound stage for Last Stop, Home.

Linear 48 kHz stereo. Times are absolute seconds on the 60 fps clock. Each
instance gets a fresh seed so a full bounce or an individual stem is repeatable.
"""

import warnings
from functools import lru_cache

import numpy as np
from library import SAMPLES, acquire
from scipy import ndimage, signal
from scipy.io.wavfile import WavFileWarning, read

FS = 48_000
TAU = np.pi * 2
LENGTH = 118


def clock(duration):
    return np.arange(round(duration * FS)) / FS


def norm(a):
    return a / np.sqrt(np.mean(a * a) + 1e-14)


def hz(p):
    return 440 * 2 ** ((p - 69) / 12)


def fenv(u, a, b):
    q = np.clip((u - a) / (b - a), 0, 1)
    return q * q * (3 - 2 * q)


def gate(u, attack, hold, release):
    return fenv(u, 0, attack) * (1 - fenv(u, hold, hold + release))


def sweep(f):
    return np.sin(np.cumsum(f * TAU / FS))


def ptone(u, hz):
    return np.sin(TAU * hz * u)


def filt(x, low, high, order=2):
    return signal.sosfilt(
        signal.butter(order, [low, high], btype="bandpass", fs=FS, output="sos"),
        x,
        axis=0,
    )


@lru_cache(maxsize=150)
def sample(instrument, j):
    source, midi, checksum = SAMPLES[instrument][j]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", WavFileWarning)
        sr, a = read(acquire((source, midi, checksum)))
    a = a.astype("float32") / float(2 ** (8 * a.dtype.itemsize - 1))
    if a.ndim == 1:
        a = np.repeat(a[:, None], 2, axis=1)
    # The KS harp uses a different octave convention from the rest of the
    # library. The sustained G3 is G3 at 196 Hz, not G4 at 392 Hz.
    frame = max(int(sr * 0.01), 1)
    energy = np.mean(
        a[: len(a) // frame * frame].reshape(-1, frame, 2) ** 2, axis=(1, 2)
    )
    peak = np.sqrt(np.percentile(energy, 99.5))
    # Align to the leading edge, retaining soft attacks and enough preroll
    # for the rosin noise. Do not square off the start of a bowed note.
    attack = max(0, np.argmax(energy > peak * peak * 0.008) * frame - frame)
    return a[attack:] / max(peak, 0.00005), sr


parts = {
    "bass": (0.25, 0.32),
    "low": (0.22, 0.44),
    "cello": (0.32, 0.54),
    "pluck": (0.24, 0.5),
    "legato": (0.18, 0.76),
    "tremolo": (-0.32, 0.93),
    "violins": (-0.26, 0.91),
    "spic": (-0.31, 0.73),
    "horn": (-0.11, 0.86),
    "fan": (-0.14, 0.79),
    "trombone": (0.2, 0.79),
    "tuba": (0.06, 0.68),
    "bassoon": (-0.19, 0.67),
    "harp": (-0.15, 0.85),
    "glock": (0.28, 0.92),
    "wood": (-0.05, 0.44),
}
lead = {
    "low": 0.026,
    "spic": 0.041,
    "cello": 0.023,
    "pluck": 0.01,
    "violins": 0.078,
    "tremolo": 0.106,
    "legato": 0.063,
    "horn": 0.069,
    "fan": 0.026,
    "trombone": 0.029,
    "bassoon": 0.022,
    "tuba": 0.019,
    "harp": 0.009,
    "bass": 0.013,
}
correct = {"harp": -12}


class Desk:
    def __init__(self):
        shape = (LENGTH * FS, 2)
        self.dry = np.zeros(shape, dtype="float32")
        self.wet = np.zeros_like(self.dry)
        self.fx = np.zeros_like(self.dry)
        self.effects = False
        self.rng = np.random.default_rng(744106)
        self.turn = {}
        self.events = 0

    def send(self, start, wave, level=1.0, pan=0.0, room=0.0):
        i = round(start * FS)
        a, b = max(0, -i), min(len(wave), len(self.dry) - i)
        if b <= a:
            return
        pan = np.clip(pan, -1, 1)
        if wave.ndim == 1:
            wave = wave[:, None]
        mix = level * wave[a:b] * np.sqrt([1 - pan, 1 + pan])
        bus = self.fx if self.effects else self.dry
        bus[i + a : i + b] += mix
        if room:
            self.wet[i + a : i + b] += mix * room
        self.events += 1

    def noise(self, u, lo, hi):
        extra = min(12288, int(3 * FS / lo))
        return norm(filt(self.rng.standard_normal(len(u) + extra), lo, hi)[extra:])

    def n(
        self,
        t,
        key,
        pitch,
        dur,
        level,
        pan=None,
        *,
        wet=None,
        fade=0.0,
        slur=0.0,
        loose=1.0,
    ):
        """A single sampled event. Level is desired RMS at the peak of the note."""
        bank = SAMPLES[key]
        midi = pitch - correct.get(key, 0)
        base = min([x[1] for x in bank], key=lambda n: abs(n - midi))
        available = [j for j, x in enumerate(bank) if x[1] == base]
        rr = self.turn.get((key, base), 0)
        self.turn[key, base] = rr + 1
        data, sr = sample(key, available[rr % len(available)])
        rate = (
            sr
            / FS
            * 2 ** ((midi - base + self.rng.uniform(-0.041, 0.041) * loose) / 12)
        )
        i = round(min(dur * FS, (len(data) - 2) / rate))
        if i <= 1:
            return
        x = np.arange(i) * rate
        j = x.astype("int32")
        fract = (x - j)[:, None]
        wave = data[j] * (1 - fract) + data[j + 1] * fract
        # Slightly narrower than the original stereo pair so the separate
        # sections can be placed in the sound stage again.
        if key in parts:
            wave = 0.76 * wave + 0.24 * wave.mean(axis=1, keepdims=True)
        a = min(i, max(3, round(FS * max(0.001, fade))))
        b = min(i, max(3, round(FS * (slur or min(dur * 0.43, 0.289)))))
        wave[:a] *= np.sin(np.linspace(0, np.pi / 2, a))[:, None] ** 2
        wave[-b:] *= np.cos(np.linspace(0, np.pi / 2, b))[:, None] ** 2
        p, w = parts.get(key, (0.0, 0.51))
        if pan is None:
            pan = p + self.rng.uniform(-0.053, 0.053)
        if wet is None:
            wet = w
        self.send(
            t - lead.get(key, 0) + loose * self.rng.uniform(-0.007, 0.007),
            wave,
            level * (1 + loose * self.rng.uniform(-0.08, 0.054)),
            pan,
            wet,
        )

    def kit(self, t, key, v, pitch=0.0, pan=0.0, dur=None, *, wet=0.58):
        self.n(
            t,
            key,
            60 + pitch,
            dur
            or {
                "block": 0.51,
                "side": 0.34,
                "brush": 0.32,
                "crash": 1.79,
                "rim": 0.57,
                "gong": 4.2,
            }.get(key, 1.12),
            v,
            pan,
            wet=wet,
            loose=0.27,
        )

    def low(self, t, key, dur, v, drive=0.17):
        """Bass with a little 2nd/3rd harmonic to survive phone speakers."""
        u = clock(dur)
        phase = TAU * hz(key) * u + 0.17 * (1 - np.exp(-u * 21))
        raw = np.sin(phase) + drive * (
            1.17 * np.sin(phase * 2)
            + 0.62 * np.sin(phase * 3)
            + 0.19 * np.sin(phase * 4)
        )
        e = gate(u, min(0.037, dur * 0.1), dur * 0.68, dur * 0.32) * (
            0.64 + 0.36 * np.exp(-u * 8)
        )
        self.send(t, raw * e, v)

    def sub(self, t, v, pitch=26, decay=3.9):
        u = clock(2.6)
        f = hz(pitch)
        y = sweep(f + 42 * np.exp(-u * 21) + 59 * np.exp(-u * 145))
        skin = self.noise(u, 110, 332) * np.exp(-u * 16)
        self.send(
            t,
            (y + 0.15 * np.tanh(3 * y) + 0.231 * skin)
            * np.exp(-u * decay)
            * fenv(u, 0, 0.005),
            v,
            0,
            0.08,
        )

    def hit(self, t, v=1, pitch=26):
        self.kit(t, "kick", 0.191 * v, -2.81)
        self.kit(t - 0.008, "tom", 0.092 * v, 0.6, 0.21, 1.54)
        self.kit(t + 0.01, "snare", 0.084 * v, -4.7, -0.26, 0.65)
        self.sub(t, 0.253 * v, pitch)

    def rush(self, end, dur, v, pan=0.0, low=108):
        u = clock(dur * 1.76)
        q = u / dur
        e = fenv(q, 0, 0.921) * (1 - fenv(q, 0.977, 1.756))
        air = self.noise(u, low, low * 3.23) + 0.364 * self.noise(
            u, low * 4, low * 12
        ) * np.maximum(0, (1 - abs(q - 1) * 1.61))
        self.send(end - dur, air * e * v, 1, pan, 0.89)

    def rise(self, end, dur, v, pan=0.31):
        self.n(
            end - dur,
            "rise",
            60 - 12 * np.log2(dur / 1.49),
            dur + 0.65,
            v,
            pan,
            fade=dur * 0.35,
            slur=0.63,
        )

    def echo(self):
        # Sparse early bounces, a wider late tail. Never send infra-bass to
        # the long room. Each wall has its own diffusion and resonance.
        t = clock(2.56)
        ir = []
        for c in range(2):
            h = np.zeros_like(t)
            for ms, amp in [
                (21, 0.14),
                (35, 0.11),
                (42, -0.098),
                (65, 0.106),
                (91, -0.085),
                (123, 0.073),
                (170, 0.061),
                (192, -0.043),
            ]:
                h[int((ms + self.rng.uniform(-4.3, 4.3)) * FS / 1000)] = amp
            envelope = fenv(t, 0.029, 0.081) * np.exp(-t * 3.21)
            for a, b, v in [(154, 6981, 0.52), (101, 1173, 0.37), (906, 9486, 0.139)]:
                h += v * envelope * self.noise(t, a, b) / np.linalg.norm(envelope)
            ir.append(filt(h, 108, 11432).astype("float32"))
        rev = np.zeros_like(self.wet)
        for c in range(2):
            send = 0.842 * self.wet[:, c] + 0.336 * self.wet[:, 1 - c]
            rev[:, c] = signal.oaconvolve(send, ir[c])[: len(send)]
        return rev

    def bounce(self):
        # Duck only a few dB on big orchestral transients. The deliberate
        # four-second rest and the finger crossing stay very quiet.
        u = clock(LENGTH)
        rev = self.echo()
        music = self.dry + 0.712 * rev
        self.wet = None
        music *= (1 - fenv(u, 87.947, 88.053) * 0.996 * (1 - fenv(u, 91.79, 91.989)))[
            :, None
        ]
        # A true gap before the crossing. The dry foley click remains
        # on its own bus. Make a smaller pocket around the last impact.
        for begin, end in ((64.021, 64.396), (113.986, 114.19)):
            music *= (
                1
                - 0.998
                * fenv(u, begin, begin + 0.045)
                * (1 - fenv(u, end, end + 0.016))
            )[:, None]
        # Make space for two tiny, spatially separate cues after the
        # ring-out. Leave the effects bus alone until the title strikes.
        music *= (1 - 0.72 * fenv(u, 115.61, 116.0) * (1 - fenv(u, 116.793, 116.8)))[:, None]
        # Pull the whole room, including the wet street, into a short
        # pocket of near silence after the seal. The transient at 65.25 s
        # arrives at full level, with the low choir coming in behind it.
        vacuum = fenv(u, 64.866, 65.003) * (1 - fenv(u, 65.202, 65.246))
        mix = (music + self.fx) * (1 - 0.982 * vacuum)[:, None]
        x = filt(mix, 24, 18916, 2)
        # Clear some of the lower midrange the brass shares with the room.
        # The stereo bass is strongest in the centre of the frame.
        x -= 0.11 * signal.sosfiltfilt(
            signal.butter(1, [160, 484], btype="bandpass", fs=FS, output="sos"),
            x,
            axis=0,
        )
        x += 0.071 * signal.sosfiltfilt(
            signal.butter(1, [1470, 5910], btype="bandpass", fs=FS, output="sos"),
            x,
            axis=0,
        )
        block = 240
        ms = np.sqrt(np.mean(x.reshape(-1, block, 2) ** 2, axis=(1, 2)))
        detector = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(ms, 15), 11)
        gain = (1 + (detector / 0.211) ** 3) ** (-0.159)
        x *= np.interp(u, np.arange(len(gain)) * block / FS, gain)[:, None]
        x *= gate(u, 0.064, 117.661, 0.339)[:, None]
        # Smooth peak protection. Keep room for AAC intersample peaks.
        out = 0.842 * np.tanh(1.447 * x)
        return out
