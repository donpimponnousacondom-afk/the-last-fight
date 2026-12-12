// Fixed mouldings are combined by finish under each movable panel. A whole
// prop owns its buffers and paints, so a director can dispose of one take
// without invalidating the neighbours or detaching an external parent.
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const pi = Math.PI
export const clamp = (n: number) => Math.max(0, Math.min(n, 1))
export function ease(t: number, start = 0, end = 1) {
  const u = clamp((t - start) / (end - start))
  return u * u * (3 - 2 * u)
}
export type V3 = [number, number, number]
type Paint = number | [number, number]
export type Miniature = {
  body: Group
  pose: (seconds: number, amount?: number, accent?: number) => void
  dispose: () => void
}

export function group(parent: Group, name: string, x = 0, y = 0, z = 0) {
  const node = new Group()
  node.name = name
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

export class Part {
  private batches = new Map<Material, BufferGeometry[]>()
  constructor(
    readonly node: Group,
    private readonly enamel: Material,
  ) {}
  add(
    geometry: BufferGeometry,
    x: number,
    y: number,
    z: number,
    paint: Paint,
    material = this.enamel,
    angles?: V3,
  ) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry
    if (shape !== geometry) geometry.dispose()
    const positions = shape.getAttribute('position')
    // Gradient stops are sampled in the local, unrotated Y coordinate.
    const stops = typeof paint === 'number' ? [paint, paint] : paint
    const bottom = new Color(stops[0]),
      top = new Color(stops[1])
    const color = new Color(),
      rgb = new Float32Array(positions.count * 3)
    let min = 0,
      dy = 0
    if (stops[0] !== stops[1]) {
      shape.computeBoundingBox()
      min = shape.boundingBox!.min.y
      dy = 1 / Math.max(1e-5, shape.boundingBox!.max.y - min)
    }
    for (let i = 0; i < positions.count; i++) {
      color.lerpColors(bottom, top, (positions.getY(i) - min) * dy).toArray(rgb, 3 * i)
    }
    shape.setAttribute('color', new Float32BufferAttribute(rgb, 3))
    shape.deleteAttribute('uv')
    if (angles) shape.applyQuaternion(new Quaternion().setFromEuler(new Euler(...angles)))
    shape.translate(x, y, z)
    let batch = this.batches.get(material)
    if (!batch) this.batches.set(material, (batch = []))
    batch.push(shape)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: Paint,
    bevel = 0,
    material?: Material,
    angles?: V3,
  ) {
    this.add(
      bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new BoxGeometry(w, h, d),
      x,
      y,
      z,
      paint,
      material,
      angles,
    )
  }
  pane(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    paint: Paint,
    material?: Material,
    angles?: V3,
  ) {
    this.add(new PlaneGeometry(w, h), x, y, z, paint, material, angles)
  }
  disk(
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
    paint: Paint,
    material?: Material,
    axis: 'x' | 'y' | 'z' = 'z',
    segments = 20,
  ) {
    const geom = new CylinderGeometry(r, r, d, segments)
    if (axis === 'z') geom.rotateX(pi / 2)
    if (axis === 'x') geom.rotateZ(-pi / 2)
    this.add(geom, x, y, z, paint, material)
  }
  hoop(
    x: number,
    y: number,
    z: number,
    r: number,
    thickness: number,
    paint: Paint,
    material?: Material,
    angles?: V3,
    arc = 2 * pi,
  ) {
    this.add(new TorusGeometry(r, thickness, 6, 36, arc), x, y, z, paint, material, angles)
  }
  ball(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    paint: Paint,
    material?: Material,
  ) {
    this.add(new SphereGeometry(1, 18, 12).scale(rx, ry, rz), x, y, z, paint, material)
  }
  stroke(coords: V3[], radius: number, paint: Paint, material?: Material) {
    const path = new CatmullRomCurve3(coords.map((p) => new Vector3(...p)))
    this.add(
      new TubeGeometry(path, coords.length === 2 ? 1 : coords.length * 4, radius, 6),
      0,
      0,
      0,
      paint,
      material,
    )
  }
  shape(path: Shape, x: number, y: number, z: number, paint: Paint, material?: Material, angles?: V3) {
    this.add(new ShapeGeometry(path, 18), x, y, z, paint, material, angles)
  }
  bake() {
    for (const [material, batch] of this.batches) {
      const geometry = mergeGeometries(batch)
      for (const g of batch) g.dispose()
      geometry.computeBoundingBox()
      const mesh = new Mesh(geometry, material)
      mesh.name = this.node.name + ' · ' + material.name
      mesh.castShadow = mesh.receiveShadow =
        material instanceof MeshStandardMaterial && !material.transparent
      this.node.add(mesh)
    }
    this.batches.clear()
  }
}

export class Workshop {
  readonly body = new Group()
  private parts: Part[] = []
  private paints = new Set<Material>()
  readonly enamel = this.keep(
    'enamel',
    new MeshStandardMaterial({ vertexColors: true, metalness: 0.12, roughness: 0.55 }),
  )
  readonly lit = this.keep('light', new MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  constructor(name: string) {
    this.body.name = name
    this.body.userData.dynamic = true
  }
  keep<T extends Material>(name: string, mat: T): T {
    mat.name = name
    this.paints.add(mat)
    return mat
  }
  part(name: string, parent = this.body, x = 0, y = 0, z = 0) {
    const part = new Part(group(parent, name, x, y, z), this.enamel)
    this.parts.push(part)
    return part
  }
  finish(sample: (seconds: number, t: number, accent?: number) => void): Miniature {
    for (const part of this.parts) part.bake()
    const { body } = this
    const owned: BufferGeometry[] = []
    body.traverse((child) => {
      if (child instanceof Mesh) owned.push(child.geometry)
    })
    this.parts = []
    const pose = (seconds: number, amount = 0, accent?: number) =>
      sample(seconds, clamp(amount), accent === undefined ? undefined : clamp(accent))
    pose(0)
    return {
      body,
      pose,
      dispose: () => {
        for (const g of owned) g.dispose()
        owned.length = 0
        for (const m of this.paints) m.dispose()
        this.paints.clear()
      },
    }
  }
}
