import { Director } from '../src/studio/director'
import { preset,type View } from '../src/studio/presets'
import { ratios,readProject,type Ratio } from '../src/studio/project'

export type ExportArgs={
  from?:string; to?:string; step?:string; size?:string; ratio?:string
  view?:string; follow?:string; trace?:boolean; check?:boolean
}
function integer(label:string,value:unknown,min:number,max:number){
  const n=Number(value)
  if(!Number.isInteger(n)||n<min||n>max)throw Error(label+' must be an integer from '+min+' to '+max)
  return n
}
export function planFrames(options:ExportArgs,shot?:unknown) {
  if(shot!==undefined&&(options.view||options.follow))throw Error('A saved shot already defines its camera.')
  const saved=shot!==undefined?readProject(shot):undefined
  const ratio=options.ratio??(saved&&saved.ratio!=='auto'?saved.ratio:'16:9')
  if(!Object.hasOwn(ratios,ratio)||ratio==='auto')throw Error('Choose a fixed ratio (16:9, 9:16, 2.39:1 or 1:1).')
  const aspect=ratios[ratio as Ratio]
  const view=options.view??'block'
  if(!['block','street','subway'].includes(view))throw Error('Unknown view')
  const d=new Director(preset(view as View,aspect*900,900))
  if(saved)d.replace(saved)
  const from=integer('First frame',options.from??d.p.frame,0,d.p.length-1)
  const to=integer('Last frame',options.to??from,from,d.p.length-1)
  const step=integer('Frame step',options.step??1,1,d.p.length)
  const size=integer('Size',options.size??1920,128,4096)
  const width=Math.round(size*Math.min(1,aspect))
  const height=Math.round(size/Math.max(1,aspect))
  d.p.ratio=ratio as Ratio
  d.seek(from)
  if(options.follow){
    d.choose(options.follow)
    d.focus(true)
    if(!d.p.follow||d.p.frame!==from)throw Error('The requested subject is off set at frame '+from+'.')
  }
  d.p.trace.on=!!options.trace
  return {project:d.p,from,to,step,size,width,height,check:!!options.check}
}

export type Plan=ReturnType<typeof planFrames>

// The kit omits artifacts larger than 400 MiB. Budget each frame as uncompressed
// RGBA with headroom, and keep globally numbered files across worker boundaries.
export function batches({from,to,step,width,height}:Plan) {
  const perJob=Math.max(1,Math.floor(320*1024*1024/(width*height*4)))
  const jobs=[]
  for(let first=from;first<=to;first+=step*perJob){
    const last=first+step*Math.min(perJob-1,Math.floor((to-first)/step))
    jobs.push({id:'frames-'+String(first).padStart(5,'0'),kind:'suite',script:'scripts/render.mjs',
      args:[first,last,step].map(String)})
  }
  return jobs
}
