import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {prepare,plan} from '../public/routing.js'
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
        assert.ok(route.distance<300,'risk penalties must not be added to metres')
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
