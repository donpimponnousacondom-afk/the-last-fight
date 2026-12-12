import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  Vector3,
  type Sprite,
} from 'three'
import { seededRandom } from '../diorama/construction.js'
import { mortar } from './mortar'
import { flight } from '../battle/facade-flight'
import { ease } from '../battle/cast-motion'

type LightRig = {
  pivot: Group
  bulbs: MeshBasicMaterial
  glow?: Sprite
  x: number
  z: number
  arm: number
}
type Panel = Mesh<BufferGeometry, MeshStandardMaterial>
type Point = [number, number]
export type Stress = { at: number; x: number; y: number; rx: number; ry: number; thrust: number }
const { sin, cos, hypot, exp } = Math
const depth = 5.182
const floor = (x: number, z: number) => (z > 11.53 ? -7.214 : -5.387)
const width = 7 / 18,
  height = 4.2 / 25
const first = 22.786
const last = 25.02
const drop = 81.243

// All coordinates are relative to the original Spring St platform root.
// The running-bond stagger and UVs come from the wall's 6½ repeats.
export function strikes(duel: readonly number[]): Stress[] {
  const shots = [
    [first, 3.151, -3.762, 0.931, 0.718, 1.02],
    [last, 3.694, -3.194, 1.338, 1.241, 1.14],
    [drop, 0.781, -4.733, 1.869, 0.764, 1.25],
    ...duel.map((t, i) => [
      t,
      [1.34, -3.811, 0.879, -2.678, 2.973, -0.614][i],
      [-3.455, -4.106, -2.551, -2.912, -4.215, -2.357][i],
      [0.842, 1.28, 1.147, 1.037, 1.257, 2.736][i],
      [0.731, 0.823, 0.732, 1.018, 0.916, 0.823][i],
      0.868 + i * 0.142,
    ]),
  ]
  return shots.map(([at, x, y, rx, ry, thrust]) => ({ at, x, y, rx, ry, thrust }))
}
function bond() {
  const positions: number[] = [],
    uv: number[] = []
  function emit(a: number, b: number, y: number, h: number) {
    for (const [x, v] of [
      [a, y],
      [b, y],
      [b, h],
      [a, y],
      [b, h],
      [a, h],
    ]) {
      positions.push(x + 1.25, v + 3.3, 0)
      uv.push((x + 24) / 45.5, (v + 5.4) / 4.2)
    }
  }
  function bake() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
  return { emit, bake }
}

