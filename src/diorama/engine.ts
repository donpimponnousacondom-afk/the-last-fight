import {
  Raycaster, Scene, Vector2, WebGLRenderer, type PerspectiveCamera,
  type Mesh, type DirectionalLight,
} from 'three'
import { atSubframe,Shutter } from './shutter'
import { cameraTransform } from '../studio/rig'
import { createGrade } from './grade.js'
import { loadArt, lightScene } from './environment'
import { buildStage, type Stage } from './stage'
import { ease } from '../arrival/performance'
import { Contour } from '../arrival/contour'
import { Exposures } from '../studio/exposures'
import type { Project } from '../studio/project'
import type { Vec3 } from '../studio/tracks'

export type Quality='auto'|'cinema'|'balanced'|'draft'
type Level=Exclude<Quality,'auto'>
export type Pick = {point:Vec3; id?:string}

export class Engine {
  readonly scene=new Scene()
  readonly renderer:WebGLRenderer
  readonly gl:WebGL2RenderingContext
  readonly software:boolean
  readonly stage:Stage
  private grade:ReturnType<typeof createGrade>
  private moon:DirectionalLight
  private exposures:Exposures
  private contour=new Contour()
  private shutter=new Shutter()
  private width=0
  private height=0
  private level?:Level
  private fence:WebGLSync|null=null
  private pickRay=new Raycaster()
  private posedFrame=-1
  private lastEdit=-1
  quality:Quality='auto'
  frames=0

