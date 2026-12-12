import {
 ACESFilmicToneMapping, DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping,
 HemisphereLight, LinearFilter, LinearSRGBColorSpace, PCFShadowMap, RGBAFormat,
 type Scene, type WebGLRenderer
} from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const textures = ['shop','windows','brick','brickN','brick2','brick2N','roof','roofN','road','roadN','roadR','rock','rockN','rockH','earth','paving','pavingN','concrete','concreteN','ballast']
const base = '/spring-st/'

export async function loadArt(onAsset:(progress:number)=>void) {
  let loaded=0
  const finish=()=>onAsset(++loaded/(textures.length+1))
  const [maps,hdr]=await Promise.all([
    Promise.all(textures.map(async name=>{
      const image=new Image()
      image.src=base+name+'.webp'
      await image.decode()
      finish()
      return [name,image] as const
    })),
    fetch(base+'night.hdr').then(async response=>{
      if(!response.ok) throw new Error('Unable to load the night environment')
      const buffer=await response.arrayBuffer()
      finish()
      return new HDRLoader().parse(buffer)
    })
  ])
  return {images:Object.fromEntries(maps),hdr}
}
export type Art = Awaited<ReturnType<typeof loadArt>>

export function lightScene(renderer:WebGLRenderer,scene:Scene,art:Art) {
  const {data,width,height,type}=art.hdr
  if(!data) throw new Error('Empty night environment')
  // Compress just the brightest lights in the HDR panorama before prefiltering it.
  for(let i=0;i<data.length;i+=4){
    const peak=DataUtils.fromHalfFloat(Math.max(data[i],data[i+1],data[i+2]))
    if(peak<=22)continue
    const gain=(22+Math.log(peak/22)*6)/peak
    for(let j=i;j<i+3;j++)data[j]=DataUtils.toHalfFloat(DataUtils.fromHalfFloat(data[j])*gain)
  }
  const map=new DataTexture(data,width,height,RGBAFormat,type)
  map.mapping=EquirectangularReflectionMapping
  map.colorSpace=LinearSRGBColorSpace
  map.flipY=true
  map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  scene.environment=map
  scene.environmentIntensity=.51
  scene.environmentRotation.y=-.93
  const sky=new HemisphereLight(12178166,10062720,1.06)
  const moon=new DirectionalLight(13293803,1.63)
  moon.position.set(-20,41,33)
  const rim=new DirectionalLight(12112383,1.52)
  rim.position.set(18,29,-32)
  scene.add(sky,moon,rim)
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=1.14
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=PCFShadowMap
  moon.castShadow=true
  Object.assign(moon.shadow,{bias:-.00012,normalBias:.028,radius:2.5,intensity:.9})
  Object.assign(moon.shadow.camera,{near:9,far:100,left:-30,right:30,top:32,bottom:-30})
  moon.shadow.camera.updateProjectionMatrix()
  return moon
}
