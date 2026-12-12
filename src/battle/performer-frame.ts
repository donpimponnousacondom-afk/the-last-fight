import { Vector3, type Object3D } from 'three'
import type { Performer, RelicId } from './company'

// Read what is attached to each socket at the exposure. Some moving
// props are stage-owned during a relay and never enter the wardrobe map.
type Landmarks = Pick<Performer['sockets'], 'left' | 'right' | 'head'>
type Figure = {
  role: Performer['role']
  body: Object3D
  sockets: Landmarks & ({ core: Object3D } | { hip: Object3D; shoulder: Object3D })
}
const world = (node: Object3D) => node.getWorldPosition(new Vector3())
export function performerFrame({ role, body, sockets }: Figure, index = 0) {
  const equipment: Partial<Record<keyof Landmarks, RelicId>> = {}
  if (body.visible)
    for (const slot of ['left', 'right', 'head'] as const) {
      const mount = sockets[slot]
      const item = mount.children.find((c) => c.visible && c.scale.y > 0.001 && c.userData.relic)
      if (item) equipment[slot] = item.userData.relic
    }
  const core =
    'core' in sockets ? world(sockets.core) : world(sockets.hip).lerp(world(sockets.shoulder), 0.5)
  return {
    index,
    role,
    visible: body.visible,
    position: body.position.toArray(),
    scale: body.scale.toArray(),
    rotation: body.rotation.toArray(),
    powers: Object.values(equipment),
    equipment,
    joints: {
      left: world(sockets.left).toArray(),
      right: world(sockets.right).toArray(),
      head: world(sockets.head).toArray(),
      core: core.toArray(),
    },
  }
}
