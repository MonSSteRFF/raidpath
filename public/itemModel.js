import {itemCatalog,hideout} from './itemData.js'

export const editions={standard:'Standard',left:'Left Behind',prepare:'Prepare for Escape',eod:'Edge of Darkness',unheard:'The Unheard Edition'}
export const categories=['quests','story','hideout']
export const currency=new Set(['5449016a4bdc2d6f028b456f','5696686a4bdc2da3298b456a','569668774bdc2da2298b4568'])
export function initialLevel(id,edition){
  if(id==='stash')return ({standard:1,left:2,prepare:3,eod:4,unheard:4})[edition]||1
  if(id==='cultist-circle'&&edition==='unheard')return 1
  return 0
}
const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0
export const levelOf=(station,items,edition)=>Math.min(station.levels.length,
  Math.max(initialLevel(station.id,edition),integer(items.levels?.[station.id])))
function cleanModules(items,edition){
  const reserved={...items.reserved}
  for(const s of hideout){
    const level=levelOf(s,items,edition)
    for(const id of Object.keys(reserved))if(id.startsWith('@'+s.id+'|')&&+id.split('|')[1]<=level)delete reserved[id]
  }
  return {...items,reserved}
}
export const changeEdition=(items={},edition)=>cleanModules({...items,undo:null},edition)
const withUndo=(items,patch,objective)=>{
  const {undo,filters,...before}=items
  return {...items,...patch,undo:{before,objective}}
}
export function changeLevel(items,station,n,edition){
  const levels={...items.levels,[station.id]:Math.min(station.levels.length,integer(n))}
  return cleanModules(withUndo(items,{levels}),edition)
}

const types=new Set(['findItem','giveItem','plantItem','mark','useItem','buildWeapon','sellItem'])
const sameItems=(a,b)=>a.items.length===b.items.length&&a.items.every(id=>b.items.includes(id))
function taskRows(tasks,state,statuses,catalog){
  const rows=[]
  for(const task of tasks){
    const status=statuses[task.id]?.status||state.progress?.[task.id]?.status||'locked'
    if(status==='never'||status==='failed'||statuses[task.id]?.otherPrestige)continue
    const counts=state.progress?.[task.id]?.counts||{}
    const choices=task.conflicts?.length>0||task.requires?.some(r=>r.status?.includes('failed')&&statuses[r.id]?.status!=='failed')
    const base={task,group:task.story?'story':'quests',done:status==='complete',future:status==='locked',conditional:!!choices}
    const objectives=task.objectives.filter(o=>types.has(o.type)&&o.items?.length)
    for(const o of objectives){
      // A find-and-turn-in pair consumes the same copies only once.
      const linked=other=>other.optional===o.optional&&sameItems(o,other)
      const handed=objectives.filter(q=>q.type==='giveItem'&&linked(q)).reduce((a,r)=>a+r.count,0)
      const total=Math.max(0,o.count-(o.type==='findItem'?handed:0))
      if(!total)continue
      const options=[...new Set(o.items.filter(id=>catalog[id]&&!catalog[id].quest))]
      if(!options.length)continue
      const found=o.type==='giveItem'&&objectives.find(q=>q.type==='findItem'&&linked(q))
      const paid=base.done?total:Math.min(total,Math.max(0,integer(counts[o.id])-(o.type==='findItem'?handed:0)))
      rows.push({...base,options,id:task.id+'|'+o.id,total,paid,objective:o,optional:!!o.optional,
        fir:!!(o.foundInRaid||found?.foundInRaid),tool:o.type==='findItem',offset:o.count-total})
    }
    for(const key of new Set(task.neededKeys||[])){
      if(!catalog[key]||catalog[key].quest||objectives.some(o=>o.items.includes(key)))continue
      rows.push({...base,options:[key],id:task.id+'|key:'+key,total:1,paid:base.done?1:0,tool:true,key:true})
    }
  }
  return rows
}
function moduleRows(stations,state){
  const rows=[],items=state.items||{},levels={}
  for(const s of stations)levels[s.id]=levelOf(s,items,state.edition)
  for(const station of stations)for(const step of station.levels){
    const now=levels[station.id],done=step.level<=now
    const later=step.level>now+1
    const future=later||step.required?.some(([id,l])=>levels[id]<l)||
      step.traders?.some(([id,l])=>(state.traders?.[id]?.level||0)<l)
    for(const [item,total,fir,tool] of step.items){
      const id='@'+station.id+'|'+step.level+'|'+item
      rows.push({id,group:'hideout',station,step,options:[item],future,later,done,total,tool:!!tool,
        fir:!!fir,paid:done?total:Math.min(total,integer(items.paid?.[id]))})
    }
  }
  return rows
}

