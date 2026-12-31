import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {decode} from '../public/pve.js'
import {prepare,plan} from '../public/routing.js'
import {nearestPassage} from '../public/waypoints.js'

const load=id=>prepare(maps[id],JSON.parse(readFileSync('public/assets/'+id+'.graph.json')))
const lab=load('lab'),mall=load('interchange')

test('Лаба · доступ к обеим комнатам южного крыла за старой границей карты',()=>{
  const [start,a,b]=[[109,520],[30,607],[66,608]].map(([x,y])=>nearestPassage(lab,x,y,1))
  assert.ok(a.distance<2&&b.distance<2)
  for(const mode of ['short','safe']){
    const trip=plan(lab,[a,b],start,null,mode)
    assert.equal(trip.segments.length,2)
    for(const {displayPts:pts,floor} of trip.segments){
      assert.equal(floor,1)
      assert.ok(pts.at(-1)[1]>600)
      for(let i=1;i<pts.length;i++)assert.ok(lab.clear(pts[i-1],pts[i],floor))
    }
  }
})

test('Лаба · центральный стол изолирован, проход вокруг него доступен',()=>{
  assert.equal(lab.clear([323,179],[323,179],2),false)
  assert.equal(lab.clear([323,166],[323,166],2),true)
  assert.equal(lab.clear([323,166],[323,191],2),false)
})

test('Лаба · двери по обе стороны восточной лестницы и вход в кафетерий',()=>{
  const across=(x,y)=>lab.clear([x,y-3],[x,y+3],2)
  assert.ok(!lab.clear([402,94],[410,94],2))
  for(const y of [106,124]){
    for(const x of [414,450])assert.ok(!across(x,y))
    for(const x of [418.5,453])assert.ok(across(x,y))
  }
  assert.ok(!across(418,149)&&!across(468,149))
  assert.ok(across(409,149)&&across(463,149))
  const [a,b]=[414,449].map(x=>nearestPassage(lab,x,97,2))
  for(const mode of ['short','safe'])for(const [start,end] of [[a,b],[b,a]]){
    const legs=plan(lab,[end],start,null,mode).segments
    assert.deepEqual(legs.map(s=>s.floor),[2])
    const {displayPts:pts}=legs[0]
    // Both rooms open onto the hall, with no shortcut through the stairwell.
    assert.ok(pts.some(([,y])=>y>=126))
    for(let i=1;i<pts.length;i++)assert.ok(lab.clear(pts[i-1],pts[i],2))
  }
})

test('Развязка · ограждение у ТЦ и тонкие стены обоих этажей не пропускают срезы',()=>{
  for(const [floor,a,b] of [
    [0,[228,256],[200,264]],
    [1,[550,408],[550,420]],
    [2,[384,416],[388,419.5]]
  ]){
    assert.ok(mall.clear(a,a,floor)&&mall.clear(b,b,floor))
    assert.ok(!mall.clear(a,b,floor)&&!mall.clear(b,a,floor))
    const [start,end]=[a,b].map(p=>nearestPassage(mall,...p,floor))
    for(const mode of ['short','safe']){
      const route=plan(mall,[end],start,null,mode)
      assert.ok(Number.isFinite(route.distance))
      for(const {displayPts:pts,floor:f} of route.segments){
        for(let i=1;i<pts.length;i++)assert.ok(mall.clear(pts[i-1],pts[i],f))
      }
    }
  }
  assert.ok(mall.clear([553,408],[553,420],1))
  assert.ok(mall.clear([457,410],[461,410],1))
})

for(const [id,g] of [['lab',lab],['interchange',mall]]){
  test(id+' · маска проходимости совпадает со связной областью каждого этажа',()=>{
    // A room may be reachable only from another floor, e.g. the east
    // reactor stairs. Require a real walk from the main graph to every seed.
    const reached=new Set([0])
    for(const i of reached)for(const [j] of g.adj[i])reached.add(j)
    assert.equal(reached.size,g.nodes.length)
    for(const [f,{scale,bits}] of g.masks.entries()){
      const w=maps[id].width*scale,h=maps[id].height*scale
      const mask=decode(bits,w*h),queue=new Int32Array(w*h)
      let tail=0
      for(const [i,[x,y,z]] of g.nodes.entries()){
        if(z!==f||!g.adj[i].some(e=>e[2]!=null))continue
        const k=(x+y*w)*scale
        assert.equal(mask[k],1)
        mask[k]=0
        queue[tail++]=k
      }
      assert.ok(tail>0)
      for(let j=0;j<tail;j++){
        const i=queue[j]
        for(const v of [i-1,i+1,i-w,i+w])if(mask[v]){
          mask[v]=0
          queue[tail++]=v
        }
      }
      assert.equal(mask.indexOf(1),-1,'Detached walkable area on floor '+f)
    }
  })
}
