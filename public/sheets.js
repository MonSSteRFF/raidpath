import {txt} from './i18n.js'
import {sheetResize} from './resize.js'
import {icon} from './shared.js'
import {project,dimensions,routeBounds} from './projection.js'

// All levels use the same world coordinates. Panes may have different sizes.
export function floorSheets(viewport,map,refresh,release,params){
  const grid=sheetResize(viewport,map,refresh)
  const levels=map.floors.map((_,i)=>String(i))
  const requested=new Set(params.get('sheets')?.split(','))
  const hidden=new Set(levels.filter(level=>!requested.has(level)))
  if(hidden.size===levels.length)hidden.clear()
  const allViews=[]
  let views=[],locked=true,active,changed=true
  const mall=map.id==='interchange'
  function toggle(level){
    if(level==='all')hidden.clear()
    else if(!hidden.delete(level)){
      if(!levels.includes(level)||hidden.size>=levels.length-1)return
      hidden.add(level)
    }
    changed=true
  }
  function serialize(params){
    if(hidden.size)params.set('sheets',levels.filter(level=>!hidden.has(level)).join(','))
  }
  function create(art){
    if(allViews.length)return
    for(let i=0;i<map.floors.length;i++){
      const el=document.createElement('section')
      el.className='sheet'
      el.dataset.level=i
      el.innerHTML=`<div class="art">${art}</div>
        <div class="sheetBar"><button data-action="floor" data-id="${i}" title="${txt("Открыть отдельно ·")} ${map.floors[i]}"><span>${map.floors[i]}</span> ${icon('expand',14)}</button>
        <button data-action="fitSheet" data-id="${i}" title="${txt("Вписать этаж")}" aria-label="${txt("Вписать этаж")}">${icon('locate-fixed',16)}</button>
        <button data-action="sheet" data-id="${i}" title="${txt("Скрыть этаж")}" aria-label="${txt("Скрыть этаж ·")} ${map.floors[i]}">${icon('x',16)}</button></div>`
      allViews.push({viewport:el,base:el.querySelector('.art'),path:el.querySelector('.paths'),pins:el.querySelector('.pins'),floor:String(i),zoom:1,tx:0,ty:0})
    }
  }
  function bounds(level){
    const [x,y,w,h]=mall?[[473,558,947,1128],[425,435,605,379],[423,505,294,173]][level]:
      map.bounds?.[level]||[...map.center,...map.fit]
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
  function restoreCamera(source){
    const target=views.find(v=>v.floor===source.floor)??active
    if(!target)return
    target.zoom=source.zoom
    target.tx=source.tx+(target.width-source.width)/2
    target.ty=source.ty+(target.height-source.height)/2
    target.auto=false
    align(target)
  }
  function toggleLock(){
    locked=!locked
    if(active)align(active)
  }
  function fit(view,route,all=false){
    const levels=all?views:[view]
    const boxes=levels.map(v=>bounds(Number(v.floor)))
    const match=p=>all?!hidden.has(String(p.floor)):p.floor===Number(view.floor)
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
    if(changed){
      for(const v of views)if(hidden.has(v.floor)){
        release(v)
        v.viewport.remove()
      }
      views=allViews.filter(v=>!hidden.has(v.floor))
      viewport.classList.toggle('multi',views.length>3)
      for(const v of views){
        v.viewport.querySelector('[data-action=sheet]').hidden=views.length===1
        viewport.append(v.viewport)
      }
      if(!views.includes(active))active=views[0]
    }
    grid.layout(views.length)
    let refit=reset||changed&&active.auto
    for(const view of views){
      const {clientWidth:w,clientHeight:h}=view.viewport
      if(view.width===w&&view.height===h&&!reset&&!changed)continue
      const auto=reset||!view.width||view.auto
      if(!auto){
        view.tx+=(w-view.width)/2
        view.ty+=(h-view.height)/2
      }
      view.width=w;view.height=h
      if(auto&&!locked)fit(view,route)
      else if(auto&&active.auto!==false)refit=true
    }
    if(locked&&refit)fit(active,route,true)
    else if(locked&&changed)align(active)
    changed=false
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
    const view=allViews[p.floor]
    view.zoom=Math.max(view.zoom,mall?2.3:1.75)
    const [x,y]=project(map,p.x,p.y)
    view.tx=view.width/2-x*view.zoom
    view.ty=view.height/2-y*view.zoom
    view.auto=false
    align(view)
  }
  return {get views(){return views},byFloor:i=>allViews[i],hidden,toggle,serialize,
    at,layout,fit,pan,toggleLock,get locked(){return locked},get active(){return active},
    restoreCamera,zoomBy,focus,destroy:grid.destroy}
}
