import {txt} from './i18n.js'
import {drawLabels} from './drawing.js'
import {heatRaster} from './heat.js'
import {blocked} from './blocked.js'
import {project,clockwise} from './projection.js'
import {floorLabel,notify} from './shared.js'

export const scene='<canvas class="planDrawing" aria-hidden="true"></canvas><canvas class="paths" aria-hidden="true"></canvas><div class="pins"></div>'
const colors={goal:'#f4eedc',gold:'#ffbc5f',violet:'#b79aff',blue:'#64baff',mint:'#54d9a4',rose:'#ff868d',orange:'#fa9257',gray:'#b7c0c6'}
function positionPlan(ctx,map,tx,ty,zoom){
  ctx.translate(tx,ty)
  if(clockwise(map)){
    ctx.translate(map.height*zoom,0)
    ctx.rotate(Math.PI/2)
  }
}
const icons=new Map()
const sprite=fetch('./assets/icons.svg').then(r=>r.text()).then(xml=>{
  const doc=new DOMParser().parseFromString(xml,'image/svg+xml')
  for(const symbol of doc.querySelectorAll('symbol')){
    const path=new Path2D()
    for(const shape of symbol.children){
      const attr=k=>Number(shape.getAttribute(k))
      switch(shape.localName){
        case 'path':path.addPath(new Path2D(shape.getAttribute('d')));break
        case 'rect':path.roundRect(attr('x'),attr('y'),attr('width'),attr('height'),attr('rx'));break
        case 'circle':{
          const x=attr('cx'),y=attr('cy'),r=attr('r')
          path.moveTo(x+r,y);path.arc(x,y,r,0,Math.PI*2);break
        }
        case 'line':path.moveTo(attr('x1'),attr('y1'));path.lineTo(attr('x2'),attr('y2'));break
        case 'polyline':{
          const coords=shape.getAttribute('points').trim().split(/[ ,]+/).map(Number)
          path.moveTo(coords[0],coords[1])
          for(let i=2;i<coords.length;i+=2)path.lineTo(coords[i],coords[i+1])
          break
        }
      }
    }
    icons.set(symbol.id,path)
  }
}).catch(()=>notify(txt("Не удалось загрузить значки")))

function surface(canvas,{width,height,padX,padY,ratio}){
  const w=width+2*padX,h=height+2*padY
  const pixelsX=Math.ceil(w*ratio),pixelsY=Math.ceil(h*ratio)
  if(canvas.width!==pixelsX)canvas.width=pixelsX
  if(canvas.height!==pixelsY)canvas.height=pixelsY
  canvas.style.cssText=`left:${-padX}px;top:${-padY}px;width:${w}px;height:${h}px`
  const ctx=canvas.getContext('2d')
  ctx.resetTransform()
  ctx.clearRect(0,0,pixelsX,pixelsY)
  ctx.scale(pixelsX/w,pixelsY/h)
  ctx.translate(padX,padY)
  ctx.lineJoin=ctx.lineCap='round'
  return ctx
}

