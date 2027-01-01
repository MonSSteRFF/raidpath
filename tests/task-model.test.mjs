import test from 'node:test'
import assert from 'node:assert/strict'
import {tasks,traders,evaluate} from '../public/taskModel.js'
import {maps} from '../public/catalog.js'

const byId=new Map(tasks.map(t=>[t.id,t]))
const req=(id,status=['complete'],any)=>({id,status,any})

test('task index retains hand-ins, story milestones and every mapped objective',()=>{
  assert.equal(byId.size,tasks.length)
  assert.ok(tasks.filter(t=>t.gameId).length>=506)
  assert.ok(tasks.filter(t=>t.story).length>=10)
  const links=new Set()
  for(const t of tasks){
    assert.ok(t.ru&&t.en&&t.name&&t.objectives.length&&t.source,t.id)
    assert.ok(traders.some(tr=>tr.id===t.traderId),t.id)
    for(const id of [...t.requires.map(r=>r.id),...t.conflicts,...t.excludedBy||[]])assert.ok(byId.has(id),id)
    assert.equal(new Set(t.objectives.map(o=>o.id)).size,t.objectives.length)
    for(const o of t.objectives){
      assert.ok(o.id&&o.name&&o.count>=1,t.id)
      for(const {mapId,pointId} of o.points){
        const {questId}=t.mapQuests.find(q=>q.mapId===mapId)
        const q=maps[mapId].quests.find(q=>q.id===questId)
        assert.ok(q.points.some(p=>p.id===pointId),t.id+'/'+mapId+'/'+pointId)
        const key=mapId+'/'+pointId
        assert.ok(!links.has(key),key)
        links.add(key)
      }
    }
  }
  for(const m of Object.values(maps))for(const q of m.quests){
    if(q.id==='ticket-route')continue
    for(const p of q.points)assert.ok(links.has(m.id+'/'+p.id),q.id+'/'+p.id)
  }
  assert.ok(!byId.has('ticket-route')&&!byId.has('boreas-route'))
  assert.equal(byId.get('loyalty-buyout').objectives[0].count,1_000_000)
  assert.equal(byId.get('loyalty-buyout').mapQuests.length,0)
  assert.notEqual(byId.get('shortage').traderId,byId.get('winter-shortage').traderId)
  assert.equal(byId.get('the-key-to-success').mapQuests[0].questId,'success')
  assert.equal(byId.get('inventory-files-bear').objectives.filter(o=>o.points.length).length,3)
  assert.equal(byId.get('inventory-files-bear').objectives.filter(o=>o.type==='giveQuestItem').length,3)
  assert.ok(byId.get('tour').objectives.some(o=>o.items.length&&o.count===8000))
})

test('active and completed items are distinct until Chemical part 4 is handed in',()=>{
  const keys=['chemical-part-4','out-of-curiosity','big-customer']
  const all=Object.fromEntries(keys.map(id=>[id,{status:'active'}]))
  all[keys[0]].counts=Object.fromEntries(byId.get(keys[0]).objectives.map(o=>[o.id,o.count]))
  const before=evaluate(tasks,{level:50,progress:all})
  assert.equal(before[keys[0]].status,'ready')
  assert.ok(before[keys[1]].conditions.every(c=>c.met))
  for(const selected of keys){
    const progress={...all,[selected]:{status:'complete'}}
    const result=evaluate(tasks,{level:50,progress})
    for(const k of keys)assert.equal(result[k].status,selected===k?'complete':'failed')
    assert.equal(result['loyalty-buyout'].status,selected===keys[0]?'never':'available')
  }
  assert.equal(evaluate(tasks,{level:1,progress:{[keys[0]]:{status:'failed'}}})['loyalty-buyout'].status,'locked')
})

test('mandatory and alternative prerequisites, cycles and incomplete data',()=>{
  const rows=[{id:'a'},{id:'b'},{id:'c'},{id:'target',requires:[req('a'),req('b',undefined,'routes'),req('c',undefined,'routes')]},
    {id:'cycle1',requires:[req('cycle2')]},{id:'cycle2',requires:[req('cycle1')]},{id:'missing',requires:[req('unknown')]}]
  const progress={a:{status:'complete'},b:{status:'failed'}}
  const initial=evaluate(rows,{progress})
  for(const k of ['cycle1','cycle2','missing','target'])assert.equal(initial[k].status,'locked')
  const after=status=>evaluate(rows,{progress:{...progress,c:{status}}})
  assert.equal(after('complete').target.status,'available')
  assert.equal(after('failed').target.status,'never')
})

test('Ragman LL2 task count is separate from the trader level and can be corrected',()=>{
  const task=byId.get('minibus')
  assert.equal(task.ll,null)
  assert.equal(task.groupLevel,2)
  const state={progress:{},traders:{[task.traderId]:{level:4}}}
  const result=()=>evaluate(tasks,state).minibus
  assert.equal(result().status,'locked')
  for(const id of ['audit','dandies','break-the-deal','nothing-fishy-about-this']){
    state.progress[id]={status:'complete'}
  }
  assert.equal(result().status,'available')
  const threshold=result().conditions.find(c=>c.variableId)
  assert.ok(threshold.text.includes('LL2')&&threshold.text.includes('4 / 4'))
  state.variables={[threshold.variableId]:0}
  assert.equal(result().status,'locked')
  state.variables[threshold.variableId]=null
  assert.equal(result().status,'available')
})

test('wait timers require a timestamp, player inputs and optional objectives are independent',()=>{
  const rows=[{id:'a'},{id:'b',requires:[req('a')],delayMin:10,delayMax:10},{id:'c',faction:'USEC',minLevel:2,traderId:'p',ll:2,
    objectives:[{id:'kills',count:5},{id:'side',count:1,optional:true}]}]
  const state={progress:{a:{status:'complete'}},level:2,traders:{p:{level:2}},faction:'USEC'}
  assert.equal(evaluate(rows,state).b.status,'locked')
  state.progress.a.at=5000
  assert.equal(evaluate(rows,state,14999).b.status,'locked')
  assert.equal(evaluate(rows,state,15000).b.status,'available')
  assert.equal(evaluate(rows,state).c.status,'available')
  assert.equal(evaluate(rows,{...state,faction:'BEAR'}).c.status,'never')
  assert.equal(evaluate(rows,{...state,traders:{}}).c.status,'locked')
  state.progress.c={counts:{kills:3}}
  assert.equal(evaluate(rows,state).c.status,'active')
  state.progress.c.counts.kills=5
  assert.equal(evaluate(rows,state).c.status,'ready')
})
