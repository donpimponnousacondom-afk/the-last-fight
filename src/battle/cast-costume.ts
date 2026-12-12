import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { clamp, ease, proportions, tau, type Role, type RigPose } from './cast-motion'
import type { Ink, InkPool } from './cast-ink'

type Strip = {
  color: Ink
  length: number
  width: number
  tilt: number
  bend: number
}

// Tilt, curvature, length and hem pattern give each tier a distinct
// screen-space gesture even in silhouette or when viewed in grayscale.
type RibbonRole = Exclude<Role, 'blue'>
const cloth: Record<RibbonRole, Strip[]> = {
  hero: [
    { color: 'crimson', length: 1.817, width: 0.209, tilt: 0.098, bend: -0.64 },
    { color: 'crimson', length: 1.306, width: 0.14, tilt: -0.369, bend: -0.674 },
    { color: 'crimson', length: 1.858, width: 0.155, tilt: 0.384, bend: -0.491 },
    { color: 'crimson', length: 1.719, width: 0.131, tilt: 0.235, bend: -0.534 },
    { color: 'crimson', length: 1.983, width: 0.126, tilt: 0.491, bend: -0.347 },
    { color: 'crimson', length: 1.674, width: 0.133, tilt: 0.185, bend: -0.251 },
  ],
  white: [
    { color: 'ink', length: 0.716, width: 0.078, tilt: 0.244, bend: -0.336 },
    { color: 'ink', length: 0.599, width: 0.061, tilt: -0.271, bend: -0.477 },
  ],
  yellow: [
    { color: 'yellow', length: 0.8, width: 0.184, tilt: 0.388, bend: -0.083 },
    { color: 'honey', length: 0.598, width: 0.131, tilt: -0.213, bend: -0.176 },
  ],
  red: [
    { color: 'pitch', length: 1.79, width: 0.29, tilt: 0.149, bend: -0.483 },
    { color: 'ink', length: 1.466, width: 0.182, tilt: -0.324, bend: -0.672 },
    { color: 'pitch', length: 1.33, width: 0.095, tilt: -0.803, bend: -0.393 },
  ],
}
// The hero's original twin streamers remain attached. Four additional
// lengths unfurl from the same knot, then the fan expands into six strands.
const comet = [
  { length: 2.08, angle: 0.355, bend: -0.145 },
  { length: 1.76, angle: -0.231, bend: 0.121 },
  { length: 1.98, angle: 0.585, bend: -0.135 },
  { length: 1.83, angle: 0.975, bend: 0.152 },
  { length: 2.01, angle: 0.095, bend: -0.067 },
  { length: 1.78, angle: 0.774, bend: 0.072 },
]
// The three opposing silk pairs keep their own natural lengths and the
// middle strand reaches furthest. The two sides carry slightly offset waves.
const wings = [
  { length: 2.243, angle: 0.253, bend: 0.128, width: 0.245 },
  { length: 1.923, angle: -0.063, bend: -0.326, width: 0.233 },
  { length: 1.721, angle: 0.611, bend: 0.604, width: 0.261 },
]
const bite = (u: number, centre: number, spread: number) =>
  Math.max(0, 1 - Math.abs(u - centre) / spread)
function hem(role: RibbonRole, v: number, layer: number) {
  switch (role) {
    case 'white':
      return 1 - 0.102 * (layer ? v : 1 - v)
    case 'yellow':
      return 1 - 0.262 * bite(v, 0.5, 0.5)
    case 'red':
      return 1 - 0.24 * bite(v, 0.42, 0.338) - 0.096 * bite(v, 0.83, 0.119) - 0.036 * (1 - v)
    case 'hero':
      return 1 - 0.131 * bite(v, 0.37, 0.31) - 0.057 * bite(v, 0.82, 0.078) - 0.04 * v
  }
}

