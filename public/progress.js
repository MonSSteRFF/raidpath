import {ticketPairs} from './ticket.js'

// A quest may have distinct objectives on several maps. Faction variants,
// quest parts and walkthroughs can share a wiki article, so use task IDs.
const key=q=>q.progressId??q.id
export function questTracker(maps,get,set){
  const groups=new Map(),shared=new Map()
  for(const m of Object.values(maps))for(const q of m.quests){
    if(!groups.has(key(q)))groups.set(key(q),[])
    groups.get(key(q)).push({m,q})
    for(const p of q.points)if(p.shared){
      if(!shared.has(p.id))shared.set(p.id,[])
      shared.get(p.id).push(m)
    }
  }
  const states=new Map(),completed=new Set()
  let current
  function refresh(){
    completed.clear()
    for(const q of current.quests){
      if(groups.get(key(q)).every(({m,q})=>q.points.every(p=>states.get(m).done.has(p.id))))completed.add(q.id)
    }
  }
  function load(map,params){
    current=map
    const season=get('season-2',{})
    const checked=new Set(params?.get('done')?.split(','))
    const kills=new Map((params?.get('kills')||'').split(',').map(s=>s.split(':')))
    for(const m of Object.values(maps)){
      const done=new Set(get(m.id+'-done',[])),counts={},saved=get(m.id+'-counts',{})
      for(const q of m.quests)for(const p of q.points){
        const fromLink=m===map||p.shared
        if(p.shared&&season[p.id]?.done||fromLink&&checked.has(p.id))done.add(p.id)
        if(p.limit){
          const n=Number((fromLink?kills.get(p.id):null)??(p.shared?season[p.id]?.count:saved[p.id]))
          counts[p.id]=done.has(p.id)?p.limit:Number.isInteger(n)&&n>0&&n<p.limit?n:0
        }
      }
      if(m.id==='terminal')for(const [base,guide] of ticketPairs){
        if(done.has(base)||done.has(guide)){done.add(base);done.add(guide)}
      }
      states.set(m,{done,counts})
    }
    refresh()
    return {...states.get(map),completed}
  }
  function value(m,p){
    const {done,counts}=states.get(m)
    return p.limit?counts[p.id]:Number(done.has(p.id))
  }
  // Merge only the changed objectives. A link or another tab can have
  // different progress for unrelated quests on the same map.
  function apply(m,changes){
    let local,counts,season
    for(const [p,n] of changes){
      const checked=n===(p.limit??1)
      const ids=(m.id==='terminal'&&ticketPairs.find(pair=>pair.includes(p.id)))||[p.id]
      const update=done=>{
        for(const id of ids)if(checked)done.add(id);else done.delete(id)
      }
      for(const target of p.shared?shared.get(p.id):[m]){
        const state=states.get(target)
        if(p.limit)state.counts[p.id]=n
        update(state.done)
      }
      if(p.shared){
        season??=get('season-2',{})
        season[p.id]={done:checked,count:n}
      }else{
        local??=new Set(get(m.id+'-done',[]))
        update(local)
        if(p.limit){
          counts??=get(m.id+'-counts',{})
          counts[p.id]=n
        }
      }
    }
    if(local)set(m.id+'-done',[...local])
    if(counts)set(m.id+'-counts',counts)
    if(season)set('season-2',season)
  }
  function togglePoint(p,delta){
    const n=value(current,p),limit=p.limit??1
    const next=delta==null?(n===limit?0:limit):Math.max(0,Math.min(limit,n+delta))
    if(next===n)return
    apply(current,[[p,next]])
    const q=current.quests.find(q=>q.id===p.q)
    const undo=get('questUndo',{})
    if(undo[key(q)]){
      delete undo[key(q)]
      set('questUndo',undo)
    }
    refresh()
  }
  function toggleQuest(q){
    const group=groups.get(key(q)),undo=get('questUndo',{})
    const restore=completed.has(q.id)
    // Remember only the values changed by this action. A second click can undo
    // it after a reload without clearing previously collected items or kills.
    const before=restore?undo[key(q)]:{}
    if(!before){
      // It was completed one point at a time. Reopen just the last objective.
      const last=q.points.at(-1)
      togglePoint(last,-1)
      return
    }
    const visited=new Set()
    for(const {m,q:part} of group){
      const changes=[]
      for(const p of part.points){
        const id=(p.shared?'shared':m.id)+'/'+p.id
        if(visited.has(id))continue
        visited.add(id)
        if(restore&&!Object.hasOwn(before,id))continue
        if(!restore&&states.get(m).done.has(p.id))continue
        if(!restore)before[id]=value(m,p)
        changes.push([p,restore?before[id]:(p.limit??1)])
      }
      apply(m,changes)
    }
    if(restore)delete undo[key(q)]
    else undo[key(q)]=before
    set('questUndo',undo)
    refresh()
  }
  function writePoints(changes){
    for(const [m,points] of changes)apply(m,points)
    refresh()
  }
  return {load,togglePoint,toggleQuest,value,writePoints}
}
