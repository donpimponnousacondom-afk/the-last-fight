import {makeShow} from '../src/action/show'
async function init(){
 const el=document.querySelector('canvas')!
 const show=await makeShow(el)
 function plate(frame:number,w:number,draft=false){
   const placement=show.draw(frame,w,{draft,matte:true})
   return {placement,image:el.toDataURL('image/jpeg',.955).split(',')[1]}
 }
 Object.assign(window,{plate})
}
init().catch(e=>Object.assign(window,{panelError:String(e.stack)}))
