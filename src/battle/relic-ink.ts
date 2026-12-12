import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three'

export const TAU = 2 * Math.PI
export const { sin, cos, PI } = Math
export const coal = 0x10101b
export const paper = 0xfffcf0
export const ice = 0xe7fbff

export type Point = [x: number, y: number, z: number]
export type Mark = [...Point, radius: number, color: number]
export type Stroke = (u: number) => Mark
export type Illustration = (pen: Ink, angle: number, power: number) => void

export function tint(a: number, b: number, f: number) {
  const t = Math.max(0, Math.min(1, f))
  const mix = (x: number, y: number) => Math.round(x + (y - x) * t)
  return (
    (mix(a >> 16, b >> 16) << 16) | (mix((a >> 8) & 255, (b >> 8) & 255) << 8) | mix(a & 255, b & 255)
  )
}

// One indexed draw per instance. The first pass establishes topology and sizes
// the two streams. Seeking to any time rewrites them in place. Flipping the
// parent to face left keeps the signed depth of all foreground loops intact.
export class Ink {
  private xy = new Float32Array(0)
  private rgb = new Uint8Array(0)
  private indices: number[] | undefined = []
  private layers: number[] = []
  private count = 0
  private geometry = new BufferGeometry()
  readonly mesh = new Mesh(
    this.geometry,
    new ShaderMaterial({
      side: DoubleSide,
      vertexColors: true,
      toneMapped: false,
      // These are display colors like the arrival character. The contour
      // composites them in a separate mask after lighting the miniature.
      uniforms: { worn: { value: 0 }, band: { value: 0 } },
      vertexShader: `
        attribute vec2 printLayer;
        uniform float worn,band;
        varying vec3 pigment;
        void main(){
          pigment=color;
          vec3 point = position;
          #ifdef FOREHEAD
             if(worn>.5){
               // Draw the band in the very same projected plane as the
               // die-cut head. Use the local up-vector to carry every lean.
               // Only depth moves towards the lens, so the jewel and gold
               // edge always print in front, even after a camera reversal.
               vec3 pivot=modelViewMatrix[3].xyz;
               vec3 axis=modelViewMatrix[1].xyz;
               float scale=length(axis);
               vec2 top=axis.xy*(-pivot.z)+axis.z*pivot.xy;
               top=length(top)<.00001?vec2(0.,1.):normalize(top);
               vec2 across=vec2(top.y,-top.x);
               vec2 shift=(position.x-.073)*across+(position.y-band+.155)*top;
               vec4 q=projectionMatrix*vec4(pivot+vec3(shift*scale,0.),1.);
               vec4 depth=projectionMatrix*vec4(pivot+vec3(0.,0.,(.248+position.z+.169)*scale),1.);
               q.z=depth.z*q.w/depth.w;
               gl_Position=q;
               return;
             }
          #endif
          // Reverse the thin paint layers without moving the orbit in 3D.
          vec3 eye = projectionMatrix[2].w<0. ? normalize(-modelViewMatrix[3].xyz) : vec3(0.,0.,1.);
          float side = dot(normalize(normalMatrix[2]),eye);
          point.z -= 2.*printLayer.x*smoothstep(-.16,.16,-side);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        }
      `,
      fragmentShader: `
      varying vec3 pigment;
      void main(){gl_FragColor=vec4(pigment,1.);}
    `,
    }),
  )

  constructor(private draw: Illustration) {
    draw(this, 0, 0)
    this.xy = new Float32Array(this.count * 3)
    this.rgb = new Uint8Array(this.xy.length)
    this.geometry.setAttribute('position', new BufferAttribute(this.xy, 3).setUsage(DynamicDrawUsage))
    this.geometry.setAttribute(
      'color',
      new BufferAttribute(this.rgb, 3, true).setUsage(DynamicDrawUsage),
    )
    this.geometry.setAttribute('printLayer', new BufferAttribute(new Float32Array(this.layers), 2))
    this.layers = []
    this.geometry.setIndex(this.indices!)
    this.indices = undefined
    this.geometry.boundingSphere = new Sphere(new Vector3(), 2.1)
  }

  update(angle: number, power: number) {
    this.count = 0
    this.draw(this, angle, power)
    if (this.count * 3 !== this.xy.length) throw Error('Relic topology changed during animation.')
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.color.needsUpdate = true
    this.geometry.boundingBox = null
  }

