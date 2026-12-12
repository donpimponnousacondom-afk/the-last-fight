import {
  FramebufferTexture,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  type WebGLRenderer,
} from 'three'
import { fps, length } from '../battle/story'
import { contactRange } from './review'
import type { RecordFrame } from './show'

export const exposureCount = 90
export const exposureWidth = 1920
const height = 1080
export const cacheMiB = Math.ceil((exposureCount * exposureWidth * height * 4) / 2 ** 20)

// Share the live contact handles. Shift the entire rehearsal at either end
// of the film so the loop never fills with copies of the last drawing.
export function rehearsalRange(centre: number) {
  const start = Math.min(contactRange(centre).start, length - exposureCount)
  return { start, end: start + exposureCount }
}
export function stepWithin(start: number, frame: number, by: number) {
  return start + ((((frame - start + by) % exposureCount) + exposureCount) % exposureCount)
}

// Ignore a stale rAF timestamp after the last GPU fence. Fractional time
// survives refresh-rate jitter. One interrupted callback must never jump
// over a drawing at 1× or below, even when the tab regains focus.
export class RehearsalClock {
  private last?: number
  private remainder = 0

  reset() {
    this.last = undefined
    this.remainder = 0
  }

  advance(now: number, speed: number) {
    const ticks = (Math.max(0, now - (this.last ?? now)) * fps) / 1000
    this.last = now
    const frames = this.remainder + Math.min(ticks, 1.5) * speed
    const step = Math.min(Math.ceil(speed), Math.floor(frames + 0.025))
    this.remainder = Math.min(0.999, frames - step)
    return step
  }
}

// Keep the final graded pixels in the renderer that drew them. No readback,
// video encoder, extra WebGL context, or asynchronous bitmap to outlive a cancel.
// Store pose data beside the image so inspector coordinates, grips, and links
// follow the displayed exposure even when it came from a different cast pool.
export class Rehearsal {
  readonly range: ReturnType<typeof rehearsalRange>
  readonly clock = new RehearsalClock()
  private frames: { image: FramebufferTexture; pose: RecordFrame }[] = []
  private screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
      uniforms: { picture: { value: null } },
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      // The source is already in display space. Copy single texels, without
      // filtering through a second grade, transfer curve, or alpha blend.
      fragmentShader: `
      uniform sampler2D picture;
      void main(){ gl_FragColor = texelFetch(picture,ivec2(gl_FragCoord.xy),0); }
    `,
    }),
  )
  private phase: 'preparing' | 'ready' | 'closed' = 'preparing'

  constructor(
    readonly origin: number,
    readonly centre = origin,
  ) {
    this.range = rehearsalRange(centre)
    this.quad.frustumCulled = false
  }

  get prepared() {
    return this.frames.length
  }
  get ready() {
    return this.phase === 'ready'
  }
  get next() {
    return this.range.start + this.prepared
  }
  state() {
    return {
      phase: this.phase,
      ...this.range,
      centre: this.centre,
      prepared: this.prepared,
      exposureCount,
      width: exposureWidth,
      height,
    }
  }

  capture(renderer: WebGLRenderer, frame: number, pose: RecordFrame) {
    const gl = renderer.getContext()
    if (
      this.phase !== 'preparing' ||
      frame !== this.next ||
      frame >= this.range.end ||
      gl.drawingBufferWidth !== exposureWidth ||
      gl.drawingBufferHeight !== height
    )
      throw Error('Invalid rehearsal exposure')
    const image = new FramebufferTexture(exposureWidth, height)
    try {
      renderer.copyFramebufferToTexture(image)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Could not retain full-resolution exposure')
      this.frames.push({ image, pose: structuredClone(pose) })
    } catch (error) {
      image.dispose()
      throw error
    }
  }

  // The host waits on the last copy's GPU fence before starting the clock.
  begin() {
    if (this.phase !== 'preparing' || this.prepared !== exposureCount)
      throw Error('Incomplete rehearsal')
    this.phase = 'ready'
  }

  show(renderer: WebGLRenderer, frame: number) {
    const shot = this.frames[frame - this.range.start]
    if (!this.ready || !shot) throw Error('Exposure outside rehearsal')
    this.quad.material.uniforms.picture.value = shot.image
    renderer.render(this.quad, this.screen)
    return shot.pose
  }

  dispose() {
    if (this.phase === 'closed') return
    this.phase = 'closed'
    this.quad.material.uniforms.picture.value = null
    for (const { image } of this.frames) image.dispose()
    this.frames.length = 0
    this.quad.material.dispose()
    this.quad.geometry.dispose()
  }
}
