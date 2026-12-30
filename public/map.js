import {visibleExit,spawnGroups,spawnLayer} from './layers.js'
import {initPanelResize} from './resize.js'
import { renderPanelUI } from './ui.js'
import { wikiLink } from './wiki.js'
import { prepare,plan } from './routing.js'
import { icon,$,notify,floorLabel,check,get,set,counter,showModal } from './shared.js'
import { defaultPace,paceFields,validPace,travelTime,duration } from './pace.js'
import { nearestPassage,defaultFloor,encodePoint,decodePoints,maxWaypoints,escapeText } from './waypoints.js'
import { drawing,drawLabels } from './drawing.js'
import { locations } from './poi.js'
import { floorSheets } from './sheets.js'

const layers=[
  ['pmc','Выходы ЧВК','log-out','mint'],['scav','Выходы Диких','log-out','gold'],['transits','Переходы на другие локации','signpost','violet'],
  ['stairs','Переходы между этажами','stairs-arrow-up-right','blue'],
  ['keys','Запертые двери','key-round','gold'],['padlocks','Навесные замки','key-round','gray'],['switches','Кнопки и питание','zap','orange'],
  ['spawns','Старт ЧВК','navigation','violet'],
  ['labels','Названия мест','map-pin','gray'],['finished','Выполненные цели','circle-check','gray'],
  ['scavs','Дикие','crosshair','gold'],['raiders','Рейдеры','shield-check','orange'],['bosses','Боссы','skull','rose'],['guards','Другие группы','shield-check','gray'],
  ['caches','Тайники','archive','gold'],['weapons','Оружие и боеприпасы','crosshair','orange'],
  ['meds','Медицина','briefcase-medical','rose'],['pc','Компьютеры','monitor','blue'],
  ['bags','Сумки, куртки и тела','backpack','violet'],['supplies','Инструменты и ящики','wrench','mint'],
  ['drawers','Кассы, шкафы и сейфы','vault','gold'],['loose','Лут вне контейнеров','backpack','mint']
]
const isGoal=p=>p?.q||p?.custom
export function mountMap({map:m,root,chosen,points,done,counts,toggleDone,sync,params}){
  const spawns=spawnGroups(m)
  const mapLayers=[...layers]
  if(spawns.length)mapLayers.splice(3,0,['keySpawns','Спавны ключей','key-round','blue'])
  const defaultLayers='pmc,scav,transits,labels,finished'+(spawns.length?',keySpawns':'')+(m.id==='lab'||m.id==='end-of-the-line'||m.id==='terminal'?',keys':'')
  let floor=[...m.floors.map((_,i)=>String(i)),'split'].includes(params.get('floor'))?params.get('floor'):'all'
  const split=()=>floor==='split'
  let hidden=new Set((params.get('hide')||'').split(',').filter(q=>chosen().some(t=>t.id===q)))
  const on=new Set((params.get('layers')??defaultLayers).split(',').flatMap(k=>k==='exits'?['pmc','scav']:[k]).filter(k=>mapLayers.some(a=>a[0]===k)))
  const expanded=new Set(chosen().map(q=>q.id)),poi=locations[m.id]
  if(params.get('layers')?.split(',').includes('enemy'))on.add(m.bosses?'bosses':'raiders')
  const skipped=new Set((params.get('skip')||'').split(',').filter(id=>points().some(p=>p.id===id&&p.limit&&!done.has(id))))
  const mutedKeys=new Set((params.get('muteKeys')||'').split(',').filter(k=>spawns.some((_,i)=>spawnLayer(i)===k)))
  let tab=params.get('route')==='1'?'steps':'quests'
  const savedPace=get('pace',null)
  let pace=validPace(savedPace)?savedPace:defaultPace
  let start=null,finish=m.exits.find(p=>p.id===params.get('exit')),graph,route,paused=false
  let routing=params.get('route')==='1',picking=false,popup=null
  let zoom=1,tx=0,ty=0,initial=true,frame,art='',markers=[],resetSheets=true
  const storageKey=m.id+'-waypoints'
  const savedPoints=params.has('via')?params.getAll('via'):get(storageKey,[])
  let custom=[],nextId=0
  const finished=p=>p.custom?p.finished:done.has(p.id)
  const visibleGoals=()=>points().filter(p=>!p.unlocated&&!hidden.has(p.q)).concat(custom)
  const selectedPoints=()=>visibleGoals().filter(p=>!finished(p)&&!skipped.has(p.id))
  const saveCustom=()=>set(storageKey,custom.map(encodePoint))
  const mobile=()=>window.innerWidth<=780
  root.innerHTML=`<aside id="side"></aside><div id="mapView">
    <div id="viewport"><div id="base" class="art"></div><svg id="path" class="paths" aria-hidden="true"></svg><div id="pins" class="pins"></div></div>
    <div class="topTools"></div>
    <select id="sheetColumns" title="Столбцы · потяни границы между картами" aria-label="Столбцы карт">${m.floors.map((_,i)=>`<option value="${i+1}">${i+1} × ${Math.ceil(m.floors.length/(i+1))}</option>`).join('')}</select>
    ${m.id==='interchange'?'<div class="compass"><b>С</b><svg width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" stroke="#99a29f" stroke-dasharray="1 4.24" stroke-width="4" fill="#12161999"/><path fill="#d7e2de" d="M5 24 28 18 23 24 28 30Z"/><path fill="#89958f" d="M23 24 36 22 36 26Z"/></svg></div>':''}
    <div class="mapButtons"></div>
    <div class="credit"><span id="scale"></span><button data-action="about">Tarkov Map Pro · Tarkov.dev</button></div>
    <button id="mobileRoute" class="primary" data-action="route"></button>
    <div id="legend"></div>
    <div id="pick"></div><div id="popup" hidden></div>
    <div id="pinTip" hidden role="tooltip"></div>
    <div id="draftPin" hidden></div><form id="pointEditor" hidden aria-label="Своя точка"></form></div>`
  const side=$('#side'),viewport=$('#viewport'),base=$('#base'),path=$('#path'),pins=$('#pins'),card=$('#popup')
  const tip=$('#pinTip'),editor=$('#pointEditor'),draft=$('#draftPin')
  const sheets=floorSheets(viewport,m,refresh)
  const disposeResize=initPanelResize(root,m)
  root.className=mobile()?'closed':''
  const center=(x,y)=>{tx=viewport.clientWidth/2-x*zoom;ty=viewport.clientHeight/2-y*zoom}
  const fit=(full=false)=>{
    if(split()&&full){resetSheets=true;refresh();return}
    const w=viewport.clientWidth,h=viewport.clientHeight
    const bounds=!full&&m.bounds?.[Number(floor)]
    const dims=full?[m.width,m.height]:bounds?bounds.slice(2):m.fit
    zoom=Math.min((w-32)/dims[0],(h-100)/dims[1])
    center(...(full?[m.width/2,m.height/2]:bounds||m.center))
    initial=!full
    refresh()
  }
  function focus(p){
    if(mobile())root.classList.add('closed')
    if(split()&&sheets.views.length){sheets.focus(p);refresh();sync();return}
    floor=String(p.floor);initial=false
    zoom=Math.max(zoom,m.id==='lab'?2.15:2.9)
    center(p.x,p.y);ty-=Math.min(80,viewport.clientHeight*.09)
    refresh();sync()
  }
  function changeZoom(factor,x,y){
    closeEditor()
    if(split()){
      const target=sheets.at(x,y)
      if(target)sheets.zoomBy(target,factor,x,y)
      else if(x==null)for(const view of sheets.views)sheets.zoomBy(view,factor)
      refresh();return
    }
    x??=viewport.clientWidth/2;y??=viewport.clientHeight/2
    const value=Math.max(.22,Math.min(34,zoom*factor))
    tx=x-(x-tx)*value/zoom;ty=y-(y-ty)*value/zoom;zoom=value
    initial=false;refresh()
  }
  function paceDialog(){
    if(!route)return
    const meters=route.distance
    showModal('Время в пути',`<form id="paceForm">
      <p>Старт с полной выносливостью. После спринта идёшь медленным шагом до полного восстановления и снова бежишь.</p>
      <div class="pacePreview" aria-live="polite"></div>
      <div class="paceFields">${paceFields.map(([key,label,,min,max,step])=>`<label>${label}<input type="number" inputmode="decimal" required name="${key}" min="${min}" max="${max}" step="${step}"></label>`).join('')}</div>
      <p class="hint">Ориентир для силы 0 и выносливости 0 без перегруза. Укажи свои замеры, если темп отличается. Бои, обыск и ожидание выхода в расчёт не входят.</p>
      <div class="between"><button type="button" class="link">Вернуть стандартные</button><button type="submit" class="primary">Сохранить</button></div>
    </form>`)
    const form=$('#paceForm'),preview=form.querySelector('.pacePreview')
    function read(){return Object.fromEntries(paceFields.map(([key])=>[key,form.elements[key].valueAsNumber]))}
    function update(){
      const current=read()
      const walk=form.elements.walkSpeed
      walk.setCustomValidity(current.walkSpeed>=current.runSpeed?'Шаг должен быть медленнее спринта':'')
      if(!validPace(current)){preview.textContent=walk.validationMessage||'Проверь параметры движения';return}
      const t=travelTime(meters,current)
      preview.innerHTML=`<div class="between"><span>${Math.round(meters)} м</span><strong>≈ ${duration(t.seconds)}</strong></div>
        <div class="between"><span>С запасом ${current.reserve}%</span><strong>${duration(t.budget)}</strong></div>
        <div class="caption">Бегом ${duration(t.running)} · Шагом ${duration(t.walking)}</div>`
    }
    function fill(values){
      for(const [key] of paceFields)form.elements[key].value=values[key]
      update()
    }
    fill(pace)
    form.oninput=update
    form.querySelector('[type=button]').onclick=()=>fill(defaultPace)
    form.onsubmit=e=>{
      e.preventDefault()
      const current=read()
      if(!validPace(current))return
      pace=current;set('pace',pace)
      $('#dialog').close()
      renderPanel()
    }
  }
  function renderPanel(){
    side.dataset.mode=tab
    const pending=selectedPoints()
    const time=route?travelTime(route.distance,pace):null
    const meters=route?Math.round(route.distance).toLocaleString('ru-RU')+' м':''
    const profile=paceFields.slice(0,4).every(([key])=>pace[key]===defaultPace[key])?'Сила 0 · Выносливость 0':'Свой темп'
    $('#mobileRoute').innerHTML=routing?'Маршрут и фильтры'+(time?`<small>${meters} · ≈ ${duration(time.seconds)}</small>`:''):'Построить маршрут'
    $('#mobileRoute').dataset.action=routing?'panel':'route'
    $('#mobileRoute').disabled=!pending.length&&!routing
    renderPanelUI({map:m,tab,chosen:chosen(),pending,expanded,hidden,done,counts,skipped,poi,layers:mapLayers,on,spawns,mutedKeys,start,finish,
      route,routing,custom,time,profile,meters,pace,action,graphReady:!!graph})
    $('#legend').innerHTML=route?.segments.length&&m.floors.length>1?m.floors.map((name,i)=>route.segments.some(seg=>seg.floor===i)?
      `<button data-action="floor" data-id="${i}"><i class="line${m.estimated?'Survey':i}"></i>${name}</button>`:'').join(''):''
  }
  function fitRoute(){
    if(!route?.stops.length)return
    const pts=route.segments.flatMap(l=>l.pts).concat(route.stops.map(p=>[p.x,p.y]))
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
    zoom=Math.max(.25,Math.min(3.2,(viewport.clientWidth-128)/w,(viewport.clientHeight-225)/h))
    center(x+w/2,y+h/2);initial=false
  }
  function rebuild(refit=false){
    if(!selectedPoints().length&&routing){routing=false;picking=false;if(tab==='steps')tab='quests';notify('В маршруте не осталось целей')}
    if(routing&&graph){
      try{route=plan(graph,selectedPoints(),start,finish)}
      catch(err){notify(err.message);routing=false}
    }
    if(!routing)route=null
    if(refit){if(split())resetSheets=true;else{floor='all';fitRoute()}}
    renderPanel();refresh();sync()
  }
  function renderPath({zoom,tx,ty,floor,path,enabled}){
    let out=''
    if(on.has('bosses'))for(const [boss,,,,,polygon] of (m.bosses||[]).filter(b=>enabled({floor:b[2]}))){
      out+=`<polygon class="bossArea ${boss==='Тагилла'?'tagilla':''}" points="${polygon.map(([x,y])=>[x*zoom+tx,y*zoom+ty].join(',')).join(' ')}"/>`
    }
    for(const p of selectedPoints())if(p.limit&&enabled(p)){
      out+=`<circle class="huntArea" cx="${p.x*zoom+tx}" cy="${p.y*zoom+ty}" r="${p.radius*zoom}"/>`
    }
    for(const {floor:f,pts,duplicate,bearing} of route?.segments??[]){
      if(floor==='all'?duplicate:f!==Number(floor))continue
      const d=pts.map(([x,y])=>[x*zoom+tx,y*zoom+ty].join(',')).join(' ')
      out+=`<polyline class="outline" points="${d}"/><polyline class="track ${m.estimated?'survey':'f'+f}${bearing?' estimated':''}" points="${d}"/>`
    }
    if(floor==='all')for(const s of route?.steps??[])if(s.end){
      out+=`<path stroke="#87cfee" stroke-width="2.5" stroke-dasharray="3 4" d="M${s.x*zoom+tx} ${s.y*zoom+ty}L${s.end[0]*zoom+tx} ${s.end[1]*zoom+ty}"/>`
    }
    for(const p of route?.stops??[])if(p.custom&&enabled(p)&&p.distance>0){
      const [x,y]=graph.nodes[p.node]
      out+=`<path stroke="#b79aff" stroke-width="2" stroke-dasharray="3 3" d="M${x*zoom+tx} ${y*zoom+ty}L${p.x*zoom+tx} ${p.y*zoom+ty}"/>`
    }
    path.innerHTML=out
  }
  function getMarkers({zoom,tx,ty,floor,viewport,enabled}){
    const list=[]
    // Keep collision offsets stable when a route is reordered after a click.
    for(const p of visibleGoals()){
      if(finished(p)&&!on.has('finished'))continue
      const step=route?.steps.find(s=>s.stop?.id===p.id)
      if(step){
        list.push({...step.stop,type:'step',number:step.number,color:p.custom?'violet':'lime'})
        continue
      }
      const marker={...p,type:p.custom?'waypoint':'quest',icon:finished(p)?'check':p.custom?'backpack':null,
        color:finished(p)?'gray':p.custom?'violet':'goal'}
      list.push(marker)
      if(p.alternative)list.push({...marker,x:p.alternative[0],y:p.alternative[1]})
    }
    for(const s of route?.steps??[]){
      if(s.stop){
        if(!isGoal(s.stop))list.push({...s.stop,type:'step',number:s.number,color:'lime'})
      }else{
        const from=enabled(s)
        list.push({type:'transition',x:from?s.x:s.end[0],y:from?s.y:s.end[1],floor:from?s.floor:s.to,
          name:m.stairs[s.stairs][6]+' → '+m.floors[s.to],color:'blue',icon:s.to>s.floor?'arrow-up':'arrow-down',to:s.to})
      }
    }
    for(const p of points())if(p.variants&&!hidden.has(p.q)&&!done.has(p.id)&&zoom>2.3){
      for(const [idx,[x,y]] of p.variants.entries())list.push({...p,floor:p.variantFloors?.[idx]??p.floor,type:'variant',name:'Возможное место · '+p.name,x,y,color:chosen().find(q=>q.id===p.q).color})
    }
    if(on.has('keySpawns'))spawns.forEach(([name,places],index)=>{
      if(mutedKeys.has(spawnLayer(index)))return
      places.forEach(({x,y,floor,random},i)=>list.push({type:'keySpawn',x,y,floor,name:'Спавн · '+name,color:'blue',
        number:['01','02','03','04'][index]||null,icon:'key-round',tip:`Возможная точка ${i+1} из ${places.length}. ${random?'Здесь могут появиться и другие предметы. ':''}ПКМ — добавить в маршрут.`}))
    })
    for(const p of m.exits)if(visibleExit(p,on)&&(!route||p!==finish))list.push({...p,type:'minor',icon:p.transit?'signpost':'log-out',color:p.transit?'violet':p.side==='scav'?'gold':p.side==='shared'?'blue':'mint'})
    if(on.has('bosses'))for(const [boss,area,floor,x,y] of m.bosses||[]){
      list.push({type:'minor',icon:'skull',color:'rose',x,y,floor,name:boss+' · '+area,tip:'Приблизительная зона возможного появления. Босс может уйти за её пределы.'})
    }
    for(const k of ['keys','padlocks'])if(on.has(k))for(const [name,x,y,floor,tip] of m[k])list.push({type:'minor',color:'gold',icon:'key-round',name,x,y,floor,tip})
    if(on.has('stairs'))for(const [a,x,y,b,u,v,name] of m.stairs){
      const down=floor===String(b)
      list.push({type:'minor',color:'blue',icon:down?'arrow-down':'arrow-up',name,x:down?u:x,y:down?v:y,floor:down?b:a,to:down?a:b,tip:'Переход на уровень «'+m.floors[down?a:b]+'».'})
    }
    if(on.has('switches'))for(const [name,x,y,floor] of m.switches)list.push({type:'minor',color:'orange',icon:'zap',x,y,floor,name,tip:'Кнопка или рычаг на этом этаже.'})
    for(const [k,,icon,color] of layers)if(on.has(k)&&poi[k]){
      const groups=new Map()
      for(const [x,y,z,name] of poi[k]){
        if(!enabled({floor:z})||x*zoom+tx<-30||y*zoom+ty<-30||x*zoom+tx>viewport.clientWidth+30||y*zoom+ty>viewport.clientHeight+30)continue
        const cell=Math.floor(x*zoom/35)+':'+Math.floor(y*zoom/35)+':'+z
        const group=groups.get(cell)
        if(group){group.total++;group.names.add(name);continue}
        groups.set(cell,{type:'minor',color,icon,x,y,floor:z,name,names:new Set([name]),total:1})
      }
      for(const p of groups.values()){
        p.tip=k==='loose'?'Возможное появление предмета вне контейнера.':['scavs','raiders','guards'].includes(k)?'Возможное место появления. Противник бывает здесь не в каждом рейде.':k==='spawns'?'Возможное место старта.':'Возможное место появления контейнера.'
        if(p.total>1){
          p.name=[...p.names].slice(0,3).join(', ')+' × '+p.total
          p.tip+=' Приблизь карту, чтобы разделить близкие точки.'
        }
        list.push(p)
      }
    }
    return list.filter(enabled)
  }
  function renderPins(view){
    const {zoom,tx,ty,floor,viewport,path,pins}=view
    const active=pins.contains(document.activeElement)&&document.activeElement.matches(':focus-visible')?document.activeElement.dataset.goal:null
    const positions=[]
    let content='',anchors=''
    for(const p of getMarkers(view)){
      const x=tx+p.x*zoom,y=ty+p.y*zoom
      if(x< -80||y< -80||x>viewport.clientWidth+80||y>viewport.clientHeight+80)continue
      const big=p.type==='quest'||p.type==='step'||p.custom
      const i=markers.push(p)-1
      const size=p.type==='variant'?5:big?(split()?26:mobile()?30:36):split()?20:24
      let left=x,top=y
      if(p.type!=='variant'){
        for(let k=0;k<110&&positions.some(([a,b,s])=>Math.hypot(a-left,b-top)<(s+size)/2+4);k++){
          const r=10+Math.sqrt(k)*9
          left=x+r*Math.cos(k*2.4);top=y+r*Math.sin(k*2.4)
        }
        if(split()&&x>=0&&y>=0&&x<=viewport.clientWidth&&y<=viewport.clientHeight){
          left=Math.max(size/2+1,Math.min(viewport.clientWidth-size/2-1,left))
          top=Math.max(size/2+1,Math.min(viewport.clientHeight-size/2-1,top))
        }
        positions.push([left,top,size])
        if(Math.hypot(left-x,top-y)>5)anchors+=`<path d="M${x} ${y}L${left} ${top}"/><circle cx="${x}" cy="${y}" r="2"/>`
      }
      const label=escapeText(p.name)+' · '+floorLabel(m,p)
      const state=isGoal(p)?`role="switch" aria-checked="${finished(p)}" data-goal="${p.id}"`:''
      content+=`<button class="pin ${p.type} ${p.color}${p.custom?' own':''}${skipped.has(p.id)?' skipped':''}${p.transit?' transit':''}" style="left:${left}px;top:${top}px;width:${size}px;height:${size}px" ${state} aria-label="${label}" data-action="pin" data-id="${i}">${p.number||(p.icon?icon(p.icon,big?19:15):p.type==='quest'?'?':'')}${p.total>1?'<em>'+p.total+'</em>':''}${big&&m.floors.length>1&&floor==='all'?'<em>'+ (floorLabel(m,p)==='Улица'?'У':m.short[p.floor])+'</em>':''}${p.limit?'<small>'+counts[p.id]+'/'+p.limit+'</small>':''}</button>`
    }
    path.insertAdjacentHTML('beforeend','<g class="anchors">'+anchors+'</g>')
    pins.innerHTML=content
    if(active)pins.querySelector(`[data-goal="${active}"]`)?.focus({preventScroll:true})
  }
  function paint(view){
    const {zoom,tx,ty,base,floor}=view
    view.enabled=p=>floor==='all'||p.floor===Number(floor)
    base.style.transform=`translate(${tx}px,${ty}px)`
    base.dataset.floor=floor
    const visible=floor==='all'?m.main:Number(floor)
    const svg=base.querySelector('.planDrawing')
    if(svg){
      svg.setAttribute('width',m.width*zoom)
      svg.setAttribute('height',m.height*zoom)
      const ground=svg.querySelector('[data-ground]'),overlay=svg.querySelector('[data-floor-image]')
      const single=Number(ground.dataset.ground)===visible
      ground.style.opacity=single?'1':m.id==='interchange'?'.56':'.14'
      overlay.style.display=single?'none':''
      if(!single&&overlay.dataset.floorImage!==String(visible)){
        overlay.dataset.floorImage=visible
        overlay.setAttribute('href',`./assets/plan-${m.id}-${visible}.svg`)
      }
    }
    base.classList.toggle('detail',zoom>2.25)
    const labels=base.querySelector('.labels')
    if(labels){
      if(labels.dataset.floor!==floor){labels.innerHTML=drawLabels(m,floor);labels.dataset.floor=floor}
      labels.style.setProperty('--label-size',18/zoom+'px')
      labels.style.setProperty('--label-stroke',Math.min(1.9,3/zoom)+'px')
      labels.style.display=on.has('labels')?'':'none'
    }
    renderPath(view);renderPins(view)
  }
  function refresh(){
    if(paused)return
    cancelAnimationFrame(frame)
    frame=requestAnimationFrame(()=>{
      if(paused)return
      const w=viewport.clientWidth,h=viewport.clientHeight
      tx=Math.min(w-50,Math.max(50-m.width*zoom,tx))
      ty=Math.min(h-50,Math.max(50-m.height*zoom,ty))
      hideTip();markers=[]
      viewport.classList.toggle('split',split())
      if(split()){
        pins.replaceChildren();path.replaceChildren()
        for(const view of sheets.layout(art,route,resetSheets))paint(view)
        resetSheets=false
      }else{
        for(const v of sheets.views){v.pins.replaceChildren();v.path.replaceChildren()}
        paint({zoom,tx,ty,floor,viewport,base,path,pins})
      }
      if($('#floorChoice'))$('#floorChoice').value=split()?'all':floor
      for(const b of document.querySelectorAll('#floors button'))b.setAttribute('aria-pressed',String(b.dataset.id===floor))
      const size=[1,2,5,10,20,50,100,200,500].filter(d=>d*m.units*zoom<118).at(-1)??1
      $('#scale').style.width=size*m.units*zoom+'px';$('#scale').textContent=size+' м'
      $('#pick').innerHTML=picking?(picking==='point'?'Нажми на место для новой точки':'Выбери этаж и нажми на место старта')+' <button data-action="escape">Отмена</button>':''
      viewport.classList.toggle('picking',!!picking)
    })
  }
  function placeNear(el,x,y,gap){
    const w=viewport.clientWidth,h=viewport.clientHeight
    const left=Math.max(9,Math.min(w-el.offsetWidth-9,x-el.offsetWidth/2))
    const up=y-gap-el.offsetHeight
    const top=up>=8?up:y+gap
    el.style.left=left+'px'
    el.style.top=Math.max(8,Math.min(h-el.offsetHeight-8,top))+'px'
  }
  function describe(p){
    const q=chosen().find(q=>q.id===p.q)
    const kind=p.custom?'Моя точка':q?.name||(p.to!=null||p.transit?'Переход':m.exits.some(e=>e.id===p.id)?'Выход':'')
    const info=p.custom?passageText(p):p.tip
    return `<span class="caption">${kind?kind+' · ':''}${floorLabel(m,p)}</span>
      <h3>${escapeText(p.name)}</h3>${p.limit?'<span class="caption">'+p.area+' · '+counts[p.id]+' / '+p.limit+'</span>':''}${info?'<p>'+info+'</p>':''}`
  }
  let hovered=null
  function hideTip(){
    hovered?.removeAttribute('aria-describedby')
    hovered=null
    tip.hidden=true
  }
  function showTip(pin){
    if(!pin||pin===hovered||picking||!editor.hidden)return
    const p=markers[pin.dataset.id]
    if(!p)return
    hideTip()
    hovered=pin
    pin.setAttribute('aria-describedby','pinTip')
    tip.className=p.color
    const action=p.limit?'<div class="tipAction">Нажми, чтобы изменить счётчик</div>':isGoal(p)?`<div class="flex tipAction">${check(finished(p))}${finished(p)?'Выполнено · Нажми, чтобы вернуть':'Нажми, чтобы выполнить'}</div>`:''
    tip.innerHTML=describe(p)+action+(p.custom?'<small>ПКМ · Изменить или удалить</small>':'')
    tip.hidden=false
    const box=pin.getBoundingClientRect(),rect=viewport.getBoundingClientRect()
    placeNear(tip,box.left-rect.left+box.width/2,box.top-rect.top+box.height/2,pin.offsetWidth/2+14)
  }
  viewport.onpointerover=e=>{if(e.pointerType!=='touch')showTip(e.target.closest('.pin'))}
  viewport.onpointerout=e=>{if(hovered&&!hovered.contains(e.relatedTarget))hideTip()}
  viewport.onfocusin=e=>{if(e.target.matches('.pin:focus-visible'))showTip(e.target)}
  viewport.onfocusout=hideTip
  function show(p){
    if(!p)return
    hideTip()
    popup=p
    const quest=chosen().find(q=>q.id===p.q)
    card.hidden=false
    card.innerHTML=`<button class="minimal" data-action="dismiss" aria-label="Закрыть">${icon('x',17)}</button>${describe(p)}${quest?`<a class="wiki" target="_blank" rel="noopener noreferrer" href="${escapeText(wikiLink(quest))}">${quest.wiki?'Квест на Fandom':'Поиск на Fandom'} ${icon('arrow-up-right',14)}</a>`:''}${counter(p,counts,skipped)}
      <div class="flex">${isGoal(p)?`<button class="secondary" role="switch" aria-checked="${finished(p)}" data-action="${p.custom?'togglePoint':'done'}" data-id="${p.id}">${check(finished(p))} Выполнено</button>`:''}
      ${p.custom?`<button class="secondary" data-action="editPoint" data-id="${p.id}">Изменить</button>`:''}
      ${p.to!=null||floor!==String(p.floor)?`<button class="secondary" data-action="goto">${icon('layers',16)}${m.floors[p.to??p.floor]}</button>`:''}
      ${m.exits.some(e=>e.id===p.id)&&selectedPoints().length?'<button class="secondary" data-action="finish">Завершить здесь</button>':''}</div>`
  }
  function dismiss(){popup=null;card.hidden=true;closeEditor();hideTip()}
  function statusChanged(id){
    if(done.has(id))skipped.delete(id)
    const current=popup?.id===id?custom.find(p=>p.id===id)??popup:null
    dismiss()
    rebuild()
    if(current)show(current)
  }
  function togglePoint(id){
    const point=custom.find(p=>p.id===id)
    if(!point)return
    point.finished=!point.finished
    saveCustom()
    statusChanged(id)
  }
  function action(a,id,e){
    switch(a){
      case 'panel':root.classList.toggle('closed');break
      case 'door':{
        const [name,x,y,floor,tip]=m.keys[id]
        const door={name,x,y,floor,tip,type:'minor',color:'gold'}
        focus(door);show(door);break
      }
      case 'floor':dismiss();floor=id;if(m.bounds&&!split())fit();else refresh();sync();break
      case 'fitSheet':dismiss();sheets.fit(sheets.views[id]);refresh();break
      case 'details':if(expanded.has(id))expanded.delete(id);else expanded.add(id);renderPanel();break
      case 'hideAll':hidden=hidden.size?new Set():new Set(chosen().map(q=>q.id));dismiss();rebuild();break
      case 'hide':if(hidden.has(id))hidden.delete(id);else hidden.add(id);dismiss();rebuild();break
      case 'routeTab':tab=id;renderPanel();break
      case 'exit':finish=m.exits.find(p=>p.id===id);rebuild(routing);break
      case 'pace':paceDialog();break
      case 'jump':side.querySelector(`[data-section="${id}"]`).scrollIntoView({block:'start'});break
      case 'transit':{
        const p=m.exits.find(p=>p.id===id)
        focus(p);show(p);break
      }
      case 'skip':
        if(skipped.has(id))skipped.delete(id);else skipped.add(id)
        dismiss();rebuild();break
      case 'keySpawn':if(mutedKeys.has(id))mutedKeys.delete(id);else mutedKeys.add(id);dismiss();renderPanel();refresh();sync();break
      case 'layer':if(on.has(id))on.delete(id);else on.add(id);dismiss();renderPanel();refresh();sync();break
      case 'fit':dismiss();fit(true);break
      case 'full':
        if(document.fullscreenElement)document.exitFullscreen()
        else document.documentElement.requestFullscreen().catch(()=>notify('Полный экран недоступен'))
        break
      case 'plus':changeZoom(1.35);break
      case 'minus':changeZoom(1/1.35);break
      case 'pin':{
        const p=markers[Number(id)]
        if(!isGoal(p)||p.limit||e.pointerType==='touch'||e.shiftKey){show(p);break}
        dismiss()
        if(p.custom)togglePoint(p.id)
        else toggleDone(p.id)
        const current=p.custom?custom.find(v=>v.id===p.id):p
        if(!on.has('finished')&&finished(current))show(current)
        break
      }
      case 'pickPoint':
        dismiss();picking='point'
        if(mobile())root.classList.add('closed')
        refresh();break
      case 'editPoint':{
        const p=custom.find(p=>p.id===id)
        if(mobile())root.classList.add('closed')
        if(p){focus(p);openEditor(p.x,p.y,p)}
        break
      }
      case 'togglePoint':togglePoint(id);break
      case 'deletePoint':
        custom=custom.filter(p=>p.id!==id)
        dismiss();saveCustom();rebuild();break
      case 'focus':{
        const p=points().concat(custom).find(p=>p.id===id)
        hidden.delete(p.q);if(finished(p))on.add('finished')
        renderPanel();focus(p);show(p);break
      }
      case 'goto':{
        const p=popup
        if(p.to!=null){floor=String(p.to);dismiss();refresh();sync()}
        else focus(p)
        break
      }
      case 'dismiss':dismiss();break
      case 'escape':picking=false;dismiss();refresh();break
      case 'finish':finish=m.exits.find(e=>e.id===popup.id);dismiss();routing=true;tab='steps';rebuild(true);break
      case 'route':routing=!routing;tab=routing?'steps':'quests';picking=false;dismiss();rebuild(routing)
        if(!routing){if(!split())floor='all';else resetSheets=true;fit();sync()}
        else if(mobile())root.classList.add('closed')
        break
      case 'start':picking='start';dismiss();if(split())refresh();else if(m.id==='interchange'&&(floor==='1'||floor==='2'))fit();else fit(true);if(mobile())root.classList.add('closed');break
      case 'unset':start=null;picking=false;rebuild(true);break
      case 'step':{
        const s=route.steps[Number(id)]
        if(s.stop){focus(s.stop);show(s.stop)}
        else{dismiss();focus({floor:s.to,x:s.end[0],y:s.end[1]});notify(m.stairs[s.stairs][6]+' → '+m.floors[s.to])}
        break
      }
    }
  }

  function closeEditor(){editor.hidden=true;draft.hidden=true}
  function passageText(p){
    if(m.estimated)return 'Приблизительное положение на схеме.'
    const meters=Math.round(p.distance/m.units)
    return meters?'До ближайшего прохода ≈ '+meters+' м. Путь рассчитан до прохода.':'Точка на пути движения.'
  }
  function worldPoint(x,y){
    if(split()){
      const view=sheets.at(x,y)
      if(!view)return []
      return [(x-view.viewport.offsetLeft-view.tx)/view.zoom,(y-view.viewport.offsetTop-view.ty)/view.zoom,Number(view.floor)]
    }
    const u=(x-tx)/zoom,v=(y-ty)/zoom
    return [u,v,floor==='all'?defaultFloor(m,u,v):Number(floor)]
  }
  function openEditor(x,y,marker,selectedFloor){
    if(!Number.isFinite(x+y))return
    if(!graph){notify('Карта ещё загружается');return}
    const editing=marker?.custom
    if(!editing&&custom.length>=maxWaypoints){notify('Можно добавить до '+maxWaypoints+' своих точек');return}
    dismiss()
    if(picking){picking=false;refresh()}
    x=Math.round(x);y=Math.round(y)
    const z=marker?.floor??selectedFloor
    const fallback='Лут '+(nextId+1)
    editor.innerHTML=`<div class="between"><b class="flex"><span class="violet">${icon('map-pin',18)}</span>${editing?'Моя точка':'Новая точка'}</b>
      <button type="button" class="minimal" data-action="dismiss" aria-label="Закрыть">${icon('x',17)}</button></div>
      <label>Название<input id="pointName" maxlength="48" autocomplete="off" placeholder="${fallback}"></label>
      <label>Уровень<select id="pointLevel">${m.floors.map((name,i)=>`<option value="${i}" ${z===i?'selected':''}>${name}</option>`).join('')}</select></label>
      <p class="caption" role="status"></p><div class="flex">${editing?`<button type="button" data-action="deletePoint" data-id="${marker.id}" class="secondary" aria-label="Удалить точку">${icon('trash-2',17)}</button>`:''}
      <button type="submit" class="primary">${icon(editing?'check':'plus',17)}${editing?'Сохранить':'Добавить в маршрут'}</button></div>`
    editor.hidden=false
    draft.hidden=false
    const input=$('#pointName'),level=$('#pointLevel'),message=editor.querySelector('p'),submit=editor.querySelector('[type=submit]')
    input.value=(marker?.name??'').slice(0,48)
    let snap
    function preview(){
      snap=x>=0&&y>=0&&x<=m.width&&y<=m.height?nearestPassage(graph,x,y,Number(level.value)):null
      submit.disabled=!snap
      message.textContent=snap?passageText(snap):'Рядом нет прохода. Смени этаж или выбери другое место.'
      message.classList.toggle('orange',!snap)
      const view=split()?sheets.views[level.value]:null
      const u=view?view.viewport.offsetLeft+view.tx+x*view.zoom:x*zoom+tx
      const v=view?view.viewport.offsetTop+view.ty+y*view.zoom:y*zoom+ty
      draft.style.left=u+'px';draft.style.top=v+'px'
      placeNear(editor,u,v,19)
    }
    level.onchange=preview
    preview();input.focus({preventScroll:true});input.select()
    editor.onsubmit=e=>{
      e.preventDefault()
      if(!snap||editor.hidden)return
      const point={custom:true,x,y,floor:Number(level.value),name:input.value.trim()||fallback,...snap}
      if(editing)Object.assign(custom.find(p=>p.id===marker.id),point)
      else custom.push({...point,id:'via-'+nextId++,finished:false})
      if(floor!=='all'&&!split())floor=String(point.floor)
      saveCustom();dismiss();rebuild()
      notify(editing?'Точка сохранена':'Точка добавлена в маршрут')
    }
  }
  root.onpointerdown=e=>{if(!editor.hidden&&!editor.contains(e.target))closeEditor()}
  viewport.oncontextmenu=e=>{
    e.preventDefault()
    if(e.target.closest('.sheetBar'))return
    const pin=e.target.closest('.pin')
    const marker=pin&&markers[pin.dataset.id]
    const [u,v,f]=worldPoint(...local(e))
    openEditor(marker?.x??u,marker?.y??v,marker,f)
  }
  const pointers=new Map()
  let moved=false,dist=0,dragView=null
  const local=e=>{const r=viewport.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  viewport.onwheel=e=>{e.preventDefault();changeZoom(Math.exp(-Math.sign(e.deltaY)*.18),...local(e))}
  viewport.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('button,.grip'))return
    if(!pointers.size){moved=false;dragView=split()?sheets.at(...local(e)):null}
    viewport.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,local(e))
    if(pointers.size===2)dist=pinch()
  }
  function pinch(){
    const [[a,b],[c,d]]=pointers.values()
    return Math.max(1,Math.hypot(a-c,b-d))
  }
  viewport.onpointermove=e=>{
    const last=pointers.get(e.pointerId)
    if(!last)return
    const [x,y]=local(e),dx=x-last[0],dy=y-last[1]
    if(!moved&&Math.hypot(dx,dy)<4)return
    moved=true;initial=false;pointers.set(e.pointerId,[x,y])
    if(pointers.size===2){
      const v=pinch(),[[a,b],[c,d]]=pointers.values()
      changeZoom(v/dist,(a+c)/2,(b+d)/2);dist=v
    }else if(dragView){dragView.tx+=dx;dragView.ty+=dy;dragView.auto=false;refresh()}
    else{tx+=dx;ty+=dy;refresh()}
  }
  viewport.onpointercancel=e=>pointers.delete(e.pointerId)
  viewport.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||moved)return
    dismiss()
    if(picking){
      const [u,v,f]=worldPoint(...local(e))
      if(f==null)return
      if(picking==='point'){openEditor(u,v,null,f);return}
      const snap=graph&&nearestPassage(graph,u,v,f)
      if(!snap){notify('Выбери проход на нужном этаже');return}
      start=makeStart(snap.node);picking=false;rebuild(true)
    }
  }
  const makeStart=index=>({id:'start',name:'Старт',node:index,x:graph.nodes[index][0],y:graph.nodes[index][1],floor:graph.nodes[index][2]})
  let lastW=viewport.clientWidth,lastH=viewport.clientHeight
  const observer=new ResizeObserver(()=>{
    const w=viewport.clientWidth,h=viewport.clientHeight
    if(initial)fit()
    else{tx+=(w-lastW)/2;ty+=(h-lastH)/2;refresh()}
    lastW=w;lastH=h
  })
  observer.observe(viewport)
  renderPanel();fit()
  drawing(m).then(svg=>{
    if(paused)return
    art=svg;base.innerHTML=svg
    for(const v of sheets.views)v.base.innerHTML=svg
    refresh()
  }).catch(()=>notify('Не удалось загрузить план этажей'))
  const ready=m.estimated?Promise.resolve(null):fetch('./assets/'+(m.base==='the-lab'?'lab':m.id)+'.graph.json').then(r=>r.json())
  ready.then(data=>{
    if(paused)return
    graph=prepare(m,data)
    custom=decodePoints(savedPoints,m,graph)
    nextId=custom.length
    if(graph.estimated&&params.has('start')){
      const [x,y,f]=params.get('start').split(',').map(Number)
      if([x,y,f].every(Number.isFinite)){
        const snap=nearestPassage(graph,x,y,f)
        if(snap)start=makeStart(snap.node)
      }
    }else if(params.has('start')&&graph.nodes[+params.get('start')])start=makeStart(+params.get('start'))
    const savedFloor=floor
    rebuild(routing)
    floor=savedFloor;refresh();sync()
  }).catch(()=>notify('Не удалось загрузить граф проходов'))
  return {
    action,
    selectionChanged(id,added){
      hidden.delete(id)
      if(added)expanded.add(id)
      else{
        expanded.delete(id)
        for(const p of m.quests.find(q=>q.id===id).points)skipped.delete(p.id)
      }
      dismiss();rebuild()
    },
    update:statusChanged,
    destroy(){paused=true;disposeResize();sheets.destroy();observer.disconnect();cancelAnimationFrame(frame);root.onpointerdown=null;root.className=''},
    serialize(p){
      if(mutedKeys.size)p.set('muteKeys',[...mutedKeys].join(','))
      if(floor!=='all')p.set('floor',floor)
      if(hidden.size)p.set('hide',[...hidden].join(','))
      if(skipped.size)p.set('skip',[...skipped].join(','))
      if([...on].join(',')!==defaultLayers)p.set('layers',[...on].join(','))
      for(const value of graph?custom.map(encodePoint):savedPoints)p.append('via',value)
      if(routing)p.set('route','1')
      if(start)p.set('start',graph.estimated?graph.nodes[start.node].join(','):start.node)
      if(finish)p.set('exit',finish.id)
    }
  }
}
