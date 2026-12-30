import {sheetResize} from './resize.js'
import {icon} from './shared.js'

// Each floor keeps its own projection. Routing and progress stay in the parent map.
export function floorSheets(viewport,map,refresh){
  const grid=sheetResize(viewport,map,refresh)
  const views=[]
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
      el.innerHTML=`<div class="art">${art}</div><svg class="paths" aria-hidden="true"></svg><div class="pins"></div>
        <div class="sheetBar"><button data-action="floor" data-id="${i}" title="Открыть отдельно">${map.floors[i]} ${icon('expand',14)}</button>
        <button data-action="fitSheet" data-id="${i}" aria-label="Вписать этаж">${icon('locate-fixed',16)}</button></div>`
      viewport.append(el)
      views.push({viewport:el,base:el.querySelector('.art'),path:el.querySelector('.paths'),pins:el.querySelector('.pins'),floor:String(i),zoom:1,tx:0,ty:0})
    }
  }
  function fit(view,route){
    const level=Number(view.floor),w=view.viewport.clientWidth,h=view.viewport.clientHeight
    let [x,y,width,height]=mall?[[473,558,947,1128],[425,435,605,379],[423,505,294,173]][level]:map.bounds?.[level]||[...map.center,...map.fit]
    if(route){
      const pts=route.segments.filter(s=>s.floor===level).flatMap(s=>s.pts)
        .concat(route.stops.filter(p=>p.floor===level).map(p=>[p.x,p.y]))
      if(pts.length){
        const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
        x=(Math.min(...xs)+Math.max(...xs))/2
        y=(Math.min(...ys)+Math.max(...ys))/2
        width=Math.max(150,Math.max(...xs)-Math.min(...xs)+100)
        height=Math.max(140,Math.max(...ys)-Math.min(...ys)+100)
      }
    }
    view.zoom=Math.max(.025,Math.min(3.2,(w-30)/width,Math.max(h*.4,h-68)/height))
    view.tx=w/2-x*view.zoom
    view.ty=h/2+12-y*view.zoom
    view.width=w;view.height=h
    view.auto=true
  }
  function layout(art,route,reset=false){
    create(art)
    grid.layout()
    for(const view of views){
      const el=view.viewport
      if(!view.width||reset)fit(view,route)
      else if(view.width!==el.clientWidth||view.height!==el.clientHeight){
        if(view.auto)fit(view,route)
        else{
          view.tx+=(el.clientWidth-view.width)/2
          view.ty+=(el.clientHeight-view.height)/2
          view.width=el.clientWidth;view.height=el.clientHeight
        }
      }
    }
    return views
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
  }
  function focus(p){
    const view=views[p.floor]
    view.zoom=Math.max(view.zoom,mall?2.3:1.75)
    view.tx=view.width/2-p.x*view.zoom
    view.ty=view.height*.45-p.y*view.zoom
    view.auto=false
  }
  return {views,at,layout,fit,zoomBy,focus,destroy:grid.destroy}
}
