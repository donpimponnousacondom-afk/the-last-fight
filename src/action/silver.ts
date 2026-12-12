import { LatheGeometry, Mesh, ShaderMaterial, PointLight, Vector2, Vector3 } from 'three'
import type { Vec3 } from '../studio/tracks'
import { gate, spline } from './motion'
import { peak, type Stage } from './stage'

// Three splinters of mercury radiate from a moving hand. Release points
// correspond to the animated near wrist of the third incoming silhouette.
// The first glides a hand above the lowered head. They resume their flight
// before he straightens, keeping the later hand sign perfectly clean.
export const silverMarks: [number, Vec3, Vec3][] = [
  [1.035, [3.54429, 1.18825, 8.212557], [-0.629, 1.233, 10.121]],
  [1.158, [3.240611, 1.125006, 8.099998], [-0.143, 1.466, 9.943]],
  [1.301, [2.884847, 1.043138, 7.963024], [0.427, 1.762, 9.853]],
]
const drive = spline(
  [
    [0, 0],
    [0.147, 0.221],
    [0.527, 0.681],
    [0.899, 0.912],
    [1.283, 0.984],
    [1.837, 1],
    [4.398, 1.035],
    [4.855, 1.082],
    [5.173, 1.305],
    [5.639, 2.127],
    [6.26, 4.413],
  ],
  'through',
)
export function silverAt(t: number, i: number) {
  const [birth, from, until] = silverMarks[i]
  const u = t - birth
  const p = drive(u)[0]
  const pos = new Vector3(...from).lerp(new Vector3(...until), p)
  const bow = 4 * Math.min(1, p) * Math.max(0, 1 - p)
  pos.y += bow * (0.196 + 0.04 * i)
  pos.z += bow * 0.091
  return pos
}

export function silverWake(d: Stage) {
  // A solid tapered profile holds its shape on the reverse side of the
  // orbit. The grazing edge darkens over lit glass while a second strand
  // of cool light runs down the centre, distinct from the streaking rain.
  const wake = new LatheGeometry(
    [
      new Vector2(0, -1),
      new Vector2(0.016, -0.68),
      new Vector2(0.046, -0.344),
      new Vector2(0.062, -0.124),
      new Vector2(0.049, 0.013),
      new Vector2(0, 0.204),
    ],
    32,
  )
  wake.rotateZ(-Math.PI / 2)
  const metal = new ShaderMaterial({
    toneMapped: false,
    vertexShader: `
      varying vec3 n;
      varying vec3 eye;
      varying float lon;
      void main() {
        vec4 v = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * v;
        n = normalMatrix * normal;
        eye = -v.xyz;
        lon = position.x;
      }`,
    fragmentShader: `
      varying vec3 n;
      varying vec3 eye;
      varying float lon;
      void main() {
        float facing = max(0.,dot(normalize(n),normalize(eye)));
        float light = smoothstep(.44,.67,facing);
        float centre = smoothstep(.82,.949,facing);
        float bevel = smoothstep(-.1,.139,lon);
        vec3 ice = vec3(.004,.031,.127);
        ice += vec3(.007,.37,1.96)*light;
        ice += vec3(.031,1.39,2.83)*centre;
        ice += vec3(1.47,1.96,2.11)*bevel;
        gl_FragColor = vec4(ice,1.);
      }`,
  })
  const shine = new PointLight(0x1cdbff, 0, 4, 0.9)
  d.temp.add(shine)
  d.ends(() => {
    shine.dispose()
    wake.dispose()
    metal.dispose()
  })
  const forward = new Vector3(1, 0, 0)
  const splinters = silverMarks.map(([birth, from], i) => {
    const tip = new Mesh(wake, metal)
    tip.name = 'Mercury wake ' + (i + 1)
    d.temp.add(tip)
    const rings = [0, 1].map((j) =>
      d.orbit(
        0,
        0,
        0,
        0.159 + j * 0.044,
        0.159 + j * 0.044,
        0.013 - j * 0.003,
        j ? 0x00c8fe : 0x27faff,
        0,
        0.137 + j * 2.311,
        3.817 + j * 2.311,
      ),
    )
    const beads = Array.from({ length: 11 }, (_, j) =>
      d.k.bead(0, 0, 0, 0.015, j % 3 === 0 ? 0xc2ffff : 0x81d0fa, 1.231),
    )
    const streaks = [0, 1, 2].map((j) =>
      d.k.stroke(
        [
          [0, 0, 0],
          [-0.318, 0.073 + 0.016 * j, 0.035 * j],
          [-1.17, 0.128 + 0.033 * j, -0.027 * j],
        ],
        [0.023, 0.017, 0.024][j],
        [0x13c0ff, 0x038cff, 0x00ccff][j],
        [1.617, 1.33, 1.931][j],
      ),
    )
    const pulse = d.spark(from, 0.574, 0x6ab8ff, 11)
    return (t: number) => {
      const time = t - birth
      const strength = gate(time, 0, 0.061, 5.335, 5.72)
      pulse(time, 0.206)
      const place = silverAt(t, i)
      const dir = place.clone().sub(silverAt(t - 0.127, i))
      const trail = dir.length()
      if (trail < 0.00001) dir.set(-1, 0, 0)
      dir.normalize()
      const size = (1 - 0.119 * i) * strength
      tip.position.copy(place)
      tip.quaternion.setFromUnitVectors(forward, dir)
      tip.scale.set((1 + 0.616 * trail) * size, size, size)
      tip.visible = size > 0.001
      for (const [j, edge] of streaks.entries()) {
        edge.visible = tip.visible
        edge.quaternion.copy(tip.quaternion)
        edge.rotateX(2.094 * j + 0.186 * time)
        edge.position.copy(place)
        edge.scale.set((0.753 + trail) * size, size, size)
      }
      for (const [j, a] of rings.entries()) {
        a.visible = tip.visible
        a.position.copy(place).addScaledVector(dir, -0.153 - 0.319 * j)
        a.quaternion.copy(tip.quaternion)
        a.rotateY(Math.PI / 2)
        a.rotateZ(0.311 * t)
        a.scale.setScalar(size * (0.684 + 1.254 * peak(time, 0.285, 0.169)))
      }
      for (const [j, bead] of beads.entries()) {
        const length = (0.078 + 0.104 * j) * (0.701 + trail)
        const a = j * 2.401 + t * 0.466
        bead.position.copy(place).addScaledVector(dir, -length)
        bead.position.y += Math.sin(a) * length * 0.214
        bead.position.z += Math.cos(a) * length * 0.387
        bead.scale.setScalar(size * (0.013 + 0.011 * Math.sin(j * 2.337)))
        bead.visible = tip.visible
      }
      if (i === 0) {
        shine.position.copy(place)
        shine.intensity =
          (3.233 + 10.41 * peak(time, 0.117, 0.141) + 3.27 * peak(time, 0.771, 0.384)) * size
      }
    }
  })
  return (t: number) => {
    for (const splinter of splinters) splinter(t)
  }
}
