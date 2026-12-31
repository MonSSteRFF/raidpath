import {test} from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {applyCorrections,prepare,plan} from '../public/routing.js'
import {readCorrections,saveCorrections,areaHandle,adjustArea,isRectangle,rectangle} from '../public/correction-data.js'
import {correctionCount,correctionReport} from '../public/corrections.js'

test('Rectangle handles resize the selected edge or corner and preserve the original',()=>{
  const map={width:100,height:90}
  const box=rectangle([40,40],[10,20])
  const drag=(p,x,y)=>adjustArea(map,box,areaHandle(box,p,5),x,y)
  assert.deepEqual(drag([40,30],15,-20),rectangle([55,40],[10,20]))
  assert.deepEqual(drag([24,40],10,10),rectangle([40,50],[10,20]))
  assert.deepEqual(drag([10,20],-20,8),rectangle([40,40],[0,28]))
  assert.deepEqual(drag([22,30],80,-50),rectangle([100,20],[70,0]))
  assert.deepEqual(box,rectangle([40,40],[10,20]))
  assert.equal(areaHandle(box,[70,70],5),undefined)
  assert.equal(areaHandle(rectangle([2,2],[6,6]),[4,4],7).kind,'move')
})

test('A polygon keeps its original vertices when translated, and one edge can move independently',()=>{
  const map={width:100,height:90},poly=[[10,20],[30,20],[20,40]]
  assert.equal(isRectangle(poly),false)
  assert.deepEqual(adjustArea(map,poly,areaHandle(poly,[20,28],2),8,9),[[18,29],[38,29],[28,49]])
  assert.deepEqual(adjustArea(map,poly,areaHandle(poly,[20,20],2),1,-7),[[11,13],[31,13],[20,40]])
})

// Two parallel corridors with a stair beside each end and an identical
// corridor upstairs. The middle of the long edge has no surveyed node.
function fixture(){
  const graph=prepare({id:'demo',units:1,quests:[],exits:[]},{
    nodes:[[0,5,0],[10,5,0],[0,2,0],[10,2,0],[0,5,1],[10,5,1]],
    edges:[[0,1],[0,2],[2,3],[3,1],[4,5],[0,4,0],[1,5,1]],
    ids:{}
  })
  graph.clear=()=>true
  graph.danger={risk:()=>.1,field:()=>({w:11,h:11,dx:1,dy:1,values:new Float32Array(121).fill(.1)})}
  const route=(node=0,end=1,mode='short')=>plan(graph,[],{node},{node:end},mode)
  return {graph,route}
}

test('Personal barriers clip edges and display shortcuts, undo restores cached routes',()=>{
  const {graph,route}=fixture()
  const original=graph.adj
  assert.equal(route().distance,10)
  for(const type of ['blocked','wall','door']){
    const points=type==='blocked'?[[4,4],[6,4],[6,6],[4,6]]:[[5,4],[5,6]]
    applyCorrections(graph,[{type,floor:0,points}])
    assert.equal(route().distance,16)
    assert.equal(route(1,0,'safe').distance,16)
    assert.equal(route(4,5).distance,10)
    assert.ok(!graph.corrections.conflicts(route().segments[0].displayPts,0,false))
    assert.ok(graph.corrections.conflicts([[0,5],[10,5]],0,false))
  }
  applyCorrections(graph,[])
  assert.equal(graph.adj,original)
  assert.equal(route(1,0,'safe').distance,10)
  assert.equal(route().distance,10)
})

test('Moving an existing rectangle releases the old corridor after the route is recalculated',()=>{
  const {graph,route}=fixture()
  const points=rectangle([4,4],[6,6])
  applyCorrections(graph,[{type:'blocked',floor:0,points}])
  assert.equal(route().distance,16)
  const moved=adjustArea({width:10,height:10},points,areaHandle(points,[5,5],.1),0,-3)
  applyCorrections(graph,[{type:'blocked',floor:0,points:moved}])
  assert.equal(route().distance,10)
})

test('The arrow indicates the legal crossing, reversing it changes both routing modes',()=>{
  const {graph,route}=fixture()
  const arrow={type:'oneway',floor:0,points:[[3,5],[7,5]]}
  for(const mode of ['short','safe']){
    applyCorrections(graph,[arrow])
    assert.equal(route(0,1,mode).distance,10)
    assert.equal(route(1,0,mode).distance,16)
    assert.ok(graph.clear([0,5],[10,5],0))
    assert.ok(!graph.clear([10,5],[0,5],0))
    applyCorrections(graph,[{...arrow,points:[...arrow.points].reverse()}])
    assert.equal(route(0,1,mode).distance,16)
    assert.equal(route(1,0,mode).distance,10)
  }
})