// The mesh is a packed, indexed strip. Traverse the arrays directly so
// hundreds of streamers do not allocate scratch vectors or repeatedly
// decode buffer attributes. Preserve Three's area weighting and precision.
function shadeRibbon(position: Float32Array, normals: Float32Array, indices: number[]) {
  normals.fill(0)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3
    const ux = position[c] - position[b],
      uy = position[c + 1] - position[b + 1],
      uz = position[c + 2] - position[b + 2]
    const vx = position[a] - position[b],
      vy = position[a + 1] - position[b + 1],
      vz = position[a + 2] - position[b + 2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    normals[a] += x
    normals[a + 1] += y
    normals[a + 2] += z
    normals[b] += x
    normals[b + 1] += y
    normals[b + 2] += z
    normals[c] += x
    normals[c + 1] += y
    normals[c + 2] += z
  }
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i],
      y = normals[i + 1],
      z = normals[i + 2]
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    normals[i] *= inv
    normals[i + 1] *= inv
    normals[i + 2] *= inv
  }
}

// A fixed-length ribbon reconstructed from a travelling wave of tangent
// angles. The two integrations use only sample time and pose, so reverse
// playback and large crowds need neither warmup nor per-frame history.
function buildStrip(pool: InkPool, role: RibbonRole, layer: number) {
  const part = cloth[role][layer]
  const { color, width, length, tilt, bend } = part
  const rows = role === 'white' || role === 'yellow' ? 22 : 52
  const cols = rows === 22 ? 6 : 14
  const count = (rows + 1) * (cols + 1)
  const geometry = new BufferGeometry()
  const vertices = new Float32Array(count * 3),
    normals = new Float32Array(count * 3)
  const position = new BufferAttribute(vertices, 3).setUsage(DynamicDrawUsage)
  const shading = new BufferAttribute(normals, 3).setUsage(DynamicDrawUsage)
  const uv = new BufferAttribute(new Float32Array(count * 2), 2)
  const indices: number[] = []
  const end = Array.from({ length: cols + 1 }, (_, j) => hem(role, j / cols, layer))
  // The cut, weave and interpolation weights are invariant for a given
  // pattern. Only its centreline and width animate between frames.
  const layout = Array.from({ length: count }, (_, a) => {
    const i = Math.floor(a / (cols + 1)),
      j = a % (cols + 1),
      b = a + cols + 1
    const v = j / cols,
      f = i * end[j],
      u = f / rows
    const k = Math.min(rows - 1, Math.floor(f)),
      d = f - k
    const breadth = 0.389 + 0.67 * ease(0, 0.266, u) - 0.107 * u
    let cut = 1
    if (role === 'hero' || role === 'red')
      cut =
        1 - 0.15 * bite(u, 0.328, 0.017) - 0.172 * bite(u, 0.672, 0.025) - 0.129 * bite(u, 0.846, 0.022)
    if (role === 'yellow') cut = 1 - 0.411 * ease(0.738, 1, u)
    uv.setXY(a, i / rows, v)
    if (i < rows && j < cols) indices.push(a, b, a + 1, b, b + 1, a + 1)
    return {
      k,
      d,
      v,
      u,
      breadth,
      cut,
      foldA: 3.49 * v + 8.9 * u,
      foldB: 0.033 * Math.sin(14.5 * v + 7.61 * u),
    }
  })
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', shading)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(indices)
  const ink = pool.color(color, true)
  const mesh = new Mesh(geometry, role === 'hero' ? ink.clone() : ink)
  mesh.frustumCulled = false
  const centres = Array.from({ length: rows + 1 }, () => new Vector3())
  const sides = centres.map(() => new Vector3())
  const depth = centres.map(() => new Vector3())
  const tangent = new Vector3(),
    joint = new Vector3()
  const edge = new Vector3(),
    normal = new Vector3()
  function update(anchor: Vector3, sample: RigPose, seconds: number, power: number) {
    const charged = role === 'hero' ? ease(0, 1, power) : 0
    const reveal =
      role === 'hero' && layer > 1 ? ease(0.077 * (layer - 1), 0.603 + 0.094 * (layer - 2), power) : 1
    mesh.visible = reveal > 0
    if (!mesh.visible) return
    if (role === 'hero') {
      mesh.material.uniforms.charge.value = charged
      mesh.material.uniforms.clock.value = seconds
    }
    const clock = seconds * (role === 'yellow' ? 6.39 : 4.683) - layer * 1.194
    const gust = clamp(sample.wind + 0.286 * power)
    const lift = sample.updraft
    const fold = role === 'yellow' ? 0.38 : role === 'white' ? 0.8 : 1
    const bias = role === 'red' ? power : 0
    const { frontal, sitting } = sample
    // A rotating forehead knot carries the narrow ties around the skull.
    // The tips lag through the turn and catch up as it finishes.
    const roll = role === 'white' ? (sample.turn ?? 0) : 0
    const delay = 0.456 * (1 - Math.cos(roll))
    const carried = sample.carried ?? 0
    const drape = sitting && role === 'hero'
    const wing = wings[Math.floor(layer / 2)]
    const sign = layer % 2 ? 1 : -1
    const loose = length + (comet[layer].length - length) * charged
    const spanLength = loose + (wing.length - loose) * frontal
    const ds = ((drape ? (layer === 0 ? 1.184 : 1.076) : spanLength) * reveal) / rows
    const hemWidth = width + (wing.width - width) * frontal
    const floor = drape ? -0.56 : sitting ? 0.014 : 0.032
    const shift = layer === 1 ? -0.033 : role === 'red' && layer === 2 ? -0.068 : 0
    for (let i = 0; i <= rows; i++) {
      const u = i / rows,
        phase = clock - 8.29 * u
      const flutter = Math.sin(phase) + 0.36 * Math.sin(1.973 * clock - 14.2 * u + 0.83)
      const buoyancy = (0.16 + 0.211 * u + 0.07 * gust) * flutter * fold
      let pitch =
        (tilt + bend * u) * (1 - 0.64 * gust) +
        buoyancy +
        0.223 * gust +
        0.301 * lift +
        bias * (0.46 + 0.33 * Math.sin(phase - 0.4)) * u +
        sample.recoil * (0.423 + 0.568 * u)
      if (roll) pitch += roll - delay * u
      if (charged) {
        const flare = comet[layer]
        const plume =
          flare.angle +
          flare.bend * u +
          0.626 * Math.sin(8.78 * u - 3.972 * seconds + 0.82) * (0.504 + 0.457 * u) +
          0.078 * flutter +
          0.102 * Math.cos(seconds * 2.15 + layer * 0.866 + 7.61 * u)
        pitch += (plume - pitch) * charged
      }
      if (frontal) {
        const beat = 8.12 * u - 3.63 * seconds + 0.798 * Math.floor(layer / 2) + sign * 0.491
        const flare =
          wing.angle + wing.bend * u + 0.492 * Math.sin(beat) * (0.325 + 0.798 * u) + 0.119 * flutter
        pitch += (flare - pitch) * frontal
      }
      if (sitting)
        pitch =
          (drape ? (layer === 0 ? -1.28 : -1.492) : -1.107 - 0.189 * layer) +
          0.091 * Math.sin(4.31 * u + layer * 0.753) +
          0.037 * flutter
      const c = centres[i]
      if (i) {
        const prev = centres[i - 1]
        if (!sitting) pitch += (1 - ease(0.106 + width * 0.39, 0.329 + width * 0.31, prev.y)) * 0.96
        else if (!drape) pitch *= ease(0.032 + width * 0.085, 0.196 + width * 0.218, prev.y)
        // The helper hauls the runner feet-last. Roll the ties around
        // the collar through depth so they trail behind the moving pair.
        const sweep = carried * (1 - 0.165 * u * (1 - carried))
        pitch += sweep * (0.282 + 0.206 * u + 0.165 * flutter - pitch)
        const yaw =
          Math.PI * sweep +
          (0.129 * Math.sin(phase * 0.74 + 0.67) + 0.057 * Math.cos(u * 11 - clock)) *
            (1 + 0.22 * layer) +
          charged * (layer % 2 ? 0.17 : -0.17) * (1 - frontal) -
          frontal * (sign === 1 ? Math.PI - 0.162 : 0.162)
        tangent.set(-Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw))
        c.copy(prev).addScaledVector(tangent, ds)
      } else {
        c.copy(anchor)
        c.y += shift
        c.z += shift * 1.74
        if (frontal) {
          c.x += (sample.neck.x + sign * 0.083 - c.x) * frontal
          c.y += (sample.neck.y - 0.016 - c.y) * frontal
          c.z += (sample.neck.z - 0.092 - c.z) * frontal
        }
        const startYaw = sign === 1 ? Math.PI * frontal : 0
        tangent.set(-Math.cos(startYaw), 0, -Math.sin(startYaw))
      }
      const twist =
        0.127 +
        0.364 * fold * Math.sin(phase + 0.28) -
        (layer % 3) * 0.192 +
        0.118 * Math.sin(phase * 1.91)
      const lean = sitting && !drape ? (1 - ease(0.037, 0.309, c.y)) * 1.226 : 0
      const side = sides[i].set(Math.sin(pitch), Math.cos(pitch), 0)
      // Turn the local width frame along with the right-hand streamers.
      // Rotating the cloth around Y avoids a zero-width flip at mid-turn.
      if (frontal && sign === 1) {
        side.x *= Math.cos(Math.PI * frontal)
        side.z = Math.sin(pitch) * Math.sin(Math.PI * frontal)
      }
      side.applyAxisAngle(tangent, twist + lean)
      depth[i].crossVectors(side, tangent).normalize()
    }
    for (let i = 0; i < layout.length; i++) {
      const { k, d, v, u, breadth, cut, foldA, foldB } = layout[i]
      let span = hemWidth * breadth
      if (role === 'hero')
        span *= reveal * (1 - charged * (0.123 + 0.599 * ease(0.41 + frontal * 0.15, 0.989, u)))
      span *= cut
      const crease = span * (0.111 * Math.sin(foldA - clock * 0.744) + foldB)
      edge.lerpVectors(sides[k], sides[k + 1], d)
      normal.lerpVectors(depth[k], depth[k + 1], d)
      joint
        .lerpVectors(centres[k], centres[k + 1], d)
        .addScaledVector(edge, span * (v - 0.5))
        .addScaledVector(normal, crease)
      position.setXYZ(i, joint.x, Math.max(floor, joint.y), joint.z)
    }
    position.needsUpdate = true
    shadeRibbon(vertices, normals, indices)
    shading.needsUpdate = true
    geometry.boundingBox = null
    geometry.boundingSphere = null
  }
  return { mesh, update }
}