// Keep one overscanned frame per visible floor. During a drag only the
// compositor transform changes until the viewport reaches the cached edge.
export function renderer(map,refresh,schedule,overlay){
  const images=new Map(),frames=new WeakMap()
  // Keep the actual plan surfaces, never snapshots of interactive markers.
  // Share one memory limit across split panes (32 MiB at four bytes/pixel).
  const recent=[]
  const pixelBudget=8*1024*1024
  function remember(canvas,{tx,ty,zoom,floor,width,height,dpr}){
    const pixels=canvas.width*canvas.height
    if(!pixels||pixels>pixelBudget)return
    let total=pixels+recent.reduce((n,r)=>n+r.pixels,0)
    let spare
    while(recent.length>=4||total>pixelBudget){
      const expired=recent.shift()
      total-=expired.pixels
      if(!spare)spare=expired.canvas
      else expired.canvas.width=0
    }
    recent.push({canvas,pixels,tx,ty,zoom,floor,width,height,dpr})
    return spare
  }
  // Only the hovered floor needs an outline. Reuse this surface without
  // invalidating the cached map, route, or pin positions.
  const glow=document.createElement('canvas')
  glow.className='zoneHighlight'
  glow.setAttribute('aria-hidden','true')
  const ground=map.id==='interchange'?0:map.main
  let destroyed=false
  function image(f){
    if(!images.has(f)){
      const img=new Image()
      img.onload=schedule
      img.onerror=()=>notify(txt("Не удалось загрузить план этажа"))
      img.src=`./assets/plan-${map.id}-${f}.svg`
      images.set(f,img)
    }
    return images.get(f)
  }
  Promise.allSettled([sprite,document.fonts.load('600 16px Golos',txt("AЯ")),document.fonts.load('600 16px Oswald',txt("AЯ")),document.fonts.load('11px Mono',txt("0П"))])
    .then(()=>{if(!destroyed)refresh()})
  function paint(view,revision,zooming,split){
    const {base,floor,zoom,tx,ty,width,height}=view
    if(!width||!height)return
    const old=frames.get(base),dpr=window.devicePixelRatio
    const visible=floor==='all'?map.main:Number(floor)
    const plans=visible===ground||map.id==='icebreaker'?[image(visible)]:[image(ground),image(visible)]
    const ready=plans.every(img=>img.complete&&img.naturalWidth)
    const same=old&&old.floor===floor&&old.width===width&&old.height===height&&old.dpr===dpr
    if(same&&old.ready===ready&&old.revision===revision&&old.x===tx&&old.y===ty&&old.z===zoom&&(zooming||old.zoom===zoom))return
    base.dataset.zoom=zoom;base.dataset.tx=tx;base.dataset.ty=ty
    if(same&&old.ready===ready&&old.revision===revision&&(zooming||old.zoom===zoom)){
      const scale=zoom/old.zoom,x=tx-old.tx*scale,y=ty-old.ty*scale
      if(scale>=.65&&scale<=1.55&&Math.max(x,width*(1-scale)-x)<old.padX*scale
        &&Math.max(y,height*(1-scale)-y)<old.padY*scale){
        base.style.transform=`translate3d(${x}px,${y}px,0) scale(${scale})`
        old.x=tx;old.y=ty;old.z=zoom
        return
      }
    }
    const padX=Math.min(360,Math.ceil(width*.7)),padY=Math.min(260,Math.ceil(height*.55))
    const ratio=Math.min(dpr,2,Math.sqrt(8e6/((width+2*padX)*(height+2*padY))))
    let x=tx,y=ty
    let redraw=!same||old.ready!==ready||old.zoom!==zoom||old.tx!==tx||old.ty!==ty
    let canvas=base.querySelector('.planDrawing')
    if(ready&&redraw){
      // Reuse only a matching native-resolution frame that covers the
      // entire view. Keep the camera and hit testing in world coordinates.
      const covers=r=>r.floor===floor&&r.width===width&&r.height===height&&r.dpr===dpr&&
        Math.abs(r.zoom-zoom)<1e-9&&Math.abs(tx-r.tx)<padX-6&&Math.abs(ty-r.ty)<padY-6
      if(same&&old.ready&&covers(old)){
        x=old.tx;y=old.ty;redraw=false
      }else{
        const hit=recent.findLastIndex(covers)
        const cached=hit>=0?recent.splice(hit,1)[0]:null
        const spare=old?.ready?remember(canvas,old):null
        const next=cached?.canvas??spare??canvas.cloneNode(false)
        if(cached&&spare)spare.width=0
        canvas.replaceWith(next)
        canvas=next
        if(cached){
          x=cached.tx;y=cached.ty;redraw=false
        }else if(same&&old.zoom===zoom){
          // Spend most of the existing overscan in the direction of travel.
          const bias=(delta,pad)=>Math.abs(delta)>.8*pad?Math.sign(delta)*Math.round(pad*.6):0
          x+=bias(tx-old.tx,padX);y+=bias(ty-old.ty,padY)
        }
      }
    }
    const frame={...view,padX,padY,ratio,dpr,ready,revision,x:tx,y:ty,z:zoom,split,tx:x,ty:y}
    frame.enabled=p=>floor==='all'||p.floor===Number(floor)
    base.dataset.floor=floor
    base.style.transform=`translate3d(${tx-x}px,${ty-y}px,0)`
    if(redraw){
      const ctx=surface(canvas,frame)
      if(ready){
        ctx.save()
        positionPlan(ctx,map,x,y,zoom)
        for(const [i,img] of plans.entries()){
          ctx.globalAlpha=i===0&&plans.length>1?(map.id==='interchange'?.56:.14):1
          ctx.drawImage(img,0,0,map.width*zoom,map.height*zoom)
        }
        ctx.restore()
      }
      canvas.dataset.ready=String(ready)
    }
    if(!same||old.revision!==revision||old.zoom!==zoom||old.tx!==x||old.ty!==y){
      overlay(surface(view.path,frame),frame)
    }else frame.regions=old.regions
    frames.set(base,frame)
  }
  function release({base,pins}){
    if(!frames.delete(base))return
    if(glow.parentNode===base)glow.remove()
    pins.replaceChildren()
    for(const canvas of base.querySelectorAll('canvas'))canvas.width=0
  }
  function destroy(){
    destroyed=true
    for(const entry of recent)entry.canvas.width=0
    recent.length=0
    for(const img of images.values())img.onload=img.onerror=null
  }
  function hit(view,x,y){
    const frame=view&&frames.get(view.base)
    if(!frame?.regions?.length)return []
    // Account for overscan, DPI and the compositor transform during pan/zoom.
    const el=frame.path,rect=el.getBoundingClientRect(),ctx=el.getContext('2d')
    const px=(x-rect.left)*el.width/rect.width,py=(y-rect.top)*el.height/rect.height
    return frame.regions.filter(r=>ctx.isPointInPath(r.path,px,py,'evenodd'))
  }
  function highlight(regions){
    glow.remove()
    if(!regions.length)return
    const {view}=regions[0]
    const ctx=surface(glow,view)
    ctx.fillStyle='#ffffff20'
    ctx.strokeStyle='#fff'
    ctx.lineWidth=2
    for(const {path} of regions){
      ctx.fill(path,'evenodd')
      ctx.stroke(path)
    }
    view.pins.before(glow)
  }
  return {paint,release,destroy,hit,highlight}
}