  static async create(canvas:HTMLCanvasElement,onProgress:(value:number)=>void){
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance',stencil:false})
    if(!context)throw new Error('WebGL 2 unavailable')
    const art=await loadArt(p=>onProgress(.15+.65*p))
    return new Engine(canvas,context,art)
  }
  private constructor(canvas:HTMLCanvasElement,gl:WebGL2RenderingContext,art:Awaited<ReturnType<typeof loadArt>>) {
    this.gl=gl
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const device=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):''
    this.software=/swiftshader|llvmpipe|software rasterizer/i.test(device)
    this.renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
    this.renderer.setClearColor(0,0)
    this.renderer.localClippingEnabled=true
    this.grade=createGrade(this.renderer)
    this.moon=lightScene(this.renderer,this.scene,art)
    this.stage=buildStage(art.images)
    this.exposures=new Exposures(this.stage)
    this.scene.add(this.stage.block)
  }
  private configure(w:number,h:number,level:Level){
    if(w===this.width&&h===this.height&&level===this.level)return
    this.level=level
    this.width=w
    this.height=h
    const fine=level==='cinema'
    const shadows=fine?(innerWidth<740?1536:3072):level==='balanced'?1536:768
    if(this.moon.shadow.mapSize.x!==shadows){
      this.moon.shadow.mapSize.set(shadows,shadows)
      this.moon.shadow.map?.dispose()
      this.moon.shadow.map=null
      this.moon.shadow.needsUpdate=true
    }
    const reflection=this.stage.road.getRenderTarget()
    reflection.setSize(fine?1100:550,fine?760:380)
    this.renderer.setSize(w,h,false)
    this.grade.size(fine)
  }
  // Do not queue stale frames on a busy GPU. The next accepted draw always
  // evaluates the current playhead directly, even if a scrub skipped 500 frames.
  available(){
    if(!this.fence)return true
    if(this.gl.clientWaitSync(this.fence,0,0)===this.gl.TIMEOUT_EXPIRED)return false
    this.gl.deleteSync(this.fence)
    this.fence=null
    return true
  }
  private apply(p:Project,revision:number) {
    if(this.posedFrame===p.frame&&revision===this.lastEdit)return
    this.exposures.update(p)
    this.stage.tick(p.frame,p.fps,p.edits)
    this.posedFrame=p.frame
    this.lastEdit=revision
  }
  private render(camera:PerspectiveCamera,p:Project,revision:number,traces=p.trace.on,plate=false){
    this.apply(p,revision)
    this.stage.reverseAngle(p.edits['hero-01']?ease(-.4,-2.14,camera.position.y)*ease(18.9,14.4,camera.position.z):0)
    this.stage.reflect(this.level==='draft'?-1:camera.position.y)
    const focus=Math.hypot(...p.camera.target.map((v,i)=>v-p.camera.position[i]))
    this.grade.render(this.scene,camera,plate,focus,p.blur)
    this.contour.render(this.renderer,camera,this.stage.character.body,this.grade.depth,this.width,this.height)
    if(traces&&p.trace.on)this.exposures.render(this.renderer,camera,this.grade.depth,this.width,this.height)
    this.frames++
    if(this.fence)this.gl.deleteSync(this.fence)
    this.fence=this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    this.gl.flush()
  }
  // This canvas is valid until the browser presents it. A codec can take a
  // VideoFrame from it in the same task and avoid copying 8 MB across the RPC.
  surface(camera:PerspectiveCamera,p:Project,revision:number,width:number,height:number,traces:boolean,level:Level,angle=0){
    if(!this.grade.depth)return this.still(camera,p,revision,width,height,traces)
    this.configure(width,height,level)
    if(angle>0){
      const virtual=camera.clone()
      this.shutter.render(this.renderer,width,height,angle,offset=>{
        const project=offset===0?p:atSubframe(p,offset)
        cameraTransform(virtual,project.camera,camera.aspect)
        this.render(virtual,project,revision,false,true)
      })
    }else this.render(camera,p,revision,traces,true)
    return this.renderer.domElement
  }
  draw(camera:PerspectiveCamera,p:Project,revision:number,w:number,h:number,active:boolean){
    const level=this.quality==='auto'?
      active&&(innerWidth<740||this.software)?'balanced':'cinema':this.quality
    const limit=level==='draft'?320000:level==='balanced'?1450000:3900000
    const scale=Math.min(devicePixelRatio,level==='draft'?1:2,Math.sqrt(limit/(w*h)))
    this.configure(Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale)),level)
    this.render(camera,p,revision)
  }
  pick(camera:PerspectiveCamera,p:Project,revision:number,point:{x:number;y:number}):Pick|undefined {
    this.apply(p,revision)
    this.stage.block.updateMatrixWorld()
    this.stage.preparePicking()
    this.pickRay.setFromCamera(new Vector2(point.x,point.y),camera)
    const roots=this.stage.character.body.visible?[this.stage.block,this.stage.character.body]:[this.stage.block]
    for(const hit of this.pickRay.intersectObjects(roots)){
      const mesh=hit.object as Mesh
      if(!mesh.isMesh||mesh.material instanceof Array||mesh.material.transparent||!mesh.visible)continue
      let ancestor=mesh.parent
      while(ancestor?.visible)ancestor=ancestor.parent
      if(ancestor||mesh.material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))continue
      return {id:this.stage.identify(hit),point:hit.point.toArray()}
    }
  }
  // Rendering directly before the copy avoids an always-on preserveDrawingBuffer.
  // The background is the same elliptical gradient as the viewport, with no UI.
  still(camera:PerspectiveCamera,p:Project,revision:number,width:number,height:number,traces=false){
    this.configure(width,height,'cinema')
    this.render(camera,p,revision,traces)
      const image=document.createElement('canvas')
      image.width=width
      image.height=height
      const ctx=image.getContext('2d')!
      ctx.save()
      ctx.translate(width*.52,height*.43)
      ctx.scale(width*.52,height*.57)
      const fill=ctx.createRadialGradient(0,0,0,0,0,Math.SQRT2)
      for(const [offset,color] of [[0,'#151c27'],[.34,'#10151e'],[.68,'#0b0e14'],[1,'#080a0f']] as const)fill.addColorStop(offset,color)
      ctx.fillStyle=fill
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
      ctx.drawImage(this.renderer.domElement,0,0)
      return image
  }
}