// A unit triangular prism. A separate basis per fragment maps its front
// triangle exactly back onto its portion of the source tile. Ceramic glaze,
// porous back and exposed edges read differently as the shard tumbles.
function prism() {
  const geo = new BufferGeometry()
  const vertices: number[] = [],
    colors: number[] = []
  const corners = [
    [0, 0, 0.5],
    [1, 0, 0.5],
    [0, 1, 0.5],
    [0, 0, -0.5],
    [1, 0, -0.5],
    [0, 1, -0.5],
  ]
  function face(a: number, b: number, c: number, shade: number) {
    for (const j of [a, b, c]) {
      vertices.push(...corners[j])
      colors.push(shade, shade, shade)
    }
  }
  face(0, 1, 2, 1)
  face(3, 5, 4, 0.296)
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3
    face(i, i + 3, j, 0.625)
    face(j, i + 3, j + 3, 0.625)
  }
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}
function wedge(a: Point, b: Point, c: Point, z: number, velocity: Vector3, omega: Vector3) {
  const origin = new Vector3((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, z)
  const half = new Vector3(0, 0, 0.009)
  for (const p of [a, b, c]) {
    half.x = Math.max(half.x, Math.abs(p[0] - origin.x))
    half.y = Math.max(half.y, Math.abs(p[1] - origin.y))
  }
  const basis = new Matrix4().set(
    b[0] - a[0],
    c[0] - a[0],
    0,
    a[0] - origin.x,
    b[1] - a[1],
    c[1] - a[1],
    0,
    a[1] - origin.y,
    0,
    0,
    2 * half.z,
    0,
    0,
    0,
    0,
    1,
  )
  const motion = flight({ origin, velocity, omega, half, ground: floor })
  return { origin, basis, motion }
}
function tileField(shocks: Stress[]) {
  const random = seededRandom(559967)
  const batch = bond()
  const hits: { a: number; b: number; y: number; h: number; at: number }[] = []
  const splinters: (ReturnType<typeof wedge> & {
    crack: number
    at: number
    loose: boolean
    ink: number
    twist: number
  })[] = []
  for (let row = 0; row < 25; row++) {
    const top = -1.2 - row * height
    const bottom = top - height
    for (let j = -(row % 2); j < 117; j++) {
      const a = Math.max(-24, -24 + (j + 0.5 * (row % 2)) * width)
      const b = Math.min(21.5, -24 + (j + 1 + 0.5 * (row % 2)) * width)
      if (b - a < 1e-6) continue
      const x = (a + b) / 2,
        y = (bottom + top) / 2
      // The enamel station name and framed map have their own stand-offs.
      const fixed =
        row === 0 ||
        row >= 23 ||
        (Math.abs(x + 1.5) < 1.746 && Math.abs(y + 3.42) < 0.534) ||
        (Math.abs(x - 5.5) < 0.728 && Math.abs(y + 3.527) < 0.92)
      const jag = random() * 0.39 + 0.833
      const hit = fixed ? undefined : shocks.find((s) => hypot((s.x - x) / s.rx, (s.y - y) / s.ry) < jag)
      if (!hit) {
        batch.emit(a, b, bottom, top)
        continue
      }
      const dx = x - hit.x,
        dy = y - hit.y
      const dist = hypot(dx / hit.rx, dy / hit.ry)
      const at = hit.at + 0.029 + hypot(dx, dy) / 14.41 + random() * 0.048
      hits.push({ a, b, y: bottom, h: top, at })
      const centre: Point = [x + (0.5 - random()) * 0.201, y + (0.5 - random()) * 0.08]
      const rim: Point[] = [
        [a, bottom],
        [b, bottom],
        [b, top],
        [a, top],
      ]
      const across: Point = [x + (0.5 - random()) * 0.286, bottom]
      const seam: Point = [x + (0.5 - random()) * 0.273, top]
      const split = random() < 0.541
      const faces = split
        ? [
            [rim[0], across, seam],
            [rim[0], seam, rim[3]],
            [across, rim[1], rim[2]],
            [across, rim[2], seam],
          ]
        : rim.map((v, k) => [centre, v, rim[(k + 1) % 4]])
      const ink = row === 5 || row === 6 ? 0x36554a : [0xc7c3ab, 0xe3e0cc, 0xd7d8ca, 0xd5cfba][j % 4]
      for (let k = 0; k < 4; k++) {
        const spread = 0.58 + random() * 0.712
        const velocity = new Vector3(
          1.37 * dx + random() * 2.9 - 1.45,
          dy * 0.671 + random() * 2.84 - 0.643,
          1.82 + random() * 3.32,
        ).multiplyScalar(hit.thrust * spread)
        const omega = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(44.3)
        const shard = wedge(faces[k][0], faces[k][1], faces[k][2], depth - 0.009, velocity, omega)
        const loose = dist < 0.65 || random() < 1.29 - 0.752 * dist
        splinters.push({
          ...shard,
          crack: at,
          at: at + 0.037 + random() * 0.076,
          loose,
          ink,
          twist: random() - 0.5,
        })
      }
    }
  }
  // Remove exactly six vertices per failed tile. The undamaged portion keeps
  // the original map and local transform, including the green border.
  hits.sort((a, b) => a.at - b.at)
  for (let i = hits.length - 1; i >= 0; i--) {
    const { a, b, y, h } = hits[i]
    batch.emit(a, b, y, h)
  }
  const coat = mortar(hits, shocks)
  const surface = batch.bake()
  const chips = new InstancedMesh(
    prism(),
    new MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.055,
      roughness: 0.362,
      side: DoubleSide,
      envMapIntensity: 1.04,
    }),
    splinters.length,
  )
  chips.name = 'Dislodged porcelain'
  chips.frustumCulled = false
  chips.receiveShadow = chips.castShadow = true
  const tint = new Color(),
    matrix = new Matrix4(),
    p = new Vector3(),
    q = new Quaternion()
  const size = new Vector3()
  splinters.sort((a, b) => a.crack - b.crack)
  splinters.forEach((v, i) => chips.setColorAt(i, tint.set(v.ink)))
  const original = surface.getAttribute('position').count
  function pose(t: number) {
    let count = 0
    while (count < hits.length && hits[count].at <= t) count++
    surface.setDrawRange(0, original - count * 6)
    coat.pose(t, count)
    chips.count = 0
    for (let i = 0; i < splinters.length; i++) {
      const s = splinters[i]
      const age = t - s.at
      if (t < s.crack) break
      const k = chips.count++
      if (s.loose && age >= 0) s.motion.at(age, p, q)
      else {
        p.copy(s.origin)
        const lift = s.loose ? 0 : ease(s.crack, s.at, t)
        p.z += lift * (0.017 + s.twist * 0.027)
        q.set(0, 0.134 * s.twist * lift, 0.073 * s.twist * lift, 1).normalize()
      }
      const taper = 1 - 0.042 * ease(s.crack, s.at, t)
      size.set(taper, taper, 1)
      matrix.compose(p, q, size).multiply(s.basis)
      chips.setMatrixAt(k, matrix)
    }
    chips.instanceMatrix.needsUpdate = true

    return count
  }
  function contacts() {
    return splinters
      .filter((s) => s.loose)
      .map((s) => ({
        time: s.at + s.motion.firstContact,
        x: s.motion.end.x,
        fall: s.origin.y - s.motion.end.y,
      }))
      .sort((a, b) => a.time - b.time)
  }
  return { surface, chips, coat, pose, contacts, count: hits.length }
}