// One sheet, two material passes. The cyan seam stitches to the very same
// edge vertices as the cobalt pleats, so there is no coplanar overdraw.
// Each column follows a separate arc radiating out from the clasp.
function mantle(pool: InkPool) {
  const rows = 34,
    cols = 24,
    stride = cols + 1,
    count = (rows + 1) * stride
  const vertices = new Float32Array(count * 3)
  const position = new BufferAttribute(vertices, 3).setUsage(DynamicDrawUsage)
  const uv = new BufferAttribute(new Float32Array(count * 2), 2)
  const panels: number[][] = [[], []]
  const along = Array.from({ length: rows + 1 }, (_, i) => (i === rows ? 1 : (0.982 * i) / (rows - 1)))
  const layout = Array.from({ length: cols + 1 }, (_, j) => {
    const v = j === 0 ? 0 : j === cols ? 1 : 0.019 + (0.962 * (j - 1)) / (cols - 2)
    for (let i = 0; i <= rows; i++) {
      const a = i * stride + j,
        b = a + stride
      uv.setXY(a, along[i], v)
      if (i < rows && j < cols) {
        const trim = j === 0 || j === cols - 1 || i === rows - 1
        panels[trim ? 1 : 0].push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
    const arch = Math.sin(3 * tau * v)
    return { v, length: 1.482 + 0.322 * v - 0.088 * Math.abs(arch) + 0.058 * Math.cos(tau * v) }
  })
  const parts = panels.map((indices, layer) => {
    const geometry = new BufferGeometry()
    const shading = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
    geometry.setAttribute('position', position)
    geometry.setAttribute('normal', shading)
    geometry.setAttribute('uv', uv)
    geometry.setIndex(indices)
    const mesh = new Mesh(geometry, pool.color(layer ? 'ice' : 'ocean', true))
    mesh.frustumCulled = false
    return {
      mesh,
      update(anchor: Vector3, sample: RigPose, seconds: number, power: number) {
        if (!layer) {
          shape(anchor, sample, seconds, power)
          position.needsUpdate = true
        }
        shadeRibbon(vertices, shading.array as Float32Array, indices)
        shading.needsUpdate = true
        geometry.boundingBox = null
        geometry.boundingSphere = null
      },
    }
  })
  function shape(anchor: Vector3, sample: RigPose, seconds: number, power: number) {
    const gust = clamp(sample.wind + 0.286 * power)
    const clock = 3.15 * seconds
    const down = 1 - ease(0.118, 0.608, sample.shoulder.y + 0.94 * sample.updraft)
    const billow = 1 - down
    const wake = 0.33 * gust + 0.21 * sample.updraft + 0.31 * sample.recoil
    for (const [j, { v, length }] of layout.entries()) {
      const sweep = -1.047 + 1.282 * v + wake
      let x = anchor.x,
        y = anchor.y
      for (let i = 0; i <= rows; i++) {
        const u = along[i],
          travel = clock - 7.18 * u + 1.872 * v
        const surge = Math.sin(travel) + 0.308 * Math.sin(1.71 * clock - 12.4 * u + 1.124 * v)
        if (i) {
          const ds = length * (u - along[i - 1])
          const pitch = sweep - 0.434 * u + (0.142 + 0.199 * u) * surge * billow
          x -= ds * Math.cos(pitch)
          y += ds * Math.sin(pitch)
        }
        const wave = 3.24 * tau * v + 1.457 * u + 0.661 * billow * Math.sin(travel * 0.881)
        const ridge = Math.cos(wave) + 0.184 * Math.cos(2 * wave + 0.381)
        const spread = 0.062 + u * (1.331 - 0.174 * u)
        const width = spread * (0.59 - v)
        const standingZ = width * 0.44 + (0.083 + gust * 0.027) * spread * ridge + 0.079 * u * surge
        // At contact, roll the fabric out in depth. Its hem goes quiet last;
        // the creases remain when the final frame is held.
        const pooledY =
          0.019 +
          0.011 * ridge +
          0.014 * Math.abs(Math.sin(7 * u + v)) +
          (anchor.y - 0.024) * (1 - ease(0, 0.241, u))
        const pooledZ =
          width * 1.421 +
          0.296 * ease(0, 0.146, u) * (1 - ease(0.24, 0.56, u)) +
          0.029 * Math.sin(13 * u + 5.9 * v)
        const bottom = 0.018 + 0.009 * ridge
        const h = Math.max(bottom, y + spread * 0.019 * ridge)
        const px = x + down * (anchor.x - u * length * (0.952 - 0.241 * (1 - v)) - x)
        const py = h + (pooledY - h) * down
        const pz = anchor.z + standingZ + (pooledZ - standingZ) * down
        position.setXYZ(i * stride + j, px, py, pz)
      }
    }
  }
  return parts
}

function bandMark() {
  const patch = new SphereGeometry(1, 6, 6, Math.PI * 0.5, 0.193, Math.PI * 0.328, Math.PI * 0.143)
  const points = patch.getAttribute('position')
  const v = new Vector3(),
    up = new Vector3(0, 1, 0)
  for (let i = 0; i < points.count; i++) {
    v.fromBufferAttribute(points, i)
    v.applyAxisAngle(up, 0.452 * (v.y - 0.315))
    points.setXYZ(i, v.x, v.y, v.z)
  }
  patch.computeVertexNormals()
  return patch
}

// The simulated wardrobe and the crowd geometry use the same local knot.
// The director can sample these mounts without constructing a single mesh.
function frame(role: Role, sample: RigPose) {
  const white = role === 'white'
  const rate = role === 'red' ? 1.142 : 1
  const rest = white ? 0 : 1 - ease(0.139, 0.363, sample.shoulder.y)
  const angle = white
    ? -0.182 - sample.gaze * 0.56
    : -0.074 - sample.lean * 0.414 + 0.196 * sample.frontal
  const pin = white
    ? new Vector3(-0.217, 0.063, 0.021)
    : new Vector3(-0.145 * rate * (1 - sample.frontal), 0.005, 0.054 - 0.18 * sample.frontal)
  if (rest) pin.lerp(new Vector3(-0.04 * rate, -0.065, 0.14 * rate), rest)
  return {
    origin: white ? sample.head : sample.neck,
    angle: angle + (1.156 - angle) * rest - (sample.turn ?? 0),
    squash: 1 - 0.342 * rest,
    pin,
  }
}

export function attachment(role: Role, pose: RigPose) {
  const { origin, angle, squash, pin } = frame(role, pose)
  const x = pin.x * squash,
    y = pin.y
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return pin
    .set(c * x - s * y, s * x + c * y, pin.z)
    .add(origin)
    .multiplyScalar(proportions[role].scale)
}

export function makeCostume(pool: InkPool, role: Role) {
  const group = new Group()
  const root = new Group()
  group.add(root)
  const rate = role === 'red' ? 1.142 : 1
  const anchor = new Vector3()
  const strips = role === 'blue' ? mantle(pool) : cloth[role].map((_, i) => buildStrip(pool, role, i))
  strips.forEach(({ mesh }, i) => {
    mesh.name = role + ' streamer ' + (i + 1)
    group.add(mesh)
  })
  const pin = new Mesh(
    pool.sphere,
    pool.color(role === 'hero' ? 'crimson' : role === 'blue' ? 'ice' : role === 'red' ? 'pitch' : 'ink'),
  )
  pin.name = 'Knot'
  if (role === 'white') {
    const band = new Mesh(pool.band, pool.color('ink'))
    band.name = 'Night forehead band'
    band.scale.setScalar(0.231)
    root.add(band)
    for (const angle of [0, Math.PI]) {
      const mark = new Mesh(pool.geometry('notch', bandMark), pool.color('ivory'))
      mark.name = 'Transfer notch'
      mark.scale.setScalar(0.234)
      mark.rotation.y = angle + 0.283
      root.add(mark)
    }
    pin.scale.set(0.057, 0.048, 0.052)
  } else {
    const wraps: Record<Exclude<Role, 'white'>, Ink[]> = {
      hero: ['crimson', 'crimson', 'crimson'],
      yellow: ['ink', 'yellow'],
      blue: ['ocean', 'blue', 'ice'],
      red: ['pitch', 'ink', 'pitch'],
    }
    const colors = wraps[role]
    colors.forEach((color, i) => {
      const loop = new Mesh(pool.loop, pool.color(color, true))
      loop.name = 'Collar fold ' + (i + 1)
      loop.position.set(-0.022, (i - 1) * 0.042 - 0.009, 0)
      loop.rotation.set(Math.PI * 0.5 + (i - 1) * 0.128, 0, -0.196 + i * 0.046, 'ZXY')
      const r = rate * (1.042 - i * 0.062)
      loop.scale.set(r, r * 1.058, role === 'blue' && i === 2 ? 0.512 : 1)
      root.add(loop)
    })
    pin.scale.set(0.081 * rate, 0.073 * rate, 0.082 * rate)
  }
  root.add(pin)

  // Two offset crescents revolve like ripples in the wake of a blue.
  const echoes =
    role === 'blue'
      ? [0, 1].map((i) => {
          const mesh = new Mesh(
            pool.geometry(
              'echo-' + i,
              () => new TorusGeometry(0.236 + i * 0.072, 0.018 - i * 0.005, 8, 39, 2.77 - i * 0.445),
            ),
            pool.color(i ? 'blue' : 'ice'),
          )
          mesh.name = 'Echo ' + (i + 1)
          group.add(mesh)
          return mesh
        })
      : []
  function update(sample: RigPose, seconds: number, power: number) {
    const mount = frame(role, sample)
    root.position.copy(mount.origin)
    root.rotation.z = mount.angle
    root.scale.x = mount.squash
    pin.position.copy(mount.pin)
    if (role === 'hero') pin.visible = sample.frontal < 0.975
    anchor.copy(pin.position).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
    for (const strip of strips) strip.update(anchor, sample, seconds, power)
    echoes.forEach((mesh, i) => {
      const t = seconds * 2.35 + i * 1.749
      const down = 1 - ease(0.151, 0.438, sample.shoulder.y)
      const spin = 1 - down
      mesh.position.copy(sample.shoulder)
      mesh.position.x -= 0.139 + 0.035 * i + 0.49 * down
      mesh.position.y += 0.277 + 0.039 * Math.cos(t) * spin - 0.275 * down
      mesh.position.z -= 0.234 + 0.102 * i + 0.52 * down
      mesh.rotation.set(
        0.165 * Math.sin(t) * spin + 1.543 * down,
        (-0.3 + 0.213 * Math.sin(t * 0.92)) * spin - 0.053 * down,
        1.71 + 0.459 * i + 0.231 * Math.cos(t * 0.666) * spin,
      )
    })
  }
  function dispose() {
    for (const { mesh } of strips) {
      mesh.geometry.dispose()
      if (role === 'hero') mesh.material.dispose()
    }
  }
  return { group, update, dispose }
}
