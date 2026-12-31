import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {photosFor} from '../ui/photos.js'
import {prepare,plan,distanceLeft} from '../public/routing.js'
import {project,unproject,dimensions} from '../public/projection.js'

test('Развязка и Ледокол повёрнуты на 90° по часовой стрелке, координаты сохранённых точек обратимы',()=>{
  const rotated=[maps.interchange,maps.icebreaker]
  for(const m of rotated){
    assert.deepEqual(dimensions(m),[m.height,m.width])
    assert.deepEqual(project(m,0,0),[m.height,0])
    assert.deepEqual(project(m,m.width,0),[m.height,m.width])
    assert.deepEqual(project(m,0,m.height),[0,0])
  }
  for(const map of Object.values(maps)){
    for(const p of map.quests.flatMap(q=>q.points).filter(p=>!p.unlocated)){
      const pair=project(map,p.x,p.y)
      assert.deepEqual(pair,rotated.includes(map)?[map.height-p.y,p.x]:[p.x,p.y])
      const [x,y]=unproject(map,...pair)
      assert.ok(Math.hypot(x-p.x,y-p.y)<1e-8)
    }
  }
})

test('У каждой цели есть галерея или явно подписанный ориентир своей локации',()=>{
  const files=new Set()
  for(const map of Object.values(maps)){
    for(const p of map.quests.flatMap(q=>q.points)){
      const gallery=photosFor(map,p)
      assert.ok(gallery.length,map.id+' '+p.name)
      for(const [name,caption] of gallery){
        assert.ok(caption)
        files.add('quest-'+name+'.webp')
      }
      if(p.alternative&&map.id==='interchange'){
        const [x,y]=p.alternative
        assert.equal(photosFor(map,{...p,x,y})[0][0],p.id+'-alt')
      }
    }
  }
  assert.deepEqual(files,new Set(readdirSync('public/assets').filter(name=>name.startsWith('quest-'))))
  for(const file of files){
    const bytes=readFileSync('public/assets/'+file)
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.equal(bytes.readUInt32LE(4)+8,bytes.length)
  }
  assert.deepEqual(photosFor(maps.lab,{q:'success',id:'book1'}),[])
  assert.deepEqual(photosFor(maps.lab,{id:'point',custom:true}),[])
  const ultra=maps.interchange.quests.find(q=>q.id==='ultra').points[0]
  assert.match(photosFor(maps.interchange,ultra)[0][1],/^Ориентир/)
})

test('Банкоматы на Улицах привязаны к этажам ТД и подземного перехода',()=>{
  const map=maps['streets-of-tarkov']
  const points=map.quests.find(q=>q.id==='pyramid-scheme').points
  for(const [id,floor] of [['obj-6573058d6a542c099ce5d92b',2],['obj-65730597d64537696cc661c6',0]]){
    const point=points.find(p=>p.id===id)
    assert.equal(point.floor,floor)
    assert.match(photosFor(map,point)[0][1],/банкомат/)
  }
})

for(const id of ['interchange','lab','terminal','icebreaker']){
  test(id+' · каждому участку и переходу соответствует цель, метраж уменьшается только на её отрезок',()=>{
    const m=maps[id]
    const graph=prepare(m,m.estimated?null:JSON.parse(readFileSync('public/assets/'+id+'.graph.json')))
    const targets=id==='terminal'?m.quests.find(q=>q.id==='ticket-route').points:
      id==='icebreaker'?m.quests.find(q=>q.chapters).points.filter(p=>p.chapter===2):
        m.quests.slice(0,3).flatMap(q=>q.points).filter(p=>!p.unlocated)
    const result=plan(graph,targets)
    assert.ok(result.distance>0&&result.segments.length)
    let current
    for(const s of result.steps.toReversed()){
      if(s.stop)current=s.stop
      else assert.equal(s.target,current)
    }
    const indices=result.segments.map(s=>result.stops.indexOf(s.target))
    assert.ok(indices.every((index,i)=>index>=1&&(!i||index>=indices[i-1])))
    const step=result.steps.find(s=>s.meters>0)
    assert.ok(Math.abs(distanceLeft(result,p=>p===step.stop)-(result.distance-step.meters))<1e-6)
    assert.equal(distanceLeft(result,()=>true),0)
    assert.ok(Math.abs(distanceLeft(result,()=>false)-result.distance)<1e-6)
  })
}
