import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector3,
} from 'three'
import { proportions } from '../battle/cast-motion'
import { blueArrival, deckFlex, decks } from '../battle/landings'
import { firstCab, firstKick, footprint, taxiX, taxiZ } from '../battle/motor'
import { seededRandom } from '../diorama/construction.js'
import { yellowContacts } from './ascent'
import { returnAt, toeOff, touchBus } from './bounds'
import { highBlue } from './intercepts'
import { drawing } from './motion'
import { road, smooth, span, type Stage } from './stage'
import {
  awning,
  expressClash,
  fireEscape,
  roofClash,
  streetPosition,
  windowArrival,
} from './street-motion'

const { abs, sin, cos, min, max, PI } = Math
const up = new Vector3(0, 1, 0)
const gravity = 17.22
const life = 0.518

// Height is the water film under the actual shoe. A splash leaving a
// roof edge or passing through the slots in the grate cannot bounce.
type Wet = {
  color: Color
  height: (s: number) => number
  edge: (x: number, z: number) => number
  rib?: (x: number, z: number) => number
  liftAt?: number
}
type Print = {
  at: number
  foot: Vector3
  angle: number
  sweep: number
  scale: number
  surface: Wet
  seed: number
}
const rectangle = (x: number, z: number, w: number, d: number) => (a: number, b: number) =>
  min(w * 0.5 - abs(a - x), d * 0.5 - abs(b - z))

// Signed distance to a strip of steel. The front rim is solid, while the
// slots behind it drain most of the water through the openwork.
const slats = (left: number, pitch: number, width: number) => (x: number) => {
  const bar = (x - left) / pitch
  return width * 0.5 - abs(bar - Math.round(bar)) * pitch
}

