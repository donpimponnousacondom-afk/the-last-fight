import {
  BoxGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
} from 'three'
import {
  Surface,
  breach,
  phase,
  pressure,
  protectedPane,
  roomBox,
  type Piecework,
} from './facade-surface'

// The unbatched originals used the same cube die. Match the topology in
// each batch rather than relying on a draw index or changing the model.
const die = new BoxGeometry()
const boxFaces = die.index!.array
die.dispose()
function atBox(index: BufferAttribute, j: number) {
  if (j + 36 > index.count) return false
  const offset = index.getX(j)
  for (let k = 1; k < 36; k++) if (index.getX(j + k) !== boxFaces[k] + offset) return false
  return true
}

function shade(material: Material, shape: BufferGeometry, i: number) {
  const color = shape.attributes.color
  return color
    ? new Color().fromBufferAttribute(color, i)
    : (material as MeshStandardMaterial).color.clone()
}

const depth = [0.944, 0, 0, 0, 0.648, 1.195]
const slope = [0.522, 0, 0, 0, 0.293, 0.689]
const move = (work: Piecework, mesh: Mesh, shape: BufferGeometry, cloth: boolean) => {
  const { bay, animate } = work
  const reach = depth[bay.index],
    drop = slope[bay.index]
  const pos = shape.attributes.position
  const rest = Float32Array.from(pos.array)
  const hit = pressure(bay, bay.x, 2.38)
  const seam = bay.x + (bay.index === 4 ? 0.181 : -0.253) * bay.width
  const side: number[] = []
  // Fabric is split at an existing rib. Fabric, illuminated rail and
  // lettering share a curved outer edge, but the severed halves can part.
  const cursor = shape.index
  const split = (a: number, b: number, c: number) => {
    const dir = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3 < seam ? -1 : 1
    side[a] = side[b] = side[c] = dir
  }
  if (cursor)
    for (let i = 0; i < cursor.count; i += 3)
      split(cursor.getX(i), cursor.getX(i + 1), cursor.getX(i + 2))
  else for (let i = 0; i < pos.count; i += 3) split(i, i + 1, i + 2)
  const coeff = Array.from({ length: pos.count }, (_, i) => {
    const x = rest[i * 3],
      y = rest[i * 3 + 1],
      z = rest[i * 3 + 2]
    const duck = cloth ? Math.max(0, Math.min(1, (z - bay.front - 0.18) / (reach - 0.18))) : 1
    const u = (x - bay.x) / bay.width
    const dir = side[i]
    const crest = Math.exp(-Math.abs(x - seam) * 1.747)
    return {
      duck,
      dir,
      crest,
      slack: dir > 0 ? 0.806 : 0.291,
      tilt: 0.549 + 0.189 * Math.cos(u * 6.28) + 0.301 * crest,
      initial: hit.at + 0.064 * Math.abs(x - hit.x),
      y,
      z,
    }
  })
  let last = -1
  animate((clock) => {
    if (last > hit.at + 3.1 && clock > hit.at + 3.1) return
    if (last < hit.at && clock < hit.at) {
      last = clock
      return
    }
    const a = pos.array
    for (let i = 0; i < pos.count; i++) {
      const { duck, dir, crest, slack, tilt, initial, y, z } = coeff[i]
      const age = Math.min(2.5, Math.max(0, clock - initial))
      const fall = phase(age, 0.021, 0.542)
      const sway = phase(age, 0, 0.143) * Math.exp(-4.38 * age) * Math.sin(17 * age)
      const fold = fall * (tilt + 0.244 * slack) + 0.29 * sway
      const cos = Math.cos(fold),
        sin = Math.sin(fold)
      const lever = reach - 0.18
      const arch = duck * duck * (crest + 0.173) * fall
      a[i * 3] = rest[i * 3] + dir * arch * (0.126 + 0.21 * slack)
      a[i * 3 + 1] =
        y + duck * (drop * (1 - cos) - lever * sin) - arch * slack * 0.735 + duck * sway * 0.151
      a[i * 3 + 2] = z + duck * (lever * (cos - 1) - drop * sin) + arch * 0.23 + duck * sway * 0.082
    }
    shape.computeVertexNormals()
    pos.needsUpdate = true
    last = clock
  })
  mesh.frustumCulled = false
}