// Enclosed areas share the floor's world transform, but the hatch spacing
// stays legible at all zoom levels. Never hatch a hidden underlying floor.
const outlines=new Map()
let hatch
function paintBlocked(ctx,map,{floor,tx,ty,zoom}){
  const level=floor==='all'?map.main:Number(floor)
  const {scale,floors}=blocked[map.id]
  if(!floors[level])return
  const key=map.id+'/'+level
  if(!outlines.has(key))outlines.set(key,new Path2D(floors[level]))
  if(!hatch){
    const tile=document.createElement('canvas')
    tile.width=tile.height=10
    const brush=tile.getContext('2d')
    brush.fillStyle='#10171ac9';brush.fillRect(0,0,10,10)
    brush.strokeStyle='#8c9c9b9e';brush.lineWidth=1.6
    brush.moveTo(-2,12);brush.lineTo(12,-2);brush.stroke()
    brush.fillStyle='#596668';brush.fillRect(0,0,1,1);brush.fillRect(9,9,1,1)
    hatch=ctx.createPattern(tile,'repeat')
  }
  ctx.save()
  positionPlan(ctx,map,tx,ty,zoom)
  const factor=zoom/scale
  ctx.scale(factor,factor)
  hatch.setTransform(new DOMMatrix().scale(1/factor))
  ctx.fillStyle=hatch
  ctx.fill(outlines.get(key),'evenodd')
  ctx.restore()
}

