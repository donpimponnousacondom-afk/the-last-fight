import {
  BufferGeometry,
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three'
import { flight, paving } from './facade-flight'

export type XY = [x: number, y: number]
export type Hit = { x: number; y: number; at: number; strength: number }

type Piece = {
  at: number
  rate: number
  anchor?: { unit: Group; rest: Vector3 }
  tint: Color
  size: Vector3
  motion: ReturnType<typeof flight>
  lift: number
  points?: XY[]
  start: number
  count: number
}

// During the last orbit the original floor is already moving. Launch from
// its displaced joinery, in its orientation and scale. The horizontal
// contribution is linear and the extra drop is quadratic. At first contact
// the independent pavement-space trajectory takes over completely.
const displacement = new Vector3()
const turn = new Quaternion()
function place(piece: Piece, age: number, node: Object3D) {
  const { motion, anchor } = piece
  motion.at(age, node.position, node.quaternion)
  let scale = 1
  if (anchor && age < motion.firstContact) {
    const { unit, rest } = anchor
    const t = age / motion.firstContact
    const u = 1 - t
    const relative = displacement
      .copy(motion.origin)
      .sub(rest)
      .multiply(unit.scale)
      .applyQuaternion(unit.quaternion)
      .add(unit.position)
      .sub(motion.origin)
    node.position.x += relative.x * u
    node.position.z += relative.z * u
    const height = paving(node.position.x, node.position.z)
    node.position.y = Math.max(height + piece.size.y * 0.5, node.position.y + relative.y * (1 - t * t))
    node.quaternion.premultiply(turn.identity().slerp(unit.quaternion, u))
    scale += u * (unit.scale.x - 1)
  }
  return scale
}

// The clay has a chipped arris, a lighter broken end and a dark mortar face.
// The same die works for stone sills and short pieces of painted timber.
function clay() {
  const rim = [
    [-0.5, -0.4],
    [-0.42, -0.5],
    [0.394, -0.5],
    [0.5, -0.351],
    [0.5, 0.409],
    [0.443, 0.5],
    [-0.361, 0.5],
    [-0.5, 0.329],
  ]
  const p: number[] = [],
    colors: number[] = []
  const vertex = (i: number, z: number, r: number, v: number) => {
    const [x, y] = rim[i % rim.length]
    p.push(x * r, y * r, z)
    colors.push(v, v, v)
  }
  for (const s of [-1, 1]) {
    const shade = s > 0 ? 1 : 0.73
    for (let i = 0; i < rim.length; i++) {
      const first = i + (s < 0 ? 1 : 0),
        last = i + (s > 0 ? 1 : 0)
      p.push(0, 0, s * 0.5)
      colors.push(shade, shade, shade)
      vertex(first, 0.5 * s, 0.927, shade)
      vertex(last, 0.5 * s, 0.927, shade)
      vertex(first, 0.5 * s, 0.927, 1.31)
      vertex(first, 0.375 * s, 1, 1.22)
      vertex(last, 0.5 * s, 0.927, 1.28)
      vertex(last, 0.5 * s, 0.927, 1.28)
      vertex(first, 0.375 * s, 1, 1.22)
      vertex(last, 0.375 * s, 1, 1.19)
    }
  }
  for (let i = 0; i < rim.length; i++) {
    const tint = i === 1 ? 0.44 : i % 2 ? 0.87 : 1.04
    for (const [a, b] of [
      [0, 1],
      [0, -1],
      [1, -1],
      [1, -1],
      [1, 1],
      [0, 1],
    ])
      vertex(i + a, b * 0.375, 1, tint)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(p, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function pile(stones: Piece[]) {
  // Resolve late arrivals against debris already landed in the same patch.
  // Sort by contact, not insertion order, so an upper course can settle on
  // a lower one however the director scrubs through the wave.
  const bins = new Map<number, Piece[]>()
  const key = (x: number, z: number) => Math.floor(x * 4) + Math.floor(z * 4) * 1000
  for (const piece of [...stones].sort(
    (a, b) => a.at + a.motion.finish / a.rate - b.at - b.motion.finish / b.rate,
  )) {
    const p = piece.motion.end
    const id = key(p.x, p.z)
    const floor = paving(p.x, p.z)
    for (let j = -1; j < 2; j++)
      for (let k = -1; k < 2; k++) {
        const prior = bins.get(id + j + k * 1000)
        if (!prior) continue
        for (const q of prior) {
          const d = q.motion.end
          const reach = Math.min(
            0.212,
            0.32 * (Math.max(piece.size.x, piece.size.y) + Math.max(q.size.x, q.size.y)),
          )
          if ((p.x - d.x) ** 2 + (p.z - d.z) ** 2 >= reach * reach) continue
          const top = 2 * d.y - paving(d.x, d.z) + q.lift
          if (top - floor < 0.913) piece.lift = Math.max(piece.lift, top - floor)
        }
      }
    const list = bins.get(id)
    if (list) list.push(piece)
    else bins.set(id, [piece])
  }
}

function castStones(root: Group, stones: Piece[]) {
  pile(stones)
  const blocks = new InstancedMesh(
    clay(),
    new MeshStandardMaterial({
      roughness: 0.812,
      vertexColors: true,
      envMapIntensity: 1.22,
    }),
    stones.length,
  )
  blocks.castShadow = blocks.receiveShadow = true
  blocks.name = 'Chipped brick, limestone and joinery'
  blocks.frustumCulled = false
  blocks.instanceMatrix.setUsage(DynamicDrawUsage)
  const disc = new CircleGeometry(1, 10).rotateX(-Math.PI / 2)
  const c = new Float32BufferAttribute(new Float32Array(disc.attributes.position.count * 4), 4)
  c.setXYZW(0, 0.009, 0.006, 0.008, 0.78)
  disc.setAttribute('color', c)
  const shadow = new InstancedMesh(
    disc,
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    stones.length,
  )
  shadow.name = 'Loose masonry · contacts'
  shadow.instanceMatrix.setUsage(DynamicDrawUsage)
  shadow.frustumCulled = false
  root.add(blocks, shadow)
  stones.forEach(({ tint }, i) => blocks.setColorAt(i, tint))
  const node = new Object3D()
  let last = -1
  function pose(clock: number) {
    let count = 0,
      dirty = false
    for (const piece of stones) {
      const age = (clock - piece.at) * piece.rate
      if (age < 0) break
      const { motion, size, lift } = piece
      const i = count++
      if (age >= motion.finish && (last - piece.at) * piece.rate >= motion.finish) continue
      dirty = true
      const scale = place(piece, age, node)
      const p = node.position
      if (lift > 0) {
        const d = motion.end
        const near = 1 - Math.min(1, Math.hypot(p.x - d.x, p.z - d.z) / 0.31)
        p.y = Math.max(p.y, d.y + lift * near)
      }
      node.scale.copy(size).multiplyScalar(scale)
      node.updateMatrix()
      blocks.setMatrixAt(i, node.matrix)
      const height = paving(p.x, p.z)
      const darkness = Math.min(1, Math.max(0, 1 - (p.y - height) * 2.1))
      const spread = darkness * Math.max(size.x, size.y, size.z)
      node.position.y = height + 0.002
      node.quaternion.identity()
      node.scale.set(spread, 1, 0.77 * spread)
      node.updateMatrix()
      shadow.setMatrixAt(i, node.matrix)
    }
    last = clock
    blocks.count = shadow.count = count
    if (dirty) blocks.instanceMatrix.needsUpdate = shadow.instanceMatrix.needsUpdate = true
  }
  return pose
}

// One buffer stores the original shard outlines. Only rigid transforms
// change during playback. Both flat faces and the thin cut edges catch light.
function castGlass(root: Group, shards: Piece[]) {
  const source: number[] = [],
    colors: number[] = []
  for (const piece of shards) {
    const points = piece.points!
    const tint = piece.tint
    piece.start = source.length
    const emit = (i: number, z: number, f: number) => {
      const [x, y] = points[i % points.length]
      source.push(x, y, z * piece.size.z * 0.5)
      colors.push(tint.r * f, tint.g * f, tint.b * f)
    }
    for (let i = 1; i < points.length - 1; i++) {
      emit(0, 1, 0.88)
      emit(i, 1, 1.16)
      emit(i + 1, 1, 1.09)
      emit(0, -1, 0.76)
      emit(i + 1, -1, 0.99)
      emit(i, -1, 0.81)
    }
    for (let i = 0; i < points.length; i++) {
      emit(i, 1, 2.4)
      emit(i, -1, 1.92)
      emit(i + 1, -1, 2.2)
      emit(i + 1, -1, 2.2)
      emit(i + 1, 1, 2.9)
      emit(i, 1, 2.4)
    }
    piece.count = source.length - piece.start
    piece.points = undefined
  }
  const geo = new BufferGeometry()
  const rest = Float32Array.from(source)
  const pos = new Float32BufferAttribute(rest, 3).setUsage(DynamicDrawUsage)
  const xyz = pos.array
  geo.setAttribute('position', pos)
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const glass = new Mesh(
    geo,
    new MeshStandardMaterial({
      color: 0xf1fbff,
      vertexColors: true,
      transparent: true,
      opacity: 0.601,
      depthWrite: false,
      roughness: 0.083,
      metalness: 0.61,
      flatShading: true,
      envMapIntensity: 2.6,
    }),
  )
  glass.name = 'Silvered glass · edge reflections'
  glass.frustumCulled = false
  root.add(glass)
  const node = new Object3D()
  let last = -1
  return (clock: number) => {
    let count = 0,
      dirty = false
    for (const piece of shards) {
      const { at, rate, motion, start, count: size } = piece
      const age = (clock - at) * rate
      if (age < 0) break
      count += size
      if (age >= motion.finish && (last - at) * rate >= motion.finish) continue
      dirty = true
      node.scale.setScalar(place(piece, age, node))
      node.updateMatrix()
      const m = node.matrix.elements
      for (let j = start; j < start + size; j += 3) {
        const x = rest[j],
          y = rest[j + 1],
          z = rest[j + 2]
        xyz[j] = m[0] * x + m[4] * y + m[8] * z + m[12]
        xyz[j + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
        xyz[j + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
      }
    }
    last = clock
    if (dirty) pos.needsUpdate = true
    geo.setDrawRange(0, count / 3)
  }
}

export function loosePieces(random: () => number) {
  const stones: Piece[] = [],
    shards: Piece[] = []
  let anchor: Piece['anchor']
  function from(unit: Group, rest: Vector3) {
    anchor = { unit, rest }
  }
  function launch(hit: Hit, x: number, y: number, z: number, size: Vector3, tint: Color, points?: XY[]) {
    const glass = !!points
    const mass = Math.min(1, Math.max(0.14, size.length() * 0.94))
    const speed = hit.strength * (0.664 + 0.586 * random()) * (glass ? 1.207 : 0.937 - 0.357 * mass)
    const dx = x - hit.x,
      dy = y - hit.y
    const reach = 1 / Math.max(0.58, Math.hypot(dx, dy))
    const velocity = new Vector3(
      1.24 * dx * reach + 1.93 * (random() - 0.5),
      0.88 * dy * reach + 0.39 + 1.66 * random(),
      0.715 + 2.203 * random() ** 1.61,
    ).multiplyScalar(speed)
    if (x < -20) velocity.x = Math.max(-0.35, velocity.x)
    // At the roof break the inner floors are exposed too. The broken
    // parapet falls both into the rooms and out towards the sidewalk.
    if (hit.at >= 9 && Math.sin(1.41 * x + 0.343 * y + hit.x) + 1.18 * (random() - 0.5) > -0.216)
      velocity.z = -Math.min(4.79, velocity.z * (1.58 + 1.24 * random()))
    const magnitude = (glass ? 22 : 8.42) * (1.47 - 0.71 * mass) * (0.46 + random() * 0.829)
    const omega = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5)
      .normalize()
      .multiplyScalar(magnitude)
    const motion = flight({
      origin: new Vector3(x, y, z),
      velocity,
      omega,
      half: size.clone().multiplyScalar(0.5),
      glass,
    })
    // At editorial holds even the last light chips must have landed.
    // Only the tail of a wave ever needs a faster sampling clock.
    const deadline = hit.at < 2.5 ? 2.5 : hit.at < 5 ? 5 : hit.at < 9 ? 9 : 12.5
    const rate = Math.max(1, motion.finish / Math.max(0.1, deadline - hit.at - 0.017))
    const dest = glass ? shards : stones
    dest.push({
      motion,
      at: hit.at,
      anchor: hit.at >= 9 ? anchor : undefined,
      rate,
      size,
      tint,
      lift: 0,
      points,
      start: 0,
      count: 0,
    })
  }
  function masonry(
    hit: Hit,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: Color,
  ) {
    if (w < 0.012 || h < 0.012 || d < 0.01) return
    launch(hit, x, y, z, new Vector3(w, h, d), tint)
  }
  function pane(hit: Hit, points: XY[], z: number) {
    let x = 0,
      y = 0
    for (const p of points) {
      x += p[0]
      y += p[1]
    }
    x /= points.length
    y /= points.length
    let a = 0,
      b = 0
    const local = points.map<XY>(([u, v]) => {
      a = Math.max(a, Math.abs(u - x))
      b = Math.max(b, Math.abs(v - y))
      return [u - x, v - y]
    })
    const tint = new Color(random() < 0.18 ? 0xffdc98 : random() < 0.58 ? 0xb6efff : 0x7aa5b7)
    launch(hit, x, y, z, new Vector3(2 * a, 2 * b, 0.008 + 0.01 * random()), tint, local)
  }
  function bake(root: Group) {
    const order = (a: Piece, b: Piece) => a.at - b.at
    const stone = castStones(root, stones.sort(order))
    const glass = castGlass(root, shards.sort(order))
    return (clock: number) => {
      stone(clock)
      glass(clock)
    }
  }
  return { from, masonry, pane, bake }
}
export type LoosePieces = ReturnType<typeof loosePieces>
