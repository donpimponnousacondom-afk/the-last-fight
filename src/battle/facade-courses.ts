import { Color, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace } from 'three'
import {
  Surface,
  breach,
  corners,
  pressure,
  protectedPane,
  roomBox,
  type Piecework,
} from './facade-surface'

const masonry = [0x944c36, 0x743c2e, 0xb6875a, 0x864939, 0x90472c, 0x9a4935]
const clay = (i: number, shade: number) => new Color(masonry[i]).multiplyScalar(shade)
const plaster = (w: Piecework) =>
  w.own(
    new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      flatShading: true,
      roughness: 0.89,
    }),
  )

// Sample the procedural brickwork once, in its original UV coordinates.
// The front of a brick retains its building's paint as it enters the light.
function pigment(work: Piecework) {
  const { source, bay } = work
  const canvas = (source.material as MeshStandardMaterial).map?.image as HTMLCanvasElement | undefined
  const image = canvas?.getContext?.('2d')?.getImageData(0, 0, canvas.width, canvas.height)
  const pick = new Color()
  return (x: number, y: number, shade: number) => {
    const tint = clay(bay.index, 1)
    if (image) {
      const col = Math.floor((0.5 + (x - bay.x) / bay.width) * image.width)
      const row = Math.floor((1 - y / bay.height) * image.height)
      const i = 4 * (col + row * image.width),
        p = image.data
      pick.setRGB(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255, SRGBColorSpace)
      tint.lerp(pick, 0.664)
    }
    return tint.multiplyScalar(shade)
  }
}

// The original upper volume is a solid, with a plane just behind all the
// windows. Remove only that plane. Recessed rooms, exposed joists and wall
// returns now appear through the actual missing faces of the brick atlas.
export function openRooms(work: Piecework) {
  const { bay, source, shape, group } = work
  const p = shape.attributes.position,
    n = shape.attributes.normal,
    index = shape.index
  if (!index || !n) return false
  const keep: number[] = []
  for (let k = 0; k < index.count; k += 3) {
    const j = index.getX(k)
    if (n.getZ(j) > 0.999 && Math.abs(p.getZ(j) - bay.front + 0.2895) < 0.004) continue
    keep.push(j, index.getX(k + 1), index.getX(k + 2))
  }
  if (keep.length === index.count) return false
  shape.setIndex(keep)
  const rest = new Mesh(shape, source.material)
  rest.name = 'Load-bearing shell'
  rest.castShadow = source.castShadow
  rest.receiveShadow = source.receiveShadow
  group.add(rest)
  return true
}

