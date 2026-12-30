// Slower geometric regression check, independent of the packed map masks.
// Run after rebuilding surveys, optionally passing individual map IDs.
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {surveys} from '../public/surveys.js'
import {prepare,plan} from '../public/routing.js'
import {sight} from '../public/passages.js'
import {sample} from './survey-geometry.mjs'

const requested=process.argv.slice(2)
for(const m of Object.values(maps)){
  if(!m.estimated||requested.length&&!requested.includes(m.id))continue
  const graph=prepare(m),{nodes,adj}=graph.grid
  const {w,h}=surveys[m.base]
  const stops=[...m.exits,...m.quests.flatMap(q=>q.points)].filter(p=>!p.unlocated)
  const pairs=[0,.25,.5].map(t=>{
    const i=Math.floor(t*stops.length),a=stops[i]
    // Several kill objectives share one search area.
    const candidates=stops.slice(i+1).concat(stops.slice(0,i))
    return [a,candidates.findLast(b=>Math.hypot(a.x-b.x,a.y-b.y)>20*m.units)]
  })
  if(m.id==='streets-of-tarkov')pairs.push([{x:256,y:201,floor:1},{x:423,y:531,floor:1}])
  if(m.id==='customs')pairs.push([{x:533,y:564,floor:1},{x:220,y:492,floor:1}])
  const routes=[]
  for(const [a,b] of pairs)for(const mode of ['short','safe']){
    const route=plan(graph,[{x:a.x,y:a.y,floor:a.floor},{x:b.x,y:b.y,floor:b.floor}],null,null,mode)
    assert.ok(route.distance>0&&Number.isFinite(route.distance),m.id)
    if(m.id==='customs'&&a.x===533&&a.y===564&&mode==='short'){
      const path=route.segments.filter(s=>s.floor===1).flatMap(s=>s.pts)
      assert.ok(path.some(([x,y])=>x>377&&x<391&&y>573&&y<581),'Customs railway underpass')
      assert.ok(path.some(([x,y])=>x>227&&x<233&&y>524&&y<531),'Depot south entrance')
      assert.ok(path.every(([x,y])=>x>200&&y<600),'Unexpected bypass of the depot or bridge')
    }
    routes.push(route)
  }
  let edges=0,legs=0
  for(const f of m.floors.keys()){
    const {pixels,n}=sample(m,f,w,h)
    const walk=new Uint8Array(w*h*n*n)
    for(let i=0;i<walk.length;i++)walk[i]=Number(pixels[4*i]>=128)
    const clear=sight(w*n,walk),sx=w*n/m.width,sy=h*n/m.height
    const test=([x,y],[u,v])=>{
      if(!clear(Math.floor(x*sx),Math.floor(y*sy),Math.floor(u*sx),Math.floor(v*sy)))
        throw Error(m.id+' floor '+f+' blocked segment '+[x,y,u,v].join(','))
    }
    for(let i=0;i<nodes.length;i++)if(nodes[i][2]===f){
      for(const [j,,stair] of adj[i])if(j>i&&stair==null){
        test(nodes[i],nodes[j])
        edges++
      }
    }
    for(const route of routes)for(const s of route.segments)if(s.floor===f){
      const pts=s.displayPts??s.pts
      for(let i=1;i<pts.length;i++){
        test(pts[i-1],pts[i])
        legs++
      }
    }
  }
  console.log(m.id,m.floors.length,'floors',edges,'edges',routes.length,'routes',legs,'display segments')
}
