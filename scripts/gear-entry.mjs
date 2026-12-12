import { Box3, OrthographicCamera, Vector3, WebGLRenderer } from 'three'
import { Contour } from '../src/arrival/contour'
import { makeArcade } from '../src/battle/arcade-gear'
import { relics } from '../src/battle/relics'

// Choose a readable frame in each loop. Seconds would change the pose
// when a director retimes a whole wave, so store a fraction of a turn.
const poses = {
  'double-take': 0.25,
  'third-rail': 0.535,
  transfer: 0.21,
  daybreak: 0.125,
  express: 0.174,
  'rush-hour': 0.074,
  'blue-hour': 0.465,
  afterimage: 0.207,
  stillwater: 0.136,
  eclipse: 0.077,
  redline: 0.025,
  'black-crown': 0.21,
}

const edge = 640
const renderer = new WebGLRenderer({ alpha: true, preserveDrawingBuffer: true })
renderer.setClearColor(0, 0)
renderer.setSize(2 * edge, 2 * edge, false)
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
camera.position.z = 8
camera.updateMatrixWorld()
const contour = new Contour()
const plate = document.createElement('canvas')
plate.width = plate.height = edge
const ctx = plate.getContext('2d', { willReadFrequently: true })
ctx.imageSmoothingQuality = 'high'

function capture({ id, period }) {
  const prop = makeArcade(id)
  try {
    if (id !== 'black-crown') {
      if (id === 'double-take') prop.setMotion(-0.82, -0.992)
      else if (id === 'third-rail') prop.setMotion(-0.91, 0.73)
      else prop.setMotion(-0.62, 0.31)
      prop.body.rotation.z = id === 'double-take' ? 1.091 : id === 'third-rail' ? 0.86 : 0.715
    }
    prop.animate(period * poses[id], 0.86)
    const box = new Box3().setFromObject(prop.body, true)
    const { x, y } = box.getSize(new Vector3())
    const factor = 1.74 / Math.max(x, y)
    prop.body.scale.setScalar(factor)
    prop.body.position.copy(box.getCenter(new Vector3())).multiplyScalar(-factor)
    prop.body.updateMatrixWorld(true)
    renderer.clear()
    // Orthographic framing gives every sticker the same physical edge
    // width, even for the orbiting elements closer to the camera.
    contour.render(renderer, camera, prop.body, null, edge * 2, edge * 2, 1, 1)
    if (renderer.getContext().getError()) throw Error('WebGL failed while rendering ' + id)
    ctx.clearRect(0, 0, edge, edge)
    ctx.drawImage(renderer.domElement, 0, 0, edge, edge)
    const pixels = ctx.getImageData(0, 0, edge, edge).data
    let x0 = edge,
      y0 = edge,
      x1 = 0,
      y1 = 0,
      soft = 0,
      opaque = 0
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 0) continue
      const x = (i >> 2) % edge,
        y = Math.floor((i >> 2) / edge)
      x0 = Math.min(x, x0)
      x1 = Math.max(x, x1)
      y0 = Math.min(y, y0)
      y1 = Math.max(y, y1)
      if (pixels[i] === 255) opaque++
      else soft++
    }
    if (
      Math.min(x0, y0, edge - 1 - x1, edge - 1 - y1) < 24 ||
      Math.max(x1 - x0, y1 - y0) < 550 ||
      soft < 300 ||
      opaque < 4000
    )
      throw Error('Unexpected sticker coverage for ' + id)
    return {
      id,
      png: plate.toDataURL('image/png').split(',')[1],
      width: x1 - x0 + 1,
      height: y1 - y0 + 1,
    }
  } finally {
    prop.dispose()
  }
}
window.gear = () => {
  try {
    return relics.map(capture)
  } finally {
    contour.dispose()
    renderer.dispose()
  }
}
