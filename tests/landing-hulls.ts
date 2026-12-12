import { Box3, Matrix4, Vector3, type InstancedMesh } from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import { makeLandings } from '../src/battle/landings'

// Each instanced beam has its own pitch, roll, length and cross-section.
// Compose both transforms *before* extracting rotated axes and half sizes.
export function landingHulls() {
  const set = makeLandings()
  const unit = new OBB(new Vector3(), new Vector3(0.5, 0.5, 0.5))
  const matrix = new Matrix4()
  const leaves = (set.root.children as InstancedMesh[]).map((mesh) => {
    mesh.computeBoundingBox()
    const beams = Array.from({ length: mesh.count }, (_, i) => {
      const local = new Matrix4()
      mesh.getMatrixAt(i, local)
      return { local, world: new OBB() }
    })
    return { mesh, beams, bounds: new Box3() }
  })
  function pose(t: number) {
    set.pose(t)
    set.root.updateMatrixWorld(true)
    for (const { mesh, beams, bounds } of leaves) {
      bounds.copy(mesh.boundingBox!).applyMatrix4(mesh.matrixWorld).expandByScalar(0.02)
      for (const { local, world } of beams) {
        world.copy(unit).applyMatrix4(matrix.multiplyMatrices(mesh.matrixWorld, local))
        world.halfSize.addScalar(0.01)
      }
    }
    return leaves
  }
  return { pose, dispose: set.dispose }
}
