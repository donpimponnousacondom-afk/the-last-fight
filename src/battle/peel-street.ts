// The exposed roadbed is a second layer over the static, reflective street.
// The six ribbons carry their lane paint with them in material coordinates.
import {
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import { clamp, ease, group, Workshop } from './miniature-kit'

const left = -18
const span = 36
const far = 7.01
const near = 13.598
const sections = 192
const pitch = span / sections

// A small CPU-generated map also works in a headless director or test. Match
// the stripes, stop bar and worn dashes in foundations.js in world metres.
function asphalt() {
  const width = 1536,
    height = 288
  const pixels = new Uint8Array(width * height * 4)
  let seed = 5381
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let j = 0; j < height; j++) {
    const z = far + ((near - far) * (j + 0.5)) / height
    const stripe = z > 7.18 && (z - 7.18) % 0.72 < 0.365
    const yellow = Math.abs(z - 10.2825) < 0.038 || Math.abs(z - 10.4425) < 0.038
    const dash = Math.abs(z - 7.492) < 0.043 || Math.abs(z - 13.112) < 0.043
    const track = Math.min(...[7.7, 9.39, 11.14, 12.74].map((v) => Math.abs(v - z)))
    const tire = 0.8 + 0.2 * ease(track, 0, 0.37)
    for (let i = 0; i < width; i++) {
      const x = left + (span * (i + 0.5)) / width
      const line =
        (stripe && ((x >= 12.35 && x <= 14.83) || Math.abs(x - 1.5) < 1.24)) ||
        (x >= 11.57 && x <= 11.81 && z > 10.49) ||
        (dash && (x + 23.66) % 3.69 < 1.12 && x < 11.1)
      const mark = yellow && x < 11.6
      const grain = 0.82 + 0.37 * random()
      const key = (j * width + i) * 4
      const paint = (line || mark) && random() > 0.064
      const light = paint ? grain : grain * tire * (0.85 + 0.22 * random())
      pixels[key] = Math.min(255, (paint ? (mark ? 224 : 226) : 50) * light)
      pixels[key + 1] = Math.min(255, (paint ? (mark ? 167 : 218) : 53) * light)
      pixels[key + 2] = Math.min(255, (paint ? (mark ? 66 : 202) : 61) * light)
      pixels[key + 3] = 255
    }
  }
  // The cut edges read their colors from the cross-section, not the paint.
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 6; i++) pixels.fill(255, 4 * (j * width + i), 4 * (j * width + i + 1))
  const map = new DataTexture(pixels, width, height)
  map.colorSpace = SRGBColorSpace
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// cross-section in (depth, height) pairs; the last column is the finish.
// Keep independent edge normals where the cut reveals the layers of aggregate.
const profile = [
  [-1, 0, 1, 0, 0xffffff],
  [1, 0, 1, -0.03, 0xb4a799],
  [1, -0.03, 1, -0.113, 0x665352],
  [1, -0.113, 1, -0.145, 0xb39067],
  [1, -0.145, -1, -0.145, 0x55443f],
  [-1, -0.145, -1, -0.03, 0x87726a],
  [-1, -0.03, -1, 0, 0xc0ad9b],
] as const
const stride = 2 * profile.length

