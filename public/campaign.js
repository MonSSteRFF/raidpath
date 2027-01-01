// The existing map tracker owns physical objectives. Store hand-ins and
// decisions separately so ticking the last marker cannot fail another task.
export function campaign({maps,tracker,tasks,traders,evaluate,get,set,mode,changeEdition,selection,select,ask}){
  let state={level:null,prestige:0,faction:'',edition:'standard',traders:{},progress:{},items:{},questFilters:{},history:{},...get('campaign',{}),mode}
  const index=new Map(tasks.map(t=>[t.id,t]))
  const byMap=new Map(),targets=new Map(),points=new Map()
  for(const m of Object.values(maps))for(const q of m.quests)for(const p of q.points)points.set(m.id+'/'+p.id,p)
  for(const t of tasks){
    const unique=new Map()
    for(const {mapId,questId} of t.mapQuests||[]){
      const m=maps[mapId],q=m?.quests.find(q=>q.id===questId)
      if(!q)continue
      byMap.set(mapId+'/'+questId,t)
      for(const p of q.points)unique.set((p.shared?'shared':mapId)+'/'+p.id,[m,p])
    }
    targets.set(t.id,[...unique.values()])
  }
  const taskFor=(mapId,qid)=>byMap.get(mapId+'/'+(mapId==='terminal'&&qid==='ticket-route'?'ticket':qid))
  function linked(objective){
    const refs=new Map()
    for(const {mapId,pointId} of objective.points||[]){
      const p=points.get(mapId+'/'+pointId)
      if(p)refs.set((p.shared?'shared':mapId)+'/'+pointId,[maps[mapId],p])
    }
    return [...refs.values()]
  }
  const links=new Map(tasks.flatMap(t=>t.objectives.map(o=>[o,linked(o)])))
  const total=p=>p.limit||1
  const getPoints=t=>targets.get(t.id).map(([m,p])=>[m.id,p.id,tracker.value(m,p)])
  const write=changes=>{
    const groups=new Map()
    for(const [id,pid,value] of changes){
      const m=maps[id],p=points.get(id+'/'+pid)
      if(!p)continue
      if(!groups.has(m))groups.set(m,[])
      groups.get(m).push([p,Math.max(0,Math.min(total(p),value))])
    }
    tracker.writePoints(groups)
  }
  let statuses={}
  function reevaluate(){statuses=evaluate(tasks,state)}
  function update(patch){
    if(patch.edition&&patch.edition!==state.edition){
      if(!ask('edition',patch.edition))return false
      patch={...patch,items:changeEdition(patch.items??state.items,patch.edition)}
    }
    state={...state,...patch}
    set('campaign',state)
    if(Object.keys(patch).some(k=>!['items','questFilters'].includes(k)))reevaluate()
    return true
  }
  function pull(t,initial=false){
    const old=state.progress[t.id]||{},counts={...old.counts}
    const pts=targets.get(t.id)
    if(!pts.length)return
    const complete=pts.every(([m,p])=>tracker.value(m,p)===total(p))
    for(const o of t.objectives){
      const refs=links.get(o)
      if(!refs.length)continue
      const tally=refs.reduce((sum,[m,p])=>sum+tracker.value(m,p),0)
      const required=refs.reduce((sum,[,p])=>sum+total(p),0)
      counts[o.id]=tally===required?o.count:Math.min(tally,o.count)
    }
    if(!Object.keys(old).length&&!pts.some(([m,p])=>tracker.value(m,p)))return
    const entry={...old,counts}
    if(initial&&complete&&!old.status&&!t.conflicts.length)entry.status='complete'
    if(!initial&&entry.status==='complete'&&!complete)entry.status='active'
    if(!entry.status&&pts.some(([m,p])=>tracker.value(m,p)))entry.status='active'
    state.progress[t.id]=entry
  }
  function hydrate(){
    state={...state,progress:{...state.progress}}
    for(const t of tasks)pull(t,true)
    reevaluate()
  }
  function pointChanged(mapId,qid){
    const t=taskFor(mapId,qid)
    if(!t)return
    state={...state,progress:{...state.progress}}
    pull(t)
    update({progress:state.progress})
  }
  function setObjective(id,oid,n,items){
    const task=index.get(id),o=task?.objectives.find(o=>o.id===oid)
    if(!o||!Number.isFinite(n))return
    n=Math.max(0,Math.min(o.count,Math.floor(n)))
    const entry=state.progress[id]||{}
    const next={...entry,status:'active',counts:{...entry.counts,[oid]:n}}
    const refs=links.get(o)
    if(refs.length){
      let left=n===o.count?Infinity:n
      const changes=refs.slice().sort(([a,p],[b,q])=>tracker.value(b,q)-tracker.value(a,p)).map(([m,p])=>{
        const count=Math.min(left,total(p));left-=count
        return [m.id,p.id,count]
      })
      write(changes)
    }
    update({progress:{...state.progress,[id]:next},items:items??state.items})
  }
  function action(id,kind){
    const task=index.get(id)
    if(!task)return false
    const progress={...state.progress},history={...state.history},old=progress[id]||{counts:{}}
    if(kind==='start'){
      progress[id]={...old,status:'active',at:Date.now()}
      return update({progress})
    }
    const items={...state.items,reserved:{...state.items.reserved},undo:null}
    const prior=history[id]
    if(kind==='undo'){
      if(old.by&&history[old.by])return action(old.by,'undo')
      if(prior){
        for(const [k,v] of Object.entries(prior.entries))if(v)progress[k]=v;else delete progress[k]
        write(prior.points)
        for(const [mid,qid] of prior.removed)select(mid,qid,true)
        Object.assign(items.reserved,prior.reserved)
        delete history[id]
      }else{
        const pts=targets.get(id)
        if(pts.length){
          const [m,p]=pts.at(-1)
          write([[m.id,p.id,Math.max(0,tracker.value(m,p)-1)]])
        }
        progress[id]={status:'active',counts:{}}
      }
    }else if(kind==='restart'){
      if(!task.restartable||!ask('restart',task))return false
      progress[id]={status:'active',at:Date.now(),counts:{}}
      write(targets.get(id).map(([m,p])=>[m.id,p.id,0]))
      delete history[id]
    }else{
      const completing=kind==='complete'
      if(!completing&&kind!=='fail')return false
      if(completing&&['failed','never'].includes(statuses[id]?.status))return false
      const alternatives=completing?task.conflicts.map(k=>index.get(k)).filter(Boolean):[]
      if(alternatives.length&&!ask('choice',task,alternatives))return false
      const save=history[id]={entries:{[id]:progress[id]||null},points:getPoints(task),removed:[],reserved:{}}
      progress[id]={...old,status:completing?'complete':'failed',at:Date.now()}
      if(completing){
        progress[id].counts=Object.fromEntries(task.objectives.map(o=>[o.id,o.optional?(old.counts?.[o.id]||0):o.count]))
        write(targets.get(id).map(([m,p])=>[m.id,p.id,total(p)]))
      }
      for(const alt of alternatives){
        save.entries[alt.id]=progress[alt.id]||null
        if(alt.id==='chemical-part-4'||alt.conflicts.includes('chemical-part-4')||
          ['ready','active'].includes(statuses[alt.id]?.status))
          progress[alt.id]={...progress[alt.id],counts:progress[alt.id]?.counts||{},status:'failed',at:Date.now(),by:id}
      }
      const after=evaluate(tasks,{...state,progress})
      for(const t of tasks){
        const result=after[t.id]?.status
        if(t.id!==id&&(!['never','failed'].includes(result)||result===statuses[t.id]?.status))continue
        if(result!=='complete')for(const {mapId,questId} of t.mapQuests||[]){
          if(!selection(mapId).has(questId))continue
          save.removed.push([mapId,questId]);select(mapId,questId,false)
        }
        for(const [k,v] of Object.entries(items.reserved))if(k.startsWith(t.id+'|')){
          save.reserved[k]=v
          delete items.reserved[k]
        }
      }
    }
    return update({progress,history,items})
  }
  function raid(id,mapId,enabled){
    const task=index.get(id)
    if(!task||enabled&&(statuses[id]?.otherPrestige||['complete','failed','never'].includes(statuses[id]?.status)))return false
    for(const ref of task.mapQuests)if(ref.mapId===mapId)select(mapId,ref.questId,enabled)
    return true
  }
  function inRaid(id,mapId){
    return !statuses[id]?.otherPrestige&&!!index.get(id)?.mapQuests.some(r=>r.mapId===mapId&&selection(mapId).has(r.questId))
  }
  return {tasks,traders,hydrate,pointChanged,reevaluate,taskFor,update,setObjective,action,raid,inRaid,
    get state(){return state},get statuses(){return statuses}}
}