function ceiling(shocks: Stress[], fittings: LightRig[]) {
  const random = seededRandom(367861)
  const lamps = fittings.map(({ pivot, bulbs, x, z, glow }) => {
    const range = shocks.map((s) => ({
      dt: Math.abs(x - s.x),
      at: s.at + 0.046 + 0.022 * Math.abs(x - s.x),
      gain: s.thrust,
    }))
    const failures = range.filter((v) => v.dt < 6.57)
    const loose = failures.find((v) => v.dt < (z > 9 ? 0.911 : 1.524) && v.gain >= 1.12)
    const anchor = bulbs.color.clone(),
      opacity = glow?.material.opacity ?? 0
    function pose(t: number) {
      let power = 1,
        angle = 0
      for (const v of failures) {
        const age = t - v.at
        if (age < 0) continue
        const a = 0.952 * exp(-v.dt * 0.322)
        const wave = exp(-age * 8.14)
        power *= 1 - a * wave * (0.51 + 0.483 * cos(age * 41.23))
        angle += a * wave * 0.051 * sin(25 * age)
      }
      if (loose && t >= loose.at) {
        const age = t - loose.at
        const fall = ease(0.03, 0.367, age)
        angle -= fall * ((z > 9 ? 0.308 : 0.567) + 0.147 * exp(-1.68 * age) * sin((age - 0.188) * 11.76))
        power *= 1 - 0.967 * ease(0.124, 0.377, age) + 0.527 * exp(-(((age - 0.454) / 0.042) ** 2))
      }
      pivot.rotation.z = angle
      bulbs.color.copy(anchor).multiplyScalar(power)
      if (glow) glow.material.opacity = opacity * power
      return power
    }
    return { x, z, pose, loose }
  })
  const pins: { at: number; start: Vector3; v: Vector3; life: number }[] = []
  for (const light of lamps) {
    if (!light.loose) continue
    for (let j = 0; j < 39; j++) {
      pins.push({
        at: light.loose.at + 0.023 + random() ** 3 * 0.276,
        start: new Vector3(light.x + 1.052, -1.647, light.z),
        life: 0.119 + random() * 0.529,
        v: new Vector3(random() * 3.76 - 1.88, -random() * 2.94, random() * 2.614 - 1.307),
      })
    }
  }
  const sparks = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshBasicMaterial({
      color: new Color(4.863, 2.079, 0.545),
      toneMapped: false,
      depthWrite: false,
    }),
    Math.max(1, pins.length),
  )
  sparks.name = 'Loose fluorescent hanger'
  sparks.frustumCulled = false
  const dust = shocks.flatMap((s) =>
    Array.from({ length: 84 }, () => {
      const r = random() - 0.5
      const radius = 0.016 + random() ** 3 * 0.087
      const at = s.at + 0.026 + random() * 0.31
      const p = new Vector3(s.x + 6.01 * r, -1.91 - random() * 0.136, 6.12 + random() * 4.618)
      const v = new Vector3(
        (r * 3.18 + random() - 0.5) * s.thrust,
        -random() * 2.37,
        random() * 1.614 - 1.033,
      )
      const omega = new Vector3(random() * 18, random() * 14, random() * 21)
      const shape = new Vector3(radius, radius * 0.457, radius * 0.713)
      const motion = flight({ origin: p, velocity: v, omega, half: shape, ground: floor })
      return { shape, at, motion }
    }),
  )
  const plaster = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshStandardMaterial({
      color: 0xbab5a8,
      roughness: 0.984,
      side: DoubleSide,
    }),
    dust.length,
  )
  plaster.name = 'Ceiling plaster'
  plaster.frustumCulled = false
  plaster.castShadow = plaster.receiveShadow = true
  const object = new Object3D(),
    dir = new Vector3(),
    up = new Vector3(0, 1, 0)
  function pose(t: number) {
    let total = 0
    for (const lamp of lamps) total += lamp.pose(t)
    sparks.count = plaster.count = 0
    for (const pin of pins) {
      const u = t - pin.at
      if (u < 0 || u > pin.life) continue
      const f = 1 - u / pin.life
      object.position.copy(pin.start).addScaledVector(pin.v, u)
      object.position.y -= 4.905 * u * u
      dir.copy(pin.v)
      dir.y -= 9.81 * u
      object.scale.set(0.0086 * f, 0.021 * dir.length() * f, 0.0086 * f)
      object.quaternion.setFromUnitVectors(up, dir.normalize())
      object.updateMatrix()
      sparks.setMatrixAt(sparks.count++, object.matrix)
    }
    for (const piece of dust) {
      const u = t - piece.at
      if (u < 0) continue
      piece.motion.at(u, object.position, object.quaternion)
      object.scale.copy(piece.shape)
      object.updateMatrix()
      plaster.setMatrixAt(plaster.count++, object.matrix)
    }
    sparks.instanceMatrix.needsUpdate = plaster.instanceMatrix.needsUpdate = true
    return lamps.length ? total / lamps.length : 1
  }
  return { pose, plaster, sparks }
}

