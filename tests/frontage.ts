import { Group } from 'three'
import { makeBlocks } from '../src/battle/scenery'
import { createFacadeDamage } from '../src/battle/facade-damage'
import { stairField } from '../src/battle/ironwork'
import { buildBuildings } from '../src/diorama/buildings.js'
import { createKit, batchMeshes } from '../src/diorama/construction.js'

// The production frontage at the moment the chase reaches the window.
export function frontage() {
  const blocks = makeBlocks()
  const block = new Group(),
    kit = createKit(block)
  kit.root.name = 'Spring St storefronts'
  // Only collect the vertices and materials. No drawing or WebGL.
  const unpainted = () => {
    const canvas = { width: 1, height: 1 }
    const bg = { addColorStop() {} }
    const ctx = new Proxy(
      {
        canvas,
        getImageData() {
          return { data: [] }
        },
        measureText() {
          return { width: 12 }
        },
        createLinearGradient() {
          return bg
        },
        createRadialGradient() {
          return bg
        },
      },
      { get: (o, k) => (k in o ? Reflect.get(o, k) : () => undefined) },
    )
    return Object.assign(canvas, { getContext: () => ctx })
  }
  const doc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: unpainted },
  })
  try {
    buildBuildings({ ...kit, onBuilding: blocks.split, images: {} })
    batchMeshes(block)
  } finally {
    if (doc) Object.defineProperty(globalThis, 'document', doc)
    else Reflect.deleteProperty(globalThis, 'document')
  }
  const facade = createFacadeDamage(block)
  facade.pose(0.4)
  const iron = stairField(block)
  return { iron, block, blocks, facade }
}
