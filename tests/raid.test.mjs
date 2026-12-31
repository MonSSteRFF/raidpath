import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {prepare,plan,distanceLeft} from '../public/routing.js'
import {moveStop,itinerary,comparePaths,raidBudget,roomTime,addLoot} from '../public/raid.js'
import {travelTime,defaultPace} from '../public/pace.js'
import {profiles,namespace,updateProfiles} from '../public/profiles.js'

const map=maps.interchange
const graph=prepare(map,JSON.parse(readFileSync('public/assets/interchange.graph.json')))
const points=map.quests.filter(q=>['success','minibus','files'].includes(q.id)).flatMap(q=>q.points)
const open=()=>false

test('manual stop order and extraction suffix survive both routing modes',()=>{
  const order=points.map(p=>p.id)
  const expected=moveStop(order,order[3],order[1])
  assert.deepEqual(expected.slice(0,4),[order[0],order[3],order[1],order[2]])
  const tail=['car','emer'].map(id=>map.exits.find(e=>e.id===id))
  for(const mode of ['safe','short']){
    const trip=itinerary(graph,points,null,tail,mode,expected)
    assert.deepEqual(trip.stops.map(p=>p.id),[...expected,'car','emer'])
    const first=itinerary(graph,points,null,tail.slice(0,1),mode,expected)
    assert.equal(first.distance+trip.steps.at(-1).meters,trip.distance)
    const car=itinerary(graph,[],null,tail,mode,[])
    assert.ok(Math.abs(car.steps.at(-1).meters-trip.steps.at(-1).meters)<1e-6)
  }
})

test('comparison only highlights unique edges and integrates exposure at sprint and walking speeds',()=>{
  const here={id:'a'},there={id:'b'}
  const route=pts=>({segments:[{pts,floor:0,target:there}],steps:[{stop:here,meters:0},{stop:there,meters:200}]})
  const a=route([[0,0],[140,0],[200,0]]),b=route([[0,0],[140,0],[140,60]])
  const comparison=comparePaths({units:1},{danger:{risk:(x,y)=>x>140&&y===0?1:0}},a,b,open,defaultPace)
  assert.deepEqual(comparison.lines[0].pts,[[140,0],[140,60]])
  assert.deepEqual(comparison.active[0].pts,[[140,0],[200,0]])
  assert.equal(comparison.current.exposure,Math.round(26+(60-26*1.2)/5))
  assert.equal(comparison.other.exposure,0)
})

test('room searches and raid reserve reduce the automatic loot allowance',()=>{
  const p={custom:true,x:10,y:15,floor:0,place:{access:'keys'}}
  assert.equal(roomTime([p,{...p},{...p,custom:false,exitAction:true}]),120)
  assert.equal(roomTime([p,{...p,floor:1}]),240)
  assert.deepEqual(raidBudget(25,10,8*60,120),{left:900,free:300,shortfall:0})
  assert.deepEqual(raidBudget(25,15,8*60,120),{left:900,free:0,shortfall:0})
  assert.deepEqual(raidBudget(25,15,8*60+1,120),{left:899,free:0,shortfall:1})
  assert.deepEqual(raidBudget(1,10,100,50),{left:-90,free:0,shortfall:690})
})

test('all maps have raid lengths including both Factory variants',()=>{
  for(const m of Object.values(maps))assert.ok(Number.isInteger(m.raidDuration)&&m.raidDuration>0,m.id)
  assert.equal(maps.factory.raidDuration,20)
  assert.equal(maps.factory.nightDuration,25)
  assert.equal(maps.lab.raidDuration,30)
  assert.equal(maps.interchange.raidDuration,40)
})

test('automatic loot fits the time budget without replacing manual stops',()=>{
  const base=plan(graph,points),before=base.stops.map(p=>p.id)
  assert.equal(addLoot(map,graph,base,'short',defaultPace,open,0),base)
  const extra=addLoot(map,graph,base,'short',defaultPace,open,90)
  const added=extra.stops.filter(p=>p.loot)
  assert.ok(added.length>0)
  assert.deepEqual(extra.stops.filter(p=>!p.loot).map(p=>p.id),before)
  assert.deepEqual(base.stops.map(p=>p.id),before)
  assert.ok(travelTime(distanceLeft(extra,open)).seconds+added.reduce((s,p)=>s+p.search,0)<=travelTime(base.distance).seconds+90)
})

test('local profiles keep progress, shared seasons, selections and counters separate across renames and deletion',()=>{
  const db=new Map()
  const storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k),
    key:i=>[...db.keys()][i],get length(){return db.size}}
  const change=(action,value)=>updateProfiles(action,value,storage)
  db.set('raidpath:lab-done','["old"]')
  db.set('raidpath:language','"en"')
  assert.equal(profiles(storage).active,'original')
  change('rename','First')
  const second=change('create','Second').active
  for(const k of ['lab-done','lab-counts','lab-selection','season-2','questUndo','lab-waypoints']){
    assert.ok(!db.has(namespace(second,k)))
    db.set(namespace(second,k),'data')
  }
  change('create','Third')
  change('create','Fourth')
  assert.equal(change('select',second).list.length,4)
  assert.equal(change('rename','New name').active,second)
  change('select','original')
  change('delete')
  assert.equal(db.get(namespace(second,'lab-done')),'data')
  assert.equal(db.has('raidpath:lab-done'),false)
  change('delete')
  assert.equal([...db.keys()].some(k=>k.includes(second)),false)
  assert.equal(db.get('raidpath:language'),'"en"')
})