export function itemPlan(tasks,state,statuses,stations=hideout,catalog=itemCatalog){
  const items=state.items||{},cards=new Map(),reserved={}
  function card(id){
    if(!cards.has(id)){
      const [count,fir]=items.stock?.[id]||[]
      cards.set(id,{...catalog[id],id,count:integer(count),fir:Math.min(integer(count),integer(fir)),held:0,heldFir:0,rows:[]})
    }
    return cards.get(id)
  }
  const sources=[...taskRows(tasks,state,statuses,catalog),...moduleRows(stations,state)]
  // Reconcile allocations before filtering. A hidden panel or a collapsed
  // level never makes copies available to allocate a second time.
  for(const s of sources){
    let left=s.total-s.paid
    const parts=new Map(),saved=items.reserved?.[s.id]||{}
    for(const id of Object.keys(saved)){
      if(!s.options.includes(id)||left<=0)continue
      const c=card(id),[amount,marked]=saved[id]
      const n=Math.min(integer(amount),left),fir=Math.min(c.fir-c.heldFir,s.fir?n:integer(marked),n)
      const use=fir+(s.fir?0:Math.min(n-fir,c.count-c.fir-c.held+c.heldFir))
      if(!use)continue
      ;(reserved[s.id]??={})[id]=[use,fir]
      c.held+=use;c.heldFir+=fir
      parts.set(id,{held:use,heldFir:fir,need:use})
      left-=use
    }
    // Alternatives share a single balance. Assign only the unpaid remainder
    // to the currently selected variant. Existing allocations stay intact.
    const preferred=items.choices?.[s.id]
    const chosen=s.options.includes(preferred)
    const id=chosen?preferred:s.options[0]
    if(left||!parts.size){
      const part=parts.get(id)||{need:0,held:0,heldFir:0}
      part.need+=left
      parts.set(id,part)
    }
    for(const [key,part] of parts)card(key).rows.push({...s,...part,item:key,remaining:left,
      undecided:s.options.length>1&&!chosen&&!part.held})
  }
  for(const id of Object.keys(items.stock||{}))if(catalog[id]&&!catalog[id].quest)card(id)
  return {cards,reserved,sources}
}

export function sums(rows){
  const counters=Object.fromEntries(categories.map(group=>[group,{need:0,held:0}]))
  let need=0,held=0,fir=0,heldFir=0,tool
  for(const r of rows){
    if(r.key&&r.need){
      // A key can open different rooms. Keep a single physical reserve.
      if(!tool||r.held>tool.held)tool=r
      continue
    }
    need+=r.need;held+=r.held
    if(r.fir){fir+=r.need;heldFir+=r.heldFir}
    counters[r.group].need+=r.need
    counters[r.group].held+=r.held
  }
  if(tool){
    need++;held+=tool.held
    counters[tool.group].need++
    counters[tool.group].held+=tool.held
  }
  return {need,held,fir,heldFir,missing:need-held,counters}
}

export function setStock(items,plan,id,n,fir){
  const c=plan.cards.get(id)
  if(!c||!Number.isSafeInteger(n)||!Number.isSafeInteger(fir)||fir<0||fir>n||fir<c.heldFir||n-fir<c.held-c.heldFir)return null
  return withUndo(items,{stock:{...items.stock,[id]:[n,fir]},reserved:plan.reserved})
}

export function allocate(items,plan,row,kind,n){
  if(!integer(n))return null
  const {item,id,tool,objective}=row,c=plan.cards.get(item)
  if(!c||!c.rows.includes(row))return null
  const reserved={...plan.reserved},parts={...reserved[id]}
  let [held,heldFir]=parts[item]||[0,0]
  let stock=c.count,fir=c.fir
  let change,paid=items.paid
  if(kind==='release'){
    if(n>held)return null
    held-=n
    heldFir=Math.min(held,heldFir)
  }else if(kind==='reserve'||kind==='submit'){
    if(n>row.need||kind==='reserve'&&n>row.need-held)return null
    if(row.key&&c.rows.some(r=>r.key&&r.held))return null
    const free=stock-c.held,freeFir=fir-c.heldFir
    const extra=kind==='reserve'?n:Math.max(0,n-held)
    if(extra>(row.fir?freeFir:free))return null
    // Preserve unallocated FIR copies unless the requirement specifically
    // calls for them or all ordinary copies have already been assigned.
    const usedFir=row.fir?extra:Math.max(0,extra-(free-freeFir))
    held+=extra;heldFir+=usedFir
    if(kind==='submit'){
      if(row.key)return null
      const marked=Math.max(0,n-(held-heldFir))
      held-=n;heldFir-=marked
      if(!tool){stock-=n;fir-=marked}
      if(objective)change={task:row.task.id,id:objective.id,before:row.paid+row.offset,after:row.paid+row.offset+n}
      else paid={...paid,[id]:row.paid+n}
    }
  }else return null
  if(held)parts[item]=[held,heldFir]
  else delete parts[item]
  if(Object.keys(parts).length)reserved[id]=parts
  else delete reserved[id]
  return withUndo(items,{stock:{...items.stock,[item]:[stock,fir]},reserved,paid},change)
}

export function selectVariant(items,row,id){
  if(!row.options.includes(id))return items
  return withUndo(items,{choices:{...items.choices,[row.id]:id}})
}
export function undoItems(items){
  return items.undo?{...items.undo.before,filters:items.filters}:items
}