// Cache a small, georeferenced raster. Panning reuses the map compositor.
function paintHeat(ctx,m,view,model){
  const {tx,ty,zoom,floor}=view
  const f=floor==='all'?m.main:Number(floor)
  function texture(level){
    const data=model.field(level)
    if(data.texture)return data.texture
    const {width,height,pixels,left,top,sx,sy}=heatRaster(data,m.units)
    const layer=document.createElement('canvas')
    layer.width=width;layer.height=height
    layer.getContext('2d').putImageData(new ImageData(pixels,width,height),0,0)
    return data.texture={layer,left,top,sx,sy}
  }
  ctx.save()
  positionPlan(ctx,m,tx,ty,zoom)
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  const draw=z=>{
    const {layer,left,top,sx,sy}=texture(z)
    ctx.drawImage(layer,-left*sx*zoom,-top*sy*zoom,layer.width*sx*zoom,layer.height*sy*zoom)
  }
  if(m.id==='interchange'&&floor==='all')draw(0)
  draw(f)
  ctx.restore()
}

export function paintPaths(ctx,m,view,{route,bosses,heat,selected,graph,accent,finished,comparison}){
  const {floor,zoom,tx,ty,enabled,split}=view
  const model=graph?.grid?.danger||graph?.danger
  if(heat&&model)paintHeat(ctx,m,view,model)
  paintBlocked(ctx,m,view)
  drawLabels(ctx,m,floor,zoom,tx,ty,split)
  function line(pts){
    ctx.beginPath()
    for(const [x,y] of pts){
      const [u,v]=project(m,x,y)
      ctx.lineTo(u*zoom+tx,v*zoom+ty)
    }
  }
  function stroke(color,width,dash=[]){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke()
  }
  view.regions=[]
  function region(p,path,fill,color,dash){
    view.regions.push({view,p,path})
    // In heat mode preserve hover targets without a hard second fill.
    const outline=heat&&model&&!p.q
    if(!outline){ctx.fillStyle=fill;ctx.fill(path,'evenodd')}
    ctx.strokeStyle=outline?color+'99':color
    ctx.lineWidth=outline?1:2;ctx.setLineDash(dash);ctx.stroke(path)
  }
  for(const p of bosses){
    const path=new Path2D()
    if(p.bot){
      const [x,y]=project(m,p.x,p.y)
      path.arc(x*zoom+tx,y*zoom+ty,p.radius*zoom,0,Math.PI*2)
      region(p,path,'#b58aff36','#c39afb',[5,3])
      continue
    }
    for(const ring of p.rings){
      for(const [x,y] of ring){
        const [u,v]=project(m,x,y)
        path.lineTo(u*zoom+tx,v*zoom+ty)
      }
      path.closePath()
    }
    const tagilla=p.boss==='Тагилла',extreme=p.color==='violet'
    region(p,path,extreme?'#9735f454':tagilla?'#ff864a44':'#ff53663d',extreme?'#c198ff':tagilla?'#ffa76e':'#ff7786',[6,3])
  }
  for(const p of selected)if(p.limit&&p.radius&&enabled(p)){
    const [u,v]=project(m,p.x,p.y)
    const path=new Path2D()
    path.arc(u*zoom+tx,v*zoom+ty,p.radius*zoom,0,Math.PI*2)
    region(p,path,'#ffcb491e','#ffcd6a',[5,4])
  }
  // Paint traversed legs last so a return trip cannot cover the green trail.
  if(route)for(const complete of [false,true]){
    const color=complete?colors.mint:accent
    for(const {target,floor:f,pts,displayPts,duplicate,bearing} of route.segments){
      if((floor==='all'?duplicate:f!==Number(floor))||finished(target)!==complete)continue
      line(displayPts??pts);stroke('#121712e6',6.5)
      stroke(color,3.5,bearing?[6,6]:m.estimated?[]:f===0?[7,6]:f===2?[2,6]:[])
      if(!bearing)directions(displayPts??pts,color)
    }
    for(const s of route.steps)if(s.end&&finished(s.target)===complete){
      const center=m.stairCenters[s.stairs]
      for(const [f,landing] of [[s.floor,[s.x,s.y]],[s.to,s.end]]){
        if(floor!=='all'&&f!==Number(floor))continue
        line([landing,center]);stroke(complete?colors.mint:'#87cfee',2.5,[3,4])
      }
    }
  }
  if(comparison){
    for(const [lines,color,dash] of [[comparison.active,accent,[]],[comparison.lines,'#67d7ff',[8,4]]]){
      for(const s of lines){
        if(floor!=='all'&&s.floor!==Number(floor))continue
        line(s.pts);stroke('#101619cc',8);stroke(color,4.5,dash)
        directions(s.pts,color)
      }
    }
  }
  ctx.setLineDash([])
  function directions(points,color){
    // Space chevrons in screen pixels and follow the projected (rotated) line.
    const path=points.map(([x,y])=>project(m,x,y))
    let remaining=64
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],dx=path[i][0]-x,dy=path[i][1]-y
      const len=Math.hypot(dx,dy)*zoom
      if(!len)continue
      while(remaining<=len){
        if(len>=15&&!(i===path.length-1&&len-remaining<21)){
          const at=Math.max(8,Math.min(len-6,remaining))/len
          ctx.save()
          ctx.translate((x+at*dx)*zoom+tx,(y+at*dy)*zoom+ty)
          ctx.rotate(Math.atan2(dy,dx))
          ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(3,0);ctx.lineTo(-5,5)
          stroke('#121712',6);stroke(color,3)
          ctx.restore()
          remaining+=112
        }else remaining=len+1
      }
      remaining-=len
    }
  }
}


