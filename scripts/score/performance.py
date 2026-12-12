"""Foley for the shot. Screen time in seconds, stereo positions in [-1, 1].

On a contact the air stops before the held drawing. The cloth catches up
as motion resumes. A miss can carry the full sweep without a hit transient.
"""

import numpy as np
from desk import clock, fenv, gate, hz, ptone, sweep


def travel(mono, pan):
    """Equal-power placement of a moving source, with no phase tricks."""
    p = np.clip(pan, -1, 1)
    return mono[:, None] * np.sqrt(np.column_stack((1 - p, 1 + p)))


class Foley:
    def __init__(self, desk, contacts, mark):
        self.d = desk
        self.c = contacts
        self.mark = mark
        self.rng = desk.rng
        self.noise = desk.noise
        self.send = desk.send

    def cloth(self, start, end, a, b, gain, low=210):
        """Two folds pass the mic. The lighter edge opens then folds under."""
        u = clock(end - start)
        q = u / (end - start)
        edge = gate(q, 0.69, 0.707, 0.279)
        weight = gate(q, 0.451, 0.617, 0.381)
        pressure = self.noise(u, low, low * 3.17) * weight
        flutter = 1 + 0.26 * np.sin(2 * np.pi * (1.72 * q + 2.67 * q * q))
        edge_air = self.noise(u, low * 5, low * 15) * edge * flutter
        pan = a + (b - a) * fenv(q, 0.1, 0.9)
        self.send(start, travel(pressure + 0.487 * edge_air, pan), gain)

    def ring(self, t, pan, gain, fundamental, decay=0.032):
        """Inharmonic modes of a short resonating piece of metal or glass."""
        u = clock(decay * 5)
        modes = np.zeros_like(u)
        for ratio, level, damping in [
            (1, 1, 1),
            (1.026, 0.31, 1.3),
            (2.628, 0.62, 1.24),
            (4.414, 0.31, 2.4),
        ]:
            modes += (
                level * ptone(u, fundamental * ratio) * np.exp(-u * damping / decay)
            )
        modes += 0.61 * self.noise(u, 2700, 11000) * np.exp(-u * 361)
        self.send(t, modes * gate(u, 0.00035, decay * 4, decay), gain, pan, 0.18)

    def links(self, t, pan, gain):
        # Paired contacts, each damped by its neighbour. Space the last
        # one further out so consecutive passes do not read as a bell.
        for j, offset in enumerate([0, 0.007, 0.024, 0.051]):
            shift = 1 if not j else self.rng.uniform(0.78, 1.19)
            pitch = self.rng.uniform(1419, 2682)
            self.ring(
                t + offset * shift, pan, gain * 0.761**j, pitch, 0.014 + 0.003 * j
            )

    def catch(self, t, pan, gain):
        """A dry palm closure. Follow the first clap with a muffled grip."""
        u = clock(0.128)
        palm = self.noise(u, 507, 3419) * np.exp(-u * 119)
        grip = self.noise(u, 177, 688) * gate(u, 0.008, 0.015, 0.048)
        hollow = sweep(272 + 230 * np.exp(-u * 76)) * np.exp(-u * 67)
        shape = (palm + 0.46 * grip + 0.89 * hollow) * gate(u, 0.00054, 0.071, 0.056)
        self.send(t, shape, gain, pan, 0.18)

    def sole(self, t, pan, gain, wet=False):
        """Rubber over tile gives a short chirp. Water breaks into droplets."""
        u = clock(0.146)
        base = self.rng.uniform(101, 148)
        heel = sweep(base + 209 * np.exp(-u * 106)) * np.exp(-u * 52)
        scuff = self.noise(u, 392, 2413) * np.exp(-u * 108)
        self.send(
            t, (heel + 0.71 * scuff) * gate(u, 0.0005, 0.064, 0.08), gain, pan, 0.21
        )
        rub = self.noise(u, 821, 4182)
        if wet:
            foam = self.noise(u, 3321, 10611)
            rub += foam * (0.61 + 0.43 * ptone(u, 56))
            for j in range(3):
                pitch = self.rng.uniform(763, 1921)
                bubble = sweep(pitch * (1 + u * 6.79)) * np.exp(-u * 123)
                self.send(
                    t + self.rng.uniform(0.018, 0.114),
                    bubble,
                    gain * 0.23,
                    pan + 0.077 * (j - 1),
                )
        else:
            rub += sweep(base * 5 + 409 * np.exp(-u * 39)) * (
                0.63 + 0.35 * ptone(u, 88)
            )
        self.send(
            t + 0.009,
            rub * gate(u, 0.006, 0.011, 0.104) * np.exp(-u * 20),
            gain * 0.392,
            pan,
            0.12,
        )

    def hit(self, t, pan, gain, kick=False):
        """Short dry slap, falling low-mid resonance, then body weight."""
        u = clock(0.303)
        base = self.rng.uniform(72, 89) if kick else self.rng.uniform(94, 117)
        slap = np.tanh(
            0.941 * self.noise(u, 1057, 6954) + 0.61 * self.noise(u, 448, 1588)
        )
        slap *= np.exp(-u * (83 if kick else 123))
        self.send(t, slap * gate(u, 0.00024, 0.051, 0.041), gain * 0.34, pan, 0.093)
        weight = sweep(base + 174 * np.exp(-u * 71) + 71 * np.exp(-u * 27))
        weight += 0.48 * self.noise(u, 97, 411) + 0.213 * self.noise(
            u, 433, 1338
        ) * np.exp(-u * 64)
        weight *= np.exp(-u * (16 if kick else 24)) * gate(u, 0.0014, 0.168, 0.132)
        self.send(t + 0.002, weight, gain * 0.223, pan * 0.46)
        if t < 29.35 or 81 < t < 86:
            # Small bare tile chamber. The return is mostly the slap.
            self.send(
                t + 0.029,
                slap * gate(u, 0.002, 0.025, 0.094),
                gain * 0.053,
                -0.57 * pan,
            )

    def station(self):
        c = self.c
        for t, foot in c["shoes"]:
            # The quiet walk, braking before the guards, then a long
            # airborne gap. No steps under the leap over the fallen scout.
            pan = (0.127 if foot else -0.127) + 0.18 * np.cos(t * 1.711)
            gain = 0.052 if t < 18 else 0.071 if t < 26.1 else 0.043
            self.sole(t, pan, gain, t >= 29.35)
        for i, t in enumerate(c["steps"]):
            self.sole(t, 0.34 - 0.048 * i, 0.051 if i % 2 else 0.061)
            if i in (0, 3, 7, 10):
                self.links(t + 0.013, 0.24 - 0.044 * i, 0.024)
        for i, t in enumerate(c["platformContacts"]):
            pan = [0.273, -0.337, 0.23, 0.302][i]
            self.cloth(t - 0.166, t, -pan, pan, 0.05)
            self.hit(t, pan, [0.73, 0.92, 0.72, 1.03][i])
            self.cloth(t + 0.051, t + 0.254, pan, pan * 1.91, 0.039, 136)
        for i, (release, catch) in enumerate(c["stationPasses"]):
            self.mark(catch, "Platform catch " + str(i + 1))
            pan = -0.37 if i == 0 else 0.39
            self.links(release + 0.056, pan, 0.079)
            self.cloth(release + 0.055, catch, pan, -0.56 * pan, 0.039, 391)
            self.links(release + 0.31, pan * 0.22, 0.027)
            self.catch(catch, -0.56 * pan, 0.146)
            self.links(catch, -0.56 * pan, 0.086)
        t = c["platformKick"]
        self.mark(t, "Platform kick")
        self.cloth(t - 0.163, t, -0.21, 0.34, 0.087, 159)
        self.hit(t, 0.326, 1.13, True)
        self.d.kit(t, "floor", 0.113, -1.7, 0.117, 0.386, wet=0.176)
        self.d.sub(t, 0.152, 29, 9.12)
        self.cloth(t + 0.035, t + 0.261, 0.314, 0.671, 0.061, 109)
        for t, pan in [
            (23.589, 0.28),
            (24.896, 0.22),
            (25.103, -0.24),
            (25.693, 0.331),
            (29.517, -0.14),
        ]:
            self.links(t, pan, 0.039)

    def street(self):
        c = self.c
        left, bind, turn, roof, bus, kick, grating, answer = c["clashTimes"]
        for t, pan, gain in [
            (left, -0.23, 0.84),
            (bind, 0.12, 0.59),
            (turn, -0.27, 0.99),
            (roof, -0.16, 0.75),
            (bus, 0.216, 1.11),
            (kick, -0.26, 1.173),
        ]:
            self.cloth(t - 0.158, t, pan + 0.384, pan, 0.066, 152)
            self.hit(t, pan, gain, t == kick)
        self.links(left + 0.049, -0.34, 0.067)
        self.ring(bind, 0.15, 0.117, 713, 0.061)
        self.cloth(turn + 0.046, turn + 0.442, -0.05, -0.8, 0.051, 347)
        self.ring(roof, -0.147, 0.087, 1207, 0.086)
        self.cloth(roof + 0.055, roof + 0.413, 0.12, -0.422, 0.047, 291)
        self.ring(bus + 0.009, 0.283, 0.061, 418, 0.117)
        for i, t in enumerate(c["catchTimes"]):
            pan = [-0.146, 0.22, -0.13][i]
            self.cloth(t - 0.185, t, 3.8 * pan, pan, 0.048, 361)
            self.catch(t, pan, 0.117)
            self.links(t, pan, 0.068)
        for i, t in enumerate(c["relays"]):
            self.mark(t, "Relay recoil " + str(i + 1))
            self.hit(t, -0.31 - 0.185 * i, 0.613 - 0.097 * i)
        self.sole(c["returnAt"], 0.17, 0.102, True)
        for i, t in enumerate(c["ledges"]):
            pan = 0.31 if i == 3 else -0.263
            self.sole(t, pan, 0.109)
            if i == 0:
                self.cloth(t, t + 0.32, pan, 0.311, 0.063, 97)
            else:
                self.ring(t + 0.006, pan, 0.076, 217 + 31 * i, 0.116)
        self.mark(grating, "Sparks through the grating")
        self.cloth(grating - 0.193, grating, -0.191, 0.285, 0.063, 322)
        # One bright meeting, detuned ringing in the grated landing,
        # then a widening, descending rain of pinpricks below it.
        for f, v, d in [
            (1276, 0.159, 0.137),
            (1943, 0.086, 0.093),
            (351, 0.082, 0.241),
        ]:
            self.ring(grating, 0.21, v, f, d)
        for j in range(38):
            age = self.rng.uniform(0.013, 0.71)
            pan = 0.21 + age * self.rng.uniform(-1.07, 0.841)
            f = (3341 - 2614 * age) * self.rng.uniform(0.78, 1.17)
            self.ring(grating + age, pan, 0.037 * (1 - age), f, 0.013)
        # A low load on the grating under the shower of high sparks.
        self.mark(c["palmOnSteel"], "Palm on steel")
        u = clock(0.23)
        slab = sweep(173 + 64 * np.exp(-u * 73)) + 0.27 * ptone(u, 518)
        self.send(
            c["palmOnSteel"],
            slab * np.exp(-u * 21) * gate(u, 0.0015, 0.114, 0.103),
            0.082,
            -0.09,
            0.17,
        )
        self.cloth(answer - 0.136, answer, -0.34, 0.251, 0.069)
        self.hit(answer, 0.26, 1.198)
        for i, delay in enumerate([0.107, 0.194]):
            t = answer + delay
            self.mark(t, "Grating splits " + str(i + 1))
            self.ring(t, 0.37 + 0.137 * i, 0.114, 313 - i * 61, 0.115)
            u = clock(0.192)
            shear = self.noise(u, 241, 1617) + 0.43 * self.noise(u, 3271, 7874)
            self.send(
                t,
                shear * gate(u, 0.001, 0.005, 0.186) * np.exp(-u * 26),
                0.112,
                0.376 + i * 0.17,
                0.21,
            )
        self.cloth(answer + 0.076, answer + 0.531, 0.26, 0.697, 0.065, 93)

    def orbit(self):
        c = self.c
        for offset, pan, gain in [(0, -0.134, 0.124), (0.063, 0.046, 0.086)]:
            self.sole(c["streetContact"] + offset, pan, gain, True)
        for t, pan, gain, label in [
            (c["palmOnRoad"], -0.19, 0.069, "Hand on the road"),
            (c["heelReturn"], 0.172, 0.074, "Heel after the orbit"),
        ]:
            self.mark(t, label)
            self.sole(t, pan, gain, True)
        for i, (start, path) in enumerate(zip(c["silver"], c["silverPaths"])):
            # An airy pitched trace, slowing to a thin stationary harmonic.
            # Its stereo position follows the actual projection of the leading
            # tip. It rushes out of shot long before the hand-sign vacuum.
            u = clock(5.72)
            pan = np.interp(u, np.linspace(0, 5.72, len(path)), path)
            free = np.exp(-u * 3.47) + 0.898 * fenv(u, 4.633, 5.388)
            f = hz([78, 81, 86][i])
            carrier = sweep(f * (1.0 + 0.643 * free + 0.002 * ptone(u, 4.3)))
            air = self.noise(u, 1432, 5916)
            breath = ((0.004 + 0.033 * free) * carrier + 0.032 * free * air) * gate(
                u, 0.012, 5.374, 0.344
            )
            self.send(start, travel(breath, pan))
        # Two fronts of the pressure wave. Leave the first drum unobscured.
        for ring, delay in enumerate([0.17, 0.55]):
            t = c["outward"] + delay
            for side in (-1, 1):
                self.cloth(
                    t - 0.079,
                    t + 0.268,
                    0.08 * side,
                    0.897 * side,
                    0.068 - 0.018 * ring,
                    121 + 61 * ring,
                )
        self.mark(66.852, "Gravity returns")
        self.cloth(66.852, 67.617, 0.701, -0.308, 0.034, 98)
        for t, pan, gain in [
            (67.707, -0.092, 0.133),
            (67.756, 0.079, 0.102),
            (70.06, 0.146, 0.069),
            (70.898, -0.298, 0.091),
        ]:
            self.sole(t, pan, gain, True)
        self.cloth(67.756, 67.978, 0.247, -0.422, 0.038, 123)

    def blue(self):
        check = self.c["blueCheck"]
        self.hit(check, -0.138, 0.719)
        self.ring(check, -0.143, 0.089, 1392, 0.117)
        # Loose blue silhouette spins to the left. The airborne heel passes
        # through centre in the other direction with no collision sound.
        for i in range(3):
            start = check + 0.047 + i * 0.311
            self.cloth(
                start,
                start + 0.176,
                -0.106 - 0.231 * i,
                -0.37 - 0.241 * i,
                0.043 * 0.72**i,
                411,
            )
        self.mark(71.59, "Blue passing heel")
        self.cloth(71.417, 71.765, -0.672, 0.531, 0.088, 163)
        self.cloth(71.514, 71.868, -0.643, 0.37, 0.056, 97)
        blow = self.c["blueFinish"]
        self.cloth(blow - 0.116, blow, 0.273, -0.209, 0.067)
        self.hit(blow, -0.222, 1.279)
        self.cloth(blow + 0.082, blow + 0.517, -0.201, -0.763, 0.085, 111)
        for i, delay in enumerate([0.531, 0.814]):
            t, pan = blow + delay, -0.417 - 0.163 * i
            self.mark(t, "Blue bounce " + str(i + 1))
            self.hit(t, pan, 0.741 - 0.339 * i, True)
            self.sole(t + 0.003, pan, 0.11 - 0.045 * i, True)
        self.sole(73.378, -0.623, 0.105, True)
        self.mark(74.126, "Lift Blue")
        self.catch(74.126, -0.51, 0.082)
        self.cloth(73.989, 74.267, -0.781, -0.424, 0.049, 97)
        self.cloth(74.649, 75.256, -0.454, -0.89, 0.032, 137)
        for i, t in enumerate([74.649, 74.889, 75.071, 75.241, 75.405, 75.577]):
            self.sole(t, -0.51 - 0.073 * i, 0.069 * 0.81**i, True)

    def red(self):
        c = self.c
        for i, steps in enumerate(c["duetSteps"]):
            for t, foot in steps:
                pan = (0.31 if i else -0.31) + (0.084 if foot else -0.084)
                self.sole(t, pan, 0.071 if t < 79 else 0.039, t < 79.3)
        self.hit(c["crossingHit"], 0.186, 1.112)
        land = c["touchdown"]
        self.mark(land, "Both land underground")
        self.sole(land, -0.314, 0.142)
        self.sole(land, 0.399, 0.139)
        self.hit(land, 0.029, 0.863, True)
        for i, (t, pose) in enumerate(zip(c["duelHits"], c["duel"])):
            # Keep the cloth on the outgoing shoulder, with a second
            # response continuing through the recoil on the opposite side.
            side = 1 if pose["left"] else -1
            pan = 0.27 * pose["x"]
            self.cloth(
                t - 0.148, t, -0.391 * side, pan, 0.066, 133 if pose["kick"] else 269
            )
            self.hit(t, pan, 0.867 + 0.059 * i, pose["kick"])
            self.cloth(t + 0.051, t + 0.248, pan, 0.526 * side, 0.039 + 0.004 * i, 104)
        self.ring(c["crownHit"], 0.26, 0.092, 693, 0.192)

    def sky(self):
        c = self.c
        for i in range(6):
            t = c["burstAt"] + 0.019 * i
            self.cloth(
                t,
                t + 0.32 + 0.076 * i,
                0.041 * (-1) ** i,
                (-1) ** i * (0.5 + 0.081 * i),
                0.045,
                118 + 32 * i,
            )
        for i, pulse in enumerate(c["pulses"]):
            side = pulse["side"]
            t = pulse["peak"]
            self.cloth(
                t - 0.121,
                t + 0.077,
                -0.16 * side,
                0.447 * side,
                0.033 + 0.0014 * i,
                267 + 14 * i,
            )
        for i, t in enumerate(c["answers"]):
            self.mark(t, "Sky answer " + str(i + 1))
            self.cloth(t - 0.161, t, -0.419, 0.387, 0.058 + 0.007 * i, 281)
            self.hit(t, 0.361, 0.821 + i * 0.107, i == 3)
            self.ring(t + 0.006, 0.387, 0.064, 493 + 92 * i, 0.052)
        self.mark(103.494, "Pane comes loose")
        self.ring(103.494, 0.312, 0.067, 627, 0.107)
        self.cloth(103.494, c["catchAt"], 0.482, -0.243, 0.038, 179)
        self.catch(c["catchAt"], -0.117, 0.193)
        self.cloth(c["catchAt"], c["catchAt"] + 0.347, -0.209, 0.327, 0.088, 89)
        self.ring(c["catchAt"], -0.138, 0.072, 647, 0.176)
        self.mark(104.892, "Pip answers")
        self.ring(104.892, -0.278, 0.062, 1241, 0.022)

    def table(self):
        t = [107 + offset for offset in self.c["lastHits"]]
        for i in (0, 3, 6, 8, 9):
            pan = 0.199 + 0.057 * i
            self.sole(t[i], pan, 0.163 if i < 7 else 0.11)
            self.ring(t[i] + 0.004, pan, 0.079, 188 + 17 * i, 0.087)
        self.cloth(t[1] - 0.183, t[1] + 0.172, 0.591, -0.514, 0.112, 196)
        for i, pan, gain in [
            (2, 0.16, 1.014),
            (4, -0.203, 0.973),
            (5, 0.21, 1.11),
            (7, 0.197, 1.381),
        ]:
            if i != 7:
                self.cloth(t[i] - 0.16, t[i], -pan, pan, 0.072)
            self.hit(t[i], pan, gain)
        self.cloth(t[4] + 0.16, t[4] + 0.454, -0.151, -0.657, 0.057, 289)
        self.mark(t[7] + 0.016, "Crown splits")
        self.ring(t[7] + 0.016, 0.226, 0.111, 1467, 0.086)
        self.cloth(t[7] + 0.104, t[7] + 0.725, 0.193, 0.851, 0.078, 91)
        tap = 107 + self.c["lastTap"]
        self.mark(tap, "Last tap")
        self.ring(tap, -0.461, 0.091, 1241, 0.028)


def perform(desk, contacts, mark):
    # Keep this pass off the orchestra's RNG. Its room impulse is built
    # after the final note, so consuming even one draw would revoice it.
    rng, effects = desk.rng, desk.effects
    desk.rng = np.random.default_rng(41364)
    desk.effects = True
    try:
        fx = Foley(desk, contacts, mark)
        fx.station()
        fx.street()
        fx.orbit()
        fx.blue()
        fx.red()
        fx.sky()
        fx.table()
    finally:
        desk.rng, desk.effects = rng, effects