// Read the drawing only at the contact. Once detached, the water keeps its
// own trajectory even as the lens turns, the actor moves or the shot holds.
function prints(d: Stage) {
  const list: Print[] = []
  const asphalt: Wet = {
    color: new Color(0xa6e3ff),
    height: () => road,
    edge: (_, z) => 13.6 - z,
  }
  const cab = (i: number): Wet => ({
    color: new Color(0xffda92),
    height: (s) => d.m.roof(i, s) + 0.019,
    edge: rectangle(taxiX(i), taxiZ, 2.1, 1.411),
    liftAt: firstKick,
  })
  const grille = slats(-4.322, 0.062, 0.028)
  const vent: Wet = {
    color: new Color(0xbde2ff),
    height: (s) => 3.176 - 0.046 * sin(PI * span(s, touchBus, toeOff)),
    edge: rectangle(-2.609, 9.038, 4.049, 1.773),
    rib: (x, z) => max(grille(x), abs(x + 3.702) - 0.636, abs(z - 9.038) - 0.7085),
  }
  function ledge(i: number): Wet {
    const { x, y, back, front, w } = decks[i]
    const ribs = slats(x - (w - 0.043) * 0.5, (w - 0.043) / (Math.ceil(w / 0.071) - 1), 0.042)
    return {
      color: new Color([0xffc583, 0xb7d8f9, 0xffe6bf, 0x68dfff][i]),
      height: (s) => y + deckFlex(s, i),
      edge: rectangle(x, (front + back) * 0.5, w, front - back),
      rib: i > 0 ? (a, b) => max(ribs(a), 0.127 - min(b - back, front - b)) : undefined,
    }
  }
  function land(at: number, surface: Wet, scale: number, leg?: number, blue = false) {
    const role = blue ? 'blue' : 'hero'
    const { x, y, z, turn, roll, key } = blue ? highBlue(at) : streetPosition(at, d.m.roof)
    const prev = blue ? highBlue(at - 0.061) : streetPosition(at - 0.061, d.m.roof)
    const p = drawing(key, role)
    const rotation = new Euler(0, turn, roll, 'YXZ')
    const unit = proportions[role].scale
    const cap = (point: Vector3, r: number) =>
      point
        .clone()
        .multiplyScalar(unit)
        .applyEuler(rotation)
        .add(new Vector3(x, y - r * unit, z))
    const height = surface.height(at)
    for (const [i, l] of p.legs.entries()) {
      if (leg !== undefined && i !== leg) continue
      const heel = cap(l.ankle, 0.064),
        toe = cap(l.toe, 0.055)
      if (abs(min(heel.y, toe.y) - height) > 0.009) continue
      const angle = Math.atan2(toe.z - heel.z, toe.x - heel.x)
      const foot = heel.clone().lerp(toe, smooth(heel.y - toe.y, -0.038, 0.038))
      if (surface.edge(foot.x, foot.z) < 0) continue
      foot.y = height
      // Read the incoming tangential motion in shoe space. A fast run
      // casts the long wake behind the heel. A vertical drop splits it.
      const sweep = Math.tanh(2.42 * ((x - prev.x) * cos(angle) + (z - prev.z) * sin(angle)))
      list.push({ at, surface, scale, foot, angle, sweep, seed: Math.round(at * 13571) + i * 443 })
    }
  }
  for (const s of yellowContacts) land(s, asphalt, 0.56)
  land(firstCab, asphalt, 0.74)
  for (let i = 0; i < 5; i++) land(footprint(i), cab(i), i === 4 ? 1.26 : 1.04)
  land(footprint(4) + 0.203, cab(4), 0.58, 0)
  land(roofClash, cab(4), 0.52, 0)
  land(firstKick, cab(4), 0.94, 0)
  land(touchBus, vent, 1.08, 0)
  land(touchBus + 0.063, vent, 0.69, 1)
  land(returnAt, asphalt, 1.28, 0)
  land(39.955, asphalt, 0.75, 1)
  // Braking prints, the plant under the M6 shock and the two-foot return.
  land(41.397, asphalt, 0.49, 0)
  land(41.641, asphalt, 0.51, 1)
  land(41.769, asphalt, 0.97, 0)
  land(42.736, asphalt, 0.96)
  land(45.819, asphalt, 0.49, 0)
  land(46.066, asphalt, 0.55, 1)
  land(expressClash, asphalt, 0.85, 1)
  land(46.674, asphalt, 0.63, 0)
  land(46.854, asphalt, 0.65, 0)
  // The second shoe often arrives three or four frames later. Find its
  // own load against the rebounding plate instead of replaying the lead.
  for (const [i, s] of [awning, fireEscape, windowArrival, blueArrival].entries()) {
    const support = ledge(i)
    for (const shoe of [0, 1]) {
      const before = list.length
      for (let f = 0; f <= 24 && before === list.length; f++) {
        land(s + f / 240, support, [0.99, 0.92, 0.78, 1.14][i] * (f === 0 ? 1 : 0.64), shoe, i === 3)
      }
    }
  }
  return list
}

// Cache the moving support at 240 Hz for the short flight. This also keeps
// hundreds of individual beads from resampling the car's whole dent cage.
function bed({ surface, at }: Print) {
  const hz = 240
  const heights = Array.from({ length: Math.ceil(life * hz) + 2 }, (_, i) => surface.height(at + i / hz))
  return (age: number) => {
    const f = max(0, min(hz * life, age * hz)),
      i = Math.floor(f)
    return heights[i] + (heights[i + 1] - heights[i]) * (f - i)
  }
}

// Find the first plane crossing in the support's moving frame. After a
// skip the roof can rise into the bead again long before it falls to rest.
function crossing(height: (t: number) => number, end: number) {
  for (let b = 1 / 240; b < end; b += 1 / 240) {
    if (height(b) > 0) continue
    let a = b - 1 / 240
    for (let j = 0; j < 10; j++) {
      const mid = (a + b) * 0.5
      if (height(mid) > 0) a = mid
      else b = mid
    }
    return b
  }
  return Infinity
}

