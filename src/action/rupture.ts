import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  type BufferAttribute,
} from 'three'
import { seededRandom } from '../diorama/construction.js'
import { road, smooth, type Stage } from './stage'
import { release, stopZ as centerZ } from './orbit'

const { cos, sin, PI, exp, max, min, hypot } = Math
const near = 13.58 - centerZ,
  far = 7.02 - centerZ
const tau = 2 * PI
type Point = [x: number, z: number]
type Cell = { boundary: Point[]; x: number; z: number; r: number; delay: number }
type Random = () => number
const polar = (r: number, a: number): Point => [r * cos(a), r * sin(a)]
// Cross the ranks at the same 13 m/s as the cast, then lose speed beyond them.
const arrival = (r: number) => min(r, 7) / 13 + Math.expm1((0.43 * max(0, r - 7)) / 13) / 0.43

// A short impulse is followed by a suspended stretch. Integrating the smooth
// change of rate gives every piece the same continuous clock, in either direction.
function elapsed(t: number) {
  const u = min(1, max(0, (t - 0.82) / 0.62))
  return (
    0.157 * (1 - exp(-13 * t)) + 0.184 * t + 1.24 * (0.62 * u * u * u * (1 - 0.5 * u) + max(0, t - 1.44))
  )
}

function inside(poly: Point[], boundary: number, sign: number) {
  const keep: Point[] = []
  let prev = poly[poly.length - 1]
  for (const p of poly) {
    const from = (prev[1] - boundary) * sign > 0,
      to = (p[1] - boundary) * sign > 0
    if (from !== to) {
      const f = (boundary - prev[1]) / (p[1] - prev[1])
      keep.push([prev[0] + (p[0] - prev[0]) * f, boundary])
    }
    if (to) keep.push(p)
    prev = p
  }
  return keep
}

// Each polygon shares two of its edges with the light in the crack. Separate
// fragments stay within the 6.6 m road, leaving the cutaway and curbs intact.
function layout(random: Random) {
  const count = 21
  const lines = Array.from({ length: count }, (_, i) => {
    const angle = ((i + 0.28 + random() * 0.29) * tau) / count
    return [1.14, 1.54, 2.26, 3.14, 4.27, 5.64].map((r, j) =>
      polar(
        r + (random() - 0.5) * (j === 0 ? 0.054 : 0.123 * r),
        angle + (random() - 0.5) * (j === 0 ? 0.06 : 0.17),
      ),
    )
  })
  const cells: Cell[] = []
  function add(points: Point[]) {
    const boundary = inside(inside(points, far, 1), near, -1)
    if (boundary.length < 3) return
    let x = 0,
      z = 0,
      area = 0
    boundary.forEach(([a, b], i) => {
      const next = boundary[(i + 1) % boundary.length]
      area += a * next[1] - b * next[0]
      x += a
      z += b
    })
    if (area < 0.041) return
    x /= boundary.length
    z /= boundary.length
    const r = hypot(x, z)
    cells.push({ boundary, x, z, r, delay: arrival(r) + 0.035 * random() })
  }
  for (const [i, line] of lines.entries()) {
    const next = lines[(i + 1) % count]
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1],
        b = line[j],
        c = next[j],
        d = next[j - 1]
      if (random() < 0.63) add([a, b, c, d])
      else if (random() < 0.5) {
        add([a, b, c])
        add([c, d, a])
      } else {
        add([a, b, d])
        add([b, c, d])
      }
    }
  }
  return { cells: cells.sort((a, b) => a.delay - b.delay), lines }
}

