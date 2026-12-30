import test from 'node:test'
import assert from 'node:assert/strict'
import {detailCells,passages} from '../tools/survey-doors.mjs'
import {fineSight,linkPortals} from '../public/survey-portals.js'
import {sight} from '../public/passages.js'
import {maps} from '../public/catalog.js'
import {surveys} from '../public/surveys.js'

// A wall runs between two cell centres. Its only doorway is narrower than
// one cell and offset from the line connecting those centres.
function rooms(open){
  const n=7,w=2,h=1,pixels=new Uint8Array(4*w*n*n).fill(255)
  for(let y=0;y<n;y++)if(!open||y!==1)pixels[4*(7+y*w*n)]=0
  const {clusters,portals}=passages({pixels,n,w,h,dx:7,dy:7,components:[[0],[1]],ids:[0,1]})
  return {clusters,portals,walk:pixels.filter((v,i)=>i%4===0)}
}
test('Узкий дверной проём сохраняет смещение, глухая стена не получает проход',()=>{
  const closed=rooms(false)
  assert.deepEqual(closed.clusters,[[0],[1]])
  assert.deepEqual(closed.portals,[])
  const {clusters,portals,walk}=rooms(true)
  assert.deepEqual(clusters,[[0,1]])
  assert.equal(portals.length,1)
  const nodes=[[3.5,3.5,0],[10.5,3.5,0]],adj=[[],[]],clear=sight(14,walk)
  assert.equal(clear(3,3,10,3),false)
  let length=0
  linkPortals({survey:{w:2,h:1,portals:[portals]},index:[0,1],nodes,adj,units:1,
    link(a,b,d){
      const [x,y]=nodes[a],[u,v]=nodes[b]
      assert.ok(clear(x-.5,y-.5,u-.5,v-.5))
      length+=d
    }})
  assert.ok(length>7)
  assert.ok(nodes.length>2)
  assert.equal(nodes.length,adj.length)
})
test('Ближняя дверь используется даже при наличии далёкого обхода',()=>{
  const n=7,w=2,h=4,pixels=new Uint8Array(4*w*h*n*n).fill(255)
  for(let y=0;y<21;y++)if(y!==1)pixels[4*(7+y*w*n)]=0
  const {portals}=passages({pixels,n,w,h,dx:7,dy:7,components:[[0,1,2,3,4,5,6,7]],
    ids:Array(8).fill(0),barriers:new Set([0,4,8])})
  assert.ok(portals.some(([a,b])=>Math.min(a,b)===0&&Math.max(a,b)===1))
})
test('Сглаживание линии учитывает мелкие препятствия вне центра ячейки',()=>{
  const n=7,w=160,h=1,pixels=new Uint8Array(4*w*n*n).fill(255)
  const cells=new Uint8Array(w).fill(1)
  for(const x of [1,98,1100])pixels[4*(w*n+x)]=0
  const bits=detailCells(pixels,n,w,cells)(cells)
  const clear=fineSight({w,h,detail:{n,width:w*n,height:n,floors:[bits]}})
  assert.equal(clear([0,3],[1119,3],0),true)
  for(const x of [1,98,1100])assert.equal(clear([x-1,1],[x+1,1],0),false)
  assert.equal(clear([0,0],[1,1],0),false)
  assert.equal(clear([-1,1],[1,1],0),false)
})
test('Каждый дополнительный проход соединяет доступные клетки одного этажа',()=>{
  for(const m of Object.values(maps))if(m.estimated){
    const s=surveys[m.base]
    assert.equal(s.portals.length,m.floors.length)
    assert.equal(s.diagonals.length,m.floors.length)
    const {w,h}=s
    for(const [f,paths] of s.portals.entries()){
      const bits=Buffer.from(s.masks[f],'base64')
      for(const [a,b,...p] of paths){
        for(const k of [a,b])assert.ok(k>=0&&k<w*h&&(bits[k>>3]&(1<<(k&7))),m.id)
        assert.notEqual(a,b)
        assert.equal(p.length%2,0)
        for(let i=0;i<p.length;i+=2)assert.ok(p[i]>=0&&p[i]<m.width&&p[i+1]>=0&&p[i+1]<m.height,m.id)
      }
    }
  }
})
