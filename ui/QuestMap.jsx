import {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {NativeSelect,TextInput} from '@mantine/core'
import {maps,normalize} from './catalog.js'
import {itemCatalog} from './itemData.js'
import {Icon,Small} from './quests.jsx'
import {QuestDetails,Finish,t,states,itemName,delivery,current,amount,fmt,assigned,raids,closed,condition} from './QuestDetails.jsx'
import {layout,relationships,traderId,cardW,cardH,cellW} from './QuestLayout.js'
import './QuestMap.css'

const noLL=t('Без требования LL','No LL requirement')
const defaultFilters={trader:'',map:'',status:'',story:false,kappa:false,raid:false,hide:false,chain:'',alternatives:false}
const labelLL=q=>q.ll?'LL '+q.ll:noLL
function titleText(q){
  const gear=q.objectives.flatMap(o=>o.items.flatMap(id=>{
    const item=itemCatalog[id]
    return [item?.ru,item?.en,item?.shortRu,item?.shortEn]
  }))
  return normalize([q.name,q.ru,q.en,q.id,q.trader,...q.traderNames||[],...gear].join(' '))
}

function filterGraph(api,graph,f){
  const scope=f.chain?new Set([...graph.relatives(f.chain),...graph.relatives(f.chain,true)]):null
  const kappa=new Set(),alternatives=new Set()
  if(f.kappa){
    for(const q of api.tasks)if(q.kappa||q.id==='collector'){
      kappa.add(q.id)
      for(const id of graph.relatives(q.id)){
        kappa.add(id)
        const task=graph.byId.get(id)
        if(task.conflicts.length)alternatives.add(id)
        for(const other of task.conflicts)alternatives.add(other)
        for(const r of task.requires)if(r.any)alternatives.add(r.id)
      }
    }
  }
  return api.tasks.filter(q=>{
    const s=api.statuses[q.id].status
    return (!scope||scope.has(q.id))&&(!f.trader||traderId(q)===f.trader)&&
      (!f.map||q.maps.includes(f.map)||q.mapQuests.some(link=>link.mapId===f.map))&&
      (!f.status||s===f.status)&&(!f.story||q.story)&&(!f.raid||assigned(api,q))&&
      (!f.kappa||(f.alternatives?alternatives.has(q.id):kappa.has(q.id)))&&(!f.hide||s!=='complete')
  })
}

function QuestNode({node,api,selected,open,hover,compact,mini,dim,missing,direction}){
  const {q,x,y}=node,status=api.statuses[q.id].status
  const kappa=q.kappa&&!q.conflicts.length
  const cls='qmNode qm-'+status+' '+direction+(q.story?' qmStory':'')+(selected?' qmSelected':'')+(dim?' qmDim':'')+
    (mini?' qmMini':compact?' qmCompact':'')
  const pos={left:x,top:y,width:cardW,height:cardH}
  const name=q.name+' · '+states[status]+' · '+labelLL(q)+(q.faction!=='Any'?' · '+q.faction:'')
  const highlight=e=>{if(e.pointerType==='mouse'&&!e.buttons)hover(q.id)}
  if(mini)return <button onPointerEnter={highlight} onPointerLeave={()=>hover(null)} onFocus={()=>hover(q.id)} onBlur={()=>hover(null)} className={cls} data-task={q.id} title={name} aria-label={name} style={pos} onClick={()=>open(q.id,true)}/>
  const links=closed(status)?[]:raids(api,q),inRaid=links.some(l=>l.inRaid)
  const pending=q.objectives.filter(o=>current(api,q,o)<amount(o))
  const first=pending[0]||q.objectives[0]
  const hand=pending.find(delivery)
  const toGive=hand?.items.length===1&&itemName(hand.items[0])
  const text=first?first.name:''
  return <article className={cls} style={pos} data-task={q.id} data-status={status}
    onPointerEnter={highlight} onPointerLeave={()=>hover(null)}>
    <button className="qmOpen" title={name} onClick={()=>open(q.id)} onFocus={()=>hover(q.id)} onBlur={()=>hover(null)}>
      <span className="qmCardInfo">
        <b>{states[status]}</b><span>{labelLL(q)}</span>
        {kappa&&<strong title={t('Квест для Каппы','Kappa quest')}>К</strong>}
      </span>
      <span className="qmName">{q.name}</span>
      {!compact&&first&&<span className="qmPreview"><span>{text}</span>
        <span>{amount(first)>1?fmt(current(api,q,first))+'/'+fmt(amount(first)):pending.length>1?'+'+(pending.length-1):''}</span>
      </span>}
      {!compact&&<span className="qmProgress">
        {q.faction!=='Any'?q.faction+' · ':''}
        {toGive?t('Сдать','Hand in')+' · '+toGive+' × '+fmt(amount(hand)):
          [q.minLevel>1?t('Ур. ','Lvl ')+q.minLevel:'',q.objectives.length?t('Задачи','Objectives')+' '+(q.objectives.length-pending.length)+' / '+q.objectives.length:''].filter(Boolean).join(' · ')}
      </span>}
    </button>
    {!compact&&<div className="qmActions">
      {!!links.length&&<button type="button" className={inRaid?'qmChosen':''}
        onClick={()=>links.length===1?api.raid(q.id,links[0].mapId,!inRaid):open(q.id)}>
        {inRaid?t('Убрать из рейда','Remove from raid'):t('В рейд','Add to raid')}{links.length>1?' ▾':''}
      </button>}
      <Finish api={api} q={q}/>
    </div>}
    {!!missing.length&&<button className="qmMissing" title={t('Скрытые условия','Hidden requirements')} onClick={()=>open(missing[0].id,true)}>← {missing.length}</button>}
  </article>
}

function Edges({edges,selected,trace,miniLabel}){
  // Paint highlighted edges above the crossing lines in a busy lane.
  const paths=edges.map(e=>({e,direction:selected&&trace.edge(e.from.q.id,e.to.q.id)}))
  if(selected)paths.sort((a,b)=>Number(!!a.direction)-Number(!!b.direction))
  return <svg className="qmEdges" width="1" height="1" overflow="visible" aria-hidden="true">
    {paths.map(({e,direction})=>{
      const {to,from,r}=e
      const lit=!!direction,immediate=from.q.id===selected||to.q.id===selected
      const failed=r.status.includes('failed'),accepted=r.status.includes('active')
      const join=r.any?t('ИЛИ','OR'):to.q.requires.length>1?t('И','AND'):''
      const label=failed||accepted?condition(r):join
      const end=to.y+cardH/2
      return <g key={from.q.id+'-'+to.q.id+'-'+r.status.join()} data-from={from.q.id} data-to={to.q.id}
        className={(lit?'lit '+direction+(immediate?' direct':''):selected?'dim':'')+(failed?' fail':'')}>
        <path d={e.d} strokeDasharray={failed||accepted?'5 4':undefined}><title>{condition(r)}</title></path>
        <path d={'M'+to.x+' '+end+'l-8 -4v8z'} className="qmTip"/>
        {label&&!miniLabel&&(immediate||!selected&&(!failed&&!accepted||to.q.requires.length===1))&&<text x={to.x-7} y={end-9} textAnchor="end">
          {label.split(' ').reverse().map((part,k)=><tspan x={to.x-7} dy={k?-13:0} key={k}>{part}</tspan>)}
        </text>}
      </g>
    })}
  </svg>
}

function QuestSearch({f,set,searchList,open}){
  const [query,change]=useState(''),[active,setActive]=useState(false)
  const term=normalize(query)
  const results=term?searchList.filter(row=>row.text.includes(term)).slice(0,20):[]
  const pick=id=>{open(id,true);setActive(false);change('')}
  const title=t('Показывать выполненные','Show completed')
  return <div className="qmSearch" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setActive(false)}}>
    <TextInput id="query" type="search" autoComplete="off" leftSection={<Icon name="search" size={16}/>}
      value={query} onChange={e=>{change(e.target.value);setActive(true)}} onFocus={()=>setActive(true)}
      aria-label={t('Поиск по квестам','Search quests')} placeholder={t('Квест, торговец, предмет','Quest, trader, item')}
      onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setActive(false)}
        if(e.key==='Enter'&&results.length){e.preventDefault();pick(results[0].q.id)}}}
      rightSectionPointerEvents="auto" rightSection={<Small icon={f.hide?'eye-off':'eye'} label={title} role="switch" aria-checked={!f.hide}
        onMouseDown={e=>e.preventDefault()} onClick={()=>set({hide:!f.hide})}/>}/>
    {active&&term&&<div className="qmResults">
      {!results.length&&<div>{t('Совпадений нет. Проверь фильтры.','No results. Check your filters.')}</div>}
      {results.map(({q,status})=><button key={q.id} onClick={()=>pick(q.id)}>
        <b>{q.name}</b><span>{q.trader} · {states[status]}{q.faction!=='Any'?' · '+q.faction:''}</span>
      </button>)}
    </div>}
  </div>
}

