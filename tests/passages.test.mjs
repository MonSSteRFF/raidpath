import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {prepare,plan,applyCorrections} from '../public/routing.js'
import {exitActions} from '../public/extraction.js'
import {nearestPassage} from '../public/waypoints.js'
import {sight,displayLine} from '../public/passages.js'

test('Диагональ не срезает угол стены, в прямом коридоре линия параллельна стенам',()=>{
  const walk=new Uint8Array(21*9)
  for(let y=3;y<=5;y++)for(let x=1;x<20;x++)walk[y*21+x]=1
  const clear=sight(21,walk)
  assert.ok(clear(1,3,19,4))
  const g={clear:([x,y],[u,v])=>clear(x,y,u,v),resolution:1}
  const pts=displayLine([[1,3],[2,4],[12,4],[19,4]],0,g,false)
  assert.ok(pts.slice(1).every(([x,y],i)=>x===pts[i][0]||y===pts[i][1]))
  walk[4*21+6]=0
  assert.ok(!clear(5,4,6,5))
  assert.ok(!clear(6,5,5,4))
  assert.ok(!clear(19,4,1,4))
})

const load=id=>prepare(maps[id],JSON.parse(readFileSync('public/assets/'+id+'.graph.json')))
test('Лаба · прямой коридор техэтажа от жилого модуля к питанию лифта медблока',()=>{
  const g=load('lab'),exit=maps.lab.exits.find(e=>e.id==='medical')
  const at=(x,y,floor)=>({x,y,floor,...nearestPassage(g,x,y,floor)})
  const [action]=exitActions(maps.lab,exit)
  const power={...action,...at(action.x,action.y,action.floor)}
  const start=at(34,521,1),stairs=at(104,543,0)
  assert.ok(g.clear([108,524],[420,524],0))
  assert.ok(g.danger.risk(317,526,0)>.8)
  for(const mode of ['safe','short']){
    const route=plan(g,[power],start,exit,mode)
    assert.deepEqual(route.segments.map(s=>s.floor),[1,0,0])
    const forward=route.segments[1],back=plan(g,[],power,stairs,mode)
    assert.equal(back.segments.length,1)
    for(const {pts,displayPts} of [forward,back.segments[0]]){
      assert.ok(pts.every(([,y])=>y>=490))
      assert.ok(displayPts.some(([x,y],i)=>i&&displayPts[i-1][1]===y&&Math.abs(displayPts[i-1][0]-x)>300))
      for(let i=1;i<displayPts.length;i++)assert.ok(g.clear(displayPts[i-1],displayPts[i],0))
    }
  }
  // A personal barrier across the passage must still force a real detour.
  applyCorrections(g,[{floor:0,type:'wall',points:[[248,515],[248,535]]}])
  assert.ok(plan(g,[],stairs,power,'safe').distance>145)
})

test('Лаба · прямой медблок, закрытый обход, проходы у кафетерия',()=>{
  const g=load('lab')
  const at=(x,y,floor)=>({x,y,floor,...nearestPassage(g,x,y,floor)})
  const blue=at(133,503,1),black=at(303,487,1),green=at(312,465,2)
  const south=at(460,313,2),security=at(398,119,2)
  const path=(a,b,mode='safe')=>plan(g,[b],a,null,mode).segments
  assert.ok(g.clear([123,520],[320,520],1))
  assert.ok(!g.clear([231,520],[231,502],1))
  assert.ok(!g.clear([211,531],[237,531],2))
  assert.ok(path(blue,black,'short').every(s=>s.floor===1))
  const down=path(green,black)
  assert.deepEqual(down.map(s=>s.floor),[2,1])
  assert.ok(down[0].pts.every(([,y])=>y>460))
  const {risk}=g.danger
  assert.ok(risk(410,200,2)>.85&&risk(463,200,2)>.4&&risk(508,200,2)<.15)
  for(const back of [false,true]){
    const med=back?path(black,blue):path(blue,black)
    assert.deepEqual(med.map(s=>s.floor),[1,2,1])
    assert.ok(med[1].pts.some(([x,y])=>x<110&&y>530))
    assert.ok(med[1].pts.every(([,y])=>y>=498))
    for(const mode of ['short','safe']){
      const legs=back?path(security,south,mode):path(south,security,mode)
      assert.equal(legs.length,1)
      const mid=legs[0].pts.filter(([,y])=>y>155&&y<230)
      assert.ok(mid.length>0&&mid.every(([x])=>mode==='safe'?x>495:x>455&&x<470))
      for(const {displayPts:pts,floor} of legs.concat(med)){
        for(let i=1;i<pts.length;i++)assert.ok(g.clear(pts[i-1],pts[i],floor))
      }
    }
  }
})

