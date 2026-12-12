import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh,
  ShaderMaterial,Vector2, OrthographicCamera,PlaneGeometry, WebGLRenderTarget,
  type DepthTexture,type Object3D,type WebGLRenderer,type PerspectiveCamera,
} from 'three'
import { streetEdges } from '../diorama/construction.js'
import { byId, people, sampleActor, type Actor } from './cast'
import type { Stage } from '../diorama/stage'
import type { Project } from './project'

export function exposureFrames(p:Pick<Project,'frame'|'length'|'trace'>) {
  const {count,interval,direction}=p.trace
  const frames=[]
  for(let i=count;i>=1;i--){
    if(direction!=='future' && p.frame-i*interval>=0)frames.push(p.frame-i*interval)
    if(direction!=='past' && p.frame+i*interval<p.length)frames.push(p.frame+i*interval)
  }
  return frames
}

function ghostMaterial() {
  return new ShaderMaterial({
    depthTest:true,depthWrite:true,clipping:true,toneMapped:false,
    clippingPlanes:streetEdges,
    uniforms:{tint:{value:new Color()},alpha:{value:.3},worldDepth:{value:null},hasDepth:{value:false},pixel:{value:new Vector2()}},
    vertexShader:`
      #include <clipping_planes_pars_vertex>
      varying float facing;
      varying float light;
      void main(){
        vec3 n=normal;
        vec4 local=vec4(position,1.);
        #ifdef USE_INSTANCING
        local = instanceMatrix*local;
        mat3 basis = mat3(instanceMatrix);
        n /= max(vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])),vec3(.0000001));
        n=basis*n;
        #endif
        vec4 mvPosition=modelViewMatrix*local;
        vec3 N=normalize(normalMatrix*n);
        facing=abs(dot(N,normalize(-mvPosition.xyz)));
        light=dot(N,normalize(vec3(-.5,.9,.42)))*.5+.5;
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader:`
      #include <clipping_planes_pars_fragment>
      varying float facing;
      varying float light;
      uniform vec3 tint;
      uniform float alpha;
      uniform sampler2D worldDepth;
      uniform bool hasDepth;
      uniform vec2 pixel;
      void main(){
        #include <clipping_planes_fragment>
        // The real scene occludes the exposure. Write only its nearest surface
        // into a scratch target so interior details cannot accumulate opacity.
        float real=texture2D(worldDepth,gl_FragCoord.xy*pixel).r;
        if(hasDepth && real+0.0000006<gl_FragCoord.z)discard;
        float edge=pow(1.-clamp(facing,0.,1.),2.);
        vec3 color=mix(tint*(.54+light*.61),vec3(1.),.39*edge);
        gl_FragColor=vec4(color,alpha*(.85+.5*edge));
      }
    `
  })
}

// Each exposure shares the original geometry. Copy only the instance transforms
// and the small section of deforming sleeve fabric that belongs to this walker.
class Exposure {
  readonly root=new Group()
  private material=ghostMaterial()
  private meshes:Mesh[]=[]
  private batches:InstancedMesh[]=[]
  private arms?:BufferGeometry
  private cloth:BufferGeometry[]=[]
  private matrix=new Matrix4()
  constructor(readonly actor:Actor,readonly stage:Stage) {
    this.material.clippingPlanes=actor.kind==='train'?streetEdges.slice(0,2):streetEdges
    if(actor.kind==='people') {
      const source=stage.crowd.sleeves.geometry
      const geometry=new BufferGeometry()
      const vertexCount=source.attributes.position.count/people.length
      const indexCount=source.index!.count/people.length
      const indices=source.index!.array.slice(0,indexCount)
      geometry.setIndex(new BufferAttribute(indices,1))
      for(const name of ['position','normal'])geometry.setAttribute(name,new BufferAttribute(new Float32Array(vertexCount*3),3).setUsage(DynamicDrawUsage))
      const arms=new Mesh(geometry,this.material)
      arms.frustumCulled=false
      this.arms=geometry
      this.root.add(arms)
      for(const batch of stage.crowd.batches)this.batches.push(this.makeBatch(batch.geometry,64))
    }else{
      const source=actor.kind==='lead'?stage.character.body:actor.kind==='traffic'?stage.vehicles[actor.index].root:stage.metro.train
      source.traverse((node:Object3D)=>{
        if(!(node instanceof Mesh)||node instanceof InstancedMesh)return
        const mat=node.material
        if(mat.transparent)return
        const deformed=actor.kind==='lead'&&node.geometry.attributes.position.usage===DynamicDrawUsage
        const mesh=new Mesh(deformed?node.geometry.clone():node.geometry,this.material)
        if(deformed){this.cloth.push(mesh.geometry);mesh.frustumCulled=false}
        mesh.matrixAutoUpdate=false
        mesh.userData.source=node
        this.meshes.push(mesh)
        this.root.add(mesh)
      })
      if(actor.kind==='traffic')this.batches.push(this.makeBatch(stage.tires.geometry,4))
    }
    // No duplicated reflections, shadows or ray hits on a diagnostic overlay.
    this.root.traverse(node=>node.layers.set(1))
  }
  private makeBatch(geometry:BufferGeometry,capacity:number) {
    const mesh=new InstancedMesh(geometry,this.material,capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.count=0
    this.root.add(mesh)
    return mesh
  }
  sample(p:Project,frame:number,order:number) {
    const {actor,stage}=this
    this.root.visible=true
    this.root.renderOrder=order+1
    this.material.uniforms.tint.value.set(frame<p.frame?0x32e6ff:0xffac48).convertLinearToSRGB()
    const gap=Math.abs(frame-p.frame)/p.trace.interval
    this.material.uniforms.alpha.value=p.trace.opacity*(actor.kind==='people'?1.26:actor.kind==='train'?.51:.83)*(1-.66*(gap-1)/p.trace.count)
    if(actor.kind==='people') {
      stage.posePeople(frame,p.fps,p.edits,actor.index)
      const source=stage.crowd.sleeves.geometry
      for(const name of ['position','normal']){
        const attr=this.arms!.attributes[name] as BufferAttribute
        const start=actor.index*attr.array.length
        attr.array.set(source.attributes[name].array.subarray(start,start+attr.array.length))
        attr.needsUpdate=true
      }
    }else{
      if(actor.kind==='traffic')stage.poseTraffic(frame,p.fps,p.edits,actor.index)
      else if(actor.kind==='lead')stage.poseLead(frame,p.fps,p.edits)
      else stage.poseMetro(frame,p.fps,p.edits)
      const source=actor.kind==='lead'?stage.character.body:actor.kind==='traffic'?stage.vehicles[actor.index].root:stage.metro.train
      source.updateWorldMatrix(true,true)
      for(const mesh of this.meshes) {
        if(this.cloth.includes(mesh.geometry)){
          for(const name of ['position','normal']){
            const attr=mesh.geometry.attributes[name] as BufferAttribute
            attr.array.set(mesh.userData.source.geometry.attributes[name].array)
            attr.needsUpdate=true
          }
        }
        mesh.matrix.copy(mesh.userData.source.matrixWorld)
        mesh.matrixWorldNeedsUpdate=true
      }
    }
    for(const [i,batch] of this.batches.entries()){
      const src=actor.kind==='traffic'?stage.tires:stage.crowd.batches[i]
      batch.count=0
      if(src.material.transparent)continue
      for(let j=0;j<src.count;j++) {
        if(src.userData.actors[j]!==actor.index)continue
        src.getMatrixAt(j,this.matrix)
        batch.setMatrixAt(batch.count++,this.matrix)
      }
      batch.instanceMatrix.needsUpdate=true
    }
  }
  render(renderer:WebGLRenderer,camera:PerspectiveCamera,depth:DepthTexture|null,pixel:Vector2){
    this.material.uniforms.worldDepth.value=depth
    this.material.uniforms.hasDepth.value=depth!==null
    this.material.uniforms.pixel.value.copy(pixel)
    renderer.render(this.root,camera)
  }
  dispose(){
    this.root.removeFromParent()
    this.material.dispose()
    this.arms?.dispose()
    this.cloth.forEach(geo=>geo.dispose())
    for(const batch of this.batches)batch.dispose()
  }
}
export class Exposures {
  private pool:Exposure[]=[]
  private mask=new WebGLRenderTarget(1,1,{depthBuffer:true})
  private screenCamera=new OrthographicCamera(-1,1,1,-1,0,1)
  private quad=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{mask:{value:this.mask.texture},pixel:{value:new Vector2()}},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D mask;
      uniform vec2 pixel;
      void main(){
        vec4 c=texture2D(mask,coord);
        if(c.a<.001)discard;
        vec2 d=pixel*1.35;
        float edge=min(min(texture2D(mask,coord+vec2(d.x,0.)).a,texture2D(mask,coord-vec2(d.x,0.)).a),
                       min(texture2D(mask,coord+vec2(0.,d.y)).a,texture2D(mask,coord-vec2(0.,d.y)).a));
        float rim=1.-smoothstep(.0,.65,edge/c.a);
        c.rgb=mix(c.rgb,vec3(1.),.48*rim);
        c.a=min(.92,c.a*(1.+1.1*rim));
        gl_FragColor=c;
      }
    `
  }))
  constructor(private stage:Stage){this.quad.frustumCulled=false}
  render(renderer:WebGLRenderer,camera:PerspectiveCamera,depth:DepthTexture|null,width:number,height:number){
    const pixel=this.quad.material.uniforms.pixel.value.set(1/width,1/height)
    this.mask.setSize(width,height)
    const auto=renderer.autoClear
    try{
      for(const exposure of this.pool){
        if(!exposure.root.visible)continue
        renderer.setRenderTarget(this.mask)
        renderer.autoClear=true
        exposure.render(renderer,camera,depth,pixel)
        renderer.setRenderTarget(null)
        renderer.autoClear=false
        renderer.render(this.quad,this.screenCamera)
      }
    }finally{
      renderer.setRenderTarget(null)
      renderer.autoClear=auto
    }
  }
  clear(){
    for(const e of this.pool)e.dispose()
    this.pool=[]
  }
  update(p:Project){
    const actor=byId.get(p.subject)!
    if(this.pool.length&&actor!==this.pool[0].actor)this.clear()
    if(!p.trace.on){this.clear();this.mask.setSize(1,1);return}
    let used=0
    const seen=new Set<string>()
    const mark=(frame:number)=>{
      const pose=sampleActor(actor,frame,p.fps,p.edits)
      if(!pose.visible)return false
      // An idling vehicle can be in exactly the same place for several seconds.
      const id=[pose.x,pose.y,pose.z,pose.yaw,pose.doors??0,actor.kind==='people'||actor.kind==='lead'?pose.time:0].join()
      if(seen.has(id))return false
      seen.add(id)
      return true
    }
    mark(p.frame)
    for(const frame of exposureFrames(p)){
      if(!mark(frame))continue
      if(!this.pool[used]){
        const overlay=new Exposure(actor,this.stage)
        this.pool.push(overlay)
      }
      this.pool[used].sample(p,frame,used)
      used++
    }
    for(let i=used;i<this.pool.length;i++)this.pool[i].root.visible=false
    // The caller poses the live actors last, at the exact playhead frame.
  }
}
