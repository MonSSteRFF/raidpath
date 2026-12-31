import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {prepare,plan} from '../public/routing.js'

const m=maps['the-labyrinth'],g=prepare(m)
const point=(x,y)=>({x,y,floor:0})

test('Лабиринт · точки ключей, ловушек и дверей находятся в пределах двух метров от подхода',()=>{
  for(const [name,x,y] of [...m.keySpawns,...m.keys,...m.switches]){
    const [u,v]=g.grid.nodes[g.grid.snap(point(x,y))]
    assert.ok(Math.hypot(u-x,v-y)<2*m.units,name+' '+[x,y])
  }
})

test('Лабиринт · путь к паровой ловушке проходит внутри помещения через дверь 02',()=>{
  for(const mode of ['short','safe']){
    const r=plan(g,[],point(52,201),point(35,253),mode)
    assert.ok(!r.direct&&!r.approach)
    const pts=r.segments[0].pts
    assert.ok(pts.every(([x,y])=>x>=16&&y<260))
    assert.ok(pts.some(([x,y])=>x>24&&x<31&&Math.abs(y-232)<2))
  }
})

test('Лабиринт · ключ 01, переключатель и южная шлюзовая дверь доступны по сетке',()=>{
  const stations=[point(395,115),point(238,403),point(206,428)]
  for(const [,x,y] of m.keySpawns.filter(([name])=>name==='Ключ 01')){
    const r=plan(g,[],point(x,y),stations[0])
    assert.ok(!r.direct&&!r.approach)
  }
  const route=plan(g,stations.slice(1),stations[0])
  assert.ok(!route.direct&&!route.approach)
})