test('Маяк · тропа над Нижним шале и обход очистных по периметру',()=>{
  const g=prepare(maps.lighthouse),at=(x,y)=>({x,y,floor:0})
  const stops=[at(475,372),at(616,259),at(701,328)]
  const route=plan(g,stops,at(654,1010),at(879,877),'safe')
  assert.equal(route.direct,false)
  assert.deepEqual(route.stops.slice(1,-1),stops)
  const [approach,north,east,returnLeg]=route.segments.map(s=>s.pts)
  assert.ok(approach.some(([x,y])=>x>680&&x<701&&y>850&&y<900))
  assert.ok(approach.every(([x,y])=>y<850||y>950||x>655))
  assert.ok(approach.some(([x,y])=>x>540&&x<580&&y>550&&y<566))
  assert.ok(approach.every(([x,y])=>y<465||y>545||x<495||x>680))
  assert.ok(north.every(([x,y])=>x>463&&y>245))
  assert.ok(north.some(([x,y])=>x>502&&x<550&&y>270&&y<288))
  assert.ok(east.some(([x,y])=>x>619&&x<627&&y>268&&y<276))
  assert.ok(returnLeg.every(([x,y])=>y>310&&x>680))
  assert.ok(returnLeg.some(([x,y])=>y>418&&y<530&&x>688&&x<710))
})

test('Маяк · приоритет по часовой стрелке действует только на безопасный обход очистных',()=>{
  const g=prepare(maps.lighthouse),at=(x,y)=>({x,y,floor:0})
  const west=at(475,372),north=at(616,259),east=at(701,328),south=at(709,578)
  // The chosen order must not depend on the input order, including a
  // closed circuit and a route starting at another side of the plant.
  for(const [start,expected] of [[south,[west,north,east]],[east,[south,west,north]]]){
    const r=plan(g,[...expected].reverse(),start,start,'safe')
    assert.deepEqual(r.stops,[start,...expected,start])
    assert.ok(!r.direct&&!r.approach)
  }
  const leg=(a,b,mode='safe')=>plan(g,[],a,b,mode)
  const out=leg(south,north),back=leg(north,south)
  assert.ok(out.segments[0].pts.some(([x,y])=>x<495&&y<420))
  assert.ok(back.segments[0].pts.some(([x,y])=>x>680&&y>440))
  const short=leg(south,north,'short')
  assert.ok(short.distance<out.distance)
  assert.ok(short.segments[0].pts.every(([x])=>x>600))
  // No forced lap for a nearby objective in the opposite direction.
  assert.ok(leg(east,north).distance<180)
})

test('Таможня · односторонний проход у Депо, нижняя переправа и обход Новой АЗС',()=>{
  const g=prepare(maps.customs)
  const at=(x,y,floor=1)=>({x,y,floor})
  const path=(a,b,mode='safe')=>{
    const route=plan(g,[],a,b,mode)
    assert.ok(!route.direct&&Number.isFinite(route.distance))
    return route.segments.filter(s=>s.floor===1).flatMap(s=>s.pts)
  }
  const left=at(193,427),right=at(290,433)
  for(const mode of ['short','safe']){
    assert.ok(path(left,right,mode).every(([,y])=>y<442))
    assert.ok(path(right,left,mode).some(([,y])=>y>460))
  }
  const bank=at(880,470),road=at(661,585)
  for(const pts of [path(bank,road),path(road,bank)]){
    assert.ok(pts.some(([x,y])=>x>760&&x<780&&y>600&&y<625))
    assert.ok(!pts.some(([x,y])=>x>735&&x<814&&y<560))
  }
  const approach=path(at(525,754,3),at(500,449,2))
  assert.ok(approach.some(([x,y])=>x>380&&x<447&&y>575&&y<635))
  assert.ok(!approach.some(([x,y])=>x<370&&y>555&&y<650))
})
test('Развязка · закрытые секции паркинга не входят в граф, лестницы и цели остаются доступны',()=>{
  const m=maps.interchange,g=load(m.id)
  for(const p of [[240,437],[423,535],[360,380],[520,540],[465,370],[640,421]]){
    assert.ok(!g.clear(p,p,0),p.join(','))
    assert.ok(!g.clear([p[0],p[1]-30],[p[0],p[1]+30],0))
  }
  for(const [f,x,y,z,u,v] of m.stairs.filter(row=>row[0]===0)){
    assert.ok(nearestPassage(g,x,y,f).distance<4)
    assert.ok(nearestPassage(g,u,v,z).distance<4)
  }
  for(const p of [[454,493],[547,419],[531,420]]){
    assert.ok(nearestPassage(g,...p,0).distance<4,p.join(','))
  }
})
for(const id of ['lab','interchange'])test(id+' · каждый проход совпадает с маской текущего плана',()=>{
  const m=maps[id],g=load(id)
  for(const [a,b,stairs] of g.edges){
    const from=g.nodes[a],to=g.nodes[b]
    if(stairs!=null)continue
    if(from[2]!==to[2]||!g.clear(from,to,from[2]))assert.fail([id,from,to].join(' '))
  }
  for(const [name,x,y,floor] of m.keys){
    const snap=nearestPassage(g,x,y,floor)
    assert.ok(snap&&snap.distance<=m.units*6,name+' '+x+','+y)
  }
  assert.ok(g.legacy.every(i=>g.nodes[i]))
})

