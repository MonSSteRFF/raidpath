import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {decode} from '../public/pve.js'
import {prepare,plan} from '../public/routing.js'
import {nearestPassage} from '../public/waypoints.js'

const load=id=>prepare(maps[id],JSON.parse(readFileSync('public/assets/'+id+'.graph.json')))
const lab=load('lab'),mall=load('interchange')

test('Лаба · центральный стол изолирован, проход вокруг него доступен',()=>{
  assert.equal(lab.clear([323,179],[323,179],2),false)
  assert.equal(lab.clear([323,166],[323,166],2),true)
  assert.equal(lab.clear([323,166],[323,191],2),false)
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
    for(const [f,{scale,bits}] of g.masks.entries()){
      const w=maps[id].width*scale,h=maps[id].height*scale
      const mask=decode(bits,w*h),queue=new Int32Array(w*h)
      const [x,y]=g.nodes.find(n=>n[2]===f)
      queue[0]=(x+y*w)*scale
      assert.equal(mask[queue[0]],1)
      mask[queue[0]]=0
      let tail=1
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
