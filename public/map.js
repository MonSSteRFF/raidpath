import {txt,translate,english,accessLabel} from './i18n.js'
import {findExit} from './season-map.js'
import {botZones,enemyLayers} from './pve.js'
import {heatGradient} from './heat.js'
import {visibleExit,spawnGroups,spawnLayer,filterGroups,setGroup} from './layers.js'
import {initPanelResize} from './resize.js'
import { bossZones,renderPanelUI } from './ui.js'
import { prepare,applyCorrections,routeGoals,distanceLeft } from './routing.js'
import {ticketPairs} from './ticket.js'
import { icon,$,notify,floorLabel,get,set,showModal } from './shared.js'
import { defaultPace,paceFields,validPace,travelTime,duration } from './pace.js'
import { nearestPassage,defaultFloor,savedFloor,encodePoint,decodePoints,maxWaypoints,escapeText } from './waypoints.js'
import {scene,renderer,paintPaths,paintPins,markerOf,regionOf} from './canvas.js'
import {project,unproject,dimensions,routeBounds} from './projection.js'
import {itinerary,moveStop,addLoot,comparePaths,balance,roomTime} from './raid.js'
import {correctionEditor} from './corrections.js'
import {exitLabel,exitActions,addExitDoors} from './extraction.js'
import { floorSheets } from './sheets.js'

