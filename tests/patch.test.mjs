import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,findMap} from '../public/catalog.js'
import {visibleExit,spawnGroups,filterGroups,setGroup} from '../public/layers.js'
import {locations} from '../public/poi.js'
import {prepare,plan} from '../public/routing.js'
import {readFileSync} from 'node:fs'
import {Resvg} from '@resvg/resvg-js'

test('На Эпицентре нет чужих дверей и совместного выхода из Pinewood',()=>{
  const ground=maps['ground-zero']
  assert.ok(!ground.exits.some(e=>/Pinewood/i.test(e.name)))
  assert.ok(!ground.keys.some(([key])=>key.includes('выхода с Завода')))
  assert.ok(ground.keys.some(([key])=>key.includes('TerraGroup')))
  assert.ok(maps['streets-of-tarkov'].exits.some(e=>e.side==='shared'&&/Pinewood/i.test(e.name)))
})

test('Завод объединяет смены и принимает старые ссылки',()=>{
  assert.equal(findMap('night-factory'),maps.factory)
  assert.equal(findMap('Завод · ночь'),maps.factory)
  assert.ok(maps.factory.quests.some(q=>q.id==='night-sweep'))
  assert.ok(!maps['night-factory'])
})
test('Сезон 2 · названия без целей не влияют на маршруты',()=>{
  const quests=Object.values(maps).flatMap(m=>m.quests)
  const bySeries=name=>new Set(quests.filter(q=>q.season===name).map(q=>q.id))
  assert.equal(bySeries('UNTAR Control').size,26)
  assert.equal(bySeries('PvP Zone').size,13)
  assert.equal(bySeries('Winter Drops 2027').size,7)
  const incomplete=quests.filter(q=>q.unconfirmed)
  assert.equal(new Set(incomplete.map(q=>q.id)).size,18)
  assert.ok(incomplete.every(q=>q.points.every(p=>p.unlocated)))
  const stash=quests.filter(q=>q.id==='lay-the-cable').flatMap(q=>q.points)
  assert.equal(new Set(stash.map(p=>p.id)).size,4)
  assert.ok(stash.every(p=>Number.isFinite(p.x+p.y)))
  const joint=quests.filter(q=>q.id==='peace-begins-with-me')
  assert.equal(joint.length,7)
  assert.ok(joint.every(q=>q.points[0].shared&&q.points[0].limit===5))
  assert.equal(new Set(joint.map(q=>q.points[0].id)).size,1)
  assert.equal(maps.woods.floors.length,1)
  assert.ok(!maps.woods.stairs.length)
})
test('Совместные выходы доступны обеим сторонам, переходы фильтруются отдельно',()=>{
  for(const m of Object.values(maps)){
    const ids=m.exits.map(e=>e.id)
    assert.equal(new Set(ids).size,ids.length,m.name)
    for(const e of m.exits){
      assert.ok(['pmc','scav','shared','transit'].includes(e.side))
      for(const side of ['pmc','scav'])assert.equal(visibleExit(e,new Set([side])),e.side==='shared'||e.side===side)
      assert.equal(visibleExit(e,new Set(['transits'])),e.transit)
      assert.equal(visibleExit(e,new Set()),false)
    }
  }
})
test('Лабиринт отдельно показывает все шесть видов ключей',()=>{
  const keys=spawnGroups(maps['the-labyrinth'])
  assert.equal(keys.length,6)
  assert.deepEqual(keys.slice(0,4).map(([name])=>name),['Ключ 01','Ключ 02','Ключ 03','Ключ 04'])
  assert.equal(keys.flatMap(([,points])=>points).length,27)
})
test('Группы фильтров переключают только доступные слои своего раздела',()=>{
  for(const m of Object.values(maps)){
    const groups=filterGroups(m,locations[m.id])
    assert.deepEqual(groups.map(g=>g.id),['map','access','enemies','loot'])
    assert.deepEqual(groups[1].rows.map(r=>r.key),['keys','padlocks','switches'])
    assert.ok(groups.every(g=>g.rows.every(r=>!['labels','finished'].includes(r.key))))
    const keys=groups.flatMap(g=>g.rows.map(r=>r.key))
    assert.equal(new Set(keys).size,keys.length)
    for(const group of groups){
      const other=new Set(groups.filter(g=>g!==group).map(g=>g.keys[0]))
      const on=new Set(other),muted=new Set(['key0'])
      setGroup(group,true,on,muted)
      assert.deepEqual(on,new Set([...other,...group.keys]),m.id)
      assert.ok(group.rows.filter(r=>!r.available).every(r=>!on.has(r.key)))
      assert.equal(muted.size,group.keys.includes('keySpawns')?0:1)
      setGroup(group,false,on,muted)
      assert.deepEqual(on,other)
    }
  }
})
test('Улицы строят путь по сетке без прямой через квартал',()=>{
  const m=maps['streets-of-tarkov']
  const a={floor:1,x:256,y:201},b={floor:1,x:423,y:531}
  const route=plan(prepare(m),[a,b])
  assert.equal(route.direct,false)
  assert.ok(route.distance>Math.hypot(a.x-b.x,a.y-b.y))
  assert.ok(route.segments.some(s=>s.pts.length>30))
  for(const {pts,bearing} of route.segments)for(let i=1;i<pts.length;i++){
    assert.ok(Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])<=(bearing?18:3.01))
  }
})
test('Терминал сохраняет сценарий и при пропусках, и при добавлении лута',()=>{
  const m=maps.terminal,graph=prepare(m)
  const guide=m.quests.find(q=>q.id==='ticket-route')
  assert.equal(guide.name,'Билет (маршрут)')
  assert.equal(m.quests.find(q=>q.id==='ticket').name,'Билет')
  const complete=plan(graph,guide.points)
  assert.equal(complete.direct,false)
  assert.equal(complete.stops.length,22)
  assert.equal(complete.stops.at(-1).id,'guide-boat')
  assert.equal(complete.segments.length,21)
  assert.ok(complete.segments.at(-1).pts.length>12)
  assert.deepEqual(complete.segments[3].pts.at(-1),[145,296])
  assert.ok(complete.segments.every((s,i)=>s.pts[0][0]===guide.points[i].x&&s.pts.at(-1)[1]===guide.points[i+1].y))
  const left=guide.points.slice(4).filter(p=>p.id!=='guide-tools')
  const extra={floor:0,x:351,y:394,id:'via'}
  const route=plan(graph,[...left.toReversed(),extra])
  assert.deepEqual(route.stops.filter(p=>p.stage!=null),left)
  assert.deepEqual(route.stops.slice(-3),left.slice(-3))
  assert.ok(route.stops.includes(extra))
  const both=plan(graph,m.quests.flatMap(q=>q.points))
  assert.deepEqual(both.stops,complete.stops)
  const shortcut=plan(graph,guide.points.filter(p=>p.id!=='guide-charge'))
  assert.equal(shortcut.segments.length,20)
  assert.ok(shortcut.distance<complete.distance)
})

