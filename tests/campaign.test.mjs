import test from 'node:test'
import assert from 'node:assert/strict'
import {campaign} from '../public/campaign.js'
import {questTracker} from '../public/progress.js'
import {maps} from '../public/catalog.js'
import {tasks,traders,evaluate} from '../public/taskModel.js'
import {changeEdition,itemPlan} from '../public/itemModel.js'
import {exportProfile,parseBackup,importProfile,namespace,updateProfiles} from '../public/profiles.js'

function setup(data={},ask=()=>true){
  const get=(k,f)=>structuredClone(data[k]??f),set=(k,v)=>data[k]=structuredClone(v)
  const tracker=questTracker(maps,get,set)
  const map=tracker.load(maps.interchange)
  const selection=mid=>new Set(get(mid+'-selection',[]))
  const select=(mid,qid,value)=>{
    const selected=selection(mid)
    if(value)selected.add(qid);else selected.delete(qid)
    set(mid+'-selection',[...selected])
  }
  const hub=campaign({maps,tracker,tasks,traders,evaluate,get,set,mode:'pve',changeEdition,selection,select,ask})
  hub.hydrate()
  return {hub,map,tracker}
}

test('Prestige uses only the relevant New Beginning variant for unlocks, raids and stock',()=>{
  const data={}
  const {hub}=setup(data)
  const variants=tasks.filter(q=>q.prestigeTarget)
  assert.equal(variants.length,4)
  assert.equal(hub.state.prestige,0)
  for(let prestige=0;prestige<=6;prestige++){
    hub.update({level:79,prestige})
    const needed=new Set(itemPlan(tasks,hub.state,hub.statuses).sources.map(row=>row.task?.id))
    for(const q of variants){
      const current=q.prestigeTarget===prestige+1
      assert.equal(hub.statuses[q.id].status,current?'available':'locked')
      assert.equal(hub.raid(q.id,'lab',true),current)
      assert.equal(hub.inRaid(q.id,'lab'),current)
      assert.equal(needed.has(q.id),current)
    }
    assert.equal(setup(data).hub.state.prestige,prestige)
    assert.ok(!hub.statuses.collector.otherPrestige)
  }
  hub.update({level:30,prestige:2})
  assert.equal(hub.statuses['new-beginning-3'].status,'locked')
})

test('Graph and raid share individual objectives, while turning in is explicit',()=>{
  const data={'interchange-done':['book1']}
  const {hub,map,tracker}=setup(data)
  const q=hub.taskFor('interchange','success')
  const [book1,book2]=q.objectives
  const count=o=>hub.state.progress[q.id].counts[o.id]
  assert.equal(count(book1),1)
  hub.setObjective(q.id,book2.id,1)
  assert.ok(map.done.has('book2'))
  assert.notEqual(hub.statuses[q.id].status,'complete')
  tracker.togglePoint(maps.interchange.quests.find(q=>q.id==='success').points[0])
  hub.pointChanged('interchange','success')
  assert.equal(count(book1),0)
  hub.action(q.id,'complete')
  assert.ok(map.done.has('book1')&&map.completed.has('success'))
  const next=setup(data)
  assert.equal(next.hub.statuses[q.id].status,'complete')
  next.hub.action(q.id,'undo')
  assert.ok(!next.map.done.has('book1')&&next.map.done.has('book2'))
})

const chemical=['chemical-part-4','out-of-curiosity','big-customer']
for(const choice of chemical)test('Chemical choice, failed alternatives and undo · '+choice,()=>{
  const reserved={'out-of-curiosity|example':{item:[1,1]}}
  const data={campaign:{items:{reserved}}}
  const {hub}=setup(data)
  hub.update({level:42})
  for(const id of chemical){
    hub.action(id,'start')
    hub.raid(id,'customs',true)
  }
  const q=tasks.find(t=>t.id===choice)
  for(const o of q.objectives)hub.setObjective(choice,o.id,o.count)
  assert.equal(hub.statuses[choice].status,'ready')
  assert.ok(chemical.every(id=>hub.statuses[id].status!=='failed'))
  hub.action(choice,'complete')
  assert.deepEqual(hub.state.items.reserved,{})
  for(const id of chemical)if(id!==choice){
    assert.equal(hub.statuses[id].status,'failed')
    assert.ok(!hub.inRaid(id,'customs'))
  }
  assert.equal(hub.statuses['loyalty-buyout'].status,choice===chemical[0]?'never':'available')
  const reload=setup(data).hub
  reload.action(choice,'undo')
  assert.deepEqual(reload.state.items.reserved,reserved)
  for(const id of chemical){
    assert.equal(reload.statuses[id].status,choice===id?'ready':'active')
    assert.ok(reload.inRaid(id,'customs'))
  }
})
test('Cancelling a hand-in or edition change leaves existing progress untouched',()=>{
  const data={}
  const {hub}=setup(data,()=>false)
  hub.action('chemical-part-4','complete')
  hub.update({edition:'unheard'})
  assert.deepEqual(data,{})
})
test('A profile backup isolates modes, preserves other profiles and rejects unknown records',()=>{
  const db=new Map(),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),
    removeItem:k=>db.delete(k),get length(){return db.size},key:i=>[...db.keys()][i]}
  const p=updateProfiles('create','Alpha',storage).active
  storage.setItem(namespace(p,'campaign'),'{"level":24}')
  storage.setItem(namespace(p,'pvp/campaign'),'{"level":7}')
  storage.setItem(namespace(p,'season/woods-counts'),'{"A":4}')
  storage.setItem('raidpath:campaign','{"level":18}')
  const dump=exportProfile(p,storage)
  assert.equal(Object.keys(dump.records).length,3)
  const dest=importProfile(dump,'Alpha',storage)
  assert.notEqual(dest,p)
  assert.deepEqual(exportProfile(dest,storage).records,dump.records)
  assert.throws(()=>parseBackup(JSON.stringify({...dump,records:{profiles:{}}})))
  updateProfiles('delete',null,storage)
  assert.equal(storage.getItem(namespace(dest,'pvp/campaign')),null)
  assert.equal(storage.getItem(namespace(p,'pvp/campaign')),'{"level":7}')
  assert.equal(storage.getItem('raidpath:campaign'),'{"level":18}')
})