// The largest pin is 36px with a 4px gap. Collisions can only occur
// within one cell or its eight neighbours, even with every loot layer on.
function placement(){
  const cells=new Map()
  const key=(x,y)=>x*65536+y
  function overlaps(x,y,size){
    const u=Math.floor(x/40),v=Math.floor(y/40)
    for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
      const group=cells.get(key(i,j))
      if(group)for(const p of group){
        if((p.x-x)**2+(p.y-y)**2<((size+p.size)/2+4)**2)return true
      }
    }
    return false
  }
  return (x,y,size,fixed)=>{
    let a=x,b=y
    for(let k=0;!fixed&&k<110&&overlaps(a,b,size);k++){
      const r=10+Math.sqrt(k)*9
      a=x+r*Math.cos(k*2.4);b=y+r*Math.sin(k*2.4)
    }
    const id=key(Math.floor(a/40),Math.floor(b/40))
    if(!cells.has(id))cells.set(id,[])
    const pos={x:a,y:b,size}
    cells.get(id).push(pos)
    return pos
  }
}

function badge(ctx,value,y,color,center){
  ctx.font='11px Mono,monospace'
  const width=Math.max(16,Math.ceil(ctx.measureText(value).width)+7),x=center?0:y*-1+6-width/2
  ctx.beginPath();ctx.roundRect(x-width/2,y-8,width,16,4)
  ctx.strokeStyle=color;ctx.fillStyle='#141a1e';ctx.lineWidth=1;ctx.fill();ctx.stroke()
  ctx.fillStyle=color;ctx.fillText(value,x,y+.5)
}