const isGoal=p=>p?.q||p?.custom
export function mountMap({map:m,root,chosen,points,done,counts,completed,toggleDone,sync,params}){
  addExitDoors(m)
  const spawns=spawnGroups(m)
  const poi=enemyLayers(m),groups=filterGroups(m,poi,bossZones(m).length),openGroups=new Set()
  const layers=groups.flatMap(group=>group.rows)
  const ship=m.id==='icebreaker',homeFloor=ship?String(m.main):'all'
  const defaultLayers='pmc,scav,transits'+(spawns.length?',keySpawns':'')+(ship||m.id==='lab'||m.id==='end-of-the-line'||m.id==='terminal'?',keys':'')
  let floor=m.floors.length>1&&[...m.floors.map((_,i)=>String(i)),'split'].includes(params.get('floor'))?params.get('floor'):homeFloor
  const split=()=>floor==='split'
  let hidden=new Set((params.get('hide')||'').split(',').filter(q=>chosen().some(t=>t.id===q)))
  const on=new Set((params.get('layers')??defaultLayers).split(',').flatMap(k=>k==='exits'?['pmc','scav']:[k]).filter(k=>layers.some(row=>row.key===k)))
  const expanded=new Set(chosen().map(q=>q.id))
  if(params.get('layers')?.split(',').includes('enemy'))on.add(m.bosses?'bosses':'raiders')
  const bossNames=[...new Set(bossZones(m).map(zone=>zone.boss))]
  const requestedBosses=params.get('bosses')?.split(',').filter(name=>bossNames.includes(name))
  const shownBosses=new Set(on.has('bosses')?(requestedBosses?.length?requestedBosses:bossNames):[])
  function allBosses(enabled){
    shownBosses.clear()
    if(enabled)for(const boss of bossNames)shownBosses.add(boss)
  }
  const skipped=new Set((params.get('skip')||'').split(',').filter(Boolean))
  const mutedKeys=new Set((params.get('muteKeys')||'').split(',').filter(k=>spawns.some((_,i)=>spawnLayer(i)===k)))
  const areas=botZones(m)
  const division=m.division&&{bosses:m.division}
  let mode=params.get('mode')==='safe'?'safe':'short',heat=params.get('heat')==='1'
  let tab=history.state?.tab||'filters'
  const savedPace=get('pace',null)
  let pace=validPace(savedPace)?savedPace:defaultPace
  let start=null,graph,route,paused=false,comparison=null
  let exits=[...new Set(params.getAll('exit').map(id=>findExit(m,id)).filter(Boolean))]
  let order=(params.get('order')||'').split(',').filter(Boolean)
  const visited=new Set((params.get('visited')||'').split(',').filter(Boolean))
  const excludedLoot=new Set((params.get('omitLoot')||'').split(',').filter(id=>/^loot-[a-z]+-\d+$/.test(id)))
  let loot=params.get('loot')==='1'
  let remaining=params.has('minutes')?Math.min(180,Math.max(0,Number(params.get('minutes'))||0)):35
  let deadline=0,ticker
  function stopTimer(){
    clearInterval(ticker)
    deadline=0
  }
  function clockTick(){
    const minutes=Math.max(0,Math.ceil((deadline-Date.now())/60000))
    if(minutes===remaining)return
    remaining=minutes
    if(!remaining)stopTimer()
    // Time only decreases. Re-evaluate the expensive candidates when the
    // current detours no longer fit, never on a pan or every clock tick.
    if(route&&loot&&route.stops.some(p=>p.loot)&&
      travelTime(distanceLeft(route,finished),pace).seconds+searchTime()+reserve*60>remaining*60){
      rebuild(false,{autoFitSheets:false})
    }else{renderPanel();sync()}
  }
  let reserve=get('raidReserve',10)
  const tail=()=>exits.flatMap(exit=>[...exitActions(m,exit).map(point=>{
    if(graph.estimated)return point
    const snap=nearestPassage(graph,point.x,point.y,point.floor)
    if(!snap)throw Error(txt("Для точки не найден проход"))
    return {...point,...snap}
  }),exit])
  let routing=params.get('route')==='1',picking=false,popup=null,goal=null
  let zoom=1,tx=0,ty=0,initial=true,frame,zoomTimer,revision=0,dirty=true,resetSheets=true
  const storageKey=m.id+'-waypoints'
  // Old ship coordinates were measured from the stern in portrait orientation.
  const restoreShip=value=>value.replace(/^(\d+),(\d+),/,(_,x,y)=>y+','+(m.height-x)+',')
  if(ship&&!get('landscapeDecks',false)){
    set(storageKey,get(storageKey,[]).map(restoreShip))
    set('landscapeDecks',true)
  }
  const legacy=ship&&!params.has('decks')
  const savedPoints=params.has('via')?params.getAll('via').map(v=>legacy?restoreShip(v):v):get(storageKey,[])
  let custom=[],nextId=0
  const access=['keys','padlocks','switches'].flatMap(kind=>m[kind].map(([name,x,y,floor,tip],index)=>({
    type:'minor',access:kind,index,name:accessLabel(name),x,y,floor,tip:tip||(kind==='switches'?txt("Кнопка или рычаг на этом этаже."):''),
    color:kind==='switches'?'orange':'gold',icon:kind==='switches'?'zap':'key-round'
  })))
  // The KIBA gate has two keys at the same coordinates. Preserve which
  // card was selected, including when a link opens in the other language.
  function autoName(place,name){
    const row=m[place.access][place.index],source=row.sourceName||row[0]
    return [source,accessLabel(source,false),translate(source)].some(value=>value.slice(0,48)===name)
  }
  function bindAccess(p,place){
    const matches=access.filter(v=>v.x===p.x&&v.y===p.y&&v.floor===p.floor)
    p.place=matches.find(v=>v.access===place?.access&&v.index===place.index)||
      matches.find(v=>autoName(v,p.name))||matches[0]
    if(p.place&&autoName(p.place,p.name))p.name=p.place.name.slice(0,48)
    return p
  }
  function accessGoal(p){
    const place=p.access?p:p.place
    if(!place)return p
    const saved=p.custom?p:custom.find(v=>v.place===place)
    return {...place,...saved,accessName:place.name}
  }
  const finished=p=>p.custom?p.finished:p.q?done.has(p.id):visited.has(p.id)
  // Only keep completed stops that belong to this particular open route.
  const trail=new Set(routing&&params.get('trail')?params.get('trail').split(','):[])
  const guide=m.quests.find(q=>q.chapters)
  const initialChapter=Number(params.get('raid'))
  let chapter=guide?.chapters[initialChapter-1]?initialChapter:guide?.points.find(p=>!finished(p))?.chapter||1
  const visibleGoals=()=>routeGoals(points().filter(p=>!hidden.has(p.q)&&(!p.chapter||p.chapter===chapter))).concat(custom)
  const selectedPoints=()=>visibleGoals().filter(p=>!finished(p)&&!skipped.has(p.id))
  // The Ticket and its walkthrough share two objectives. Skip either copy
  // once, including when a second version is selected later in the raid.
  function reconcileSkipped(){
    const available=new Set(points().filter(p=>!p.unlocated).concat(custom).map(p=>p.id))
    if(m.id==='terminal')for(const pair of ticketPairs){
      if(pair.some(id=>skipped.has(id)))for(const id of pair)skipped.add(id)
    }
    for(const id of skipped)if(!available.has(id))skipped.delete(id)
  }
  function toggleSkip(id){
    const ids=(m.id==='terminal'&&ticketPairs.find(pair=>pair.includes(id)))||[id]
    const returning=skipped.has(id)
    for(const key of ids){
      if(returning)skipped.delete(key)
      else skipped.add(key)
    }
    reconcileSkipped()
    // Restoring an already completed stop must bring back its green leg.
    if(returning&&routing)for(const p of visibleGoals()){
      if(ids.includes(p.id)&&finished(p))trail.add(p.id)
    }
    dismiss()
    rebuild(returning&&routing&&!route)
  }
  const saveCustom=()=>set(storageKey,custom.map(encodePoint))
  const mobile=()=>window.innerWidth<=780
  root.innerHTML=`<aside id="side"></aside><div id="mapView">
    <div id="viewport"><div id="base" class="art">${scene}</div></div>
    ${m.id==='interchange'?`<div class="compass"><b>${txt("С")}</b><svg width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" stroke="#99a29f" stroke-dasharray="1 4.24" stroke-width="4" fill="#12161999"/><path fill="#d7e2de" d="M5 24 28 18 23 24 28 30Z"/><path fill="#89958f" d="M23 24 36 22 36 26Z"/></svg></div>`:''}
    <div id="riskScale" hidden><b>${txt("Риск PvE")}</b> ${txt("Низкий")} <i style="background:${heatGradient}"></i> ${txt("Высокий")}${ship||m.id==='the-labyrinth'?`<em></em> ${txt("Критический")}`:''}</div>
    <div class="credit"><span id="scale"></span><button data-action="about">Tarkov Map Pro · Tarkov.dev</button></div>
    <button id="mobileRoute" class="primary" data-action="route"></button>
    <div id="pick"></div><div id="popup" hidden></div>
    <div id="pinTip" hidden role="tooltip"></div>
    <div id="draftPin" hidden></div><form id="pointEditor" hidden aria-label="${txt("Своя точка")}"></form></div>`
  const side=$('#side'),viewport=$('#viewport'),base=$('#base'),path=$('#base .paths'),pins=$('#base .pins'),card=$('#popup')
  const tip=$('#pinTip'),editor=$('#pointEditor'),draft=$('#draftPin')
  path.id='path';pins.id='pins'
  const main={base,path,pins,viewport}
  let accent=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  const theme=new MutationObserver(()=>{
    const next=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
    if(next!==accent){accent=next;refresh()}
  })
  theme.observe(document.documentElement,{attributes:true,attributeFilter:['style']})
  const canvas=renderer(m,refresh,schedule,(ctx,view)=>{
    const bosses=on.has('bosses')?bossZones(m,view.floor).filter(p=>shownBosses.has(p.boss)):[]
    if(division&&on.has('division'))bosses.push(...bossZones(division,view.floor))
    if(on.has('bots'))bosses.push(...areas.filter(view.enabled))
    for(const zone of bosses){
      if(!zone.localized){
        zone.name=zone.name.split(' · ').map(s=>s.split(', ').map(txt).join(', ')).join(' · ')
        zone.tip=txt(zone.tip)
        zone.localized=true
      }
    }
    paintPaths(ctx,m,view,{route,bosses,heat,selected:selectedPoints(),graph,accent,finished,comparison})
    edits.paint(ctx,view)
    paintPins(ctx,m,view,getMarkers(view,bosses),{accent,counts,skipped,finished,mobile:mobile()})
  })
  const sheets=floorSheets(viewport,m,refresh,canvas.release,params)
  const edits=correctionEditor({map:m,viewport,worldPoint,refresh,dismiss,apply:records=>{
    applyCorrections(graph,records)
    rebuild(false,{autoFitSheets:false})
  }})
  const disposeResize=initPanelResize(root,m)
  root.className=mobile()?'closed':''
  const center=(x,y)=>{tx=viewport.clientWidth/2-x*zoom;ty=viewport.clientHeight/2-y*zoom}
  const fit=(full=false)=>{
    if(split()&&full){resetSheets=true;refresh();return}
    const w=viewport.clientWidth,h=viewport.clientHeight
    const bounds=!full&&m.bounds?.[Number(floor)]
    const dims=full?dimensions(m):dimensions(m,...(bounds?bounds.slice(2):m.fit))
    zoom=Math.min((w-32)/dims[0],(h-(mobile()?115:58))/dims[1])
    center(...project(m,...(full?[m.width/2,m.height/2]:bounds||m.center)))
    ty-=mobile()?34:8
    initial=!full
    refresh()
  }
  function revealSheet(level){
    if(sheets.hidden.has(String(level))){
      sheets.toggle(String(level))
      renderPanel()
      sheets.layout(scene,route)
      refresh();sync()
    }
    return sheets.byFloor(level)
  }
  function focus(p){
    if(mobile())root.classList.add('closed')
    if(split()&&sheets.views.length){revealSheet(p.floor);sheets.focus(p);refresh();sync();return}
    floor=String(p.floor);initial=false
    zoom=Math.max(zoom,m.id==='lab'?2.15:2.9)
    center(...project(m,p.x,p.y));ty-=Math.min(80,viewport.clientHeight*.09)
    refresh();sync()
  }
  function changeZoom(factor,x,y){
    hideTip();closeEditor()
    if(split()){
      const target=sheets.at(x,y)
      if(target)sheets.zoomBy(target,factor,x,y)
      else if(x==null)for(const view of sheets.locked?sheets.views.slice(0,1):sheets.views)sheets.zoomBy(view,factor)
      zoomChanged();return
    }
    x??=viewport.clientWidth/2;y??=viewport.clientHeight/2
    const value=Math.max(.22,Math.min(34,zoom*factor))
    tx=x-(x-tx)*value/zoom;ty=y-(y-ty)*value/zoom;zoom=value
    initial=false;zoomChanged()
  }
  function zoomChanged(){
    clearTimeout(zoomTimer)
    zoomTimer=setTimeout(()=>{zoomTimer=null;schedule()},90)
    schedule()
  }
  function paceDialog(){
    if(!route)return
    const meters=distanceLeft(route,finished)
    showModal(txt("Время в пути"),`<form id="paceForm">
      <p>${txt("Старт с полной выносливостью. После спринта идёшь медленным шагом до полного восстановления и снова бежишь.")}</p>
      <div class="pacePreview" aria-live="polite"></div>
      <div class="paceFields">${paceFields.map(([key,label,,min,max,step])=>`<label>${label}<input type="number" inputmode="decimal" required name="${key}" min="${min}" max="${max}" step="${step}"></label>`).join('')}</div>
      <p class="hint">${txt("Ориентир для силы 0 и выносливости 0 без перегруза. Укажи свои замеры, если темп отличается. Бои, обыск и ожидание выхода в расчёт не входят.")}</p>
      <div class="between"><button type="button" class="link">${txt("Вернуть стандартные")}</button><button type="submit" class="primary">${txt("Сохранить")}</button></div>
    </form>`)
    const form=$('#paceForm'),preview=form.querySelector('.pacePreview')
    function read(){return Object.fromEntries(paceFields.map(([key])=>[key,form.elements[key].valueAsNumber]))}
    function update(){
      const current=read()
      const walk=form.elements.walkSpeed
      walk.setCustomValidity(current.walkSpeed>=current.runSpeed?txt("Шаг должен быть медленнее спринта"):'')
      if(!validPace(current)){preview.textContent=walk.validationMessage||txt("Проверь параметры движения");return}
      const t=travelTime(meters,current)
      preview.innerHTML=`<div class="between"><span>${Math.round(meters)} ${txt("м")}</span><strong>≈ ${duration(t.seconds)}</strong></div>
        <div class="between"><span>${txt("С запасом")} ${current.reserve}%</span><strong>${duration(t.budget)}</strong></div>
        <div class="caption">${txt("Бегом")} ${duration(t.running)} ${txt("· Шагом")} ${duration(t.walking)}</div>`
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
      rebuild()
    }
  }
  const searchTime=()=>roomTime(selectedPoints())+(route?.stops.reduce((s,p)=>s+(p.loot&&!finished(p)?p.search:0),0)||0)
  function renderPanel(){
    side.dataset.mode=tab
    const pending=selectedPoints()
    const left=route&&distanceLeft(route,finished)
    const time=route?travelTime(left,pace):null
    const meters=route?(trail.size?`${txt("Осталось")} `:'')+Math.round(left).toLocaleString(english?'en-US':'ru-RU')+` ${txt("м")}`:''
    const profile=paceFields.slice(0,4).every(([key])=>pace[key]===defaultPace[key])?txt("Сила 0 · Выносливость 0"):txt("Свой темп")
    $('#mobileRoute').innerHTML=routing?txt("Маршрут и фильтры")+(time?`<small>${meters} · ≈ ${duration(time.seconds)}</small>`:''):txt("Построить маршрут")
    $('#mobileRoute').dataset.action=routing?'panel':'route'
    const canRoute=!!(pending.length||start&&exits.length||exits.length>1)
    $('#mobileRoute').disabled=!canRoute&&!routing
    const search=searchTime()
    const free=balance(remaining,reserve,time?.seconds||0,search)
    renderPanelUI({map:m,tab,chosen:chosen(),pending,expanded,hidden,done,counts,completed,skipped,groups,openGroups,on,spawns,mutedKeys,start,exits,canRoute,comparison,loot,remaining,reserve,search,free,manual:order.length>0,
      omitted:visibleGoals().filter(p=>skipped.has(p.id)),locked:sheets.locked,hiddenSheets:sheets.hidden,bossNames,shownBosses,
      chapter,route,routing,mode,heat,custom,time,profile,meters,pace,action,finished,goal,toggleDone,visited,clockRunning:!!deadline,graphReady:!!graph})
  }
  function fitRoute(){
    if(!route?.stops.length)return
    const pts=routeBounds(m,route)
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
    zoom=Math.max(.25,Math.min(3.2,(viewport.clientWidth-128)/w,(viewport.clientHeight-225)/h))
    center(x+w/2,y+h/2);initial=false
  }
  function rememberTrail(){
    trail.clear()
    for(const p of route?.stops??[])if(finished(p))trail.add(p.id)
  }
  function compute(selectedMode,stops){
    const base=itinerary(graph,stops,start,tail(),selectedMode,order)
    if(!loot)return base
    const walk=travelTime(distanceLeft(base,finished),pace).seconds
    const free=balance(remaining,reserve,walk,roomTime(stops.filter(p=>!finished(p))))
    return addLoot(m,graph,base,selectedMode,pace,finished,free,excludedLoot)
  }
  function routePoints(){
    return visibleGoals().filter(p=>!skipped.has(p.id)&&(!finished(p)||trail.has(p.id)))
  }
  function rebuild(refit=false,{autoFitSheets=true}={}){
    comparison=null
    if(routing&&graph){
      const visible=visibleGoals()
      const stops=routePoints()
      if(!stops.length&&!(start&&exits.length)&&exits.length<2){
        route=null
        // Keep the list available so the last removed stop can be restored.
        if(!visible.some(p=>skipped.has(p.id))){
          routing=false;picking=false
          if(tab==='steps')tab='filters'
          notify(txt("В маршруте не осталось целей"))
        }
      }else{
        try{route=compute(mode,stops)}
        catch(err){notify(err.message);routing=false}
      }
    }
    if(!routing)route=null
    if(graph||!routing)rememberTrail()
    // A restored stop may lie outside the bounds of the shorter route.
    if(autoFitSheets&&route&&split()&&sheets.views.every(view=>view.auto))resetSheets=true
    if(refit){
      if(split())resetSheets=true
      else if(ship){floor=String(route?.stops[0]?.floor??m.main);fit()}
      else{floor='all';fitRoute()}
    }
    renderPanel();refresh();sync()
  }
  function getMarkers({zoom,tx,ty,floor,width,height,padX,padY,enabled},bosses){
    const list=[]
    // Keep collision offsets stable while marking stops.
    for(const p of visibleGoals()){
      const step=route?.steps.find(s=>s.stop?.id===p.id)
      if(step){
        list.push({...step.stop,type:'step',number:step.number,color:finished(p)?'mint':p.custom?'violet':'lime'})
        continue
      }
      const marker={...p,type:p.custom?'waypoint':'quest',icon:finished(p)?'check':p.custom?'backpack':null,
        color:finished(p)?'mint':p.custom?'violet':'goal'}
      list.push(marker)
      if(p.alternative)list.push({...marker,x:p.alternative[0],y:p.alternative[1]})
    }
    for(const s of route?.steps??[]){
      if(s.stop){
        if(!isGoal(s.stop))list.push({...s.stop,type:'step',number:s.number,color:finished(s.stop)?'mint':s.stop.loot?'gold':'lime'})
      }else{
        const from=enabled(s)
        const to=from?s.to:s.floor,here=from?s.floor:s.to
        list.push({type:'transition',x:from?s.x:s.end[0],y:from?s.y:s.end[1],floor:here,
          stair:s.stairs,name:m.stairs[s.stairs][6]+' → '+m.floors[to],color:finished(s.target)?'mint':'blue',icon:to>here?'arrow-up':'arrow-down',to})
      }
    }
    for(const p of points())if(p.variants&&!hidden.has(p.q)&&!done.has(p.id)&&zoom>2.3){
      for(const [idx,[x,y]] of p.variants.entries())list.push({...p,floor:p.variantFloors?.[idx]??p.floor,type:'variant',name:`${txt("Возможное место ·")} `+p.name,x,y,color:chosen().find(q=>q.id===p.q).color})
    }
    if(on.has('keySpawns'))spawns.forEach(([name,places],index)=>{
      if(mutedKeys.has(spawnLayer(index)))return
      places.forEach(({x,y,floor,random},i)=>list.push({type:'keySpawn',x,y,floor,name:`${txt("Спавн ·")} `+name,color:'blue',
        number:['01','02','03','04'][index]||null,icon:'key-round',tip:`${txt("Возможная точка")} ${i+1} ${txt("из")} ${places.length}. ${random?`${txt("Здесь могут появиться и другие предметы.")} `:''}${txt("ПКМ — добавить в маршрут.")}`}))
    })
    for(const p of m.exits)if(visibleExit(p,on)&&(!route||!exits.includes(p)))list.push({...p,name:p.id==='emer'&&!on.has('pmc')?txt("КПП МЧС"):exitLabel(m,p),type:'minor',icon:p.transit?'signpost':'log-out',color:p.transit?'violet':p.side==='scav'?'gold':p.side==='shared'?'blue':'mint'})
    list.push(...bosses)
    for(const p of access)if(on.has(p.access)&&!custom.some(v=>v.place===p)&&!route?.stops.some(v=>v.access===p.access&&v.index===p.index))list.push(p)
    if(on.has('stairs'))for(const [stair,[a,x,y,b,u,v,name]] of m.stairs.entries()){
      if(list.some(p=>p.stair===stair&&enabled(p)))continue
      const down=floor===String(b)
      list.push({type:'minor',stair,color:'blue',icon:down?'arrow-down':'arrow-up',name,x:down?u:x,y:down?v:y,floor:down?b:a,to:down?a:b,tip:txt("Переход на уровень «")+m.floors[down?a:b]+'».'})
    }
    for(const {key:k,icon,color} of layers)if(on.has(k)&&poi[k]){
      const groups=new Map()
      for(const [x,y,z,name] of poi[k]){
        if(!enabled({floor:z}))continue
        const [u,v]=project(m,x,y)
        if(u*zoom+tx< -padX-80||v*zoom+ty< -padY-80||u*zoom+tx>width+padX+80||v*zoom+ty>height+padY+80)continue
        const cell=Math.floor(x*zoom/35)+':'+Math.floor(y*zoom/35)+':'+z
        const group=groups.get(cell)
        if(group){group.total++;group.names.add(name);continue}
        groups.set(cell,{type:'minor',color,icon,x,y,floor:z,name,names:new Set([name]),total:1})
      }
      for(const p of groups.values()){
        p.tip=k==='loose'?txt("Возможное появление предмета вне контейнера."):['scavs','raiders','guards','snipers','division'].includes(k)?txt("Возможное место появления. Противник бывает здесь не в каждом рейде."):k==='spawns'?txt("Возможное место старта."):txt("Возможное место появления контейнера.")
        if(p.total>1){
          p.name=[...p.names].slice(0,3).map(txt).join(', ')+' × '+p.total
          p.tip+=` ${txt("Приблизь карту, чтобы разделить близкие точки.")}`
        }
        if(p.total===1)p.name=txt(p.name)
        list.push(p)
      }
    }
    return list.filter(enabled)
  }
  function refresh(){
    dirty=true
    schedule()
  }
  function schedule(){
    if(!paused&&!frame)frame=requestAnimationFrame(paint)
  }
  function paint(){
    frame=null
    if(paused)return
    const update=dirty
    dirty=false
    if(update){
      hideTip()
      revision++
      $('#riskScale').hidden=!heat
      viewport.classList.toggle('split',split())
      if(split()){
        canvas.release(main)
        sheets.layout(scene,route,resetSheets)
        resetSheets=false
      }else for(const v of sheets.views)canvas.release(v)
      const input=$('#floorChoice')
      if(input)input.value=floor
      for(const b of document.querySelectorAll('#floors button'))b.setAttribute('aria-pressed',String(b.dataset.id===floor))
      $('#pick').innerHTML=picking?(picking==='point'?txt("Нажми на место для новой точки"):txt("Выбери этаж и нажми на место старта"))+` <button data-action="escape">${txt("Отмена")}</button>`:''
      viewport.classList.toggle('picking',!!picking)
    }
    if(split()){
      for(const view of sheets.views)canvas.paint(view,revision,!!zoomTimer,true)
    }else{
      const width=viewport.clientWidth,height=viewport.clientHeight
      const [w,h]=dimensions(m)
      tx=Math.min(width-50,Math.max(50-w*zoom,tx))
      ty=Math.min(height-50,Math.max(50-h*zoom,ty))
      if(update||main.zoom!==zoom){
        const size=[1,2,5,10,20,50,100,200,500].filter(d=>d*m.units*zoom<118).at(-1)??1
        $('#scale').style.width=size*m.units*zoom+'px';$('#scale').textContent=size+` ${txt("м")}`
      }
      Object.assign(main,{zoom,tx,ty,width,height,floor})
      canvas.paint(main,revision,!!zoomTimer,false)
    }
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
    const kind=p.custom?txt("Моя точка"):q?.name||(p.to!=null||p.transit?txt("Переход"):m.exits.some(e=>e.id===p.id)?txt("Выход"):'')
    const info=p.custom?passageText(p):p.tip
    return `<span class="caption">${kind?kind+' · ':''}${floorLabel(m,p)}</span>
      <h3>${escapeText(p.name)}</h3>${p.limit?'<span class="caption">'+p.area+' · '+counts[p.id]+' / '+p.limit+'</span>':''}${info?'<p>'+info+'</p>':''}`
  }
  let hovered=null,activeRegions=[],peers=[]
  function hideTip(){
    hovered?.removeAttribute('aria-describedby')
    for(const pin of peers)pin.classList.remove('inZone')
    peers=[]
    if(activeRegions.length){
      for(const r of activeRegions)r.pin?.classList.remove('inZone')
      activeRegions=[]
      canvas.highlight([])
    }
    hovered=null
    tip.hidden=true
  }
  function highlight(regions){
    activeRegions=regions
    for(const r of regions)r.pin?.classList.add('inZone')
    canvas.highlight(regions)
  }
  function zoneTip(e){
    if(e.pointerType==='touch'||picking||!editor.hidden||e.target.closest('.pin'))return
    if(e.target.closest('button,.grip,.sheetBar'))return hideTip()
    const view=split()?sheets.at(...local(e)):main
    const hits=canvas.hit(view,e.clientX,e.clientY)
    if(!hovered&&hits.length===activeRegions.length&&hits.every((r,i)=>r===activeRegions[i]))return
    hideTip()
    if(!hits.length)return
    highlight(hits)
    const first=hits[0].p
    tip.className=first.color||'gold'
    tip.innerHTML=hits.length===1?describe(first):hits.map(({p})=>
      `<span class="caption">${floorLabel(m,p)}</span><h3>${escapeText(p.name)}</h3>`).join('')
    tip.hidden=false
    placeNear(tip,...local(e),18)
  }
  function showTip(pin){
    if(!pin||pin===hovered||picking||!editor.hidden)return
    const p=markerOf.get(pin)
    if(!p)return
    hideTip()
    hovered=pin
    if(p.stair!=null&&split()){
      const target=sheets.byFloor(String(p.to))
      peers=Array.from(target?.pins.querySelectorAll('[data-stair="'+p.stair+'"]')||[])
      for(const peer of peers)peer.classList.add('inZone')
    }
    if(regionOf.has(pin))highlight([regionOf.get(pin)])
    pin.setAttribute('aria-describedby','pinTip')
    tip.className=p.color
    const action=isGoal(p)||p.access||p.side&&findExit(m,p.id)?'<div class="tipAction">'+(skipped.has(p.id)?`${txt("Вне маршрута ·")} `:'')+(finished(p)?`${txt("Выполнено ·")} `:'')+`${txt("Нажми, чтобы открыть цель")}</div>`:''
    tip.innerHTML=describe(p)+action+(p.custom?`<small>${txt("ПКМ · Изменить или удалить")}</small>`:'')
    tip.hidden=false
    const box=pin.getBoundingClientRect(),rect=viewport.getBoundingClientRect()
    placeNear(tip,box.left-rect.left+box.width/2,box.top-rect.top+box.height/2,pin.offsetWidth/2+14)
  }
  viewport.onpointerover=e=>{if(!pointers.size&&e.pointerType!=='touch')showTip(e.target.closest('.pin'))}
  viewport.onpointerout=e=>{if(hovered&&!hovered.contains(e.relatedTarget))hideTip()}
  viewport.onpointerleave=hideTip
  viewport.onfocusin=e=>{if(e.target.matches('.pin:focus-visible'))showTip(e.target)}
  viewport.onfocusout=hideTip
  function show(p){
    if(!p)return
    hideTip()
    // Numbered finish markers and the final row in the route carry the same
    // exit ID as the ordinary map pin, even with its layer turned off.
    const exit=!isGoal(p)&&p.id&&findExit(m,p.id)
    if(exit||isGoal(p)||p.access){
      dismiss()
      goal=exit?{...exit,exit:true,name:exitLabel(m,exit)}:p.exitAction?p:p.custom?accessGoal(custom.find(v=>v.id===p.id)):p.access?accessGoal(p):p
      renderPanel()
      return
    }
    popup=p
    card.hidden=false
    card.innerHTML=`<button class="minimal" data-action="dismiss" aria-label="${txt("Закрыть")}">${icon('x',17)}</button>${describe(p)}
      <div class="flex">
      ${p.to!=null||floor!==String(p.floor)?`<button class="secondary" data-action="goto">${icon('layers',16)}${m.floors[p.to??p.floor]}</button>`:''}
      </div>`
  }
  function dismiss(){popup=null;card.hidden=true;closeEditor();hideTip()}
  function statusChanged(id){
    dismiss()
    comparison=null
    if(route&&selectedPoints().every(p=>route.stops.some(s=>s.id===p.id))){
      rememberTrail()
      renderPanel();refresh();sync()
      return
    }
    if(!goal&&!routing&&guide&&done.has(id)&&guide.points.some(p=>p.chapter===chapter&&p.id===id)
      &&guide.points.every(p=>p.chapter!==chapter||finished(p))){
      const next=guide.points.find(p=>p.chapter>chapter&&!finished(p))
      if(next){
        chapter=next.chapter
        notify(`${txt("Этап завершён. Дальше —")} `+guide.chapters[chapter-1])
        rebuild(true)
        return
      }
    }
    rebuild()
  }
  function togglePoint(id){
    const point=custom.find(p=>p.id===id)
    if(!point)return
    point.finished=!point.finished
    if(goal?.id===id)goal.finished=point.finished
    saveCustom()
    statusChanged(id)
  }
  function action(a,id,e){
    switch(a){
      case 'panel':root.classList.toggle('closed');break
      case 'door':{
        const door=access.find(p=>p.access==='keys'&&p.index===Number(id))
        focus(door);show(door);break
      }
      case 'floor':dismiss();floor=id==='split'&&split()?homeFloor:id;if(m.bounds&&!split())fit();else refresh();sync();break
      case 'chapter':dismiss();chapter=Number(id);rebuild(true);break
      case 'sheetLock':sheets.toggleLock();renderPanel();refresh();break
      case 'sheet':dismiss();sheets.toggle(id);renderPanel();refresh();sync();break
      case 'fitSheet':dismiss();sheets.fit(sheets.byFloor(id));refresh();break
      case 'details':if(expanded.has(id))expanded.delete(id);else expanded.add(id);renderPanel();break
      case 'hideAll':hidden=hidden.size?new Set():new Set(chosen().map(q=>q.id));dismiss();rebuild();break
      case 'hide':if(hidden.has(id))hidden.delete(id);else hidden.add(id);dismiss();rebuild();break
      case 'routeTab':tab=id;comparison=null;renderPanel();refresh();break
      case 'visit':{
        if(visited.has(id))visited.delete(id);else visited.add(id)
        statusChanged(id);break
      }
      case 'reorder':{
        if(!route)break
        const ids=route.stops.filter(isGoal).map(p=>p.id)
        order=moveStop(ids,id,e)
        rebuild();break
      }
      case 'autoOrder':order=[];rebuild();break
      case 'loot':loot=!loot;excludedLoot.clear();rebuild();break
      case 'omitLoot':excludedLoot.add(id);rebuild();break
      case 'timer':
        if(deadline)stopTimer()
        else if(remaining){
          deadline=Date.now()+remaining*60000
          ticker=setInterval(clockTick,1000)
        }
        renderPanel();break
      case 'minutes':{
        const next=Math.max(0,Math.min(180,Number(id)||0))
        if(next===remaining)break
        remaining=next
        if(!remaining)stopTimer()
        else if(deadline)deadline=Date.now()+remaining*60000
        rebuild();break
      }
      case 'reserve':reserve=id;set('raidReserve',id);rebuild();break
      case 'compare':{
        if(!route||!id)comparison=null
        else try{
          // Compare the same set of stops, including the current loot.
          const goals=route.stops.filter(p=>isGoal(p)||p.loot)
          const other=itinerary(graph,goals,start,tail(),mode==='safe'?'short':'safe',order.length?goals.map(p=>p.id):[])
          comparison=comparePaths(m,graph,route,other,finished,pace)
        }catch(error){notify(error.message)}
        renderPanel();refresh();break
      }
      case 'removeExit':{
        const exit=findExit(m,id)
        if(!exit)break
        exits=exits.filter(p=>p!==exit)
        for(const p of [exit,...exitActions(m,exit)])visited.delete(p.id)
        rebuild();break
      }
      case 'heat':heat=!heat;renderPanel();refresh();sync();break
      case 'mode':mode=id==='safe'?'safe':'short';rebuild();break
      case 'pace':paceDialog();break
      case 'section':
        if(openGroups.has(id))openGroups.delete(id);else openGroups.add(id)
        renderPanel();break
      case 'groupOn':case 'groupOff':{
        const group=groups.find(g=>g.id===id)
        if(!group?.keys.length)return
        setGroup(group,a==='groupOn',on,mutedKeys)
        if(group.keys.includes('bosses'))allBosses(a==='groupOn')
        dismiss();renderPanel();refresh();sync();break
      }
      case 'transit':{
        const p=m.exits.find(p=>p.id===id)
        focus(p);show(p);break
      }
      case 'skip':toggleSkip(id);break
      case 'keySpawn':if(mutedKeys.has(id))mutedKeys.delete(id);else mutedKeys.add(id);dismiss();renderPanel();refresh();sync();break
      case 'boss':
        if(!bossNames.includes(id))break
        if(shownBosses.has(id))shownBosses.delete(id);else shownBosses.add(id)
        if(shownBosses.size)on.add('bosses');else on.delete('bosses')
        dismiss();renderPanel();refresh();sync();break
      case 'layer':
        if(on.has(id))on.delete(id);else on.add(id)
        if(id==='bosses')allBosses(on.has(id))
        dismiss();renderPanel();refresh();sync();break
      case 'fit':dismiss();fit(true);break
      case 'full':
        if(document.fullscreenElement)document.exitFullscreen()
        else document.documentElement.requestFullscreen().catch(()=>notify(txt("Полный экран недоступен")))
        break
      case 'plus':changeZoom(1.35);break
      case 'minus':changeZoom(1/1.35);break
      case 'pin':show(markerOf.get(e.target.closest('.pin')));break
      case 'addAccess':{
        if(!goal?.access||!graph||goal.custom)break
        if(custom.length>=maxWaypoints){notify(`${txt("Можно добавить до")} `+maxWaypoints+` ${txt("своих точек")}`);break}
        const {x,y,floor,name}=goal,snap=nearestPassage(graph,x,y,floor)
        if(!snap){notify(txt("Рядом нет прохода. Смени этаж или выбери другое место."));break}
        const point={custom:true,x,y,floor,name:name.slice(0,48),...snap,id:'via-'+nextId++,finished:false}
        custom.push(bindAccess(point,goal))
        goal=accessGoal(point)
        saveCustom();rebuild();break
      }
      case 'closeGoal':goal=null;renderPanel();break
      case 'locateGoal':if(goal)focus(goal);break
      case 'start':
      case 'pickPoint':
        dismiss();picking=a==='start'?'start':'point'
        if(mobile())root.classList.add('closed')
        refresh();break
      case 'editPoint':{
        if(goal){goal=null;renderPanel()}
        const p=custom.find(p=>p.id===id)
        if(mobile())root.classList.add('closed')
        if(p){focus(p);openEditor(p.x,p.y,p)}
        break
      }
      case 'togglePoint':togglePoint(id);break
      case 'deletePoint':
        if(goal?.id===id)goal=null
        skipped.delete(id)
        custom=custom.filter(p=>p.id!==id)
        dismiss();saveCustom();rebuild();break
      case 'focus':{
        const p=points().concat(custom).find(p=>p.id===id)
        if(!p)break
        if(p.unlocated){
          if(mobile())root.classList.add('closed')
          show(p)
          break
        }
        const changed=hidden.delete(p.q)
        if(changed||p.chapter&&p.chapter!==chapter){chapter=p.chapter??chapter;rebuild()}
        renderPanel();focus(p);show(p);break
      }
      case 'goto':{
        const p=popup
        if(p.to!=null){floor=String(p.to);dismiss();refresh();sync()}
        else focus(p)
        break
      }
      case 'dismiss':dismiss();break
      case 'escape':
        if(goal){goal=null;renderPanel()}
        else {picking=false;dismiss();refresh()}
        break
      case 'exit':
      case 'finish':{
        const exit=findExit(m,id)
        if(!exit||!graph)break
        if(exits.includes(exit))break
        exits.push(exit)
        dismiss();picking=false;tab='steps'
        const first=!routing
        routing=!!(route||start||selectedPoints().length||exits.length>1)
        if(a==='finish'&&mobile()&&routing)root.classList.add('closed')
        rebuild(first&&routing);break
      }
      case 'route':routing=!routing;tab=routing?'steps':'filters';picking=false;dismiss();rebuild(routing)
        if(!routing){if(!split())floor=homeFloor;else resetSheets=true;fit();sync()}
        else if(mobile())root.classList.add('closed')
        break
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
    if(m.estimated&&!p.distance)return txt("Приблизительное положение на схеме.")
    const meters=Math.round(p.distance/m.units)
    return meters?`${txt("До ближайшего прохода ≈")} `+meters+` ${txt("м. Путь рассчитан до прохода.")}`:txt("Точка на пути движения.")
  }
  function worldPoint(x,y){
    if(split()){
      const view=sheets.at(x,y)
      if(!view)return []
      return [...unproject(m,(x-view.viewport.offsetLeft-view.tx)/view.zoom,(y-view.viewport.offsetTop-view.ty)/view.zoom),Number(view.floor)]
    }
    const [u,v]=unproject(m,(x-tx)/zoom,(y-ty)/zoom)
    return [u,v,floor==='all'?defaultFloor(m,u,v):Number(floor)]
  }
  function openEditor(x,y,marker,selectedFloor){
    if(!Number.isFinite(x+y))return
    if(!graph){notify(txt("Карта ещё загружается"));return}
    const editing=marker?.custom
    if(!editing&&custom.length>=maxWaypoints){notify(`${txt("Можно добавить до")} `+maxWaypoints+` ${txt("своих точек")}`);return}
    dismiss()
    if(picking){picking=false;refresh()}
    x=Math.round(x);y=Math.round(y)
    const z=marker?.floor??selectedFloor
    const fallback=`${txt("Лут")} `+(nextId+1)
    editor.innerHTML=`<div class="between"><b class="flex"><span class="violet">${icon('map-pin',18)}</span>${editing?txt("Моя точка"):txt("Новая точка")}</b>
      <button type="button" class="minimal" data-action="dismiss" aria-label="${txt("Закрыть")}">${icon('x',17)}</button></div>
      <label>${txt("Название")}<input id="pointName" maxlength="48" autocomplete="off" placeholder="${fallback}"></label>
      <label>${txt("Уровень")}<select id="pointLevel">${m.floors.map((name,i)=>`<option value="${i}" ${z===i?'selected':''}>${name}</option>`).join('')}</select></label>
      <p class="caption" role="status"></p><div class="flex">${editing?`<button type="button" data-action="deletePoint" data-id="${marker.id}" class="secondary" aria-label="${txt("Удалить точку")}">${icon('trash-2',17)}</button>`:''}
      <button type="submit" class="primary">${icon(editing?'check':'plus',17)}${editing?txt("Сохранить"):txt("Добавить в маршрут")}</button></div>`
    edits.attach(editor,x,y)
    editor.hidden=false
    draft.hidden=false
    const input=$('#pointName'),level=$('#pointLevel'),message=editor.querySelector('p'),submit=editor.querySelector('[type=submit]')
    input.value=(marker?.name??'').slice(0,48)
    let snap
    function preview(){
      snap=x>=0&&y>=0&&x<=m.width&&y<=m.height?nearestPassage(graph,x,y,Number(level.value)):null
      submit.disabled=!snap
      message.textContent=snap?passageText(snap):txt("Рядом нет прохода. Смени этаж или выбери другое место.")
      message.classList.toggle('orange',!snap)
      const view=split()?revealSheet(level.value):null
      const [a,b]=project(m,x,y)
      const u=view?view.viewport.offsetLeft+view.tx+a*view.zoom:a*zoom+tx
      const v=view?view.viewport.offsetTop+view.ty+b*view.zoom:b*zoom+ty
      draft.style.left=u+'px';draft.style.top=v+'px'
      placeNear(editor,u,v,19)
    }
    level.onchange=preview
    preview();input.focus({preventScroll:true});input.select()
    editor.onsubmit=e=>{
      e.preventDefault()
      if(!snap||editor.hidden)return
      const point={custom:true,x,y,floor:Number(level.value),name:input.value.trim()||fallback,...snap}
      bindAccess(point,editing?marker.place:marker)
      if(editing)Object.assign(custom.find(p=>p.id===marker.id),point)
      else custom.push({...point,id:'via-'+nextId++,finished:false})
      if(floor!=='all'&&!split())floor=String(point.floor)
      saveCustom();dismiss();rebuild()
      notify(editing?txt("Точка сохранена"):txt("Точка добавлена в маршрут"))
    }
  }
  root.onpointerdown=e=>{if(!editor.hidden&&!editor.contains(e.target))closeEditor()}
  viewport.oncontextmenu=e=>{
    e.preventDefault()
    if(e.target.closest('.sheetBar'))return
    const pin=e.target.closest('.pin')
    const marker=pin&&markerOf.get(pin)
    const [u,v,f]=worldPoint(...local(e))
    openEditor(marker?.x??u,marker?.y??v,marker,f)
  }
  const pointers=new Map()
  let moved=false,dist=0,dragView=null
  const local=e=>{const r=viewport.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  viewport.onwheel=e=>{e.preventDefault();changeZoom(Math.exp(-Math.sign(e.deltaY)*.18),...local(e))}
  viewport.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('button:not(.pin),.grip'))return
    if(!pointers.size){moved=false;dragView=split()?sheets.at(...local(e)):null}
    const target=e.target.closest('.pin')||viewport
    target.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,local(e))
    if(pointers.size===2)dist=pinch()
  }
  function pinch(){
    const [[a,b],[c,d]]=pointers.values()
    return Math.max(1,Math.hypot(a-c,b-d))
  }
  viewport.onpointermove=e=>{
    const last=pointers.get(e.pointerId)
    if(!last){
      if(!pointers.size)zoneTip(e)
      return
    }
    const [x,y]=local(e),dx=x-last[0],dy=y-last[1]
    if(!moved&&Math.hypot(dx,dy)<4)return
    if(!moved){
      hideTip()
      for(const id of pointers.keys())viewport.setPointerCapture(id)
    }
    moved=true;initial=false;pointers.set(e.pointerId,[x,y])
    if(pointers.size===2){
      const v=pinch(),[[a,b],[c,d]]=pointers.values()
      changeZoom(v/dist,(a+c)/2,(b+d)/2);dist=v
    }else if(dragView){sheets.pan(dragView,dx,dy);schedule()}
    else{tx+=dx;ty+=dy;schedule()}
  }
  viewport.onpointercancel=e=>pointers.delete(e.pointerId)
  viewport.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||moved||e.target.closest('.pin'))return
    dismiss()
    if(picking){
      const [u,v,f]=worldPoint(...local(e))
      if(f==null)return
      if(picking==='point'){openEditor(u,v,null,f);return}
      const snap=graph&&nearestPassage(graph,u,v,f)
      if(!snap){notify(txt("Выбери проход на нужном этаже"));return}
      start=makeStart(snap.node);picking=false
      rebuild(false,{autoFitSheets:false})
    }
  }
  const makeStart=index=>({id:'start',name:txt("Старт"),node:index,x:graph.nodes[index][0],y:graph.nodes[index][1],floor:graph.nodes[index][2]})
  let lastW=viewport.clientWidth,lastH=viewport.clientHeight
  const observer=new ResizeObserver(()=>{
    const w=viewport.clientWidth,h=viewport.clientHeight
    if(initial)fit()
    else{tx+=(w-lastW)/2;ty+=(h-lastH)/2;refresh()}
    lastW=w;lastH=h
  })
  observer.observe(viewport)
  renderPanel();fit()
  const ready=m.estimated?Promise.resolve(null):fetch('./assets/'+(m.base==='the-lab'?'lab':m.id)+'.graph.json').then(r=>r.json())
  ready.then(data=>{
    if(paused)return
    graph=prepare(m,data)
    custom=decodePoints(savedPoints,m,graph).map(p=>bindAccess(p))
    if(goal?.access)goal=accessGoal(goal)
    reconcileSkipped()
    nextId=custom.length
    const validVisits=new Set(exits.flatMap(p=>[p.id,...exitActions(m,p).map(a=>a.id)]))
    for(const id of visited)if(!validVisits.has(id))visited.delete(id)
    const validIds=new Set(visibleGoals().map(p=>p.id))
    order=[...new Set(order.filter(id=>validIds.has(id)))]
    if(params.get('start')?.includes(',')){
      const startValue=params.get('start')
      const [x,y,f]=(legacy?restoreShip(startValue):startValue).split(',').map(Number)
      if([x,y,f].every(Number.isFinite)){
        const snap=nearestPassage(graph,x,y,savedFloor(m,f))
        if(snap)start=makeStart(snap.node)
      }
    }else if(params.has('start')){
      const legacyId=Number(params.get('start')),id=graph.legacy?.[legacyId]??legacyId
      if(graph.nodes[id])start=makeStart(id)
    }
    const requestedFloor=floor
    rebuild(routing)
    if(!ship||params.has('floor'))floor=requestedFloor
    if(ship&&!split())fit()
    refresh();sync()
  }).catch(()=>notify(txt("Не удалось загрузить граф проходов")))
  // Links assign custom point IDs in their current order, without deleted IDs.
  function linkIds(ids){
    return [...ids].map(id=>{
      const index=custom.findIndex(v=>v.id===id)
      return index<0?id:'via-'+index
    }).join(',')
  }
  return {
    action,
    activeTab:()=>tab,
    selectionChanged(id,added){
      if(goal?.q===id&&!added)goal=null
      hidden.delete(id)
      if(added)expanded.add(id)
      else expanded.delete(id)
      reconcileSkipped()
      dismiss();rebuild()
    },
    update:statusChanged,
    destroy(){paused=true;stopTimer();edits.destroy();clearTimeout(zoomTimer);theme.disconnect();canvas.destroy();disposeResize();sheets.destroy();observer.disconnect();cancelAnimationFrame(frame);root.onpointerdown=null;root.className=''},
    serialize(p){
      if(ship)p.set('decks','2')
      if(guide&&chosen().includes(guide))p.set('raid',chapter)
      if(mutedKeys.size)p.set('muteKeys',[...mutedKeys].join(','))
      if(shownBosses.size&&shownBosses.size<bossNames.length)p.set('bosses',[...shownBosses].join(','))
      if(floor!=='all')p.set('floor',floor)
      sheets.serialize(p)
      if(hidden.size)p.set('hide',[...hidden].join(','))
      if(skipped.size)p.set('skip',linkIds(skipped))
      if([...on].join(',')!==defaultLayers)p.set('layers',[...on].join(','))
      for(const value of graph?custom.map(encodePoint):savedPoints)p.append('via',value)
      if(mode==='safe')p.set('mode','safe')
      if(heat)p.set('heat','1')
      if(routing)p.set('route','1')
      if(routing&&trail.size)p.set('trail',linkIds(trail))
      if(start)p.set('start',graph.estimated||graph.legacy?graph.nodes[start.node].join(','):start.node)
      for(const exit of exits)p.append('exit',exit.id)
      if(order.length)p.set('order',linkIds(order))
      if(visited.size)p.set('visited',[...visited].join(','))
      if(loot)p.set('loot','1')
      if(excludedLoot.size)p.set('omitLoot',[...excludedLoot].join(','))
      if(remaining!==35)p.set('minutes',remaining)
    }
  }
}
