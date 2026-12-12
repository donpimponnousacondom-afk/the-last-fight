import {
  CanvasTexture,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  type WebGLRenderer,
} from 'three'
import { atFrame, cues, fps, titleStart } from '../battle/story'
import { events } from './aftershock'
import { smooth } from './stage'
import { drawWordmark } from './wordmark'

// The requested shutter is the travel angle. Print the first held drawing
// of a hit once, then open the shutter with the release. A sample from
// just before a flash would double the outline and leak the previous pose.
// The editorial cut to the wordmark is frame-exact, even at 360 degrees.
export function exposureAngle(frame: number, requested: number, matte = true) {
  if (!requested || (matte && frame === titleStart)) return 0
  let angle = requested
  for (const { time } of events) {
    const at = time * fps
    const age = frame - Math.ceil(at - 1e-7)
    if (age === 0) return 0
    if (age === -1) angle = Math.min(angle, Math.max(0, at - frame) * 0.99 * 720)
    if (age > 0 && age < 11) angle = Math.min(angle, requested * (0.134 + 0.866 * smooth(age, 3, 11)))
  }
  return angle
}

// Physical bars disappear in chunks on the burst. The gaps start at the
// centre and run to each edge. Every sliver has a unique delayed fall.
export function apertureAt(frame: number) {
  const cue = atFrame(frame)
  const ratio = cue.ratio
  const previous = cues[Math.max(0, cue.index - 1)].ratio
  const begin = cue.start
  const x = smooth(frame, begin, Math.min(cue.end - 1, begin + 42))
  const aperture = previous + (ratio - previous) * x
  return Math.max(0, 0.5 - 8 / (9 * aperture))
}
export function breakAge(frame: number) {
  return frame / 60 - 92.815
}
function titleTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 2304
  const c = canvas.getContext('2d')!
  c.scale(2, 2)
  c.fillStyle = '#07070a'
  c.fillRect(0, 0, 2048, 1152)
  drawWordmark(c)
  return new CanvasTexture(canvas)
}
export function makeMatte() {
  const title = titleTexture()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      height: { value: 0 },
      backdrop: { value: false },
      elapsed: { value: 0 },
      card: { value: title },
      logo: { value: 0 },
    },
    vertexShader: `
    varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
   `,
    fragmentShader: `
    uniform sampler2D card;
    uniform float height,elapsed,logo;
    uniform bool backdrop;
    varying vec2 v;
    float hash(float x){return fract(sin(x*71.8+1.23)*1637.28);}
    void main(){
      if(logo>0.){
        float age=max(0.,logo-1./60.);
        float r=1.-.043*(1.-smoothstep(.0,.158,age))-.011*smoothstep(.15,1.2,age);
        vec2 st=(v-.5)*r+.5;
        vec3 col=texture2D(card,st).rgb;
        // The title hits on the downbeat. Carry the red stroke through
        // eight frames, then leave the lettering and black field alone.
        float y=(1.-st.y)*1152.;
        if(y>630. && y<712.){
          float nib=.124+.774*(1.-pow(max(0.,1.-age*7.5),2.));
          float mask=1.-smoothstep(nib-.014,nib+.007,st.x);
          float glint=smoothstep(.1,.8,col.r)*smoothstep(nib-.071,nib,st.x);
          col=mix(vec3(7.,7.,10.)/255.,col+vec3(.18,.37,.31)*glint,mask);
        }
        gl_FragColor=vec4(col,1.);return;
      }
      vec2 p=v-.5;
      float y=.5-abs(p.y);
      if(elapsed<0.){
        if(y>height)discard;
        gl_FragColor=vec4(.008,.009,.014,1.);
        return;
      }
      float dist=length(p*vec2(1.7778,1.));
      float a=atan(p.y,p.x);
      float col=floor(52.*(v.x+.007*sin(v.y*77.)+.026*v.y));
      float seed=hash(col+step(p.y,0.)*94.);
      float offset=elapsed-.37*abs(p.x)-seed*.134;
      float delay=max(.0,offset);
      float gap=height-delay*(.372+1.751*seed)-delay*delay*.441;
      float stroke=1.-smoothstep(.0,.006,abs(y-gap));
      float ring=1.-smoothstep(.0,.016+elapsed*.019,abs(dist-.084-elapsed*1.54));
      float body=exp(-19.*elapsed)*.32;
      float spark=pow(max(.0,cos(a*49.+sin(a*25.)+elapsed*.48)),18.);
      float edge=(1.-smoothstep(.1,.83,elapsed))*smoothstep(.14,.714,dist);
      float opacity=.77*ring+.461*edge*spark+body;
      if(backdrop){
        gl_FragColor=vec4(1.,.852,.566,min(opacity,.91));
      }else if(y<gap&&elapsed<.62){
        gl_FragColor=vec4(vec3(.009)+vec3(1.,.616,.163)*stroke,1.);
      }else discard;
    }`,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  return function matte(renderer: WebGLRenderer, frame: number, backdrop = false) {
    const h = apertureAt(frame),
      age = breakAge(frame)
    if (backdrop && (age < 0 || age > 1.003)) return
    if (frame < titleStart && (age > 1.003 || (!h && age < 0))) return
    material.uniforms.backdrop.value = backdrop
    material.uniforms.height.value = h
    material.uniforms.elapsed.value = age
    material.uniforms.logo.value = frame >= titleStart ? (frame - titleStart + 1) / fps : 0
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.render(quad, camera)
    renderer.autoClear = auto
  }
}
