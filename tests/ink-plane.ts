import {
  Color,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Mesh,
  type PerspectiveCamera,
  type Object3D,
} from 'three'
import type { RigPose } from '../src/battle/cast-motion'

// The ink shader projects local XY and adds depth only after projection.
// Check the linked tips as well as the root, in that same pigment plane.
export function ink(prop: Object3D, points: Vector3[] = []) {
  const mesh = prop.children[0] as Mesh
  mesh.updateWorldMatrix(true, false)
  const p = mesh.geometry.attributes.position
  points.length = p.count
  for (let j = 0; j < p.count; j++)
    (points[j] ??= new Vector3()).fromBufferAttribute(p, j).setZ(0).applyMatrix4(mesh.matrixWorld)
  return points
}

// An unobstructed pair of vertices can still draw a line through a face.
// Scan the actual projected triangle edges, including any bent sections.
export function clearance(mesh: Mesh, points: Vector3[], centre: Vector3) {
  const index = mesh.geometry.index!.array
  let nearest = Infinity
  for (let j = 0; j < index.length; j++) {
    const a = points[index[j]],
      b = points[index[j % 3 === 2 ? j - 2 : j + 1]]
    const x = a.x - centre.x,
      y = a.y - centre.y,
      dx = b.x - a.x,
      dy = b.y - a.y
    const u = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)))
    nearest = Math.min(nearest, (x + u * dx) ** 2 + (y + u * dy) ** 2)
  }
  return Math.sqrt(nearest)
}

const pixels = new Vector3(960, 540, 0)

// The shape is already projected. Sample both shins, both thighs and the
// soles in the same picture. A vertex-only test misses the middle of a bar.
export function legGap(
  mesh: Mesh,
  xy: Vector3[],
  pose: RigPose,
  body: Object3D,
  lens: PerspectiveCamera,
) {
  let nearest = Infinity
  const p = new Vector3()
  const focal = 540 * lens.projectionMatrix.elements[5]
  for (const leg of pose.legs) {
    for (const [a, b] of [
      [leg.socket, leg.knee],
      [leg.knee, leg.ankle],
      [leg.ankle, leg.toe],
    ]) {
      for (let j = 0; j <= 6; j++) {
        p.lerpVectors(a, b, j / 6)
          .applyMatrix4(body.matrixWorld)
          .applyMatrix4(lens.matrixWorldInverse)
        const r = (0.078 * focal) / -p.z
        p.applyMatrix4(lens.projectionMatrix).multiply(pixels)
        nearest = Math.min(nearest, clearance(mesh, xy, p) - r)
      }
    }
  }
  return nearest
}

// A socket alone does not prove a visible connection. Recover the actual
// radius at each end of the instanced strokes, including the shader's
// taper, and find the one ending at the wrist in world coordinates.
export function wristInk(body: Object3D, wrist: Vector3) {
  const mesh = body.getObjectByName('Limbs')
  if (!(mesh instanceof InstancedMesh)) throw new Error('Missing stroke mesh')
  mesh.updateWorldMatrix(true, false)
  const m = new Matrix4(),
    color = new Color(),
    point = new Vector3()
  let radius = 0
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    m.premultiply(mesh.matrixWorld)
    if (point.set(0, 0.5, 0).applyMatrix4(m).distanceToSquared(wrist) > 1e-10) continue
    mesh.getColorAt(i, color)
    radius = Math.max(radius, point.setFromMatrixColumn(m, 0).length() * color.b)
  }
  return radius
}
