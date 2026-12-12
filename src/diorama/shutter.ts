import {FramebufferTexture,Mesh,OrthographicCamera,PlaneGeometry,ShaderMaterial,type WebGLRenderer} from 'three'
import { actorPose,byId,focalPoint } from '../studio/cast'
import type { Project } from '../studio/project'
import {add,cameraAt,clamp} from '../studio/tracks'

// Sample the same tracks as Studio at a fractional frame without changing the
// integer playhead, undo history, autosave state or authored pose log.
export function atSubframe(p:Project,offset:number):Project{
  const frame=clamp(p.frame+offset,0,p.length-1)
  let camera=p.camera
  if(p.follow){
    const subject=byId.get(p.subject)!
    const focus=focalPoint(subject,actorPose(subject,frame,p.fps,p.edits))
    camera={...camera,position:add(focus,p.follow.eye),target:add(focus,p.follow.aim)}
  }else if(p.path)camera=cameraAt(p.keys,frame)??camera
  return {...p,camera,frame}
}

// Three equally spaced time samples averaged in linear light. Copy on the GPU
// and read back only the finished frame. Sampling the centre last restores the
// live 3D geometry to the exact authored pose before handing it to the caller.
export class Shutter{
  private screen=new OrthographicCamera(-1,1,1,-1,0,1)
  private buffers:FramebufferTexture[]=[]
  private quad=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{images:{value:this.buffers}},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D images[3];
      vec3 linear(vec3 v){
        return mix(v/12.92,pow((v+.055)/1.055,vec3(2.4)),step(vec3(.04045),v));
      }
      void main(){
        vec3 a=linear(texture2D(images[0],coord).rgb);
        vec3 b=linear(texture2D(images[1],coord).rgb);
        vec3 c=linear(texture2D(images[2],coord).rgb);
        gl_FragColor=vec4((a+b+c)/3.,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  constructor(){this.quad.frustumCulled=false}
  render(renderer:WebGLRenderer,width:number,height:number,angle:number,draw:(offset:number)=>void){
    if(this.buffers[0]?.image.width!==width||this.buffers[0]?.image.height!==height){
      for(const tex of this.buffers)tex.dispose()
      this.buffers.length=0
      for(let i=0;i<3;i++)this.buffers.push(new FramebufferTexture(width,height))
    }
    const delta=angle/1080
    for(const [index,sample] of [-delta,delta,0].entries()){
      draw(sample)
      renderer.copyFramebufferToTexture(this.buffers[index])
    }
    renderer.render(this.quad,this.screen)
  }
}