// Static rock faces below the movable pieces and tapered fracture strokes.
// The shader advances the bright tip by true radial distance; no texture
// scrolling or stretching the cracks as the wave travels through them.
function seams(parent: Group, cells: Cell[], lines: Point[][], random: Random) {
  const vertices: number[] = [],
    data: number[] = []
  const vertex = (x: number, z: number, y: number, offset: number, tint: number, power: number) => {
    vertices.push(x, y, z)
    data.push(offset, tint, power, arrival(hypot(x, z)))
  }
  for (const { boundary, r } of cells) {
    const shade = 0.64 + random() * 0.55
    for (let i = 2; i < boundary.length; i++)
      for (const p of [boundary[0], boundary[i], boundary[i - 1]]) vertex(p[0], p[1], 0.021, 2, shade, r)
  }
  function line(path: Point[], width: number, tint: number, power: number, taper = 0.49) {
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1],
        b = path[j]
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        length = hypot(dx, dz)
      if (length < 0.0001) continue
      const put = (p: Point, s: number, w: number) => {
        const h = width * (1 - taper * w) * s
        vertex(p[0] - (dz / length) * h, p[1] + (dx / length) * h, 0.03, s, tint, power)
      }
      const u = (j - 1) / (path.length - 1),
        v = j / (path.length - 1)
      put(a, -1, u)
      put(a, 1, u)
      put(b, 1, v)
      put(b, 1, v)
      put(b, -1, v)
      put(a, -1, u)
    }
  }
  for (const [i, path] of lines.entries()) {
    const next = lines[(i + 1) % lines.length]
    line(path, 0.078 + 0.069 * random(), i % 5 === 1 ? 1 : 0, 0.74 + random() * 0.58)
    for (let j = 0; j < path.length; j++) {
      if (j > 0 && random() < 0.39) continue
      line(
        [path[j], next[j]],
        j === 0 ? 0.082 : 0.057,
        j % 4 === 2 || i % 7 === 0 ? 1 : 0,
        j === 0 ? 1.12 : 0.45,
        0,
      )
    }
  }
  // Secondary faults split at different angles and taper off into intact road.
  function fault(
    start: Point,
    angle: number,
    length: number,
    width: number,
    tint: number,
    branch: boolean,
  ) {
    const path: Point[] = [start]
    const n = Math.max(3, Math.ceil(length / 0.42))
    for (let i = 1; i <= n; i++) {
      const p = path[i - 1]
      const turn = angle + 0.67 * (random() - 0.5) + 0.181 * sin(i * 2.091)
      const next: Point = [p[0] + (cos(turn) * length) / n, p[1] + (sin(turn) * length) / n]
      path.push(next)
      if (next[1] < far || next[1] > near) break
      if (branch && random() < 0.26)
        fault(
          next,
          turn + (random() > 0.5 ? 1 : -1) * (0.51 + random() * 0.61),
          0.59 + random() * 2.36,
          width * 0.46,
          random() < 0.33 ? 1 - tint : tint,
          false,
        )
    }
    line(path, width, tint, branch ? 0.91 : 0.58, 0.98)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 0.81
      const start: Point = [side * (2.33 + 0.46 * random()), z]
      fault(
        start,
        (side < 0 ? PI : 0) + (i - 2.5) * 0.049,
        7.21 + random() * 10.62,
        0.108 + random() * 0.105,
        i % 3 === 1 ? 1 : 0,
        true,
      )
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setAttribute('lineData', new Float32BufferAttribute(data, 4))
  const material = new ShaderMaterial({
    side: DoubleSide,
    toneMapped: false,
    uniforms: { age: { value: 0 } },
    vertexShader: `
      attribute vec4 lineData;
      varying vec4 vLine;
      varying vec2 ground;
      void main(){
        ground=position.xz;
        vLine=lineData;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float age;
      varying vec4 vLine;
      varying vec2 ground;
      void main(){
        float local=age-vLine.w;
        if(local<0. || ground.y< -3.1 || ground.y>3.46 || dot(ground,ground)<1.)discard;
        float edge=abs(vLine.x);
        float flash=exp(-local*4.8);
        // The landing near the end of the orbit lights up the open seams
        // a second time, sweeping outwards under the overhead camera.
        float echo=exp(-7.3*abs(age-2.457-.58*vLine.w));
        float ember=exp(-.86*max(0.,length(ground)-1.12));
        if(edge>1.5){
          vec3 strata=mix(vec3(.002,.003,.009),vec3(.012,.017,.031),smoothstep(1.3,4.9,vLine.z));
          vec3 coal=(.19*ember+echo*.62+flash*.76)*vec3(.014,.081,.132);
          gl_FragColor=vec4((strata+coal)*vLine.y,1.);
        }else{
          vec3 hue=mix(vec3(.13,.74,1.),vec3(1.,.017,.058),vLine.y);
          float seam=.282+.055*sin(dot(ground,vec2(17.,8.)))+.11*flash+.147*echo;
          float width=max(.021,fwidth(edge));
          float hot=1.-smoothstep(seam-width,seam+width,edge);
          float after=.31+.55*exp(-local*.86)+.49*ember;
          float breath=.9+.1*sin(age*4.-vLine.w*10.);
          float energy=vLine.z*(after*breath+flash*4.8+echo*2.63);
          vec3 stone=vec3(.002,.003,.009);
          vec3 color=hue*(hot+.21*pow(1.-min(edge,1.),2.))*energy;
          color+=hot*(flash*1.69+echo*.52)*vec3(1.,.91,.96);
          gl_FragColor=vec4(stone+color,1.);
        }
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(geo, material)
  mesh.name = 'Faults and underlayment'
  parent.add(mesh)
  return (age: number) => {
    material.uniforms.age.value = age
  }
}

// Two shared buffers, one for the original lane paint, one for all the broken
// edges. Cell-local vertices are baked once and only their rigid poses change.
function layer(parent: Group, name: string, material: MeshStandardMaterial) {
  const source: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    offsets = [0]
  const finish = new Color()
  function vertex(x: number, y: number, z: number, cell: Cell, tint: number) {
    source.push(x, y, z)
    finish.setHex(tint)
    colors.push(finish.r, finish.g, finish.b)
    uv.push((x + cell.x + 24) / 48, 1 - (z + cell.z + centerZ + 15) / 30)
  }
  function bake() {
    const geo = new BufferGeometry()
    const pos = new Float32BufferAttribute(source, 3).setUsage(DynamicDrawUsage)
    geo.setAttribute('position', pos)
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    const normal = geo.getAttribute('normal') as BufferAttribute
    normal.setUsage(DynamicDrawUsage)
    const normals = normal.array.slice()
    const mesh = new Mesh(geo, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    parent.add(mesh)
    return {
      move(i: number, m: number[]) {
        for (let j = offsets[i]; j < offsets[i + 1]; j += 3) {
          const x = source[j],
            y = source[j + 1],
            z = source[j + 2]
          const nx = normals[j],
            ny = normals[j + 1],
            nz = normals[j + 2]
          pos.setXYZ(
            j / 3,
            m[0] * x + m[4] * y + m[8] * z + m[12],
            m[1] * x + m[5] * y + m[9] * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14],
          )
          normal.setXYZ(
            j / 3,
            m[0] * nx + m[4] * ny + m[8] * nz,
            m[1] * nx + m[5] * ny + m[9] * nz,
            m[2] * nx + m[6] * ny + m[10] * nz,
          )
        }
      },
      finish(count: number) {
        geo.setDrawRange(0, offsets[count] / 3)
        pos.needsUpdate = normal.needsUpdate = true
        geo.boundingBox = geo.boundingSphere = null
      },
    }
  }
  return { vertex, bake, next: () => offsets.push(source.length) }
}

function roadFinish(d: Stage) {
  let roadMaterial: MeshStandardMaterial | undefined
  // Borrow the scene's paint map, including the double yellow line and its
  // weathering. The stage still owns the original maps when this shot ends.
  d.m?.stage.block.getObjectByName('Cutaway and asphalt')?.traverse((child) => {
    if (child instanceof Mesh && child.material instanceof MeshStandardMaterial) {
      const texture = child.material.map?.image as { width: number; height: number } | undefined
      if (texture?.width === 2048 && texture.height === 1280) roadMaterial = child.material
    }
  })
  const paint = roadMaterial?.clone() ?? new MeshStandardMaterial({ color: 0x45495b, roughness: 0.72 })
  paint.vertexColors = true
  return paint
}

function avalanche(d: Stage, parent: Group, cells: Cell[], random: Random) {
  const paint = layer(parent, 'Heaved pavement', roadFinish(d))
  const edges = layer(
    parent,
    'Exposed aggregate',
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.81 }),
  )
  const pieces = cells.map((cell, index) => {
    const { x, z, r, boundary } = cell
    const scale = 0.87 + random() * 0.072
    const depth = 0.18 + 0.115 * random()
    const top = boundary.map(([a, b]): Point => [(a - x) * scale, (b - z) * scale])
    const tint = [0xe8ecff, 0xd1d4e4, 0xfffcfb, 0xdfe6ed][index % 4]
    const profile = [0, -0.021, -0.078, -0.103, -depth]
    const bevel = [0.956, 1, 0.996, 0.993, 0.94]
    for (let i = 0; i < top.length; i++) {
      const a = top[i],
        b = top[(i + 1) % top.length]
      paint.vertex(0, 0, 0, cell, tint)
      paint.vertex(b[0] * bevel[0], 0, b[1] * bevel[0], cell, tint)
      paint.vertex(a[0] * bevel[0], 0, a[1] * bevel[0], cell, tint)
      for (let j = 0; j < profile.length - 1; j++) {
        const color = [0x797e92, 0x44424c, 0x96887e, 0x514b57][j]
        const put = (p: Point, k: number) => {
          edges.vertex(p[0] * bevel[k], profile[k], p[1] * bevel[k], cell, color)
        }
        put(a, j)
        put(b, j)
        put(b, j + 1)
        put(a, j)
        put(b, j + 1)
        put(a, j + 1)
      }
      edges.vertex(0, -depth, 0, cell, 0x302a37)
      edges.vertex(a[0] * 0.94, -depth, a[1] * 0.94, cell, 0x393746)
      edges.vertex(b[0] * 0.94, -depth, b[1] * 0.94, cell, 0x393746)
    }
    edges.next()
    paint.next()
    const rim = exp(-((r - 2.27) ** 2) / 0.923)
    const force = 1 - smooth(r, 2.44, 6.12) * 0.81
    const free = r > 1.91 && random() < 0.147
    const twist = random() * 2 - 1
    return {
      ...cell,
      dx: x / r,
      dz: z / r,
      rest: 0.056 + (0.049 + random() * 0.159) * rim,
      tilt: (0.12 + random() * 0.25) * force * (r < 2.66 ? 1 : -0.81),
      height: (free ? 2.54 + random() * 1.97 : 0.218 + random() * 0.96) * force,
      distance: (free ? 0.47 + random() * 0.375 : 0.032 + random() * 0.114) * force,
      duration: (free ? 1.82 : 0.868) + 0.43 * random(),
      twist,
      spin: free ? Math.sign(twist) * tau : twist * 0.646,
    }
  })
  const slab = paint.bake(),
    wall = edges.bake()
  const object = new Object3D()
  return (age: number) => {
    let count = 0
    for (const piece of pieces) {
      if (age < piece.delay) break
      const t = elapsed(age - piece.delay),
        p = min(1, t / piece.duration)
      const lift = 4 * p * (1 - p)
      const set = 1 - exp(-20 * t)
      const move = piece.distance * (lift + 0.484 * set)
      // The front gutter is backed by the longitudinal girder visible in
      // the section below. The slabs can kick up, then seat flat along
      // that support. This leaves an intact strip for the rescue run.
      const seat = smooth(piece.z, 1.39, 2.19) * smooth(p, 0.49, 1)
      const tilt = piece.tilt * set * (1 - 0.985 * seat) + 0.467 * lift * piece.twist
      const spin = piece.spin * (Math.abs(piece.spin) > 1 ? p : lift)
      const skip = max(0, t - piece.duration)
      const bounce = skip < 0.19 ? 0.065 * sin((PI * skip) / 0.19) : 0
      object.rotation.set(
        -piece.dz * tilt + spin,
        piece.twist * (0.14 * set + 0.384 * lift),
        piece.dx * tilt + 0.32 * lift * piece.twist,
        'YXZ',
      )
      object.position.set(
        piece.x + move * piece.dx,
        (0.023 + set * piece.rest) * (1 - seat) + lift * piece.height + bounce,
        piece.z + move * piece.dz,
      )
      object.updateMatrix()
      slab.move(count, object.matrix.elements)
      wall.move(count, object.matrix.elements)
      count++
    }
    slab.finish(count)
    wall.finish(count)
  }
}

// A jagged, flake-shaped aggregate, and a much finer spray of hot mineral
// flecks. Travel and spin are closed form, including the first skip on landing.
function fragments(parent: Group, random: Random, hot: boolean) {
  const n = hot ? 177 : 421
  const geo = new IcosahedronGeometry(1, 0)
  const pos = geo.getAttribute('position')
  const corners: number[] = []
  const seen = new Set<string>()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    pos.setXYZ(i, x + 0.24 * y, y * (0.81 + 0.34 * z), z - 0.36 * x)
    const key = x + ',' + y + ',' + z
    if (!seen.has(key)) corners.push(pos.getX(i), pos.getY(i), pos.getZ(i))
    seen.add(key)
  }
  geo.computeVertexNormals()
  const finish = hot
    ? new MeshBasicMaterial({ toneMapped: false })
    : new MeshStandardMaterial({ roughness: 0.72, metalness: 0.09 })
  const rubble = new InstancedMesh(geo, finish, n)
  rubble.name = hot ? 'Mineral sparks' : 'Street fragments'
  rubble.frustumCulled = false
  rubble.castShadow = rubble.receiveShadow = !hot
  rubble.instanceMatrix.setUsage(DynamicDrawUsage)
  const rock = [0x302d38, 0x787585, 0x46485a, 0x585562, 0xac9f92, 0x565467, 0xe2dac1]
  const color = new Color()
  parent.add(rubble)
  const params = Array.from({ length: n }, (_, i) => {
    const outer = i % 4 === 0
    let a = outer
      ? Math.atan2((random() - 0.5) * 5.82, (i % 8 ? 1 : -1) * (3.1 + random() * 11.1))
      : tau * (i * 0.618034 + random() * 0.029)
    // The two near streams curl away from the dolly at launch. Their
    // trajectories stay fixed in world space even with a manual camera.
    const bearing = Math.atan2(sin(a - 1.47), cos(a - 1.47))
    if (!hot && Math.abs(bearing) < 0.167) a += Math.sign(bearing) * (0.167 - Math.abs(bearing))
    const limit = sin(a) > 0 ? near : -far
    const radius = outer ? 3.9 + random() * 11.2 : 1.415 + random() ** 2 * 3.89
    const r = min(Math.abs(limit / sin(a)) - 0.28, radius)
    const size = hot ? 0.009 + 0.022 * random() : (0.021 + 0.158 * random() ** 3) * (outer ? 0.76 : 1)
    const tone = hot
      ? i % 6 === 1
        ? 0xff2439
        : i % 3 === 0
          ? 0xe9f9ff
          : 0x42c7ff
      : rock[i % rock.length]
    rubble.setColorAt(i, color.setHex(tone).multiplyScalar(hot ? 1.5 + random() * 4.21 : 1))
    const speed = (0.68 + random() * 5.13) * (outer ? 0.82 : 1)
    const duration = 0.48 + random() ** 1.36 * 1.52 + (hot ? 0.246 : 0)
    const piece = {
      r,
      a,
      speed,
      duration,
      size,
      delay: arrival(r) + 0.082 * random(),
      height: (duration * 0.5) ** 2 * 4.9,
      stretch: 0.9 + random() * (hot ? 2.67 : 1.18),
      squash: 0.28 + random() * 0.55,
      spin: (random() - 0.5) * 23.75,
      turn: (outer ? 0.21 : 0.73) * (random() > 0.29 ? 1 : -1) * (0.51 + random()),
    }
    if (!hot && Math.abs(bearing) < 0.74) piece.turn = Math.sign(bearing) * Math.abs(piece.turn)
    return piece
  })
  const chip = new Object3D()
  return (age: number) => {
    let count = 0
    for (const piece of params) {
      const u = age - piece.delay
      if (u <= 0) continue
      const t = elapsed(u)
      const p = t / piece.duration
      if (hot && p >= 1) continue
      const coast = max(0, t - piece.duration),
        skip = min(1, coast / 0.306)
      const flight = min(t, piece.duration) + 0.116 * skip * (2 - skip)
      const angle = piece.a + (piece.turn * flight) / (0.54 + flight)
      const r = piece.r + flight * piece.speed
      const x = r * cos(angle),
        z = r * sin(angle)
      const scale = piece.size * smooth(u, 0, 0.065) * (hot ? 1 - smooth(p, 0.56, 1) : 1)
      const spin = piece.spin * flight
      chip.rotation.set(piece.a + spin, angle - 0.73 * spin, spin * 0.54, 'YXZ')
      chip.scale.set(scale * piece.stretch, scale * piece.squash, scale)
      // Project the rotating chip's extents onto the up axis before seating it.
      chip.updateMatrix()
      const m = chip.matrix.elements
      let support = 0
      for (let j = 0; j < corners.length; j += 3)
        support = max(support, -m[1] * corners[j] - m[5] * corners[j + 1] - m[9] * corners[j + 2])
      const bed =
        z < far ? 0.111 : r < 5.51 ? 0.067 + 0.081 * exp(-((r - 2.27) ** 2) / 0.923) : -road + 0.002
      const base = support + bed * (1 - smooth(z, 2.2, 2.76))
      const fall = z > near + 0.044
      const lift =
        p < 1 || fall
          ? 4 * p * (1 - p) * piece.height
          : 0.613 * skip * (1 - skip) * min(piece.height, 1.4)
      if (lift < -8.55) continue
      chip.matrix.setPosition(x, base + lift, z)
      rubble.setMatrixAt(count++, chip.matrix)
    }
    rubble.count = count
    rubble.visible = count > 0
    rubble.instanceMatrix.needsUpdate = true
    rubble.boundingBox = rubble.boundingSphere = null
  }
}

/** Stage-local seconds. The unbroken center is one metre around (0, road, 10.12). */
export function rupture(d: Stage): (t: number) => void {
  const root = new Group()
  root.name = 'Spring Street · fault'
  root.position.set(0, road, centerZ)
  root.visible = false
  d.temp.add(root)
  const random = seededRandom(72727)
  const { cells, lines } = layout(random)
  const light = seams(root, cells, lines, random)
  const slabs = avalanche(d, root, cells, random)
  const grit = fragments(root, random, false)
  const sparks = fragments(root, random, true)
  d.ends(() => {
    root.removeFromParent()
    root.traverse((node) => {
      if (node instanceof InstancedMesh) node.dispose()
      if (node instanceof Mesh) {
        node.geometry.dispose()
        node.material.dispose()
      }
    })
  })
  return (t) => {
    const age = t - release
    root.visible = age >= 0
    if (!root.visible) return
    light(age)
    slabs(age)
    grit(age)
    sparks(age)
  }
}