test('Customs · only westbound traffic detours at a personal one-way crossing',()=>{
  const graph=prepare(maps.customs)
  const a={x:395,y:620,floor:1},b={x:434,y:620,floor:1}
  const arrow={type:'oneway',floor:1,points:[[404,620],[424,620]]}
  const cross=(from,to,mode)=>plan(graph,[],from,to,mode)
  for(const mode of ['short','safe']){
    const east=cross(a,b,mode),west=cross(b,a,mode)
    assert.equal(west.segments[0].displayPts.length,2)
    applyCorrections(graph,[arrow])
    assert.equal(cross(a,b,mode).distance,east.distance)
    const detour=cross(b,a,mode)
    assert.ok(!detour.direct&&detour.distance>west.distance+4)
    assert.ok(detour.segments[0].displayPts.some(([,y])=>y>630||y<610))
    for(const segment of detour.segments){
      for(const path of [segment.pts,segment.displayPts]){
        assert.ok(!graph.grid.corrections.conflicts(path,segment.floor,false))
      }
    }
    applyCorrections(graph,[])
    assert.equal(cross(b,a,mode).distance,west.distance)
  }
})

test('Wrong landing edits remove the vertical connection only',()=>{
  const {graph,route}=fixture()
  assert.equal(route(0,4).distance,8)
  applyCorrections(graph,[{floor:1,type:'floor',points:[[0,4],[1,4],[1,6],[0,6]]}])
  assert.equal(route(0,4).distance,28)
  assert.equal(route(4,0).distance,28)
  assert.equal(route(4,5).distance,10)
})

test('Terminal · a blocked walkthrough leg falls back to the surveyed passages',()=>{
  const map=maps.terminal,graph=prepare(map)
  const pair=map.quests.find(q=>q.id==='ticket-route').points.slice(1,3)
  const leg=plan(graph,pair).segments[0]
  assert.ok(leg.traced)
  applyCorrections(graph,[{type:'blocked',floor:0,points:[[282,165],[284,165],[284,167],[282,167]]}])
  const detour=plan(graph,pair)
  assert.ok(graph.grid.corrections.conflicts(leg.pts,0,false))
  assert.ok(!detour.direct&&detour.segments.length)
  for(const s of detour.segments){
    assert.ok(!s.traced&&!graph.grid.corrections.conflicts(s.displayPts,s.floor,false))
  }
  applyCorrections(graph,[])
  assert.ok(plan(graph,pair).segments[0].traced)
})

test('Personal hazards affect the heatmap and safe route, never close the passage',()=>{
  const {graph,route}=fixture()
  const base=graph.danger
  assert.equal(route(0,1,'safe').distance,10)
  applyCorrections(graph,[{floor:0,type:'danger',points:[[4,4],[6,4],[6,6],[4,6]]}])
  assert.equal(graph.danger.risk(5,5,0),1)
  assert.equal(graph.danger.field(0).values[5*11+5],1)
  assert.equal(graph.danger.risk(5,5,1),.1)
  assert.equal(route().distance,10)
  const safe=route(0,1,'safe')
  assert.equal(safe.distance,16)
  assert.ok(!graph.corrections.conflicts(safe.segments[0].displayPts,0,true))
  applyCorrections(graph,[])
  assert.equal(graph.danger,base)
  assert.equal(route(0,1,'safe').distance,10)
})

test('Export contains original coordinates, floor, boundary and allowed direction only',t=>{
  const saved=new Map()
  globalThis.window={localStorage:{
    getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)
  }}
  t.after(()=>{delete globalThis.window})
  const area={type:'blocked',floor:0,points:[[250,10],[300,10],[275,90]]}
  const arrow={type:'oneway',floor:1,points:[[100,100],[120,100]]}
  const m=maps.interchange
  saveCorrections(m,[area,arrow])
  assert.equal(correctionCount(),2)
  assert.deepEqual(readCorrections(m),[area,arrow])
  assert.deepEqual(readCorrections(maps.lab),[])
  assert.throws(()=>saveCorrections(m,[{...arrow,floor:18}]))
  const report=JSON.parse(JSON.stringify(correctionReport()))
  const [{mapId,clockwiseDisplayDegrees,corrections}]=report.locations
  assert.equal(mapId,'interchange')
  assert.equal(clockwiseDisplayDegrees,90)
  assert.deepEqual(corrections[0].points,area.points)
  assert.equal(corrections[0].geometry,'polygon')
  assert.equal(corrections[1].floor,1)
  assert.deepEqual(corrections[1].points,[[110,110],[110,90]])
  assert.deepEqual(corrections[1].allowedDirection,{from:[100,100],to:[120,100]})
  saveCorrections(m,[])
  assert.equal(correctionCount(),0)
})