function drawMarker(ctx,m,view,{p,x,y,size,big,checked},state){
  const {accent,counts,skipped}=state
  const {split,floor}=view
  const r=size/2,variant=p.type==='variant',key=p.type==='keySpawn'
  const color=checked?colors.mint:key?'#82ceff':colors[p.color]||accent
  ctx.save()
  ctx.translate(x,y)
  ctx.globalAlpha=skipped.has(p.id)?.55:1
  ctx.beginPath()
  ctx.roundRect(-r,-r,size,size,p.custom?11:big||variant||key?r:6)
  ctx.fillStyle=big||variant||key?color:'#141c20'
  ctx.strokeStyle=big||variant||key?'#101619':color
  ctx.lineWidth=big||key?4:variant?2:1
  ctx.stroke();ctx.fill()
  ctx.fillStyle=big||key?'#101518':color
  if(p.number||p.type==='quest'&&!p.icon){
    ctx.font=key?'600 12px Mono':`600 ${p.number?split?12:14:split?16:19}px Golos,sans-serif`
    ctx.fillText(p.number||'?',0,.5)
  }else if(p.icon){
    const icon=icons.get(p.icon)
    if(icon){
      ctx.save()
      const width=big?split?15:19:split?13:15
      ctx.translate(-width/2,-width/2);ctx.scale(width/24,width/24)
      ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=checked?3:2
      ctx.stroke(icon);ctx.restore()
    }
  }
  if(p.total>1)badge(ctx,p.total,-r+2,color,false)
  if(big&&m.floors.length>1&&floor==='all')badge(ctx,floorLabel(m,p)===txt("Улица")?txt("У"):m.short[p.floor],-r+2,color,false)
  if(p.limit)badge(ctx,counts[p.id]+'/'+p.limit,r+7,checked?color:'#ffcd6a',true)
  ctx.restore()
}

export const markerOf=new WeakMap()
export const regionOf=new WeakMap()
export function paintPins(ctx,m,view,markers,state){
  const {pins,zoom,tx,ty,width,height,padX,padY,split}=view
  const {finished,skipped,mobile}=state
  const active=pins.contains(document.activeElement)&&document.activeElement.matches(':focus-visible')?document.activeElement.dataset.goal:null
  const place=placement(),content=document.createDocumentFragment(),top=[],others=[]
  let focus
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.strokeStyle=ctx.fillStyle='#dbe5e8';ctx.lineWidth=1
  for(const p of markers){
    const [u,v]=project(m,p.x,p.y)
    const x=tx+u*zoom,y=ty+v*zoom
    if(x< -padX-80||y< -padY-80||x>width+padX+80||y>height+padY+80)continue
    const big=p.type==='quest'||p.type==='step'||p.custom
    const size=p.type==='variant'?5:big?(split?26:mobile?30:36):split?20:24
    const pos=p.type==='variant'?{x,y,size}:place(x,y,size,p.stair!=null)
    if(Math.hypot(pos.x-x,pos.y-y)>5){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(pos.x,pos.y);ctx.stroke()
      ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill()
    }
    const checked=!!(p.q||p.custom)&&finished(p)
    const group=big?top:others
    group.push({...pos,p,big,checked})
    // Transparent controls preserve keyboard focus, screen readers and
    // native pointer hit testing. The entire visible marker is on canvas.
    const button=document.createElement('button')
    button.className=`pin ${p.type} ${p.color}${p.custom?' own':''}${skipped.has(p.id)?' skipped':''}${p.transit?' transit':''}`
    button.style.cssText=`left:${pos.x}px;top:${pos.y}px;width:${size}px;height:${size}px`
    button.setAttribute('aria-label',p.name+' · '+floorLabel(m,p))
    if(p.q||p.custom){
      button.setAttribute('aria-haspopup','dialog')
      button.setAttribute('aria-label',p.name+' · '+floorLabel(m,p)+(checked?` ${txt("· Выполнено")}`:''))
      button.dataset.finished=String(checked)
      button.dataset.goal=p.id
      if(active===p.id&&!focus)focus=button
    }
    button.dataset.action='pin'
    if(p.stair!=null){
      button.dataset.stair=p.stair
      button.dataset.stairs=p.links.map(link=>link.stair).join(' ')
    }
    if(p.access){button.dataset.access=p.access;button.setAttribute('aria-haspopup','dialog')}
    if(p.side&&p.id){button.dataset.exit=p.id;button.setAttribute('aria-haspopup','dialog')}
    if(p.boss||p.bot||big&&p.limit){
      const region=view.regions.find(r=>r.p===p||p.q&&r.p.id===p.id)
      if(region){
        region.pin=button
        regionOf.set(button,region)
      }
    }
    markerOf.set(button,p)
    content.append(button)
  }
  for(const item of [...others,...top])drawMarker(ctx,m,view,item,state)
  pins.replaceChildren(content)
  focus?.focus({preventScroll:true})
}
