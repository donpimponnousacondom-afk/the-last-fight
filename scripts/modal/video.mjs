// Runs inside the page. Timestamp every encoded picture from its absolute frame
// number. A clipped or dropped frame must fail the job before the clip is joined.
export async function encodeScene({from,count,size,codec,bitrate,quality='cinema',view,shutter=0,trace=false,logPoses=false}) {
  const api=window.lastFight
  const shot=api.project()
  const fps=shot.fps
  if(view)api.view(view)
  api.seek(from)
  const aspect=api.camera.aspect
  const width=Math.round(size*Math.min(1,aspect))
  const height=Math.round(size/Math.max(1,aspect))
  const config={codec,width,height,bitrate,framerate:fps,latencyMode:'realtime',bitrateMode:'variable'}
  if(codec.startsWith('avc1'))config.avc={format:'annexb'}
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('Unsupported codec '+codec)
  const chunks=[]
  let failure
  const encoder=new VideoEncoder({
    output(chunk){
      const bytes=new Uint8Array(chunk.byteLength)
      chunk.copyTo(bytes)
      chunks.push({time:chunk.timestamp,type:chunk.type,bytes})
    },
    error(e){failure=e}
  })
  const times=[]
  const poses=[]
  const start=performance.now()
  encoder.configure(config)
  for(let i=0;i<count;i++){
    if(failure)throw failure
    const t=performance.now()
    const n=from+i
    api.seek(n)
    const canvas=api.surface(size,trace,quality,shutter)
    if(logPoses){
      const state=api.state()
      poses.push({frame:state.frame,camera:state.camera,subject:api.actor(state.subject)})
    }
    const timestamp=Math.round(n*1e6/fps)
    const frame=new VideoFrame(canvas,{timestamp,duration:Math.round((n+1)*1e6/fps)-timestamp,alpha:'discard'})
    encoder.encode(frame,{keyFrame:i===0})
    frame.close()
    // Bound the encoder backlog to avoid realtime dropping under CPU contention.
    if(encoder.encodeQueueSize>=5)await new Promise(resolve=>encoder.addEventListener('dequeue',resolve,{once:true}))
    times.push(performance.now()-t)
  }
  await encoder.flush()
  if(failure)throw failure
  encoder.close()
  const pipelineMs=performance.now()-start
  if(chunks.length!==count||chunks[0]?.type!=='key'||chunks.some((c,i)=>c.time!==Math.round((from+i)*1e6/fps))){
    throw Error('Encoder returned an incomplete or reordered stream ('+chunks.length+'/'+count+').')
  }
  const bytes=new Blob(chunks.map(packet=>packet.bytes))
  const payload=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(bytes)
  })
  return {pipelineMs,times,poses,payload,from,count,width,height,codec,bitrate,fps,packets:chunks.map(c=>c.bytes.byteLength)}
}

// IVF preserves exact stream time bases. Every worker starts on a key frame and
// uses the absolute timeline. Reassembly only rewrites container timestamps.
export function makeIvf({width,height,codec,fps,packets,payload}) {
  const data=Buffer.from(payload,'base64')
  const header=Buffer.alloc(32)
  header.write('DKIF')
  header.writeUInt16LE(32,6)
  header.write(codec==='vp8'?'VP80':'VP90',8)
  header.writeUInt16LE(width,12)
  header.writeUInt16LE(height,14)
  header.writeUInt32LE(fps,16)
  header.writeUInt32LE(1,20)
  header.writeUInt32LE(packets.length,24)
  const file=[header]
  let start=0
  for(const [index,length] of packets.entries()){
    if(!length||start+length>data.length)throw Error('Truncated video packet')
    const entry=Buffer.alloc(12)
    entry.writeUInt32LE(length)
    entry.writeBigUInt64LE(BigInt(index),4)
    file.push(entry,data.subarray(start,start+length))
    start+=length
  }
  if(start!==data.length)throw Error('Unexpected bytes after the last video packet')
  return Buffer.concat(file)
}
