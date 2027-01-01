import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {prepare,plan} from '../public/routing.js'
import {nearestPassage} from '../public/waypoints.js'
import {exitLabel,exitActions,extractionRules,addExitDoors} from '../public/extraction.js'
import {raidInventory} from '../ui/raidInventory.js'
import {itemCatalog} from '../public/itemData.js'
import index from '../ui/raidItems.json' with {type:'json'}

const exit=(map,id)=>map.exits.find(e=>e.id===id)
const quest=(map,id)=>map.quests.find(q=>q.id===id).points
test('Every registered extraction is on its map and every key and item is a local image',()=>{
  const files=new Set(readdirSync('public/assets').filter(name=>name.startsWith('item-')))
  for(const [id,[ru,en,w,h]] of Object.entries(index.items)){
    assert.ok(ru&&en&&w>=1&&w<=6&&h>=1,id)
    const path='item-'+id+'.webp'
    assert.ok(files.delete(path))
    assert.equal(readFileSync('public/assets/'+path).toString('ascii',8,12),'WEBP')
  }
  // The progress tracker also needs art for later quests and upgrades.
  for(const item of Object.values(itemCatalog))if(item.img)files.delete('item-'+item.id+'.webp')
  assert.equal(files.size,0)
  for(const map of Object.values(maps)){
    addExitDoors(map)
    addExitDoors(map)
    assert.equal(index.keys[map.id].length,map.keys.length)
    for(const id of index.keys[map.id])if(id)assert.ok(index.items[id])
    for(const [id,r] of Object.entries(extractionRules[map.id]||{})){
      assert.ok(exit(map,id),id)
      for(const item of [...r.cards||[],...r.items||[],r.inRaid].filter(Boolean))assert.ok(index.items[item])
      for(const i of r.keys||[])assert.ok(index.keys[map.id][i])
    }
    const ids=new Set(map.quests.flatMap(q=>q.points.map(p=>p.id)))
    for(const [id,rule] of Object.entries(index.goals[map.id])){
      assert.ok(ids.has(id),id)
      for(const i of rule.doors||[])assert.ok(index.keys[map.id][i])
      for(const item of [rule.bring,rule.out])if(item)assert.ok(index.items[item[0]]&&item[1]>0)
    }
  }
})

test('All automatic switch and key stops have a physical route to extraction on both modes',()=>{
  for(const map of Object.values(maps)){
    const exits=map.exits.filter(e=>exitActions(map,e).length)
    if(!exits.length)continue
    const graph=prepare(map,map.estimated?null:JSON.parse(readFileSync('public/assets/'+map.id+'.graph.json')))
    for(const e of exits){
      const steps=exitActions(map,e)
      for(const p of steps){
        assert.deepEqual(map[p.access][p.index].slice(1,4),[p.x,p.y,p.floor])
        if(!map.estimated)Object.assign(p,nearestPassage(graph,p.x,p.y,p.floor))
      }
      for(const mode of ['short','safe']){
        const r=plan(graph,[],null,steps[0],mode,{after:[...steps.slice(1),e]})
        assert.ok(!r.direct&&Number.isFinite(r.distance)&&r.distance>0,map.id+' '+e.name)
        assert.deepEqual(r.stops.map(p=>p.id),[...steps,e].map(p=>p.id))
      }
    }
  }
})

test('Access order, real door instead of key spawn, co-op and conditional labels',()=>{
  const {lab,interchange,customs}=maps
  const parking=exit(lab,'parking')
  assert.deepEqual(exitActions(lab,parking).map(p=>p.floor),[2])
  assert.equal(parking.floor,1)
  assert.deepEqual(exitActions(interchange,exit(interchange,'safe')).map(p=>p.floor),[0,2,0])
  const zb=exit(customs,'exit-3f7e27d7ba')
  assert.deepEqual(exitActions(customs,zb).map(p=>p.access),['switches','keys'])
  assert.match(raidInventory(customs,[],[zb]).keys.entries[0].name,/1013/)
  assert.equal(exitLabel(interchange,exit(interchange,'coop')),'Лагерь Диких (совм.)')
  assert.equal(exitLabel(interchange,exit(interchange,'car')),'А-выход ООН у ТЭЦ (50/50)')
  assert.equal(exitLabel(interchange,exit(interchange,'rail')),exit(interchange,'rail').name)
})

test('Interchange marker count follows the remaining objectives, documents never count as supplies',()=>{
  const m=maps.interchange
  const [a,b,c]=quest(m,'minibus')
  const files=quest(m,'files')
  const kit=raidInventory(m,[{...a,finished:true},b,...files],[exit(m,'car')])
  assert.equal(kit.bring.total,1)
  assert.match(kit.bring.entries[0].name,/MS2000/)
  assert.equal(kit.out.total,3)
  assert.equal(kit.out.entries.length,3)
  assert.equal(kit.money.total,150)
  assert.equal(raidInventory(m,[b,c]).bring.total,2)
  assert.equal(raidInventory(m,[a,b,c]).bring.total,3)
  assert.equal(raidInventory(m,[],[exit(m,'car')],new Set(['car'])).money.total,0)
  assert.equal(raidInventory(m,[b],[],undefined,true).bring.entries[0].name,'MS2000 Marker')
})

test('Two goals behind one door share the same unlock, different doors using the same key count separately',()=>{
  const m=maps.lab
  const kit=raidInventory(m,quest(m,'employee'))
  assert.equal(kit.keys.entries.length,1)
  assert.equal(kit.keys.total,1)
  const key=i=>({custom:true,place:{access:'keys',index:i}})
  assert.equal(raidInventory(m,[key(6),key(6),key(8)]).keys.total,2)
  assert.equal(raidInventory(m,[key(6),key(8)]).keys.entries.length,1)
  assert.equal(raidInventory(maps.interchange,[key(10)]).keys.total,2)
  const transit=exit(maps.shoreline,'transit-43')
  assert.equal(raidInventory(maps.shoreline,[],[transit]).keys.total,2)
  const safe=exit(maps.interchange,'safe')
  assert.equal(raidInventory(maps.interchange,[],[safe]).keys.total,1)
  assert.equal(raidInventory(maps.interchange,[],[safe],new Set(['access-safe-1'])).keys.total,0)
})
