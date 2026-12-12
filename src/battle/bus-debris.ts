import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three'
import { crushSeconds as travel, frameHz, type FrameBake } from './bus-frame'
import type { Pane } from './bus-glass'
import { Mount } from './bus-skin'
import { ease, pi, type Workshop } from './miniature-kit'

const gravity = 9.81
const verts = 6
const light = new Vector3(0.37, 0.84, 0.471).normalize()

// Each chip follows the surface until the particular bay has broken. Solve
// the first ground contact and diminishing skips analytically so even a
// subframe sample has the right height and reflected highlight.
export function makeFall(kit: Workshop) {
  const geometry = new BufferGeometry()
  const material = kit.keep(
    'Glass facets',
    new MeshBasicMaterial({ side: DoubleSide, vertexColors: true, toneMapped: false }),
  )
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Tempered glass and paint flakes'
  mesh.frustumCulled = false
  mesh.userData.loose = true
  mesh.visible = false
  kit.body.add(mesh)
  return (panes: Pane[], bake: FrameBake) => {
    let seed = 0x6ab7
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const spin = new Quaternion(),
      euler = new Euler(),
      normal = new Vector3(),
      tmp = new Vector3()
    function chip(x: number, y: number, z: number, when: number, metal = false) {
      const mount = new Mount(x, y, z),
        side = Math.sign(z)
      const at = Math.round(when * (bake.frames.length - 1))
      const start = mount.evaluate(bake.frames[at]).clone()
      const motion = start
        .clone()
        .sub(mount.evaluate(bake.frames[at - 1]))
        .multiplyScalar(frameHz)
      const birth = (at / (bake.frames.length - 1)) * travel
      const dx = (rand() - 0.5) * (metal ? 4.65 : 3.98) + Math.max(-1.3, Math.min(1.3, motion.x * 0.19))
      const dy = Math.min(1.52, Math.max(-2, motion.y * 0.106 + (rand() - 0.17) * 1.798))
      const dz = side * (0.977 + rand() ** 1.547 * 2.914)
      const impact = Math.sqrt(dy * dy + 2 * gravity * start.y)
      const fall = (dy + impact) / gravity
      const skip = (2 * impact * (0.116 + 0.109 * rand())) / gravity
      const hop = skip * (0.23 + 0.095 * rand())
      const tilt = (0.5 + rand()) * pi * side,
        initial = rand() * pi * 2
      const tumble = (rand() - 0.5) * 38
      const size = metal ? 0.083 + rand() * 0.125 : 0.017 + 0.057 * rand() ** 1.67
      const width = size * (metal ? 0.31 : 0.29 + rand() * 0.72)
      const thickness = metal ? 0.012 : 0.002 + size * 0.095
      const shape = [new Vector3(0.081 * size, thickness, 0.041 * width)]
      for (let j = 0; j < 5; j++) {
        const angle = (j + rand() * 0.36) * pi * 0.4
        shape.push(
          new Vector3(
            size * Math.cos(angle) * (0.61 + rand() * 0.49),
            0,
            width * Math.sin(angle) * (0.63 + rand() * 0.429),
          ),
        )
      }
      const enamel = [0xece7d7, 0x263e62, 0x808695, 0xbdc3bd]
      const glass = [0x3c6171, 0x557180, 0x7d9ca9, 0xaec6d0, 0x426169, 0x243b50]
      const palette = metal ? enamel : glass
      const colour = new Color(palette[Math.floor(rand() * palette.length)])
      const glint = rand() ** 1.8
      return { start, dx, dy, dz, birth, fall, skip, hop, initial, tumble, tilt, shape, colour, glint }
    }
    const chips: ReturnType<typeof chip>[] = []
    for (const p of panes) {
      if (p.birth > 1 || p.radius < 0.08) continue
      const count = Math.floor(24 + 94 * p.radius)
      for (let i = 0; i < count; i++) {
        const a = rand() * 2 * pi,
          r = Math.sqrt(rand()) * p.radius
        const u = p.hitX + Math.cos(a) * r,
          v = p.hitY + r * Math.sin(a)
        if (Math.abs(u - p.x) > p.halfWidth || Math.abs(v - p.y) > p.halfHeight) {
          i--
          continue
        }
        chips.push(chip(u, v, p.z, p.birth + 0.009 + rand() ** 2 * 0.079))
      }
    }
    for (let i = 0; i < 16; i++) {
      const side = i % 4 === 0 ? -1 : 1
      chips.push(
        chip(
          rand() * 3.04 - 1.719,
          i % 3 === 0 ? 2.667 : 0.638,
          side * 1.18,
          0.047 + rand() * 0.101,
          true,
        ),
      )
    }
    const count = chips.length * verts
    const allocate = (name: string) => {
      const attribute = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
      geometry.setAttribute(name, attribute)
      return attribute
    }
    const position = allocate('position'),
      normals = allocate('normal'),
      colour = allocate('color')
    const index: number[] = []
    for (let i = 0; i < count; i += verts)
      for (let k = 0; k < 5; k++) index.push(i, i + 1 + ((k + 1) % 5), i + 1 + k)
    geometry.setIndex(index)
    let last = -1
    let route: ((amount: number) => number) | undefined
    return (amount: number, travelZ?: (amount: number) => number) => {
      if (amount === last && route === travelZ) return
      last = amount
      route = travelZ
      const current = travelZ?.(amount) ?? 0
      let any = false
      const time = travel * amount
      for (let i = 0; i < chips.length; i++) {
        const c = chips[i],
          base = i * verts
        const age = time - c.birth
        if (age < 0) {
          for (let j = 0; j < verts; j++) {
            position.setXYZ(base + j, 0, 0.4, 0)
            colour.setXYZ(base + j, 0, 0, 0)
            normals.setXYZ(base + j, 0, 1, 0)
          }
          continue
        }
        any = true
        const { fall, skip, hop } = c
        const first = age - fall,
          second = first - skip
        const slide =
          Math.min(fall, age) +
          0.456 * Math.min(skip, Math.max(0, first)) +
          0.171 * Math.min(hop, Math.max(0, second))
        let pz = c.start.z + c.dz * slide
        if (travelZ) {
          // A piece inherits the coach's translation and velocity at release.
          // Cancel the current root offset so a settled chip stays put.
          const release = c.birth / travel,
            step = 1 / (bake.frames.length - 1)
          const initial = travelZ(release)
          const velocity = (travelZ(release + step) - travelZ(release - step)) / (2 * step * travel)
          pz += initial - current + velocity * slide
        }
        const px = c.start.x + c.dx * slide
        const py =
          first < 0
            ? c.start.y + c.dy * age - 0.5 * gravity * age * age
            : second < 0
              ? 0.5 * gravity * first * (skip - first)
              : second < hop
                ? 0.5 * gravity * second * (hop - second)
                : 0
        const turn = 1 - ease(age, fall * 0.793, fall + skip + hop)
        const yaw = c.initial + c.tumble * slide
        euler.set(
          turn * (c.tilt + 0.927 * Math.sin(yaw)),
          yaw,
          turn * (0.932 * Math.sin(yaw * 1.17 + c.tilt)),
          'YXZ',
        )
        spin.setFromEuler(euler)
        normal.set(0, 1, 0).applyQuaternion(spin)
        const flash = Math.abs(normal.dot(light)) ** 17 * turn
        const lift = 0.006 + py
        let min = 0
        for (let j = 0; j < verts; j++) {
          tmp.copy(c.shape[j]).applyQuaternion(spin)
          min = Math.min(min, tmp.y)
          const gleam = (j === 1 ? 0.421 * c.glint : 0) + flash * (0.42 + 0.716 * c.glint)
          const value = (j === 0 ? 0.97 : j === 4 ? 0.266 : 0.548) + turn * 0.247
          position.setXYZ(base + j, px + tmp.x, tmp.y + lift, pz + tmp.z)
          normals.setXYZ(base + j, normal.x, normal.y, normal.z)
          colour.setXYZ(
            base + j,
            c.colour.r * value + gleam * 0.865,
            c.colour.g * value + gleam,
            c.colour.b * value + gleam * 1.16,
          )
        }
        if (-min > py)
          for (let j = 0; j < verts; j++) position.setY(base + j, position.getY(base + j) - min - py)
      }
      mesh.visible = any
      position.needsUpdate = normals.needsUpdate = colour.needsUpdate = true
      geometry.boundingSphere = geometry.boundingBox = null
    }
  }
}