export function platformDamage(glazed: Panel, fittings: LightRig[], duel: readonly number[]) {
  const parent = glazed.parent
  if (!parent) throw Error('Station wall must be in the set.')
  const shocks = strikes(duel)
  const wall = tileField(shocks)
  const roof = ceiling(shocks, fittings)
  const original = glazed.geometry
  const baseline = glazed.material.emissiveIntensity
  const light = glazed.material.color.clone()
  const damaged = new Group()
  damaged.name = 'Spring St · ceramic and plaster'
  damaged.add(wall.coat.root, wall.chips, roof.plaster, roof.sparks)
  damaged.visible = false
  parent.add(damaged)
  function pose(t: number) {
    const active = t >= first
    damaged.visible = active
    glazed.geometry = active ? wall.surface : original
    const power = roof.pose(t)
    const count = wall.pose(t)
    const ding =
      0.064 * ease(first, first + 0.287, t) +
      0.139 * ease(last, last + 0.723, t) +
      0.169 * ease(drop, drop + 0.381, t) +
      0.233 * ease(82.287, 85.226, t)
    glazed.material.color.copy(light).multiplyScalar(1 - 0.546 * ding)
    glazed.material.emissiveIntensity = baseline * power * (1 - ding)
    return count
  }
  function dispose() {
    pose(0)
    damaged.removeFromParent()
    wall.coat.dispose()
    wall.surface.dispose()
    for (const mesh of [wall.chips, roof.plaster, roof.sparks]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
  }
  return { pose, dispose, damaged, wall, roof }
}