function beads(mark: Print, floor: (age: number) => number) {
  const { foot, angle, scale, surface, seed } = mark
  const r = seededRandom(seed)
  return Array.from({ length: Math.round(88 * scale) }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const direction = angle + (side < 0 ? PI : 0) + (r() - 0.5) * 2.58
    const width = 0.0045 + 0.011 * r() ** 2
    const delay = 0.004 + 0.041 * r() ** 1.65
    const force = Math.sqrt(scale)
    const speed = (1.34 + 3.06 * r()) * force * (1 - side * mark.sweep * 0.216)
    const vx = speed * cos(direction),
      vz = speed * sin(direction) * 0.81
    const vy = (0.752 + 2.146 * r()) * force
    const x = foot.x + 0.077 * side * cos(angle) + vx * delay * 0.6
    const z = foot.z + 0.077 * side * sin(angle) + vz * delay * 0.6
    const y = floor(delay) + 0.019 + delay * vy * 0.52
    const level = (t: number) => y + t * (vy - 0.5 * gravity * t) - floor(t + delay)
    // First downward crossing of the actual spring, never of its rest plane.
    const b = crossing(level, life - delay)
    let hit = Infinity,
      rebound = 0,
      skip = Infinity
    if (Number.isFinite(b)) {
      const xx = x + vx * b,
        zz = z + vz * b
      const attached = mark.at + delay + b < (surface.liftAt ?? Infinity)
      if (attached && surface.edge(xx, zz) >= 0 && (surface.rib?.(xx, zz) ?? 1) >= 0) {
        hit = b
        const t = delay + hit
        const velocity = 240 * (floor(t + 1 / 480) - floor(t - 1 / 480))
        const approach = velocity + gravity * hit - vy
        rebound = velocity + min(1.05, max(0.32, approach * (0.222 + 0.23 * r())))
        skip = crossing((u) => floor(t) + u * (rebound - 0.5 * gravity * u) - floor(t + u), life - t)
      }
    }
    return { x, y, z, vx, vy, vz, hit, rebound, skip, width, delay }
  })
}