function awning(work: Piecework, cloth: boolean) {
  const { shape, source, bay } = work
  if (!depth[bay.index]) return false
  const output = cloth && shape.index ? shape.toNonIndexed() : shape
  if (cloth) {
    // Smooth only along the original sewn panels. The split edge is free.
    const mesh = new Mesh(output, source.material)
    work.group.add(mesh)
    mesh.name = 'Torn awning cloth'
    mesh.castShadow = mesh.receiveShadow = true
    move(work, mesh, output, true)
  } else {
    const sheet = new Surface()
    const x = shape.attributes.position
    const l = x.getX(0),
      r = x.getX(1),
      y = x.getY(2),
      t = x.getY(0),
      z = x.getZ(0)
    const cells = Math.ceil((r - l) / 0.105)
    const uv = (a: number, c: number): [number, number] => [(a - l) / (r - l), (c - y) / (t - y)]
    for (let i = 0; i < cells; i++) {
      const a = l + ((r - l) * i) / cells,
        b = l + ((r - l) * (i + 1)) / cells
      sheet.poly(
        Infinity,
        [
          [a, y, z],
          [b, y, z],
          [b, t, z],
          [a, t, z],
        ],
        undefined,
        uv,
      )
    }
    const sign = sheet.bake(work, source.material, 'Bent shop lettering')
    if (sign) move(work, sign, sign.geometry, false)
  }
  return true
}

function bow(work: Piecework, shape: BufferGeometry) {
  const { bay } = work
  const p = shape.attributes.position
  const deformed: { index: number; x: number; y: number; z: number; at: number; tilt: number }[] = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (y < 3.115 || z < bay.front + 0.211 || protectedPane(bay, x, y)) continue
    const hit = breach(bay, x, y, 1.327)
    if (!hit) continue
    const reach = phase(z, bay.front + 0.211, bay.front + 1.01)
    const radius = Math.hypot(x - hit.x, (y - hit.y) * 0.71)
    const tilt = reach * (0.32 + 0.646 * Math.exp(-0.32 * radius * radius))
    deformed.push({ index: i, x, y, z, at: hit.at, tilt })
  }
  if (!deformed.length) return false
  work.animate((clock) => {
    for (const { index, x, y, z, at, tilt } of deformed) {
      const dt = Math.max(0, clock - at)
      const a = tilt * phase(dt, 0.038, 0.616) * (1 + Math.exp(-3.9 * dt) * Math.sin(dt * 24) * 0.531)
      p.setXYZ(index, x + a * 0.181, y - a * 0.859, z + 0.43 * a)
    }
    p.needsUpdate = true
  })
  return true
}

