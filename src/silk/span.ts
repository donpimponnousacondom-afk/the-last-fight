import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3 } from 'three'
import { clamp } from '../battle/cast-motion'
import type { Performer } from '../battle/company'
import { clothPatterns } from './patterns'
import { dye } from './dye'

const rows = 126,
  cols = 12
// A second end can attach to a moving piece of the model. Release a sine
// impulse from the neck and let tension travel down to the distant pin.
export function tether(f: Performer, span: number, frame: 'profile' | 'chord' = 'profile') {
  const geometry = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(3 * (rows + 1) * (cols + 1)), 3).setUsage(
    DynamicDrawUsage,
  )
  const uv = new BufferAttribute(new Float32Array(2 * (rows + 1) * (cols + 1)), 2)
  const indices: number[] = []
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const k = i * (cols + 1) + j,
        next = k + cols + 1
      uv.setXY(k, i / rows, j / cols)
      if (i < rows && j < cols) indices.push(k, next, k + 1, next, next + 1, k + 1)
    }
  geometry.setIndex(indices)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('uv', uv)
  const material = dye(clothPatterns[f.role][0])
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  const path = Array.from({ length: rows + 1 }, () => new Vector3())
  const start = new Vector3(),
    end = new Vector3(),
    guide = new Vector3(),
    axis = new Vector3(0, 0, 1)
  const tangent = new Vector3(),
    lateral = new Vector3(),
    normal = new Vector3(),
    q = new Vector3()
  function pose(
    seconds: number,
    target: Vector3,
    sag: number,
    wave: number,
    progress: number,
    height = 0,
  ) {
    const amount = clamp(progress)
    mesh.visible = amount > 0.001
    if (!mesh.visible) return
    f.body.updateWorldMatrix(true, false)
    start.copy(f.anchors.knot).applyMatrix4(f.body.matrixWorld)
    end.lerpVectors(start, target, amount)
    guide.subVectors(end, start)
    // A pin crossing directly behind the knot has no horizontal tangent
    // in profile. Carry the cross-section with its horizontal bearing.
    if (frame === 'chord') {
      axis.set(-guide.z, 0, guide.x)
      if (axis.lengthSq() < 1e-16) axis.set(0, 0, 1)
      else axis.normalize()
    }
    const flip = f.role === 'hero' ? 1 : -1
    for (let i = 0; i <= rows; i++) {
      const u = i / rows,
        s = Math.sin(u * Math.PI)
      const p = path[i].lerpVectors(start, end, u)
      const age = seconds - u * 0.66
      const twist = 7.389 * u - 4.77 * seconds + 0.768 * flip
      p.y += amount * s * (sag + wave * (Math.sin(twist) + 0.163 * Math.sin(2.446 * twist)))
      p.y += height * 4 * amount * u * (1 - u) * u
      p.z +=
        wave * amount * s * (0.592 * Math.sin(5.842 * age + 0.7 * flip) + 0.234 * Math.cos(8.771 * age))
    }
    for (let i = 0; i <= rows; i++) {
      const u = i / rows
      tangent.subVectors(path[Math.min(rows, i + 1)], path[Math.max(0, i - 1)]).normalize()
      lateral
        .crossVectors(axis, tangent)
        .normalize()
        .applyAxisAngle(tangent, 0.42 * Math.sin(u * 11.52 - seconds * 3.59) + 0.14 * flip)
      normal.crossVectors(lateral, tangent).normalize()
      for (let j = 0; j <= cols; j++) {
        const v = j / cols
        const width = span * (0.57 + 0.49 * Math.sin(u * Math.PI) ** 0.37) * (0.348 + 0.652 * amount)
        q.copy(path[i])
          .addScaledVector(lateral, width * (v - 0.5))
          .addScaledVector(normal, width * 0.108 * Math.sin(9 * v + 7 * u - 2.95 * seconds))
        positions.setXYZ(i * (cols + 1) + j, q.x, q.y, q.z)
      }
    }
    positions.needsUpdate = true
    geometry.computeVertexNormals()
  }
  function dispose() {
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
  }
  return { mesh, pose, dispose }
}