function rooms(work: Piecework) {
  const { bay, random } = work
  const { front: z, x, height, width, index } = bay
  const floors = [4, 4, 3, 4, 3, 4][index]
  const rise = (height - 3.6) / floors
  const interior = new Surface()
  const timber = new Color(0x5c362c),
    ash = new Color(0x282020),
    stone = new Color(0x6a5245)
  const rear = new Color(0x211c22)
  const lamp = new Surface()
  roomBox(interior, x, (height + 3.33) / 2, z - 2.27, width - 0.36, height - 3.23, 0.098, rear)
  for (const s of [-1, 1])
    roomBox(
      interior,
      x + s * width * 0.469,
      (height + 3.44) / 2,
      z - 1.177,
      0.163,
      height - 3.44,
      2.1,
      ash,
    )
  for (let layer = 0; layer < floors; layer++) {
    const y = 3.564 + rise * layer
    const inside = x + (random() - 0.5) * width * 0.36
    roomBox(interior, x, y - 0.102, z - 1.468, width - 0.26, 0.171, 1.52, ash)
    roomBox(interior, x, y - 0.027, z - 0.685, width - 0.28, 0.069, 0.092, stone)
    roomBox(interior, inside, y + rise * 0.5, z - 1.736, 0.098, rise - 0.123, 0.988, new Color(0x403131))
    const count = Math.floor(width / 0.343)
    for (let i = 0; i < count; i++) {
      const a = x - width * 0.5 + ((i + 0.5) * width) / count
      const length = 0.237 + random() * 0.473
      roomBox(
        interior,
        a,
        y - 0.069,
        z - 0.816 + length * 0.5,
        0.108,
        0.142,
        length,
        timber.clone().multiplyScalar(0.77 + random() * 0.541),
      )
      if (i % 4 === 0)
        roomBox(interior, a + 0.024, y - 0.087, z - 0.831 + length, 0.036, 0.031, 0.127, stone)
    }
    const edge = x + (random() < 0.5 ? 1 : -1) * width * (0.171 + random() * 0.13)
    roomBox(interior, edge, y + 1.079, z - 2.132, 0.897, 2.157, 0.102, new Color(0x100e13))
    roomBox(interior, edge, y + 2.139, z - 2.047, 0.968, 0.109, 0.24, timber)
    const lampTint = new Color(random() < 0.74 ? 0xd5813c : 0x79a3ba).multiplyScalar(
      0.39 + random() * 0.21,
    )
    if (random() < 0.823) {
      roomBox(lamp, edge + 0.367, y + 1.079, z - 2.072, 0.061, 2.103, 0.023, lampTint)
      roomBox(lamp, edge, y + 0.042, z - 2.072, 0.793, 0.048, 0.024, lampTint)
      roomBox(
        lamp,
        edge + 0.408,
        y + 1.061,
        z - 2.058,
        0.257,
        2.096,
        0.019,
        lampTint.clone().multiplyScalar(0.112),
      )
      for (let j = 0; j < 4; j++)
        roomBox(interior, edge + 0.341, y + 0.168 + j * 0.506, z - 1.989, 0.384, 0.059, 0.046, ash)
    }
    // Severed ceiling conduit bows into the revealed room. The cable is
    // attached at both ends, with most of the slack on one torn fixing.
    const wire = new Color(0x15141b)
    const hang = 0.342 + random() * 0.915
    const left = x - width * 0.432
    const right = x + width * 0.311
    const point = (u: number): [number, number, number] => [
      left + (right - left) * u,
      y + rise - 0.193 - hang * Math.sin(u * Math.PI) * (0.467 + u),
      z - 0.599 + 0.421 * Math.sin(u * Math.PI),
    ]
    for (let i = 0; i < 19; i++) {
      const a = point(i / 19),
        b = point((i + 1) / 19)
      interior.poly(Infinity, [a, b, [b[0], b[1] + 0.028, b[2]], [a[0], a[1] + 0.028, a[2]]], wire)
    }
    const sill = y + rise - 0.32
    roomBox(interior, x, sill, z - 1.992, width - 0.171, 0.103, 0.112, stone)
    roomBox(interior, x, sill - 0.153, z - 1.946, width - 0.265, 0.027, 0.063, timber)
  }
  const lining = plaster(work)
  lining.emissive.setHex(0x120f12)
  interior.bake(work, lining, 'Floor joists and darkened rooms')
  lamp.bake(work, work.own(new MeshBasicMaterial({ vertexColors: true })), 'Light under the doors')
}

