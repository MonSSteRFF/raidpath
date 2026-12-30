import {sheetResize} from './resize.js'
import {icon} from './shared.js'
import {project,dimensions,routeBounds} from './projection.js'

// All levels use the same world coordinates. Panes may have different sizes.
export function floorSheets(viewport,map,refresh){
  const grid=sheetResize(viewport,map,refresh)
  const views=[]
  let locked=true,active
  const mall=map.id==='interchange'
  function create(art){
    if(views.length)return
    if(map.floors.length>3){
      viewport.classList.add('multi')
      viewport.style.setProperty('--cols',Math.ceil(Math.sqrt(map.floors.length)))
    }
    for(let i=0;i<map.floors.length;i++){
      const el=document.createElement('section')
      el.className='sheet'
      el.dataset.level=i
      el.innerHTML=`<div class="art">${art}</div>
        <div class="sheetBar"><button data-action="floor" data-id="${i}" title="Открыть отдельно">${map.floors[i]} ${icon('expand',14)}</button>
        <button data-action="fitSheet" data-id="${i}" aria-label="Вписать этаж">${icon('locate-fixed',16)}</button></div>`
      viewport.append(el)
      views.push({viewport:el,base:el.querySelector('.art'),path:el.querySelector('.paths'),pins:el.querySelector('.pins'),floor:String(i),zoom:1,tx:0,ty:0})
    }
  }
  function bounds(level){
    if(!mall)return map.bounds?.[level]||[...map.center,...map.fit]
    const [x,y,w,h]=[[473,558,947,1128],[425,435,605,379],[423,505,294,173]][level]
    return [...project(map,x,y),...dimensions(map,w,h)]
  }
  function align(source){
    active=source
    if(!locked)return
    for(const v of views)if(v!==source){
      v.zoom=source.zoom
      v.tx=source.tx+(v.width-source.width)/2
      v.ty=source.ty+(v.height-source.height)/2
      v.auto=source.auto
    }
  }
  function toggleLock(){
    locked=!locked
    if(active)align(active)
  }
  function fit(view,route,all=false){
    const levels=all?views:[view]
    const boxes=levels.map(v=>bounds(Number(v.floor)))
    const match=p=>all||p.floor===Number(view.floor)
    const pts=route?routeBounds(map,route,match):[]
    const corners=pts.length?pts:boxes.flatMap(([x,y,w,h])=>[[x-w/2,y-h/2],[x+w/2,y+h/2]])
    const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1])
    const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2
    const width=Math.max(pts.length?150:1,Math.max(...xs)-Math.min(...xs)+(pts.length?100:0))
    const height=Math.max(pts.length?140:1,Math.max(...ys)-Math.min(...ys)+(pts.length?100:0))
    const w=Math.min(...levels.map(v=>v.width)),h=Math.min(...levels.map(v=>v.height))
    view.zoom=Math.max(.025,Math.min(3.2,(w-30)/width,Math.max(h*.4,h-68)/height))
    view.tx=view.width/2-x*view.zoom
    view.ty=view.height/2+12-y*view.zoom
    view.auto=all||!locked
    align(view)
  }
  function layout(art,route,reset=false){
    create(art)
    grid.layout()
    let refit=reset
    for(const view of views){
      const {clientWidth:w,clientHeight:h}=view.viewport
      const changed=view.width!==w||view.height!==h
      if(!changed&&!reset)continue
      const auto=reset||!view.width||view.auto
      if(!auto){
        view.tx+=(w-view.width)/2
        view.ty+=(h-view.height)/2
      }
      view.width=w;view.height=h
      if(auto&&locked)refit=true
      else if(auto)fit(view,route)
    }
    if(locked&&refit)fit(active||views[0],route,true)
    return views
  }
  function pan(view,dx,dy){
    view.tx+=dx;view.ty+=dy;view.auto=false
    align(view)
  }
  function at(x,y){
    return views.find(({viewport:v})=>x>=v.offsetLeft&&x<v.offsetLeft+v.offsetWidth&&y>=v.offsetTop&&y<v.offsetTop+v.offsetHeight)
  }
  function zoomBy(view,factor,x,y){
    const u=x==null?view.width/2:x-view.viewport.offsetLeft
    const v=y==null?view.height/2:y-view.viewport.offsetTop
    const zoom=Math.max(.025,Math.min(34,view.zoom*factor))
    view.tx=u-(u-view.tx)*zoom/view.zoom
    view.ty=v-(v-view.ty)*zoom/view.zoom
    view.zoom=zoom;view.auto=false
    align(view)
  }
  function focus(p){
    const view=views[p.floor]
    view.zoom=Math.max(view.zoom,mall?2.3:1.75)
    const [x,y]=project(map,p.x,p.y)
    view.tx=view.width/2-x*view.zoom
    view.ty=view.height/2-y*view.zoom
    view.auto=false
    align(view)
  }
  return {views,at,layout,fit,pan,toggleLock,get locked(){return locked},zoomBy,focus,destroy:grid.destroy}
}
