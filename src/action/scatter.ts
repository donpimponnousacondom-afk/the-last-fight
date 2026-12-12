import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PointLight,
  Vector3,
} from 'three'
import { seededRandom } from '../diorama/construction.js'
import { clamp, ease } from '../battle/cast-motion'
import { taxiFrame } from '../battle/taxi-frame'
import type { Stage } from './stage'
import {
  type Motor,
  bodyDamage,
  footprint,
  firstCab,
  firstKick,
  implosion,
  outward,
  ricochet,
  taxiX,
} from '../battle/motor'

// A slightly asymmetric bevelled fragment. Its thin rim flashes independently
// as it tumbles. Normals are per-face to keep highlights sharp at small scale.
function crystal() {
  const g = new BufferGeometry()
  const xy = [
    [-0.46, -0.21],
    [0.086, -0.474],
    [0.511, 0.063],
    [0.27, 0.342],
    [-0.317, 0.437],
  ]
  const points: number[] = []
  for (let i = 0; i < 5; i++) {
    const a = xy[i],
      b = xy[(i + 1) % 5]
    points.push(0, 0.204, 0, ...[b[0], 0.066, b[1]], a[0], 0.066, a[1])
    points.push(0, -0.076, 0, a[0], -0.058, a[1], b[0], -0.058, b[1])
    points.push(a[0], 0.066, a[1], b[0], 0.066, b[1], b[0], -0.058, b[1])
    points.push(a[0], 0.066, a[1], b[0], -0.058, b[1], a[0], -0.058, a[1])
  }
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}

// Seen when the orbit looks out over the unlit side of the table. The
// objects occupy fixed world positions for the whole hold. Even the tiny
// chips must show camera parallax without following the fighters' scarves.
export function holdWreckage(d: Stage) {
  const random = seededRandom(21175)
  const c = new Color(),
    node = new Object3D()
  const pieces = new InstancedMesh(
    crystal(),
    new MeshStandardMaterial({
      metalness: 0.39,
      roughness: 0.201,
      envMapIntensity: 1.55,
    }),
    612,
  )
  const palette = [0xffbf42, 0x93abbc, 0x374662, 0xb36a44, 0xd4e7f2, 0xf5c996]
  for (let i = 0; i < pieces.count; i++) {
    const arc = (random() - 0.5) * 3.94
    const r = 15.3 + random() * 5.29
    const x = r * Math.sin(arc)
    const y =
      8.44 + 0.174 * x + (i % 3 === 0 ? 1 : -1) * (3.76 + random() * 2.21) + Math.sin(arc * 4.73) * 0.66
    const scale = 0.027 + random() ** 5 * 0.501
    node.position.set(x, y, 27.23 + r * Math.cos(arc))
    node.rotation.set(random() * 6.28, random() * 6.28, random() * 6.28)
    node.scale.set(scale * (1 + random() * 2.46), scale * 0.69, scale)
    node.updateMatrix()
    pieces.setMatrixAt(i, node.matrix)
    pieces.setColorAt(i, c.set(palette[i % palette.length]).multiplyScalar(0.69 + random() ** 9 * 4.72))
  }
  pieces.name = 'Stillness · suspended trim'
  d.temp.add(pieces)
  d.ends(() => {
    pieces.geometry.dispose()
    pieces.material.dispose()
    pieces.dispose()
  })
  // Borrow one car and three loose hubs from the convoy. No copies of
  // the original materials or the deforming body are needed for the orbit.
  d.m.cab(3, 10.36, 5.481, 40.93, -0.755, 2.638)
  const marks = [
    [8.316, 7.83, 39.46],
    [-11.637, 5.618, 41.02],
    [-6.93, 11.347, 44.78],
  ]
  d.m.traffic.free.forEach((wheel, i) => {
    const copy = wheel.clone()
    const [x, y, z] = marks[i]
    copy.visible = true
    copy.position.set(x, y, z)
    copy.rotation.set(0.517 + i * 1.13, 0.651 - i * 1.04, -0.77 + i * 1.917)
    d.temp.add(copy)
  })
}
const light = (hue: number) => new PointLight(hue, 0, 9.7, 2)
const flash = (t: number, duration: number) =>
  t < 0 || t > duration ? 0 : Math.pow(1 - t / duration, 3)