export function courses(work: Piecework) {
  const { bay, source, shape, random, debris } = work
  const { front, width, height, index } = bay
  const tintAt = pigment(work)
  const face = new Surface(),
    core = new Surface(),
    cracks = new Surface()
  const uv = (x: number, y: number): [number, number] => [0.5 + (x - bay.x) / width, y / height]
  const rows = Math.round(height / 0.105)
  const pitch = height / rows
  const spacing = width / Math.round(width / 0.249)
  const z = front + 0.012
  const strips = Array.from({ length: shape.attributes.position.count / 4 }, (_, i) =>
    corners(shape, i * 4),
  )
  for (const { l, r, b, t } of strips) {
    for (let y = b; y < t - 0.00001;) {
      const row = Math.floor((y + 0.00001) / pitch)
      const upper = Math.min(t, pitch * (row + 1))
      const h = upper - y,
        cy = y + h * 0.5
      const grid = bay.x - width * 0.5 - (row % 2) * spacing * 0.5
      let run = l
      const panel = (left: number, right: number, until = Infinity) => {
        if (right - left > 0.00001)
          face.poly(
            until,
            [
              [left, y, z],
              [right, y, z],
              [right, upper, z],
              [left, upper, z],
            ],
            undefined,
            uv,
          )
      }
      for (let x = l; x < r - 0.00001;) {
        const edge = Math.min(r, grid + spacing * (Math.floor((x - grid + 0.00001) / spacing) + 1))
        const size = edge - x,
          cx = x + size * 0.5
        const hit = breach(bay, cx, cy)
        if (hit) {
          panel(run, x)
          hit.at += 0.093 * random()
          panel(x, edge, hit.at)
          run = edge
          const depth = 0.151 + 0.077 * random()
          const tint = tintAt(cx, cy, 0.735 + random() * 0.852)
          debris.masonry(hit, cx, cy, z - depth * 0.5, size * 0.974, h * 0.968, depth, tint)
          if (random() < 0.136) {
            const chip = 0.022 + random() * 0.048
            debris.masonry(
              { ...hit, at: hit.at + 0.026, strength: 1.291 * hit.strength },
              cx,
              cy,
              z,
              chip * 1.6,
              chip,
              0.056,
              new Color(0xc19674),
            )
          }
        } else if (breach(bay, cx, cy, 0.497) && size > 0.016 && h > 0.013) {
          // Unreleased neighbours have genuine reveals and staggered,
          // uneven mortar beds rather than a paper-thin punched surface.
          const depth = 0.313 + 0.123 * random()
          roomBox(
            core,
            cx,
            cy,
            z - 0.012 - depth * 0.5,
            size - 0.003,
            h - 0.003,
            depth,
            tintAt(cx, cy, 0.729 + random() * 0.734),
          )
        }
        x = edge
      }
      panel(run, r)
      y = upper
    }
  }
  face.bake(work, source.material, 'Brick atlas · bonded courses')
  core.bake(work, plaster(work), 'Exposed brick returns')
  rooms(work)

  // Cracks step along the same bed joints as the missing bricks, ending
  // at a window reveal or at a corner rather than crossing open air.
  for (const anchor of [2.4, 5.1, height - 0.55]) {
    const hit = pressure(bay, bay.x, anchor)
    for (let j = 0; j < 7; j++) {
      const theta = ((j + random() * 0.567) * Math.PI * 2) / 7
      let x = hit.x,
        y = Math.round(hit.y / pitch) * pitch
      for (let k = 0; k < 27; k++) {
        const along = random() < Math.abs(Math.cos(theta)) * 0.61
        const dx = along ? spacing * (random() < 0.22 ? -0.5 : 1) * Math.sign(Math.cos(theta)) : 0
        const dy = along ? 0 : pitch * Math.sign(Math.sin(theta)) * (random() < 0.124 ? -1 : 1)
        const a = x + dx * 0.5,
          c = y + dy * 0.5
        if (
          !breach(bay, a, c, 0.016) &&
          !protectedPane(bay, a, c) &&
          strips.some((s) => a > s.l && a < s.r && c > s.b && c < s.t)
        ) {
          const d = 0.016 * (1 - (0.67 * k) / 27)
          const u = along ? 0 : d,
            v = along ? d : 0
          cracks.poly(
            hit.at + k * 0.0091,
            [
              [x - u, y - v, z + 0.005],
              [x + dx - u, y + dy - v, z + 0.005],
              [x + dx + u, y + dy + v, z + 0.005],
              [x + u, y + v, z + 0.005],
            ],
            new Color(0x200f0c),
          )
        }
        x += dx
        y += dy
      }
    }
  }
  cracks.bake(
    work,
    work.own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })),
    'Stepped mortar cracks',
    true,
  )
  return true
}
