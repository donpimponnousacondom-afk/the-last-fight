import { Vector3 } from 'three'

type Triplet = readonly [number, number, number]
export type CrushOptions = {
  min: Triplet
  max: Triplet
  segments: Triplet
  contact: Triplet
  normal: Triplet
  radius: number
  depth: number
  seed: number
}

// An inelastic space frame in local metres. The impact is integrated once,
// independently of the display rate. Store displacement fields rather than
// vertex poses, so trim, paint, glazing, and the light housings stay registered
// even when they have unrelated vertex layouts.
const ticks = 180
const dt = 1 / 240
const every = 3
const last = ticks / every
const saturate = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => saturate(x) ** 2 * (3 - 2 * saturate(x))
const length = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

export function makeCrush({ min, max, segments, normal, contact, radius, depth, seed }: CrushOptions) {
  if (
    ![...min, ...max, ...normal, ...contact, radius, depth, seed].every(Number.isFinite) ||
    !segments.every((n, i) => Number.isInteger(n) && n > 0 && n <= 64 && max[i] > min[i]) ||
    radius <= 0 ||
    depth < 0 ||
    length(...normal) < 1e-8
  )
    throw new RangeError('Invalid impact cage or contact.')
  const [nx, ny, nz] = segments
  const sx = 1,
    sy = nx + 1,
    sz = sy * (ny + 1)
  const size = sz * (nz + 1),
    count = size * 3
  const dx = (max[0] - min[0]) / nx,
    dy = (max[1] - min[1]) / ny,
    dz = (max[2] - min[2]) / nz
  const direction = new Vector3(...normal).normalize()
  const { x: ax, y: ay, z: az } = direction
  const rest = new Float64Array(count)
  const previous = new Float64Array(count)
  const pos = new Float64Array(count)
  const mass = new Float64Array(size)
  const drive = new Float64Array(size)
  const active: number[] = []
  let rng = seed | 0
  const rand = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  for (let k = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const id = i + j * sy + k * sz,
          p = 3 * id
        const x = min[0] + i * dx,
          y = min[1] + j * dy,
          z = min[2] + k * dz
        rest[p] = x
        rest[p + 1] = y
        rest[p + 2] = z
        const rx = x - contact[0],
          ry = y - contact[1],
          rz = z - contact[2]
        const along = ax * rx + ay * ry + az * rz
        const r2 = Math.max(0, rx * rx + ry * ry + rz * rz - along * along)
        const reach = radius * 2.28 + depth * 0.75
        const influence = 1 - smooth((length(rx, ry, rz) - 0.5 * radius) / reach)
        // The sill anchors the cab. The outer sheet is lighter than the
        // chassis rails, giving most of the first few centimetres of travel.
        const ballast = 0.13 + 0.87 * smooth((j / ny - 0.03) / 0.34)
        mass[id] = influence * ballast * (0.94 + 0.12 * rand())
        if (mass[id] < 0.00035) {
          mass[id] = 0
          continue
        }
        const shoulder = 1 - smooth((Math.sqrt(r2) / radius - 0.12) / 1.14)
        const profile = Math.max(0, shoulder * (1 - (0.38 * r2) / (radius * radius)))
        // A broad, slightly convex contact patch travels inward. Only the near
        // skin contacts the moving surface. Deeper layers react via the beams.
        drive[id] = profile * (1 - smooth((along - 0.018) / (0.148 + 0.482 * radius + 0.551 * depth)))
        active.push(id)
      }
  pos.set(rest)
  previous.set(rest)
  const ia: number[] = [],
    ib: number[] = [],
    home: number[] = [],
    alphas: number[] = [],
    yields: number[] = []
  // Axials, both diagonals in each panel, volume braces and two-cell
  // bending spans. Mirroring all diagonals avoids an artificial handedness.
  const beams = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 1, 0],
    [-1, 1, 0],
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
    [1, -1, 1],
    [-1, -1, 1],
    [2, 0, 0],
    [0, 2, 0],
    [0, 0, 2],
  ]
  for (let k = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const id = i + j * sy + k * sz
        for (const [b, [a, c, e]] of beams.entries()) {
          if (i + a < 0 || i + a > nx || j + c < 0 || j + c > ny || k + e > nz) continue
          const other = id + a * sx + c * sy + e * sz
          if (!(mass[id] + mass[other])) continue
          const rail = j < 2 || (Math.abs(k - nz * 0.5) > 0.411 * nz && (j === ny || i % 4 === 0))
          const scale = (rail ? 0.47 : 1) * (0.78 + 0.46 * rand())
          const compliance = [6.5e-6, 1.82e-5, 3.8e-5, 5.9e-5][b < 3 ? 0 : b < 9 ? 1 : b < 13 ? 2 : 3]
          ia.push(id)
          ib.push(other)
          home.push(length(a * dx, c * dy, e * dz))
          alphas.push((compliance * scale) / (dt * dt))
          yields.push((rail ? 0.048 : 0.031) * (0.84 + 0.32 * rand()))
        }
      }
  const left = Uint32Array.from(ia),
    right = Uint32Array.from(ib),
    original = Float64Array.from(home)
  const plastic = original.slice(),
    alpha = Float64Array.from(alphas),
    limit = Float64Array.from(yields)
  const multiplier = new Float64Array(left.length)
  const fields: Float32Array[] = [new Float32Array(count)]
  // At every cell corner, three signed edges span a small tetrahedron.
  // Limit inward volume loss only near collapse, preserving free bending
  // and lateral shear while preventing a roof from turning inside out.
  const tetra: number[] = []
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const block = i + j * sy + k * sz
        for (let dz0 = 0; dz0 < 2; dz0++)
          for (let dy0 = 0; dy0 < 2; dy0++)
            for (let dx0 = 0; dx0 < 2; dx0++) {
              const origin = block + dx0 + dy0 * sy + dz0 * sz
              const x = origin + (dx0 ? -1 : 1)
              const y = origin + (dy0 ? -sy : sy)
              const z = origin + (dz0 ? -sz : sz)
              if (![origin, x, y, z].some((id) => drive[id] > 0.002)) continue
              if ((dx0 + dy0 + dz0) & 1) tetra.push(origin, x, z, y)
              else tetra.push(origin, x, y, z)
            }
      }
  const cells = Uint32Array.from(tetra)
  const minimum = 0.137 * dx * dy * dz
  function guardVolume() {
    let corrected = 0
    for (let l = 0; l < cells.length; l += 4) {
      const o = cells[l],
        i = cells[l + 1],
        j = cells[l + 2],
        k = cells[l + 3]
      const a = 3 * o,
        b = 3 * i,
        c = 3 * j,
        d = 3 * k
      const ux = pos[b] - pos[a],
        uy = pos[b + 1] - pos[a + 1],
        uz = pos[b + 2] - pos[a + 2]
      const vx = pos[c] - pos[a],
        vy = pos[c + 1] - pos[a + 1],
        vz = pos[c + 2] - pos[a + 2]
      const wx = pos[d] - pos[a],
        wy = pos[d + 1] - pos[a + 1],
        wz = pos[d + 2] - pos[a + 2]
      const bx = vy * wz - vz * wy,
        by = vz * wx - vx * wz,
        bz = vx * wy - vy * wx
      const volume = ux * bx + uy * by + uz * bz
      if (volume >= minimum - 1e-10) continue
      const cx = wy * uz - wz * uy,
        cy = wz * ux - wx * uz,
        cz = wx * uy - wy * ux
      const ex = uy * vz - uz * vy,
        ey = uz * vx - ux * vz,
        ez = ux * vy - uy * vx
      const fx = -(bx + cx + ex),
        fy = -(by + cy + ey),
        fz = -(bz + cz + ez)
      const denom =
        mass[o] * (fx * fx + fy * fy + fz * fz) +
        mass[i] * (bx * bx + by * by + bz * bz) +
        mass[j] * (cx * cx + cy * cy + cz * cz) +
        mass[k] * (ex * ex + ey * ey + ez * ez)
      if (denom <= 1e-16) continue
      const push = (minimum - volume) / denom
      const ma = push * mass[o],
        mb = push * mass[i],
        mc = push * mass[j],
        md = push * mass[k]
      pos[a] += fx * ma
      pos[a + 1] += fy * ma
      pos[a + 2] += fz * ma
      pos[b] += bx * mb
      pos[b + 1] += by * mb
      pos[b + 2] += bz * mb
      pos[c] += cx * mc
      pos[c + 1] += cy * mc
      pos[c + 2] += cz * mc
      pos[d] += ex * md
      pos[d + 1] += ey * md
      pos[d + 2] += ez * md
      corrected++
    }
    return corrected
  }
  // A finite-duration compression, short dwell and recoil. Deformation
  // after release is the yielded frame's unloaded equilibrium.
  for (let tick = 1; tick <= ticks; tick++) {
    const time = tick / ticks
    const travel = saturate(time / 0.76)
    const advance =
      depth * 1.092 * travel * (1.55 - 0.55 * travel) * (1 - smooth((time - 0.791) / 0.062))
    for (const id of active) {
      const p = 3 * id
      const damp = (time > 0.795 ? 0.716 : 0.875) * (0.86 + 0.14 * Math.min(1, mass[id]))
      for (let j = p; j < p + 3; j++) {
        const now = pos[j]
        pos[j] += (now - previous[j]) * damp
        previous[j] = now
      }
    }
    multiplier.fill(0)
    for (let iter = 0; iter < 5; iter++) {
      const reversed = !!((tick + iter) & 1)
      for (let q = 0; q < left.length; q++) {
        const l = reversed ? left.length - q - 1 : q
        const u = left[l],
          v = right[l],
          a = u * 3,
          b = v * 3
        const x = pos[b] - pos[a],
          y = pos[b + 1] - pos[a + 1],
          z = pos[b + 2] - pos[a + 2]
        const stretch = length(x, y, z)
        if (stretch < 1e-10) continue
        const delta = (plastic[l] - stretch - alpha[l] * multiplier[l]) / (mass[u] + mass[v] + alpha[l])
        multiplier[l] += delta
        const m = delta / stretch,
          f = m * mass[u],
          g = m * mass[v]
        pos[a] -= x * f
        pos[a + 1] -= y * f
        pos[a + 2] -= z * f
        pos[b] += x * g
        pos[b + 1] += y * g
        pos[b + 2] += z * g
      }
      if (advance > 0)
        for (const id of active) {
          if (!drive[id]) continue
          const p = 3 * id
          const moved =
            (pos[p] - rest[p]) * ax + (pos[p + 1] - rest[p + 1]) * ay + (pos[p + 2] - rest[p + 2]) * az
          const add = Math.max(0, drive[id] * advance - moved) * 0.94
          pos[p] += ax * add
          pos[p + 1] += ay * add
          pos[p + 2] += az * add
        }
      if (time > 0.17 && iter >= 2) guardVolume()
      // A hard floor under the lowest row prevents the entire crumple zone
      // from following an impact straight through the road.
      for (const id of active) {
        const p = 3 * id + 1
        if (pos[p] < min[1]) pos[p] = min[1]
      }
    }
    if (time > 0.17 && tick % every === 0) for (let pass = 0; pass < 6 && guardVolume(); pass++) {}
    for (let l = 0; l < left.length; l++) {
      const a = left[l] * 3,
        b = right[l] * 3
      const len = length(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2])
      const error = len - plastic[l]
      const elastic = limit[l] * original[l] * (error < 0 ? 1 : 1.13)
      if (Math.abs(error) > elastic) {
        const yielded = plastic[l] + 0.57 * (error - Math.sign(error) * elastic)
        plastic[l] = Math.max(0.32 * original[l], Math.min(1.71 * original[l], yielded))
      }
    }
    if (tick % every === 0) {
      const out = new Float32Array(count)
      for (let i = 0; i < count; i++) out[i] = pos[i] - rest[i]
      fields.push(out)
    }
  }
  let bent = 0,
    peakStrain = 0
  for (let i = 0; i < original.length; i++) {
    const strain = Math.abs(plastic[i] / original[i] - 1)
    if (strain > 1e-4) bent++
    peakStrain = Math.max(peakStrain, strain)
  }
  function sample(point: Vector3, amount: number, out = new Vector3()) {
    if (!Number.isFinite(amount)) throw new RangeError('Invalid deformation time.')
    if (amount <= 0 || depth === 0) return out.copy(point)
    const x = Math.min(nx, Math.max(0, (point.x - min[0]) / dx))
    const y = Math.min(ny, Math.max(0, (point.y - min[1]) / dy))
    const z = Math.min(nz, Math.max(0, (point.z - min[2]) / dz))
    const ix = Math.min(nx - 1, x | 0),
      iy = Math.min(ny - 1, y | 0),
      iz = Math.min(nz - 1, z | 0)
    const px = x - ix,
      py = y - iy,
      pz = z - iz
    const f = saturate(amount) * last,
      lo = f | 0,
      q = f - lo
    const a = fields[lo],
      b = fields[Math.min(last, lo + 1)]
    let ox = point.x,
      oy = point.y,
      oz = point.z
    for (let i = 0; i < 8; i++) {
      const p = 3 * (ix + (i & 1) + (iy + ((i >> 1) & 1)) * sy + (iz + (i >> 2)) * sz)
      const w = (i & 1 ? px : 1 - px) * (i & 2 ? py : 1 - py) * (i & 4 ? pz : 1 - pz)
      ox += w * (a[p] + q * (b[p] - a[p]))
      oy += w * (a[p + 1] + q * (b[p + 1] - a[p + 1]))
      oz += w * (a[p + 2] + q * (b[p + 2] - a[p + 2]))
    }
    return out.set(ox, oy, oz)
  }
  return {
    sample,
    stats: {
      nodes: size,
      active: active.length,
      beams: original.length,
      bent,
      peakStrain,
      steps: ticks,
    },
  }
}
export type Crush = ReturnType<typeof makeCrush>
