import {DepthTexture,UnsignedIntType,Vector2,Group,Mesh,OrthographicCamera,PlaneGeometry,ShaderMaterial,Vector3,WebGLRenderTarget,type WebGLRenderer,type PerspectiveCamera} from 'three'

// A single exposure is resolved into a texture before blending, so hidden
// joints never brighten the moving silhouette. The rig itself is sampled
// at each time, including non-rigid costume geometry and held props.
export class Chrono{
 private pass=new WebGLRenderTarget(1,1,{depthBuffer:true,depthTexture:new DepthTexture(1,1,UnsignedIntType)})
 private reference=new WebGLRenderTarget(1,1,{depthBuffer:true,depthTexture:new DepthTexture(1,1,UnsignedIntType)})
 private stack=new WebGLRenderTarget(1,1,{depthBuffer:false})
 private camera=new OrthographicCamera(-1,1,1,-1,0,1)
 private quad=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
   depthWrite:false,depthTest:false,transparent:true,toneMapped:false,
   uniforms:{exposure:{value:this.pass.texture},
      depthAt:{value:this.pass.depthTexture},depthHere:{value:this.reference.depthTexture},
      projection:{value:new Vector2()},stepUV:{value:new Vector2()},movement:{value:false},past:{value:0},gain:{value:0},copyAll:{value:false}},
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
    varying vec2 v;
    uniform sampler2D exposure;
    uniform float past,gain;
    uniform bool copyAll,movement;
    uniform sampler2D depthAt,depthHere;
    uniform vec2 projection,stepUV;
    float metres(float z){return 1./mix(projection.x,projection.y,z);}
    float delta(vec2 pos,float z){return abs(z-metres(texture2D(depthAt,pos).x));}
    void main(){
      vec4 mask=texture2D(exposure,v);
      if(mask.a<.0005)discard;
      vec3 ink=mask.rgb/max(.001,mask.a);
      if(copyAll){gl_FragColor=vec4(ink,mask.a);return;}
      vec3 tint=mix(vec3(.184,.827,1.),vec3(1.,.51,.151),past);
      if(movement){
        // Draw the displaced silhouette with a fine contour around folds.
        // Equal depth means this part of the shell was stationary.
        float d=metres(texture2D(depthAt,v).x);
        float change=abs(d-metres(texture2D(depthHere,v).x));
        float a=smoothstep(.011,.09,change);
        if(a<.0005)discard;
        float crease=max(max(delta(v+vec2(stepUV.x,0.),d),delta(v-vec2(stepUV.x,0.),d)),
                         max(delta(v+vec2(0.,stepUV.y),d),delta(v-vec2(0.,stepUV.y),d)));
        float edge=smoothstep(.025,.143,crease);
        gl_FragColor=vec4(tint*(.85+.22*edge),a*gain*mask.a*(.217+.773*edge));
      }else gl_FragColor=vec4(mix(ink,tint,.76),gain*mask.a);
    }`
 }))
 enabled=false
 gather(r:WebGLRenderer,cam:PerspectiveCamera,w:number,h:number,frames:number[],pose:(frame:number)=>Group[],origin:number,changesOnly=false){
   this.enabled=frames.length>0
   if(!this.enabled)return
   this.pass.setSize(w,h)
   this.stack.setSize(w,h)
   const auto=r.autoClear
   const alpha=r.getClearAlpha()
   const u=this.quad.material.uniforms
   try{
     r.setClearAlpha(0)
     r.autoClear=false
     u.movement.value=changesOnly
     if(changesOnly){
       this.reference.setSize(w,h)
       u.projection.value.set(1/cam.near,1/cam.far)
       u.stepUV.value.set(1.7/w,1.7/h)
       const reference=pose(origin)
       r.setRenderTarget(this.reference);r.clear()
       for(const g of reference)if(g.visible)r.render(g,cam)
     }
     r.setRenderTarget(this.stack)
     r.clear()
     u.copyAll.value=false
     u.exposure.value=this.pass.texture
     for(const [i,n] of frames.entries()){
       const nodes=pose(n)
       r.setRenderTarget(this.pass);r.clear()
       for(const g of nodes)if(g.visible)r.render(g,cam)
       u.past.value=n<origin?0:1
       u.gain.value=.18+.346*(i+1)/frames.length
       r.setRenderTarget(this.stack);r.render(this.quad,this.camera)
     }
   }finally{
     r.setClearAlpha(alpha)
     r.setRenderTarget(null)
     r.autoClear=auto
   }
 }
 overlay(r:WebGLRenderer){
   if(!this.enabled)return
   const u=this.quad.material.uniforms
   u.copyAll.value=true;u.exposure.value=this.stack.texture
   const auto=r.autoClear;r.autoClear=false
   r.render(this.quad,this.camera)
   r.autoClear=auto
 }
 dispose(){this.pass.dispose();this.reference.dispose();this.stack.dispose();this.quad.geometry.dispose();this.quad.material.dispose()}
}
