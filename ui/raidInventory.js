import index from './raidItems.json' with {type:'json'}
import {extractionRules,exitActions} from '../public/extraction.js'

const euros='569668774bdc2da2298b4568'
const ariadne='67e183377c6c2011970f3149'
const sum=(values)=>values.reduce((n,v)=>n+v,0)

// Only active stops belong in the plan. Track physical doors separately
// from the item: one room with three goals still takes just one unlock.
export function raidInventory(map,points=[],exits=[],visited=new Set(),english=false){
  const groups={keys:new Map(),bring:new Map(),money:new Map(),out:new Map()}
  const doors=new Set()
  const labels=new Map(map.quests.map(q=>[q.id,q.name]))
  function add(section,id,count,source,options={}){
    const info=index.items[id]
    if(!info)return
    const group=groups[section]
    const entry=group.get(id)||{id,name:info[english?1:0],width:info[2],height:info[3],count:0,sources:[]}
    if(source&&!entry.sources.includes(source))entry.sources.push(source)
    entry.count+=count
    if(options.choice)entry.choice=true
    if(options.inRaid)entry.inRaid=true
    group.set(id,entry)
  }
  function key(i,source){
    const id=index.keys[map.id]?.[i]
    if(!id)return
    add('keys',id,doors.has(i)?0:1,source,{inRaid:id===ariadne})
    doors.add(i)
  }
  const routeExits=new Set(exits)
  for(const p of points){
    if(p.finished||p.exitAction||p.unlocated)continue
    const place=p.access?p:p.place
    if(place?.access==='keys'){
      key(place.index,p.name)
      // KIBA always requires opening both gates in succession.
      if(map.id==='interchange'&&[10,13].includes(place.index))key(place.index===10?13:10,p.name)
    }
    if(!p.q)continue
    if(map.id==='icebreaker'&&p.id.endsWith('-heli'))routeExits.add(map.exits[0])
    const rule=index.goals[map.id]?.[p.id]
    if(!rule)continue
    const source=labels.get(p.q)||p.name
    for(const i of rule.doors||[])key(i,source)
    for(const slot of ['bring','out']){
      if(!rule[slot])continue
      const [id,count,choice]=rule[slot]
      add(slot,id,count,source,{choice})
    }
  }
  for(const exit of routeExits){
    if(visited.has(exit.id))continue
    const rule=extractionRules[map.id]?.[exit.id]
    if(!rule)continue
    const steps=exitActions(map,exit)
    for(const step of steps){
      if(step.access==='keys'&&!visited.has(step.id))key(step.index,exit.name)
    }
    for(const i of rule.keys||[]){
      if(!visited.has(steps[rule.reader]?.id))key(i,exit.name)
    }
    if(rule.fee)add('money',euros,rule.fee,exit.name)
    for(const id of rule.cards||[])add('keys',id,1,exit.name)
    for(const id of rule.items||[])add('bring',id,1,exit.name)
    // Notes and minefield maps expire after a raid. Do not instruct the
    // player to pack them from the stash.
    if(rule.inRaid)add('bring',rule.inRaid,1,exit.name,{inRaid:true})
  }
  return Object.fromEntries(Object.entries(groups).map(([section,rows])=>[section,{
    total:sum([...rows.values()].map(item=>item.count)),
    entries:[...rows.values()]
  }]))
}