// Real ellipsoids, with a bright sky strip on top and the reflected color
// of the landing below. Stretch along the instantaneous world velocity.
export function waterBeads(capacity: number, name = 'Rain · airborne beads') {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
    varying vec3 reflected;
    varying vec3 normalView;
    void main(){
      mat3 axes=mat3(instanceMatrix);
      vec3 stretch=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
      normalView=normalMatrix*axes*(normal/max(stretch,vec3(1e-12)));
      reflected=instanceColor;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 reflected;
    varying vec3 normalView;
    void main(){
      vec3 n=normalize(normalView);
      float rim=pow(1.-abs(n.z),2.);
      float stripe=1.-smoothstep(.0,.34,abs(n.y-.32*n.x-.42));
      float pin=pow(max(0.,dot(n,normalize(vec3(.32,.43,.84)))),22.);
      vec3 c=vec3(.037,.081,.099)+reflected*(.131+.314*abs(n.y)+2.19*rim);
      c+=vec3(.79,.904,1.)*(stripe*1.41+pin*2.53);
      gl_FragColor=vec4(c,.79+.21*rim);
    }`,
  })
  const mesh = new InstancedMesh(new SphereGeometry(1, 10, 8), material, capacity)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.setColorAt(0, new Color(1, 1, 1))
  mesh.instanceColor!.setUsage(DynamicDrawUsage)
  mesh.count = 0
  mesh.visible = false
  const blob = new Object3D()
  const axis = new Vector3()
  let count = 0
  function add(
    x: number,
    y: number,
    z: number,
    velocity: Vector3,
    size: number,
    length: number,
    color: Color,
  ) {
    blob.quaternion.setFromUnitVectors(up, axis.copy(velocity).normalize())
    blob.position.set(x, y, z)
    blob.scale.set(size, length, size)
    blob.updateMatrix()
    mesh.setMatrixAt(count, blob.matrix)
    mesh.setColorAt(count++, color)
  }
  function flush() {
    mesh.visible = count > 0
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    count = 0
  }
  return { mesh, add, flush }
}

function showDrops(
  drops: ReturnType<typeof waterBeads>,
  mark: Print,
  age: number,
  flight: ReturnType<typeof beads>,
  floor: (t: number) => number,
) {
  const speed = new Vector3()
  for (const b of flight) {
    const t = age - b.delay
    if (t <= 0) continue
    const u = max(0, t - b.hit)
    const tau = min(t, b.hit) + u * 0.47
    const x = b.x + b.vx * tau,
      z = b.z + b.vz * tau
    const y =
      u > 0
        ? floor(b.hit + b.delay) + u * (b.rebound - 0.5 * gravity * u)
        : b.y + t * (b.vy - 0.5 * gravity * t)
    const fade = 1 - smooth(age, 0.339, life)
    const stop = Number.isFinite(b.skip) ? 1 - smooth(u, 0.675 * b.skip, b.skip) : 1
    const size = b.width * Math.sqrt(mark.scale) * smooth(t, 0, 0.013) * fade * stop
    if (size < 0.00035 || y < mark.foot.y - 0.61) continue
    const drag = u > 0 ? 0.47 : 1
    speed.set(b.vx * drag, u > 0 ? b.rebound - gravity * u : b.vy - gravity * t, b.vz * drag)
    const stretch =
      u > 0 ? 1.11 : 1.04 + min(2.36, speed.length() * 0.47) * (1 - smooth(t, 0.028, 0.157))
    drops.add(x, y, z, speed, size, size * stretch, mark.surface.color)
  }
}

// Two thin curled sheets leave the ends of the sole. Their broken outer
// lips draw the reflected streetlight. Lower wavelets remain on the metal
// and lose their reflection as they pass over the edge or a slot.
function films(capacity: number) {
  const divisions = 52
  const bands = 5
  const length = capacity * 4 * (divisions + 1) * bands
  const xyz = new Float32BufferAttribute(new Float32Array(3 * length), 3).setUsage(DynamicDrawUsage)
  const ink = new Float32BufferAttribute(new Float32Array(4 * length), 4).setUsage(DynamicDrawUsage)
  const indices: number[] = []
  for (let base = 0; base < length; base += (divisions + 1) * bands) {
    for (let i = 0; i < divisions; i++)
      for (let row = 0; row < bands - 1; row++) {
        const n = base + i * bands + row
        indices.push(n, n + bands, n + 1, n + 1, n + bands, n + bands + 1)
      }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', xyz)
  geo.setAttribute('shine', ink)
  geo.setIndex(indices)
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    side: DoubleSide,
    toneMapped: false,
    vertexShader: `
    attribute vec4 shine;
    varying vec4 film;
    void main(){
      film=shine;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec4 film;
    void main(){gl_FragColor=film;}`,
  })
  const mesh = new Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.name = 'Rain · sole crests'
  mesh.visible = false
  let count = 0
  function show(mark: Print, age: number, h: number) {
    const { angle, foot, scale, seed, surface } = mark
    const light = surface.color
    // Release the sheet with the rotating car. Airborne drops continue
    // on their world arcs with no invisible roof left underneath them.
    const release =
      surface.liftAt === undefined ? 1 : 1 - smooth(mark.at + age - surface.liftAt, 0.007, 0.084)
    if (release <= 0) return
    const phase = seed * 0.0251
    const step = Math.sqrt(scale)
    for (const side of [-1, 1]) {
      const push = 1 - side * 0.248 * mark.sweep
      for (const flat of [false, true]) {
        const end = (flat ? 0.31 : 0.176) * (0.63 + 0.37 * step)
        if (age >= end) continue
        const rise = smooth(age, 0, 0.014)
        const fall = release * (1 - smooth(age, end * 0.451, end))
        const q = age / end
        const roll = 4 * q * (1 - q)
        const axis = angle + (side < 0 ? PI : 0)
        for (let i = 0; i <= divisions; i++) {
          const u = (2 * i) / divisions - 1
          const a = axis + u * (flat ? 1.521 : 1.336)
          const shape = 1 - u * u
          const ripple =
            sin(14 * u + phase) + 0.61 * sin(37 * u - 1.819 * phase) + 0.31 * cos(65 * u + phase)
          const comb = (0.5 + 0.5 * sin(18.5 * u + phase + 0.91 * sin(8 * u))) ** 4
          const gain = shape * (0.747 + 0.157 * ripple + 0.587 * comb)
          const reach = step * push * (0.825 + 0.15 * shape + 0.071 * ripple)
          const travel = flat
            ? (0.098 + 1.92 * age) * reach
            : reach * (0.069 + 0.426 * (1 - (1 - q) ** 2))
          const height = flat ? 0.006 : 0.117 * gain * roll * scale * (1 - side * 0.236 * mark.sweep)
          const head = 0.055 * side
          for (let row = 0; row < bands; row++) {
            const v = flat ? [0, 0.33, 0.53, 0.73, 1][row] : [0, 0.34, 0.756, 0.922, 1][row]
            const radius = flat
              ? travel + 0.051 * v
              : travel * (0.437 + 0.563 * (0.49 * v + 0.51 * v ** 3))
            const x = foot.x + head * cos(angle) + cos(a) * radius
            const z = foot.z + head * sin(angle) + sin(a) * radius * 0.754
            const boundary = smooth(surface.edge(x, z), 0, 0.068)
            const gaps = flat && surface.rib ? 0.1 + 0.9 * smooth(surface.rib(x, z), -0.008, 0.005) : 1
            const lift = flat ? sin(v * PI) : v
            const y = h + 0.005 + height * lift
            const flash = 0.65 + 0.35 * sin(phase + 9 * u + 3 * q)
            const bright = flat
              ? [0.3, 0.16, 2.351, 1.712, 0.35][row]
              : [0.407, 0.058, 0.197, 1.043, 3.319][row]
            const alpha = flat ? [0, 0.44, 0.883, 0.66, 0][row] : [0.36, 0.548, 0.526, 0.95, 0.539][row]
            const opacity =
              rise * fall * alpha * gaps * boundary * smooth(shape, 0, 0.37) * (0.57 + 0.43 * flash)
            const glint = bright * (0.88 + 0.34 * flash)
            const white = row === 4 && !flat ? 0.779 : 0.024
            xyz.setXYZ(count, x, y, z)
            ink.setXYZW(
              count++,
              white + glint * light.r,
              white + 0.03 + glint * light.g,
              white + 0.073 + glint * light.b,
              opacity,
            )
          }
        }
      }
    }
  }
  function flush() {
    mesh.visible = count > 0
    geo.setDrawRange(0, (count / ((divisions + 1) * bands)) * divisions * (bands - 1) * 6)
    xyz.needsUpdate = ink.needsUpdate = true
    count = 0
  }
  return { mesh, show, flush }
}

export function footfalls(d: Stage): (sec: number) => void {
  const marks = prints(d).map((mark) => {
    const floor = bed(mark)
    return { mark, floor, flight: beads(mark, floor) }
  })
  const capacity = max(
    ...marks.map(
      ({ mark }) => marks.filter(({ mark: m }) => m.at <= mark.at && m.at > mark.at - life).length,
    ),
  )
  const film = films(capacity)
  const drops = waterBeads(capacity * max(...marks.map(({ flight }) => flight.length)))
  // Three sorts transparent objects by their cached sphere centres.
  // Never let the first frame requested choose that order for the take.
  const sheetBounds = new Sphere(new Vector3(), 26)
  const beadBounds = new Sphere(new Vector3(), 26)
  film.mesh.geometry.boundingSphere = sheetBounds
  drops.mesh.boundingSphere = beadBounds
  const objects = [film.mesh, drops.mesh] as const
  d.temp.add(...objects)
  d.ends(() => {
    drops.mesh.dispose()
    for (const m of objects) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
  })
  return (sec: number) => {
    for (const { mark, flight, floor } of marks) {
      const age = sec - mark.at
      if (age < 0 || age >= life) continue
      sheetBounds.center.copy(mark.foot)
      beadBounds.center.copy(mark.foot)
      film.show(mark, age, floor(age))
      showDrops(drops, mark, age, flight, floor)
    }
    film.flush()
    drops.flush()
  }
}