const gravity = 13.46
const ground = 0.037
const g = gravity * 0.5
const halfPi = Math.PI * 0.5
const floorTime = (y: number, v: number) =>
  (v + Math.sqrt(v * v + 4 * g * Math.max(0, y - ground))) / (2 * g)
export function scatter(motor: Motor) {
  const group = new Group()
  group.name = 'Sheared trim, safety glass and rim sparks'
  const r = seededRandom(914972)
  const w = new Object3D(),
    dir = new Vector3()
  const cold = light(0x9acaee),
    kick = light(0xffbb5d),
    lithium = light(0xfff0cc)
  group.add(cold, kick, lithium)
  const sparks: {
    at: number
    origin: Vector3
    v: Vector3
    life: number
    thickness: number
    first: number
    hop: number
  }[] = []
  function emit(p: Vector3, t: number, bias: number, amount: number) {
    const count = 21 + Math.round(43 * Math.min(1.46, amount))
    for (let j = 0; j < count; j++) {
      const origin = p.clone()
      origin.y = Math.max(origin.y, ground)
      const burn = 0.18 + r() * 0.431
      const angle = (r() - 0.5) * Math.PI * 1.314
      const speed = (0.371 + 0.529 * amount) * (r() * 8.447 + 1.329)
      const v = new Vector3(
        Math.cos(angle) * speed * bias,
        (0.21 + r() ** 3) * 4.07,
        Math.sin(angle) * speed * 0.769,
      )
      const first = floorTime(origin.y, v.y)
      const hop = (0.15 + 0.292 * r()) * (first * gravity - v.y)
      sparks.push({
        at: t + r() * 0.067,
        origin,
        v,
        life: burn,
        thickness: 0.0038 + r() * 0.0086,
        first,
        hop,
      })
    }
  }
  const events = motor.events.filter(
    (e, j, all) =>
      e.force > 0.36 &&
      !all
        .slice(0, j)
        .some((f) => f.time === e.time && Math.hypot(...f.point.map((v, k) => v - e.point[k])) < 0.04),
  )
  for (const e of events)
    emit(new Vector3(...e.point), e.time - 0.001, e.cab % 2 ? 1 : -1, Math.min(1.62, e.force))
  for (const bank of [-1, 1]) {
    emit(new Vector3(0.081, 0.11, 10.26), implosion + 0.103, bank, 0.823)
    emit(new Vector3(bank * 3.411, 0.147, 9.49), implosion + 0.626, bank, 0.917)
  }
  const bright = new MeshBasicMaterial({
    transparent: true,
    blending: AdditiveBlending,
    toneMapped: false,
    depthWrite: false,
  })
  const traces = new InstancedMesh(new OctahedronGeometry(0.5), bright, sparks.length)
  traces.frustumCulled = false
  traces.name = 'Hot edges'
  group.add(traces)
  const glass: {
    at: number
    origin: Vector3
    v: Vector3
    size: number
    first: number
    hop: number
    phi: number
    omega: number
    bank: number
    tint: Color
    metal: boolean
  }[] = []
  const centres = [
    [-1.374, 1.19, 0.309],
    [-0.547, 1.138, 0.803],
    [0.804, 1.176, 0.181],
    [0.506, 1.203, -0.781],
    [-0.054, 1.128, 0.801],
  ]
  const actor = new Object3D()
  const metalTint = [0xfad04b, 0x765826, 0x484848, 0x483e30, 0x913a23]
  const glassTint = [0x92b7c3, 0x9dd4e4, 0xc0e2e7, 0x274551, 0x386581]
  // Follow the deforming panel up to each particle's individual birth.
  // Include both the speed of the surface and its rotation in the release.
  for (let id = 0; id < 5; id++) {
    const frame = taxiFrame(id),
      centre = centres[id]
    const skin = (source: Vector3, t: number) => {
      motor.place(id, t, actor)
      frame.prepare(bodyDamage(id, t))
      return actor.localToWorld(frame.project(source, new Vector3()))
    }
    for (let j = 0; j < 175; j++) {
      const metal = j >= 147
      const at =
        (id === 4 && !metal ? footprint(id) : ricochet(id)) +
        0.068 +
        0.099 * r() ** 1.72 +
        (metal ? 0.024 : 0)
      const source = metal ? frame.contact.clone() : new Vector3(...centre)
      source.x += (r() - 0.5) * 0.371
      source.y += (r() - 0.5) * (metal ? 0.27 : 0.187)
      source.z += (r() - 0.5) * 0.109
      const origin = skin(source, at)
      const v = origin
        .clone()
        .sub(skin(source, at - 1 / 120))
        .multiplyScalar(120)
      v.clampLength(0, 10.11)
      const normal = source.clone().setY(0.47).normalize().applyQuaternion(actor.quaternion)
      const gain = r() * 2.57 + 1.061
      v.addScaledVector(normal, gain)
      v.x += 3.8 * (r() - 0.5)
      v.y += 3.2 * (r() - 0.586)
      v.z += 3.2 * (r() - 0.5)
      const first = floorTime(origin.y, v.y)
      const hop = (0.135 + 0.199 * r()) * (gravity * first - v.y)
      const colors = metal ? metalTint : glassTint
      const tint = new Color(colors[Math.floor(r() * colors.length)])
      const size = metal ? 0.067 + 0.152 * r() ** 2 : 0.017 + 0.057 * r() ** 2
      glass.push({
        at,
        origin,
        v,
        size,
        first,
        hop,
        phi: r() * 6.28,
        omega: (r() - 0.5) * 59.1,
        bank: r() * 6.28,
        tint,
        metal,
      })
    }
  }
  const facets = new InstancedMesh(
    crystal(),
    new MeshStandardMaterial({ roughness: 0.16, metalness: 0.552, envMapIntensity: 1.93 }),
    glass.length,
  )
  facets.frustumCulled = false
  facets.name = 'Tempered glass • taxi body'
  group.add(facets)
  const tint = new Color()
  function drawSparks(time: number) {
    let n = 0
    for (const p of sparks) {
      const u = time - p.at
      if (u < 0 || u > p.life) continue
      const skip = Math.max(0, u - p.first)
      const travel = Math.min(u, p.first) + skip * 0.634
      const h = u < p.first ? p.origin.y + (p.v.y - g * u) * u : ground + (p.hop - g * skip) * skip
      if (h < ground - 0.002) continue
      w.position.set(p.origin.x + p.v.x * travel, h, p.origin.z + p.v.z * travel)
      if (w.position.z > 13.65 || Math.abs(w.position.x) > 23.97) continue
      dir.copy(p.v)
      dir.y = (skip ? p.hop : p.v.y) - gravity * (skip || u)
      const power = 1 - u / p.life
      const d = p.thickness * (0.4 + power)
      w.scale.set(d, d, 0.017 + dir.length() * 0.031 * power)
      w.lookAt(dir.add(w.position))
      w.updateMatrix()
      traces.setMatrixAt(n, w.matrix)
      tint.setRGB(6.7 * power, 3.8 * power ** 2, 0.671 * power ** 4)
      traces.setColorAt(n++, tint)
    }
    traces.count = n
    traces.visible = n > 0
    traces.instanceMatrix.needsUpdate = true
    if (traces.instanceColor) traces.instanceColor.needsUpdate = true
  }
  function drawChips(time: number) {
    let n = 0
    for (const p of glass) {
      const u = time - p.at
      if (u < 0) continue
      const skip = Math.max(0, u - p.first)
      const hop = Math.min(skip, p.hop / g)
      const stop = Math.max(0, skip - hop)
      // Impact friction shortens the second arc. Exponential sliding ends at
      // a stable, replayable rest position before the second pressure wave.
      const travel = Math.min(u, p.first) + 0.636 * hop + 0.0634 * (1 - Math.exp(-4.33 * stop))
      const x = p.origin.x + p.v.x * travel,
        z = p.origin.z + p.v.z * travel
      const floor = ground + p.size * 0.119
      const h = u < p.first ? p.origin.y + (p.v.y - g * u) * u : floor + (p.hop - g * hop) * hop
      const radial = Math.hypot(x, z - 10.12)
      const age = Math.max(0, time - outward - radial / 13)
      const height = Math.max(0, age * (4.811 + 2.617 * Math.sin(p.bank) - g * age))
      const distance = (1 - Math.exp(-2.01 * age)) * (1.371 + 0.916 * Math.cos(p.phi))
      const px = x + (distance * x) / Math.max(0.001, radial),
        pz = z + (distance * (z - 10.12)) / Math.max(0.001, radial)
      if (pz > 13.593 || Math.abs(px) > 24) continue
      w.position.set(px, Math.max(h, floor) + height, pz)
      const spin = p.phi + travel * p.omega
      const lean = 1 - ease(0.04, 0.376, skip) + 0.643 * clamp(height)
      w.rotation.set(
        lean * Math.sin(spin) * halfPi,
        spin + p.bank + distance,
        lean * Math.cos(0.863 * spin) * halfPi,
      )
      const l = p.size
      w.scale.set(l * (p.metal ? 2.45 : 1.412), l * (p.metal ? 0.633 : 0.368), l * 0.743)
      w.updateMatrix()
      facets.setMatrixAt(n, w.matrix)
      const glint = (0.12 + 0.78 * lean) * Math.cos(2.46 * spin + p.bank) ** 26
      facets.setColorAt(n++, tint.copy(p.tint).multiplyScalar(0.64 + 4.747 * glint))
    }
    facets.count = n
    facets.visible = n > 0
    facets.instanceMatrix.needsUpdate = true
    if (facets.instanceColor) facets.instanceColor.needsUpdate = true
  }
  function pose(time: number, flashGain = 1) {
    group.visible = time >= firstCab - 0.1 && time < 85 + 1 / 3
    if (!group.visible) return
    drawChips(time)
    drawSparks(time)
    cold.intensity = kick.intensity = lithium.intensity = 0
    // Keep shader inputs identical when jumping back from the bus to the
    // wall climb or out of a cold launch, even for an extinguished light.
    for (const light of [cold, kick, lithium]) light.position.set(0, 0, 0)
    const age = time - implosion
    if (time < 40) {
      const roof = clamp((time - firstCab - 0.05) / 2.741) * 5
      const follow = taxiX(roof - 1) - 10.23 * ease(firstKick + 0.155, 40, time)
      const x = follow
      cold.position.set(x + 2.131, 3.476, 9.546)
      cold.intensity = 12.257
      const hit = time - footprint(Math.min(4, Math.max(0, Math.floor(roof) - 1)))
      kick.position.set(x - 0.736, 2.724, 13.119)
      kick.intensity =
        5.1 + flashGain * (18.33 * flash(hit, 0.287) + 44.28 * flash(time - firstKick, 0.319))
    } else if (time < 50) {
      cold.position.set(-2.289, 4.061, 6.362)
      cold.intensity = 16.48 * (1 - ease(47, 50, time))
      kick.position.set(-0.352, 2.142, 11.948)
      kick.intensity =
        (1 - ease(47, 50, time)) *
        (2.68 +
          9.16 * ease(-1.39, -0.07, age) * (1 - ease(-0.01, 0.71, age)) +
          flashGain * 59.7 * flash(age, 0.393))
      lithium.position.set(1.521, 0.392, 10.482)
      lithium.intensity =
        flashGain * (12.67 * flash(age - 0.081, 0.347) + 15.6 * flash(age - 0.618, 0.178))
    }
    const last = events.findLast((event) => event.time <= time)
    if (last && time - last.time < 0.173) {
      lithium.position.set(...last.point)
      lithium.position.y += 0.223
      lithium.intensity = flashGain * last.force * flash(time - last.time, 0.173) * 13.4
    }
  }
  return { group, pose, counts: { glass: glass.length, sparks: sparks.length, events: events.length } }
}
