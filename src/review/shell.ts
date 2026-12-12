import './shell.css'

export function mountHeader(active:'fight'|'story'|'cast'|'watch'){
  const mast=document.getElementById('mast')!
  const links=[['fight','Battle','/fight/'],['cast','Cast','/cast/'],['story','Boards','/story/'],['watch','Arrival','/watch/'],['studio','Studio','/?move=arrival&studio=camera']]
  mast.innerHTML=`<a href="/" class="wordmark" aria-label="The Last Fight, Spring St"><b>6</b><span>THE LAST FIGHT</span></a>
  <nav aria-label="Project">${links.map(([key,label,href])=>`<a href="${href}" ${key===active?'aria-current="page"':''}>${label}${key==='studio'?'<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13 13 3M5 3h8v8"/></svg>':''}</a>`).join('')}</nav>`
}