test('Билет · коридор 7–8 и калитка 17–18 проходят через двери',()=>{
  const m=maps.terminal,guide=m.quests.find(q=>q.id==='ticket-route')
  const {segments}=plan(prepare(m),guide.points)
  const svg=readFileSync('public/assets/plan-terminal-0.svg','utf8')
    .replace(/<path class="([^"]+)"[^>]+>/g,(path,c)=>{
      if(!['bwall','iwall','gwall','fwall','gfence','wagon','railcar','door'].includes(c))return ''
      // Door symbols are centered on the wall and slightly thinner than its outline.
      const ink=c==='door'?'#00ff00':'#ff0000'
      if(c==='door')path=path.replace(/stroke-width="[^"]+"/,'stroke-width="16"')
      return path.replace(/fill="[^"]+"/,'fill="'+ink+'"').replace(/stroke="[^"]+"/,'stroke="'+ink+'"')
    })
  const scale=5
  // The card-reader door at the starting point is counted as well.
  for(const [i,x,y,w,h,expected] of [[6,342,390,20,30,3],[16,332,658,70,60,1]]){
    const region=svg.replace(/width="980" height="980" viewBox="[^"]+"/,`width="${w*scale}" height="${h*scale}" viewBox="${x} ${y} ${w} ${h}"`)
    const raster=new Resvg(region).render(),data=raster.pixels
    let doors=0,inside=false
    const {pts}=segments[i]
    for(let k=1;k<pts.length;k++){
      const [a,b]=pts[k-1],[u,v]=pts[k]
      const n=Math.ceil(Math.hypot(u-a,v-b)*scale*2)
      for(let j=0;j<n;j++){
        const col=Math.floor((a+(u-a)*j/n-x)*scale),row=Math.floor((b+(v-b)*j/n-y)*scale)
        const offset=4*(row*raster.width+col)
        assert.ok(data[offset]<160,`Стена на шаге ${i+1} у ${col/scale+x}, ${row/scale+y}`)
        const door=data[offset+1]>130
        if(door&&!inside)doors++
        inside=door
      }
    }
    assert.equal(doors,expected)
  }
})

test('Борей · каждый этап ведёт от носа через палубы к вертолёту',()=>{
  const m=maps.icebreaker,g=prepare(m),q=m.quests.find(q=>q.id==='boreas-route')
  assert.ok(m.width>m.height&&m.bounds[m.main][2]>m.bounds[m.main][3])
  assert.equal(q.chapters.length,5)
  for(let i=1;i<=5;i++){
    const stops=q.points.filter(p=>p.chapter===i)
    const route=plan(g,stops.toReversed())
    assert.deepEqual(route.stops,stops)
    assert.equal(route.direct,false)
    assert.equal(route.approach,false)
    assert.equal(stops.at(-1).floor,m.exits[0].floor)
    assert.ok(route.steps.some(s=>s.to!=null))
    for(const s of route.segments)for(const [x,y] of s.pts){
      assert.ok(x>=0&&x<=m.width&&y>=0&&y<=m.height)
    }
  }
})