export function fittings(work: Piecework) {
  const { bay, shape, source, random, debris } = work
  const z = bay.front
  const bounds = shape.boundingBox!
  const lo = bounds.min,
    hi = bounds.max
  const mat = source.material as MeshStandardMaterial
  const reach = depth[bay.index]
  if (mat.map) {
    if (
      reach > 0 &&
      lo.y > 2.54 &&
      hi.y < 3.36 &&
      lo.z > z + 0.168 &&
      hi.z - lo.z > 0.293 &&
      hi.x - lo.x > 3
    )
      return awning(work, true)
    if (
      reach > 0 &&
      lo.y > 2.28 &&
      hi.y < 3.235 &&
      hi.x - lo.x > 2.71 &&
      Math.abs(hi.z - z - reach - 0.05) < 0.009
    )
      return awning(work, false)
    return false
  }
  const p = shape.attributes.position,
    index = shape.index
  if (!index) return false
  const retained: number[] = []
  const returns = new Surface(),
    rail = new Surface()
  let changed = false
  for (let i = 0; i < index.count;) {
    if (!atBox(index, i)) {
      retained.push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
      i += 3
      continue
    }
    const first = index.getX(i)
    let l = Infinity,
      r = -Infinity,
      b = Infinity,
      t = -Infinity,
      k = Infinity,
      f = -Infinity
    for (let j = first; j < first + 24; j++) {
      l = Math.min(l, p.getX(j))
      r = Math.max(r, p.getX(j))
      b = Math.min(b, p.getY(j))
      t = Math.max(t, p.getY(j))
      k = Math.min(k, p.getZ(j))
      f = Math.max(f, p.getZ(j))
    }
    const x = (l + r) / 2,
      y = (b + t) / 2,
      c = (k + f) / 2
    const w = r - l,
      h = t - b,
      d = f - k
    const color = shade(mat, shape, first)
    const edging = reach > 0 && y < 3.157 && y > 2.243 && w > 2.53 && f > z + 0.427
    const ledge = w > 0.382 && y > 3.263 && h < 0.411 && d < 0.712
    const mullion = h > 0.632 && h < 3.08 && w < 0.129 && Math.abs(c - z) < 0.298
    const detail = y > 3.65 && w < 1.331 && h < 0.62 && f >= z - 0.193 && f <= z + 0.621
    let used = false
    if (edging) {
      const n = Math.ceil(w / 0.105)
      for (let j = 0; j < n; j++) roomBox(rail, l + (w * (j + 0.5)) / n, y, c, w / n, h, d, color)
      used = true
    } else if (
      (ledge || mullion || detail) &&
      c >= z - 0.259 &&
      c < z + 0.621 &&
      !protectedPane(bay, x, y)
    ) {
      const nx = Math.max(1, Math.ceil(w / (y > bay.height - 0.483 ? 0.561 : 0.401)))
      const ny = Math.max(1, Math.ceil(h / 0.657))
      const pieces: { a: number; b: number; at: number }[] = []
      for (let a = 0; a < nx; a++)
        for (let v = 0; v < ny; v++) {
          const xx = l + ((a + 0.5) * w) / nx,
            yy = b + ((v + 0.5) * h) / ny
          const local = breach(bay, xx, yy, 0.074)
          const hit =
            local ??
            (mullion && y < 3 && Math.abs(x - pressure(bay, x, y).x) < 1.164
              ? pressure(bay, xx, yy)
              : null)
          const at = hit ? hit.at + 0.086 + random() * 0.134 : Infinity
          if (hit) {
            used = true
            debris.masonry(
              { ...hit, at },
              xx,
              yy,
              c,
              (w / nx) * 0.988,
              h / ny,
              d,
              color.clone().multiplyScalar(0.743 + 0.562 * random()),
            )
          }
          pieces.push({ a: xx, b: yy, at })
        }
      if (used)
        for (const piece of pieces)
          roomBox(returns, piece.a, piece.b, c, w / nx, h / ny, d, color, piece.at)
    }
    if (!used) for (let j = i; j < i + 36; j++) retained.push(index.getX(j))
    else changed = true
    i += 36
  }
  if (!rail.empty) {
    const railMat = work.own(mat.clone())
    railMat.vertexColors = true
    railMat.color.setScalar(1)
    const item = rail.bake(work, railMat, 'Folding awning rail')!
    move(work, item, item.geometry, false)
  }
  if (!returns.empty) {
    const cut = work.own(mat.clone())
    cut.vertexColors = true
    cut.color.setScalar(1)
    returns.bake(work, cut, 'Broken sills and cornices')
  }
  if (retained.length) {
    if (changed) shape.setIndex(retained)
    const elastic = bay.index === 1 || bay.index === 3 || bay.index === 4
    if (elastic && hi.z > z + 0.625 && hi.y > 3.594) changed = bow(work, shape) || changed
    if (changed) {
      const rest = new Mesh(shape, mat)
      rest.name = 'Buckled ironwork'
      rest.frustumCulled = false
      rest.castShadow = source.castShadow
      rest.receiveShadow = source.receiveShadow
      work.group.add(rest)
    }
  }
  return changed
}
