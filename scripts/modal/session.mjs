// A worker owns one browser. Keep shaders, textures and meshes warm between
// ranges. Only the current range's bytes and an exact pose log leave Chromium.
import { readFile,writeFile } from 'node:fs/promises'
import path from 'node:path'
import {createInterface} from 'node:readline'
import { createHash } from 'node:crypto'
import {launch,openSet} from '../browser.mjs'
import {video} from './benchmark.mjs'

const file=process.argv[2]
const out=path.dirname(file)
const {scene,project,size,width,height,step,quality,format,from,shutter=0}=JSON.parse(await readFile(file,'utf8'))
const input=createInterface({input:process.stdin,crlfDelay:Infinity})
const reply=record=>process.stdout.write('@frame '+JSON.stringify(record)+'\n')
const name=n=>String(n).padStart(5,'0')
const errors=[]
const clock=()=>performance.now()
const start=clock()
const browser=await launch()
const launchMs=clock()-start
const movie=['webm','mp4'].includes(format)
function checkErrors(){
  if(errors.length)throw Error(errors.join('\n').slice(-2000))
}
async function still(page,n){
  const before=clock()
  const {png,...pose}=await page.evaluate(({n,size,width,height,format,quality,trace,shutter})=>{
    const api=window.lastFight
    api.seek(n)
    const image=api.surface(size,trace,quality,shutter)
    const state=api.state()
    if(image.width!==width||image.height!==height)throw Error('Incorrect capture size at frame '+n)
    const gl=image.getContext('webgl2')
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('GL error at frame '+n)
    return {frame:state.frame,camera:state.camera,subject:api.actor(state.subject),
      focus:state.focus,blur:state.blur,cloth:state.cloth,
      png:image.toDataURL(format==='jpg'?'image/jpeg':'image/png',.94).split(',')[1]}
  },{n,size,width,height,format,quality,shutter,trace:project.trace.on})
  const bytes=Buffer.from(png,'base64')
  if(!bytes.length||pose.frame!==n)throw Error('Missing frame '+n)
  const filename='frame-'+name(n)+'.'+format
  await writeFile(path.join(out,filename),bytes)
  return {...pose,file:filename,sha256:createHash('sha256').update(bytes).digest('hex'),ms:clock()-before}
}
async function segment(page,{first,count}){
  const t=clock()
  const record={first,count}
  if(movie){
    const high=width*height>1920*1080
    const wide=project.fps>30
    const codec=format==='webm'?(high?'vp09.00.51.08':wide?'vp09.00.41.08':'vp09.00.40.08'):
      (high?'avc1.640034':wide?'avc1.64002a':'avc1.640028')
    const referenceRate=quality==='balanced'?11e6:48e6
    const bitrate=Math.round(Math.min(150000000,Math.max(5000000,referenceRate*width*height*project.fps/(1920*1080*24))))
    const filename='part-'+name(first)+(format==='webm'?'.ivf':'.h264')
    const stream=await video(page,out,{from:first,count,size,codec,bitrate,quality,shutter,trace:project.trace.on,logPoses:true},filename)
    if(stream.width!==width||stream.height!==height||stream.fps!==project.fps)throw Error('Stream dimensions or fps changed')
    Object.assign(record,{file:filename,codec,bitrate,pipelineMs:stream.pipelineMs,poses:stream.poses})
  }else{
    record.poses=[]
    for(let i=0;i<count;i++)record.poses.push(await still(page,first+i*step))
  }
  checkErrors()
  return {...record,ms:clock()-t}
}
try{
  const page=await openSet(browser,(scene==='pressure'?'pressure/index.html':scene==='fight'?'fight/index.html':'')+'?frame=0&render=offline',{width:1920,height:1080,errors})
  checkErrors()
  const built=clock()
  const info=await page.evaluate(({project,size,quality,from,shutter})=>{
    const api=window.lastFight
    api.load(project)
    api.seek(from)
    const gl=document.querySelector('#live').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
    if(!/nvidia/i.test(renderer)||/swiftshader|llvmpipe|software/i.test(renderer))throw Error('Missing NVIDIA WebGL 2 renderer')
    const hdr=!!gl.getExtension('EXT_color_buffer_float')
    const samples=[...gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)]
    if(!hdr||!samples.length)throw Error('HDR/MSAA unsupported')
    const canvas=api.surface(size,project.trace.on,quality,shutter)
    const pixel=new Uint8Array(4)
    gl.readPixels(canvas.width>>1,canvas.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    if(gl.getError()!==0||pixel[3]!==255)throw Error('Frame did not complete')
    return {renderer,hdr,samples}
  },{project,size,quality,from,shutter})
  checkErrors()
  reply({info,launchMs,sceneMs:built-start-launchMs,compileMs:clock()-built,readyMs:clock()-start})
  for await(const line of input){
    if(line==='end')break
    reply(await segment(page,JSON.parse(line)))
  }
}finally{
  input.close()
  await browser.close()
}