function ribbon(parent: Group, material: MeshStandardMaterial, lane: number, from: number, to: number) {
  const count = (sections + 1) * stride
  const pos = new Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  const normal = new Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  const color = new Float32BufferAttribute(new Float32Array(count * 3), 3)
  const uv = new Float32BufferAttribute(new Float32Array(count * 2), 2)
  const geometry = new BufferGeometry()
  const indices: number[] = []
  for (let i = 0; i <= sections; i++) {
    for (let face = 0; face < profile.length; face++) {
      const index = i * stride + face * 2
      if (i < sections)
        indices.push(index, index + stride, index + 1, index + 1, index + stride, index + stride + 1)
      const rgb = profile[face][4]
      const tint = face ? 0.77 + 0.23 * Math.cos(i * 13.9 + lane) : 1
      for (let k = 0; k < 2; k++) {
        color.setXYZ(
          index + k,
          ((rgb >> 16) / 255) ** 2.2 * tint,
          (((rgb >> 8) & 255) / 255) ** 2.2 * tint,
          ((rgb & 255) / 255) ** 2.2 * tint,
        )
        if (!face) uv.setXY(index + k, 1 - i / sections, ((k ? to : from) - far) / (near - far))
        else uv.setXY(index + k, 0.001, 0.006)
      }
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('uv', uv)
  geometry.setAttribute('color', color)
  const strip = new Mesh(geometry, material)
  strip.name = 'Flying lane ' + (lane + 1)
  strip.castShadow = strip.receiveShadow = true
  strip.frustumCulled = false
  parent.add(strip)
  const center = (from + to) / 2,
    half = (to - from) / 2
  const phase = lane * 1.37
  const delay = lane === 0 ? 0 : 0.027 + 0.034 * (0.5 + 0.5 * Math.cos(phase))
  const wobble = Math.sin(phase)
  const slope = (d: number) =>
    (2.24 + wobble * 0.11) * ease(d, -0.45, 5.2) * (1 - ease(d, 7, 19)) +
    0.32 * Math.sin(0.356 * d + phase * 0.47) * ease(d, 12, 20)
  return (time: number, progress: number) => {
    const u = clamp((progress - delay) / 0.86)
    const head = left + span * u
    const release = ease(progress, 0.84 + delay, 1)
    // Integrate unit tangents from the last road contact to the loose tip.
    // Arc length between samples stays constant, even at the crest.
    let x = head - release * (3.25 + 2.55 * Math.cos(phase * 0.56))
    let y = 0.064 + release * (4.05 + 1.29 * wobble)
    let previousDrift = 0
    const start = Math.floor(sections * (1 - u))
    strip.visible = u > 0
    geometry.setDrawRange(start * profile.length * 6, (sections - start) * profile.length * 6)
    for (let i = 0; i <= sections; i++) {
      const d = (i - sections) * pitch + span * u
      const run = Math.max(0, d)
      const step = Math.min(pitch, run)
      const air = release + (1 - release) * ease(run, 0, 8)
      const drift = air * ((lane - 2.5) * 0.51 + 1.02 * Math.sin(run * 0.31 + 0.72 * time + phase))
      const sideways = step > 0 ? (drift - previousDrift) / step : 0
      previousDrift = drift
      const forward = Math.sqrt(Math.max(0, 1 - sideways * sideways))
      const angle = slope(run - step * 0.5) + 0.086 * air * Math.sin(time * 1.4 + run * 0.85 + phase)
      const sin = Math.sin(angle),
        cos = Math.cos(angle)
      x -= cos * step * forward
      y += sin * step * forward
      const curl = air * (0.63 * Math.sin(run * 0.44 + phase + 0.51 * time) + 0.21 * wobble)
      const chip = 0.019 * Math.sin(i * 31.21 + lane * 2.15)
      const width = half + chip
      // Rotate the normal and the lateral direction around the tangent.
      const a = Math.sin(curl),
        b = Math.cos(curl)
      const nx = sin * b + cos * sideways * a,
        ny = cos * b - sin * sideways * a,
        nz = forward * a
      const zx = -sin * a + cos * sideways * b,
        zy = -cos * a - sin * sideways * b,
        zz = forward * b
      const cx = x,
        cy = y,
        cz = center + drift
      for (let face = 0; face < profile.length; face++) {
        const [startW, startH, endW, endH] = profile[face]
        const index = i * stride + 2 * face
        const sn = Math.sign(endW - startW),
          sz = Math.sign(startH - endH)
        const normalX = sn * nx + sz * zx,
          normalY = sn * ny + sz * zy,
          normalZ = sn * nz + sz * zz
        normal.setXYZ(index, normalX, normalY, normalZ)
        normal.setXYZ(index + 1, normalX, normalY, normalZ)
        pos.setXYZ(
          index,
          cx + startW * width * zx + startH * nx,
          cy + startW * width * zy + startH * ny,
          cz + startW * width * zz + startH * nz,
        )
        pos.setXYZ(
          index + 1,
          cx + endW * width * zx + endH * nx,
          cy + endW * width * zy + endH * ny,
          cz + endW * width * zz + endH * nz,
        )
      }
    }
    pos.needsUpdate = normal.needsUpdate = true
    geometry.boundingBox = null
    geometry.boundingSphere = null
    return u
  }
}

export function streetRoll(kit: Workshop) {
  const root = group(kit.body, 'The city comes off')
  const map = asphalt()
  const material = kit.keep(
    'Asphalt',
    new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, metalness: 0.09 }),
  )
  const lanes = [far, 8.35, 9.68, 10.87, 11.64, 12.52, near]
  const strips = lanes.slice(1).map((z, i) => ribbon(root, material, i, lanes[i], z))
  const beds = lanes.slice(1).map((end, i) => {
    const start = lanes[i]
    const bed = kit.part('Exposed roadbed ' + (i + 1), root, left, 0, 0)
    bed.box(span / 2, 0.016, (start + end) / 2, span, 0.058, end - start, 0x141721)
    for (const z of [7.28, 8.95, 9.14, 10.05, 11.46, 12.85, 13.07, 13.33]) {
      if (z < start || z >= end) continue
      bed.box(span / 2, 0.046, z, span, 0.045, 0.086, 0x343543)
      bed.box(span / 2, 0.073, z, span, 0.012, 0.018, z > 12.85 ? 0xd6944f : 0x728190)
    }
    return bed.node
  })
  // Steel ties stay fixed while the break passes over them.
  const beams = Array.from({ length: 12 }, (_, i) => {
    const rib = kit.part('Sleeper ' + (i + 1), root, left + (i + 0.5) * 3, 0.054, 10.32)
    rib.box(0, 0, 0, 0.24, 0.055, 6.51, 0x554f50)
    rib.box(0, 0.034, 0, 0.1, 0.036, 6.49, 0x2d303d)
    for (const z of [-2.97, -1.34, 0.87, 2.77]) {
      rib.box(0, 0.064, z, 0.34, 0.044, 0.18, 0x837668)
      rib.box(0, 0.089, z, 0.21, 0.012, 0.039, 0xf4af5d, 0, kit.lit)
    }
    return rib.node
  })
  return {
    pose(time: number, sweep: number) {
      root.visible = sweep > 0
      if (!root.visible) return
      let advance = 1
      for (let i = 0; i < strips.length; i++) {
        const u = strips[i](time, sweep)
        beds[i].scale.x = u
        beds[i].visible = u > 0
        advance = Math.min(u, advance)
      }
      for (let i = 0; i < beams.length; i++) {
        const q = ease(advance * beams.length, i + 0.48, i + 0.64)
        beams[i].visible = q > 0
        beams[i].scale.x = q
      }
    },
    dispose: () => map.dispose(),
  }
}