  dispose() {
    this.geometry.dispose()
    this.mesh.material.dispose()
  }

  private paint(vertices: number, dz: number) {
    if (this.indices) for (let i = 0; i < vertices; i++) this.layers.push(dz, 0)
  }

  private vertex(x: number, y: number, z: number, color: number) {
    const i = 3 * this.count++
    if (this.indices) return
    this.xy[i] = x
    this.xy[i + 1] = y
    this.xy[i + 2] = z
    this.rgb[i] = color >> 16
    this.rgb[i + 1] = color >> 8
    this.rgb[i + 2] = color
  }

  triangle(a: Point, b: Point, c: Point, ink: number, mid = ink, tip = ink, dz = 0) {
    this.paint(3, dz)
    const i = this.count
    this.vertex(a[0], a[1], a[2] + dz, ink)
    this.vertex(b[0], b[1], b[2] + dz, mid)
    this.vertex(c[0], c[1], c[2] + dz, tip)
    this.indices?.push(i, i + 1, i + 2)
  }

  quad(a: Point, b: Point, c: Point, d: Point, ink: number, end = ink, dz = 0) {
    this.paint(4, dz)
    const i = this.count
    this.vertex(a[0], a[1], a[2] + dz, ink)
    this.vertex(b[0], b[1], b[2] + dz, ink)
    this.vertex(c[0], c[1], c[2] + dz, end)
    this.vertex(d[0], d[1], d[2] + dz, end)
    this.indices?.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  // A variable-width brush. The path can cross itself in depth, so there is
  // no sorting step when a comet or folded ribbon comes out from behind.
  private strip(steps: number, dz: number) {
    if (this.indices) {
      for (let j = 0; j < steps; j++) {
        const i = this.count + 2 * j
        this.indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
      }
      this.paint(2 * (steps + 1), dz)
      this.count += 2 * (steps + 1)
      return true
    }
    return false
  }

  stroke(steps: number, path: Stroke, size = 1, dz = 0, override?: number) {
    if (this.strip(steps, dz)) return
    let here = path(0),
      last = here
    for (let i = 0; i <= steps; i++) {
      const next = i === steps ? here : path((i + 1) / steps)
      const x = here[0],
        y = here[1],
        z = here[2],
        r = here[3],
        ink = here[4]
      const dx = next[0] - last[0],
        dy = next[1] - last[1]
      const k = (r * size) / Math.max(1e-8, Math.sqrt(dx * dx + dy * dy))
      this.vertex(x - dy * k, y + dx * k, z + dz, override ?? ink)
      this.vertex(x + dy * k, y - dx * k, z + dz, override ?? ink)
      last = here
      here = next
    }
  }

  disc(x: number, y: number, z: number, r: number, ink: number, ry = r, sides = 32, dz = 0) {
    this.paint(sides + 1, dz)
    z += dz
    const base = this.count
    this.vertex(x, y, z, ink)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU
      this.vertex(x + r * cos(a), y + ry * sin(a), z, ink)
      this.indices?.push(base, base + i + 1, base + ((i + 1) % sides) + 1)
    }
  }

  arc(
    x: number,
    y: number,
    z: number,
    r: number,
    w: number,
    from: number,
    to: number,
    ink: number,
    n = 32,
    dz = 0,
  ) {
    // Exact radial joins close full circles without a slit at the seam.
    if (this.strip(n, dz)) return
    z += dz
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n
      const dx = cos(a),
        dy = sin(a)
      this.vertex(x + dx * (r - w), y + dy * (r - w), z, ink)
      this.vertex(x + dx * (r + w), y + dy * (r + w), z, ink)
    }
  }

  spark(x: number, y: number, z: number, r: number, ink: number, angle = 0, dz = 0) {
    this.paint(9, dz)
    z += dz
    const base = this.count
    this.vertex(x, y, z, ink)
    for (let i = 0; i < 8; i++) {
      const a = angle + i * PI * 0.25
      const d = r * (i % 2 ? 0.24 : i % 4 ? 0.98 : 0.72)
      this.vertex(x + d * cos(a), y + d * sin(a), z, ink)
      this.indices?.push(base, base + i + 1, base + ((i + 1) % 8) + 1)
    }
  }
}