test('Лаба · коллектор, проход в рабочую зону и её обход в PvE',()=>{
  const g=load('lab')
  const stops=[[443,119,0],[575,464,0],[248,151,1],[301,399,1],[153,183,1],[542,375,1]]
    .map(args=>nearestPassage(g,...args))
  for(const mode of ['short','safe']){
    for(let i=0;i<stops.length;i+=2){
      const route=plan(g,stops.slice(i,i+2),null,null,mode)
      for(const {displayPts:pts,floor} of route.segments){
        for(let j=1;j<pts.length;j++)assert.ok(g.clear(pts[j-1],pts[j],floor))
        if(i===0){
          assert.equal(floor,0)
          assert.ok(pts.some(([x,y])=>x>480&&x<490&&y>430))
          assert.ok(pts.some(([x,y])=>x>=510&&x<560&&y>470))
        }
      }
      if(mode==='safe'&&i===4){
        assert.ok(route.segments.every(s=>s.floor!==1||s.pts.every(([x,y])=>x<240||x>410||y<135||y>433)))
        // Measure the actual walk and the vertical part of every flight.
        // A safer path can be longer after adding the lecture hall stairs.
        const metres=([x,y],[u,v],rise=0)=>Math.hypot((x-u)/maps.lab.units,(y-v)/maps.lab.units,rise)
        let physical=0
        for(const {pts} of route.segments)for(let j=1;j<pts.length;j++)physical+=metres(pts[j-1],pts[j])
        for(const s of route.steps)if(s.end)physical+=metres([s.x,s.y],s.end,5)
        assert.ok(Math.abs(route.distance-physical)<1e-6,'risk penalties must not be added to metres')
      }
    }
  }
})

test('Таможня · вместо ступенек только подтверждённые отрезки',()=>{
  const g=prepare(maps.customs)
  const route=plan(g,[{x:533,y:564,floor:1},{x:220,y:492,floor:1}])
  const {pts,displayPts}=route.segments[0]
  assert.ok(displayPts.length<pts.length/3)
  for(let i=1;i<displayPts.length;i++){
    const a=displayPts[i-1],b=displayPts[i]
    if(pts.indexOf(b)===pts.indexOf(a)+1&&pts.includes(a))continue
    assert.ok(g.grid.clear(a,b,1))
  }
})

test('Улицы · на безопасном маршруте меньше участков под огнём у LexOs',()=>{
  const g=prepare(maps['streets-of-tarkov'])
  const risk=g.grid.danger.risk
  const pts=[{x:176,y:646,floor:1},{x:374,y:524,floor:1}]
  const routes=['short','safe'].map(mode=>plan(g,pts,null,null,mode))
  const count=route=>route.segments.flatMap(s=>s.pts.filter(([x,y])=>risk(x,y,s.floor)>.8)).length
  assert.ok(count(routes[0])>0)
  assert.ok(count(routes[1])<count(routes[0]))
  assert.ok(routes[1].distance>routes[0].distance)
})