function readView(key){
  try{return JSON.parse(sessionStorage.getItem(key))||{}}catch{return {}}
}
export function QuestMap({api}){
  const {tasks,statuses,state}=api
  const key='raidpath:questCamera:'+api.profileId+':'+state.mode
  const [initial]=useState(()=>readView(key))
  const [sel,select]=useState(initial.sel||null),[details,show]=useState(initial.details||null)
  const [history,remember]=useState([])
  const [hovered,hover]=useState(null),[filters,toggle]=useState(false)
  const [peek,reveal]=useState(null)
  const [size,resize]=useState({w:0,h:0})
  const [cam,draw]=useState(initial.cam||{x:0,y:0,z:1})
  const view=useRef(null),camera=useRef(cam),request=useRef(null)
  const pending=useRef(initial.cam?null:'home'),drag=useRef(new Map()),moved=useRef(false)
  const f={...defaultFilters,...state.questFilters}
  const graph=useMemo(()=>relationships(tasks),[tasks])
  const list=useMemo(()=>tasks.map(q=>({q,text:titleText(q)})),[tasks])
  const filtered=useMemo(()=>filterGraph(api,graph,f),[graph,state,statuses,api])
  const ids=useMemo(()=>new Set(filtered.map(q=>q.id)),[filtered])
  const layoutKey=filtered.map(q=>q.id).join('|')
  const grid=useMemo(()=>layout(filtered),[tasks,layoutKey])
  const searching=useMemo(()=>list.filter(row=>ids.has(row.q.id)).map(row=>({...row,status:statuses[row.q.id].status})),[list,ids,statuses])
  const traders=useMemo(()=>[...new Map(tasks.map(q=>[traderId(q),q.trader||t('Сюжет','Story')]))],[tasks])
  const selected=hovered||sel
  const trace=useMemo(()=>graph.trace(selected),[graph,selected])
  const controls=t('Показать фильтры','Show filters')
  const storage=useRef(null)
  storage.current={sel,details,cam}
  useLayoutEffect(()=>()=>{
    cancelAnimationFrame(request.current)
    try{sessionStorage.setItem(key,JSON.stringify(storage.current))}catch{}
  },[key])
  useLayoutEffect(()=>{
    const ro=new ResizeObserver(([entry])=>resize({w:entry.contentRect.width,h:entry.contentRect.height}))
    ro.observe(view.current)
    return ()=>ro.disconnect()
  },[])
  const fit=Math.min(1,size.w/grid.width,size.h/Math.max(1,grid.height))
  const homeZoom=Math.min(1,size.w/(cardW+14)),homeX=Math.min(0,(size.w-cellW*homeZoom)/2)
  function update(next){
    const z=Math.max(Math.min(fit||.01,.22),Math.min(2,next.z))
    const clamp=(n,space)=>space>=0?space/2:Math.min(0,Math.max(space,n))
    const x=clamp(next.x,size.w-grid.width*z),y=clamp(next.y,size.h-grid.height*z)
    camera.current={x,y,z}
    if(!request.current)request.current=requestAnimationFrame(()=>{request.current=null;draw(camera.current)})
  }
  function focus(id){
    const n=grid.nodes.get(id)
    if(!n)return
    const z=Math.min(1.25,Math.max(1,camera.current.z),size.w/(cardW+12))
    update({x:size.w/2-(n.x+cardW/2)*z,y:size.h/2-(n.y+cardH/2)*z,z})
  }
  function open(id,center=false){
    if(!graph.byId.has(id))return
    if(details&&details!==id)remember(prev=>[...prev,details])
    toggle(false)
    if(!ids.has(id)){
      if(!peek)reveal({filters:f,cam:camera.current,sel,details})
      pending.current=id
      api.update({questFilters:defaultFilters})
    }else if(center)focus(id)
    select(id);show(id);hover(null)
  }
  function restore(){
    if(!peek)return
    api.update({questFilters:peek.filters})
    select(peek.sel);show(peek.details);pending.current=peek.cam;reveal(null);remember([])
  }
  function set(patch,center){
    pending.current=center||'home'
    reveal(null)
    if(patch.kappa!=null||patch.story!=null||patch.chain!=null)toggle(false)
    api.update({questFilters:{...f,...patch}})
  }
  function chain(id){
    set({...defaultFilters,chain:id},id)
    select(id);show(null)
  }
  function zoomAt(factor,x=size.w/2,y=size.h/2,dx=0,dy=0){
    const c=camera.current
    const z=Math.min(2,Math.max(Math.min(fit,.22),c.z*factor))
    update({z,x:x-(x-c.x)*z/c.z+dx,y:y-(y-c.y)*z/c.z+dy})
  }
  const wheel=useRef(null)
  wheel.current=e=>{
    e.preventDefault()
    const {left,top}=view.current.getBoundingClientRect()
    zoomAt(Math.exp(-Math.sign(e.deltaY)*.18),e.clientX-left,e.clientY-top)
  }
  useLayoutEffect(()=>{
    const box=view.current,listener=e=>wheel.current(e)
    box.addEventListener('wheel',listener,{passive:false})
    return ()=>box.removeEventListener('wheel',listener)
  },[])
  useLayoutEffect(()=>{
    if(!size.w)return
    const target=pending.current
    pending.current=null
    if(typeof target==='object'&&target)update(target)
    else if(target==='home')update({x:homeX,y:0,z:homeZoom})
    else if(target)focus(target)
    else update(camera.current)
  },[size,grid,state.questFilters])
  useLayoutEffect(()=>{
    if(api.focus&&graph.byId.has(api.focus)&&size.w){
      open(api.focus,true)
      api.setFocus?.('')
    }
  },[api.focus,graph,size.w])
  function end(e){
    drag.current.delete(e.pointerId)
  }
  function move(e){
    const active=drag.current,p=active.get(e.pointerId)
    if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(!moved.current&&Math.hypot(dx,dy)<4)return
    if(!moved.current){
      moved.current=true;hover(null)
      for(const id of active.keys())view.current.setPointerCapture(id)
    }
    const c=camera.current
    if(active.size===2){
      const other=[...active.values()].find(a=>a!==p)
      const {left,top}=view.current.getBoundingClientRect()
      const before=Math.max(1,Math.hypot(other.x-p.x,other.y-p.y)),after=Math.max(1,Math.hypot(other.x-e.clientX,other.y-e.clientY))
      zoomAt(after/before,(other.x+p.x)/2-left,(other.y+p.y)/2-top,dx/2,dy/2)
    }else update({...c,x:c.x+dx,y:c.y+dy})
    active.set(e.pointerId,{x:e.clientX,y:e.clientY})
  }
  const {x,y,z}=cam,mini=z<.39,compact=z<.79
  const l=-x/z,r=(size.w-x)/z,top=-y/z,bottom=(size.h-y)/z
  const edges=grid.edges.filter(e=>e.right>=l&&e.left<=r&&e.bottom>=top&&e.top<=bottom)
  const visible=[...grid.nodes.values()].filter(n=>n.x+cardW+40>l&&n.x<r+40&&n.y+cardH>top&&n.y<bottom)
  const filterActive=Object.keys(defaultFilters).some(id=>f[id]!==defaultFilters[id])
  const band=grid.bands.find(b=>b.x+b.w>l+Math.min(r-l,300)/2)
  const rowHere=grid.rows.find(row=>row.y+row.h>top+Math.min(100,bottom-top)/2)
  const activeLevel=state.traders[rowHere?.id]?.level
  function jump(b,row){
    if(!b)return
    // Keep the trader in view and go to the first quest in this LL band.
    const first=row?.tasks.filter(n=>n.level===b.level).sort((a,b)=>a.col-b.col||a.depth-b.depth)[0]
    if(first)select(first.q.id)
    update({z:homeZoom,x:homeX-(b.x+(first?.col||0)*cellW)*homeZoom,
      y:row?-(first?first.y-19:row.y)*homeZoom:(y-size.h/2)*homeZoom/z+size.h/2})
  }
  return <div className="qm" onKeyDown={e=>{if(e.key==='Escape'){
    if(details)show(null)
    else if(filters)toggle(false)
    else select(null)
  }}}>
    <div className="qmToolbar">
      <QuestSearch f={f} set={set} searchList={searching} open={open}/>
      <div className="qmToggle"><Small icon="list-filter" label={controls} aria-expanded={filters} onClick={()=>toggle(!filters)}/></div>
      <div className={'qmFilters'+(filters?' shown':'')}>
        <NativeSelect aria-label={t('Торговец','Trader')} value={f.trader} onChange={e=>set({trader:e.target.value})}
          data={[{value:'',label:t('Все торговцы','All traders')},...traders.map(([value,label])=>({value,label}))]}/>
        <NativeSelect aria-label={t('Локация','Location')} value={f.map} onChange={e=>set({map:e.target.value})}
          data={[{value:'',label:t('Все локации','All locations')},...Object.values(maps).map(m=>({value:m.id,label:m.name}))]}/>
        <NativeSelect aria-label={t('Статус','Status')} value={f.status} onChange={e=>set({status:e.target.value,hide:e.target.value==='complete'?false:f.hide})}
          data={[{value:'',label:t('Все статусы','All statuses')},...Object.entries(states).map(([value,label])=>({value,label}))]}/>
        <div className="qmTags">
          <button aria-pressed={f.story} onClick={()=>set({story:!f.story})}>{t('Сюжет','Story')}</button>
          <button aria-pressed={f.kappa} onClick={()=>set({kappa:!f.kappa,alternatives:false})}>{t('Путь к Каппе','Kappa path')}</button>
          <button aria-pressed={f.raid} onClick={()=>set({raid:!f.raid})}>{t('В рейде','In raid')}</button>
          <button aria-pressed={!!f.chain} disabled={!f.chain&&!sel} onClick={()=>f.chain?set({chain:''}):chain(sel)}>{t('Цепочка','Chain')}</button>
        </div>
        <button className="qmLink qmReset" disabled={!filterActive} onClick={()=>set(defaultFilters)}>{t('Сбросить','Reset')}</button>
      </div>
      <span className="qmTotal">{filtered.length} / {tasks.length}</span>
    </div>
    {(f.kappa||f.chain||peek)&&<div className="qmScope qmTags">
      {f.kappa&&<>
        <button aria-pressed={!f.alternatives} onClick={()=>set({alternatives:false})}>{t('Квесты','Required quests')}</button>
        <button aria-pressed={f.alternatives} onClick={()=>set({alternatives:true})}>{t('Альтернативы','Alternatives')}</button>
        <button onClick={()=>api.go('items','kappa')}>{t('Предметы','Items')} ↗</button>
      </>}
      {f.chain&&<button onClick={()=>set({chain:''})}>{graph.byId.get(f.chain)?.name} ×</button>}
      {peek&&<button onClick={restore}>← {t('Вернуть фильтры','Restore filters')}</button>}
    </div>}
    <div className="qmBoard">
      <div className="qmCorner">{t('Торговец','Trader')}</div>
      <div className="qmBands">
        {grid.bands.map(b=><div key={b.level} className={activeLevel===b.level?'qmAtLevel':''} style={{left:x+b.x*z,width:b.w*z}}><b>{b.level?'LL '+b.level:noLL}</b></div>)}
      </div>
      <div className="qmJump">
        {grid.bands.map(b=><button type="button" key={b.level} aria-pressed={band===b} title={b.level?'LL '+b.level:noLL}
          className={activeLevel===b.level?'qmAtLevel':''} onClick={()=>jump(b)}>{b.level?'LL '+b.level:'—'}</button>)}
      </div>
      <div className="qmTraders">
        {grid.rows.map(row=>{
          const ll=state.traders[row.id]?.level
          return <div key={row.id} style={{top:y+row.y*z,height:row.h*z}}>
            <div className="qmTrader">
              <button type="button" onClick={()=>set({trader:f.trader===row.id?'':row.id})} title={t('Фильтр по торговцу','Filter by trader')}>
                <b>{row.name||t('Сюжет','Story')}</b>
              </button>
              {!['story','season'].includes(row.id)&&<button className="qmLevel" type="button" onClick={()=>ll?jump(grid.bands[ll],row):api.settings()}
                title={ll?t('К текущей ступени','View current loyalty level'):t('Настроить лояльность','Set loyalty level')}>{ll?'LL '+ll:'LL —'}</button>}
              <small>{row.tasks.filter(n=>statuses[n.q.id].status==='complete').length} / {row.tasks.length}</small>
            </div>
          </div>
        })}
      </div>
      <div className="qmView" ref={view} tabIndex={0} aria-label={t('Карта квестов','Quest map')}
        onKeyDown={e=>{
          const delta={ArrowLeft:[100,0],ArrowRight:[-100,0],ArrowUp:[0,100],ArrowDown:[0,-100]}[e.key]
          if(delta){e.preventDefault();update({...cam,x:x+delta[0],y:y+delta[1]})}
        }}
        onPointerDown={e=>{
          if(e.button!==0)return
          if(!drag.current.size)moved.current=false
          drag.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
          if(!e.target.closest('button'))view.current.setPointerCapture(e.pointerId)
        }}
        onPointerMove={move} onPointerCancel={end} onPointerUp={end} onLostPointerCapture={e=>{if(e.target===view.current)end(e)}}
        onClickCapture={e=>{
          if(moved.current&&e.detail){e.preventDefault();e.stopPropagation()}
          else if(!e.target.closest('article,button')){toggle(false);select(null)}
        }}>
        <div className="qmPlane" style={{width:grid.width,height:grid.height,transform:'translate3d('+x+'px,'+y+'px,0) scale('+z+')'}}>
          {grid.rows.map(row=><div key={row.id} className="qmLane" style={{top:row.y,height:row.h}}>
            {grid.bands.map(b=><div key={b.level} className={b.level&&b.level===state.traders[row.id]?.level?'active':''} style={{width:b.w}}>
              {b.level>0&&z>.5&&!row.tasks.some(n=>n.level===b.level)&&<span>{t('Нет заданий этой ступени','No quests in this tier')}</span>}
            </div>)}
          </div>)}
          <Edges edges={edges} trace={trace} miniLabel={mini} selected={ids.has(selected)?selected:null}/>
          {visible.map(n=><QuestNode key={n.q.id} node={n} api={api} selected={n.q.id===selected}
            hover={hover} open={open} compact={compact} mini={mini} direction={trace.node(n.q.id)} dim={hovered&&!trace.node(n.q.id)}
            missing={n.q.requires.filter(r=>graph.byId.has(r.id)&&!ids.has(r.id))}/>)}
        </div>
        {!filtered.length&&<div className="qmEmpty">{f.kappa&&f.alternatives?t('В этом наборе нет подтверждённых альтернатив для Каппы','No verified alternatives for Kappa in this selection'):t('Нет квестов с этими фильтрами','No quests match the filters')}
          <button className="qmLink" onClick={()=>set(defaultFilters)}>{t('Сбросить','Reset')}</button></div>}
      </div>
      <div className="qmZoom">
        <Small icon="minus" label={t('Отдалить','Zoom out')} onClick={()=>zoomAt(.8)}/>
        <button title={t('Масштаб 100%','Reset zoom')} onClick={()=>zoomAt(1/z)}>{Math.round(z*100)}%</button>
        <Small icon="plus" label={t('Приблизить','Zoom in')} onClick={()=>zoomAt(1.25)}/>
        <Small icon="maximize" label={t('Вписать всё','Fit all')} onClick={()=>update({x:0,y:0,z:fit})}/>
        <Small icon="locate-fixed" label={t('К выбранному квесту','Focus selected quest')} disabled={!ids.has(sel)} onClick={()=>focus(sel)}/>
      </div>
    </div>
    {graph.byId.has(details)&&<QuestDetails q={graph.byId.get(details)} api={api} graph={graph}
      close={()=>{show(null);remember([])}} focus={focus} chain={chain} open={id=>open(id,true)}
      back={peek?restore:history.length?()=>{
        const id=history.at(-1)
        remember(history.slice(0,-1));show(id);select(id);focus(id)
      }:null}/>}
  </div>
}
