// The same worker runs directly on this machine and in the GPU kit's site snapshot.
// It only needs playwright-core and built-in Node modules. The app supplies all poses.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { launch, openSet } from './browser.mjs'

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')

async function renderFrame(page,number,size,trace) {
  const {png,...frame}=await page.evaluate(([number,size,trace])=>{
    const api=window.lastFight
    api.seek(number)
    const canvas=api.capture(size,trace)
    const state=api.state()
    const gl=document.querySelector('#live').getContext('webgl2')
    const error=gl.getError()
    if(error!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL error at frame '+number+' ('+error+')')
    // A compact luma reading helps detect blank output without downloading a second raw image.
    const thumb=document.createElement('canvas')
    thumb.width=64
    thumb.height=36
    const ctx=thumb.getContext('2d')
    ctx.drawImage(canvas,0,0,64,36)
    const pixels=ctx.getImageData(0,0,64,36).data
    let luma=0
    for(let i=0;i<pixels.length;i+=4)luma+=pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722
    return {
      frame:state.frame, camera:state.camera,subject:api.actor(state.subject),
      time:state.frame/state.fps, meanLuma:Number((luma/(64*36)).toFixed(3)),
      png:canvas.toDataURL('image/png').split(',')[1]
    }
  },[number,size,trace])
  const data=Buffer.from(png,'base64')
  if(frame.frame!==number||data.toString('ascii',1,4)!=='PNG')throw Error('Invalid capture at '+number)
  return {data,details:{...frame,sha256:sha256(data)}}
}

export async function render({scene,project,size,width,height,check},from,to,step,out,root) {
  const errors=[]
  const browser=await launch()
  try {
    const page=await openSet(browser,(scene==='pressure'?'pressure/index.html':scene==='fight'?'fight/index.html':'')+'?frame=0&render=offline',{width:1280,height:720,root,errors})
    const checkErrors=()=>{if(errors.length)throw Error(errors.join('\n').slice(0,2000))}
    checkErrors()
    const renderer=await page.evaluate(shot=>{
      if(!window.lastFight)throw Error('The WebGL scene failed to initialize.')
      window.lastFight.load(shot)
      const gl=document.querySelector('#live').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      return {
        name:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
        version:gl.getParameter(gl.VERSION),hdr:!!gl.getExtension('EXT_color_buffer_float')
      }
    },project)
    console.log('Renderer',renderer.name)
    const frames=[]
    const manifest={width,height,fps:project.fps,from,to,step,trace:project.trace.on,renderer,
      chromium:browser.version(),frames}
    await mkdir(out,{recursive:true})
    const save=(file,data)=>writeFile(path.join(out,file),data,{flag:'wx'})
    await save('shot.json',JSON.stringify(project,null,2))
    for(let frame=from;frame<=to;frame+=step){
      const {data,details}=await renderFrame(page,frame,size,project.trace.on)
      checkErrors()
      if(data.readUInt32BE(16)!==width||data.readUInt32BE(20)!==height)throw Error('Incorrect output size')
      const file='frame-'+String(frame).padStart(5,'0')+'.png'
      await save(file,data)
      frames.push({file,...details})
      console.log(file,details.sha256.slice(0,16),details.meanLuma)
    }
    if(check) {
      // Render an intervening frame before sampling the first one again, including
      // when the user requested a single still.
      if(frames.length===1)await renderFrame(page,from>0?from-1:from+1,size,project.trace.on)
      const repeated=await renderFrame(page,from,size,project.trace.on)
      checkErrors()
      manifest.repeatMatches=repeated.details.sha256===frames[0].sha256
    }
    await save('manifest.json',JSON.stringify(manifest,null,2))
    if(manifest.repeatMatches===false)throw Error('Frame did not reproduce on this renderer.')
    console.log('PASS',frames.length,'frames',width+'×'+height,check?'(repeated PNG matched)':'',out)
  }finally{await browser.close()}
}

// In a kit job the snapshot root contains index.html plus only this worker,
// the browser helper and the validated shot. No local paths enter the package.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const plan=JSON.parse(await readFile('take.json','utf8'))
  await render(plan,...process.argv.slice(2,5).map(Number),'shots','.')
}
