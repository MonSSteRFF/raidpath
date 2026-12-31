import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {stairMarkers} from '../public/stairs.js'
import {prepare} from '../public/routing.js'
import {labStairs} from '../public/lab-stairs.js'
import {mallStairs} from '../public/mall-stairs.js'
import {surveyStairs} from '../public/survey-stairs.js'

const anchors={...surveyStairs,lab:labStairs,interchange:mallStairs}
for(const m of Object.values(maps)){
  test(m.id+' has paired stair markers and bidirectional landing edges',()=>{
    if(m.floors.length===1)return assert.equal(m.stairs.length,0)
    assert.equal(anchors[m.id].length,m.stairs.length)
    const graph=prepare(m,m.estimated?null:JSON.parse(readFileSync('public/assets/'+m.id+'.graph.json')))
    const {adj,nodes}=graph.grid||graph
    const reached=new Set([0])
    for(const i of reached)for(const [j] of adj[i])reached.add(j)
    const edges=m.stairs.map(()=>[])
    adj.forEach((row,i)=>{
      for(const [j,,index] of row)if(index!=null)edges[index].push([i,j])
    })
    const pins=m.floors.map((_,f)=>stairMarkers(m,String(f),[],true,()=>false))
    m.stairs.forEach(([a,,,b],i)=>{
      const label=m.id+' #'+i
      assert.equal(edges[i].length,2,label)
      const [[s,t],[u,v]]=edges[i]
      assert.deepEqual([s,t],[v,u],label)
      assert.ok(reached.has(s)&&reached.has(t),label+' isolated landing')
      for(const node of [s,t]){
        const [px,py,f]=nodes[node],row=m.stairs[i]
        const k=f===a?1:4
        const delta=Math.hypot(px-row[k],py-row[k+1])/m.units
        assert.ok(delta<=(m.id==='interchange'?3:.01),label+' landing drift '+delta)
      }
      assert.deepEqual([nodes[s][2],nodes[t][2]].sort(),[a,b].sort(),label)
      for(const [here,to] of [[a,b],[b,a]]){
        const hits=pins[here].filter(p=>p.links.some(l=>l.stair===i&&l.to===to))
        assert.equal(hits.length,1,label)
        const [{x,y}]=hits
        assert.ok(x>0&&x<m.width&&y>0&&y<m.height,label)
        assert.deepEqual([x,y],anchors[m.id][i],label)
        const route=stairMarkers(m,String(here),[{stairs:i,floor:to},{stairs:i,floor:here}],false,()=>false)
        assert.equal(route.length,1,label)
        assert.deepEqual([route[0].x,route[0].y,route[0].to],[x,y,to],label)
      }
    })
  })
}
