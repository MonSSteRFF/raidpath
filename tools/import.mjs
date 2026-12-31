// Rebuild the offline catalogue from json.tarkov.dev/regular and Tarkov.dev map metadata.
import fs from 'node:fs'
import {landmark} from './labels.mjs'
import {depot} from './depot.mjs'
import {containers} from './points.mjs'
const read=k=>JSON.parse(fs.readFileSync('tools/data/live-'+k+'.json'))
const db=read('maps').data,ru=read('maps_ru').data,items=read('items_ru').data
const tasks=Object.values(read('tasks').data.tasks),tr=read('tasks_ru').data,en=read('tasks_en').data
const meta=read('meta'),traders=read('traders_ru').data
const clean=s=>String(s||'').replace(/<[^>]*>/g,'').replace(/[<>&"]/g,c=>({'<':'‹','>':'›','&':'и','"':'”'})[c]).replace(/\s+/g,' ').trim()
const variants={'night-factory':'factory','ground-zero-21':'ground-zero'}
const names={'night-factory':'Завод · ночь'}
const levels={'Tunnels':'Тоннели',Underground:'Подземелье',Bunkers:'Бункеры',Garage:'Паркинг',Technical:'Техэтаж','Second Level':'2 этаж'}
const decks=['Машинное отделение','Насосы','Склад','Медпункт','Вертолётная площадка','Столовая','Архив','Конференц-зал','Каюты','Офицерская палуба','Закрытая лестница','Мостик','Крыша мостика']
const path=url=>url?.split('/').slice(-5,-3).join('_')
const inside=(x,y,[[a,b],[c,d]])=>(x-a)*(x-c)<=0&&(y-b)*(y-d)<=0
const atlas={},locations={},threats={}
const round=Math.round
// The regular feed lists one spawn for the squad under Knight's ID.
const enemyName=mob=>mob==='bossKnight'?'The Goons':
  clean(ru[db.mobs[mob]?.name]||mob).replace('Povodyr Follower','Ведомый').replace('Black Div.','Black Division')
for(const m of Object.values(db.maps)){
  const slug=m.normalizedName,base=variants[slug]||slug,id=slug==='the-lab'?'lab':slug
  if(slug==='the-lab-dark'||slug==='ground-zero-tutorial')continue
  const mall=base==='interchange',lab=base==='the-lab',ship=base==='icebreaker'
  const v=meta.find(x=>x.normalizedName===base)?.maps[0]
  const units=mall?1.093:lab?3:['factory','the-labyrinth','icebreaker'].includes(base)?4:!v?2:1
  const [a,b,c,d]=v?.transform||[1,110,1,115]
  const vector=v&&!v.tilePath,[[west,north],[east,south]]=v?.bounds||[[200,-148],[-178,174]]
  const width=ship?round(units*256/c):mall?947:lab?720:round(units*(vector||!v?west-east:256/a))
  const height=ship?round(units*64/a):!v?644:mall?1128:lab?640:round(units*(vector||!v?south-north:256/c))
  const layers=v?.layers||[]
  const underground=layers.filter(l=>['Technical','Bunkers','Tunnels','Underground','Garage'].includes(l.name)||ship&&l.name.includes('(-'))
  const ordered=[...underground,null,...layers.filter(l=>!underground.includes(l))]
  const main=mall?1:!v?0:underground.length
  const floors=mall?['Паркинг и улица','1 этаж','2 этаж']:ship?decks.map((s,i)=>(i-3)+' · '+s):!v?['Депо','Над депо','TerraGroup','Жилой блок','Медблок','Верхний этаж']:ordered.map(l=>!l?layers.length?'1 этаж':'Основной уровень':levels[l.name]||l.name[0]+' этаж')
  if(slug==='lighthouse')floors.splice(0,1,'1 этаж','2 этаж','3 этаж','4 этаж','5 этаж','Крыши')
  if(slug==='woods')floors.splice(0,floors.length,'Основной уровень')
  const short=floors.map((s,i)=>ship?String(i-3):!v?String(i+1):i<main?'П':String(i-main+1))
  const art=ordered.map(l=>l?path(l.tilePath)||(l.svgLayer&&v.svgPath.split('/').at(-1).slice(0,-4)+'_'+l.svgLayer):path(v?.tilePath)||v?.svgPath?.split('/').at(-1).slice(0,-4)+'_Ground_Level')
  if(mall)art.splice(1)
  if(!v)art.length=0
  function level({x,y,z}){
    if(slug==='woods')return 0
    if(!v)return [-24,-3,8,14,22].filter(t=>y>=t).length
    for(const l of [...underground,...layers.filter(l=>!underground.includes(l)).reverse()]){
      if(l.extents.some(({height:[min,max],bounds})=>y>=min&&y<max&&(!bounds?.length||bounds.some(r=>inside(x,z,r)))))return ordered.indexOf(l)
    }
    return mall?0:main
  }
  function project(p){
    const {x,z}=p
    const [u,w]=!v?[148+z,200+x]:mall?[(z+442)*947/868,(x+433)*1128/1031]:lab?[(z+451)*3,(x+291)*3]:
      vector||!v?[west-x,z-north]:v.coordinateRotation===90?[b/a-z,d/c-x]:v.coordinateRotation===270?[b/a+z,d/c+x]:[b/a-x,d/c+z]
    if(ship)return [round(w*units),height-round(u*units),level(p)]
    return [round(u*(lab||mall?1:units)),round(w*(lab||mall?1:units)),level(p)]
  }
  const contains=([x,y])=>x>=0&&y>=0&&x<=width&&y<=height
  if(!variants[slug]){
    const snipers=m.spawns.filter(s=>s.categories.includes('sniper')||/snip/i.test(s.zoneName))
      .map(s=>project(s.position)).filter(contains)
    const guns=m.stationaryWeapons.map(g=>[...project(g.position),db.stationaryWeapons[g.stationaryWeapon].normalizedName.startsWith('ags')?'AGS':'NSV']).filter(contains)
    const hazards=m.hazards.filter(h=>h.outline?.length>=3).map(h=>[
      h.hazardType,project(h.position)[2],h.outline.map(p=>project(p).slice(0,2))])
    threats[id]={snipers,guns,hazards}
  }
  const pts=locations[id]={}
  function add(k,title,p){
    const [x,y,f]=project(p)
    if(!contains([x,y]))return
    const list=pts[k]??=[]
    if(['spawns','scavs','raiders','guards'].includes(k)&&list.some(([u,v,z,t])=>f===z&&t===title&&Math.hypot(u-x,v-y)<(k==='spawns'?12:6)))return
    list.push([x,y,f,clean(title)])
  }
  for(const s of m.spawns){
    if(s.categories.includes('player')&&!s.sides.includes('scav'))add('spawns','Старт ЧВК',s.position)
    if(m.enemies.includes('scavs')&&s.sides.includes('scav')&&s.categories.includes('bot'))add('scavs','Дикие',s.position)
  }
  for(const s of m.lootContainers){
    const info=db.lootContainers[s.lootContainer],kind=info.normalizedName
    const [k,title]=containers[kind]||[/medical/.test(kind)?'meds':/safe|register|stash/.test(kind)?'drawers':/body/.test(kind)?'bags':'supplies',ru[info.name]||items[info.name]||kind]
    add(k,title,s.position)
  }
  const keySpawns=[]
  for(const s of m.lootLoose){
    if(base==='the-labyrinth')for(const key of new Set(s.items)){
      if(m.locks.some(lock=>lock.key===key))keySpawns.push([clean(items[key+' Name']),...project(s.position),s.items.length>1])
    }
    const pool=s.items.map(key=>items[key+' Name']).filter(Boolean)
    const detail=pool.slice(0,2).join(' / ')+(pool.length>2?' и ещё '+(pool.length-2):'')
    add('loose','Возможный лут'+(detail?' · '+detail:''),s.position)
  }
  const bosses=[]
  for(const b of m.bosses)for(const l of b.spawnLocations){
    const title=enemyName(b.mob)
    const groups=[]
    for(const p of l.positions){
      if(b.mob==='PmcBot'){add('raiders','Рейдеры',p);continue}
      if(!/^boss|sectantPriest/.test(b.mob)){add('guards',title,p);continue}
      const [x,y,f]=project(p)
      if(!contains([x,y]))continue
      const group=groups.find(g=>g.f===f&&Math.hypot(x-g.x,y-g.y)<55*units)
      if(group)group.coords.push([x,y])
      else groups.push({x,y,f,coords:[[x,y]]})
    }
    for(const {f,coords} of groups){
      const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]),r=round(11*units)
      const l=Math.max(0,Math.min(...xs)-r),t=Math.max(0,Math.min(...ys)-r),u=Math.min(width,Math.max(...xs)+r),w=Math.min(height,Math.max(...ys)+r)
      bosses.push([title,'Зона появления',f,round((l+u)/2),round((t+w)/2),[[l,t],[u,t],[u,w],[l,w]]])
    }
  }
  const exits=[]
  for(const s of m.extracts){
    // Pinewood is a Streets extraction included in the Ground Zero feed.
    if(base==='ground-zero'&&s.id.startsWith('b8427fbbff'))continue
    if(!contains(project(s.position)))continue
    const [x,y,z]=project(s.position)
    const side=s.faction||'shared'
    let exitId='exit-'+s.id.slice(0,10)
    if(exits.some(p=>p[0]===exitId))exitId+='-'+side
    const name=clean(ru[s.name]||s.name)
    const floor=base==='factory'&&name==='Ворота 3'||base==='shoreline'&&name==='Тропа альпиниста'?main:z
    exits.push([exitId,name,floor,x,y,s.switch?'Нужно активировать переключатель':'',null,false,side])
  }
  for(const s of m.transits){
    const [x,y,z]=project(s.position)
    exits.push(['transit-'+s.id,clean(ru[s.description]||('Переход · '+ru[db.maps[s.map]?.name])),z,x,y,'Переход на другую локацию',null,true])
  }
  // The old 21+ variant also contains two unrelated Factory locks.
  const keys=m.locks.filter(s=>base!=='ground-zero'||s.key!=='5448ba0b4bdc2d02308b456c').map(s=>{
    const key=clean(items[s.key+' Name']||'Запертая дверь')
    return [(/тест-зоны/i.test(key)?'Оружейная тест-зона · ':'')+key,...project(s.position),s.needsPower?'Понадобятся ключ и питание.':'Для доступа нужен указанный ключ или карта.']
  })
  if(mall)for(const key of keys)if(key[0].includes('НекрусФарм'))key[3]=1
  const padlocks=[]
  for(const lock of m.padlocks)padlocks.push(['Навесной замок',...project(lock.position),'Уточни условия открытия в игре.'])
  const switches=m.switches.map(s=>[clean(ru[s.name]||'Переключатель'),...project(s.position)])
  const labels=[]
  for(const l of v?.labels||[]){
    const [x,z]=l.position,mid=l.bottom==null?null:Math.max(-50,l.bottom)+.8
    if(l.text)labels.push([clean(landmark(l.text)),...project({x,z,y:mid}).slice(0,2),mid==null||base==='shoreline'&&/Wing|Admin/.test(l.text)?null:level({x,z,y:mid}),l.size||80,l.rotation||0])
  }
  const quests=[]
  for(const t of tasks){
    const direct=t.map===m.id
    if(!direct&&!t.objectives.some(o=>o.maps?.includes(m.id)))continue
    if(t.normalizedName==='work-smarter'&&slug!=='customs')continue // shared exit ids outside Customs
    const points=[]
    for(const o of t.objectives){
      if(!o.maps?.includes(m.id)&&!(direct&&!o.maps?.length&&['shoot','visit','extract','mark','plantQuestItem','findQuestItem'].includes(o.type)))continue
      const title=clean(tr[o.description]||en[o.description]||tr[t.name])
      const coords=[...(o.zones||[]).filter(z=>z.map===m.id).map(z=>z.position),...(o.possibleLocations||[]).filter(z=>z.map===m.id).flatMap(z=>z.positions)].filter(Boolean).map(project).filter(contains)
      const hunt=o.type==='shoot'
      let pos=coords[0],tip=title
      if(!pos&&/переход/i.test(title)&&o.type==='extract'){
        const transit=exits.find(e=>e[7]&&title.toLowerCase().includes(e[1].toLowerCase().replace(/^переход /,'')))
        if(transit)pos=[transit[3],transit[4],transit[2]]
      }
      if(!pos&&hunt){
        const target=m.bosses.find(b=>b.mob.startsWith('boss')&&o.targetNames?.includes(b.mob)&&b.spawnLocations.some(l=>l.positions.length))
        const spawnName=target&&enemyName(target.mob)
        const areas=bosses.filter(b=>b[0]===spawnName).map(b=>[b[3],b[4],b[2]])
        const spawns=areas.length?areas:/рейдер/i.test(title)?pts.raiders:pts.scavs||pts.raiders
        const options=spawns||pts.spawns||pts.loose||[]
        const near=p=>Math.hypot(p[0]-width/2,p[1]-height/2)+(p[2]===main?0:20*units)
        pos=options.slice().sort((a,b)=>near(a)-near(b))[0]?.slice(0,3)
        if(mall&&target)pos=target.mob==='bossKilla'?[474,486,1]:[321,300,0]
        tip+=' Район поиска рекомендован, точного места появления нет.'
      }
      const p={id:'obj-'+o.id,name:title,tip}
      if(hunt&&/один рейд/i.test(title))p.oneRaid=true
      if(pos){
        ;[p.x,p.y,p.floor]=pos
        // Zone heights can span several floors. Anchor these to their entry level.
        if(base==='ground-zero'&&/пулемет.*Утес/i.test(title))p.floor=2
        if(base==='reserve'&&hunt&&/главных казарм/i.test(title))p.floor=main
        if(coords.length>1){
          p.variants=coords.slice(1).map(a=>a.slice(0,2))
          p.variantFloors=coords.slice(1).map(a=>a[2])
          p.tip+=' Есть другие возможные места. Приблизь карту для просмотра.'
        }
      }else p.unlocated=true
      if(hunt||o.count>1){p.limit=o.count||1;p.radius=round(units*(ship?6:22));p.area=coords.length?'Зона задания':'Район поиска'}
      points.push(p)
    }
    if(!points.length)points.push({id:'task-'+t.id,name:clean(tr[t.name]),unlocated:true})
    const name=clean(tr[t.name]||en[t.name]||t.normalizedName)
    quests.push({id:t.normalizedName,name,trader:clean(traders[t.trader+' Nickname']||'Задание'),color:'goal',aliases:[clean(en[t.name]),t.normalizedName],points,wiki:t.wikiLink?.split('/').pop()})
  }
  for(const q of quests)if(quests.some(y=>y!==q&&y.name===q.name))q.suffix=/-(bear|usec)$/.test(q.id)?q.id.split('-').at(-1).toUpperCase():q.id.match(/-(\d+)$/)?.[1]||'1'
  for(const q of quests)if(q.suffix)q.name+=' · '+q.suffix
  const name=names[slug]||ru[m.name]
  const center=vector||!v||lab||mall?[width/2,height/2]:project({x:(west+east)/2,z:(north+south)/2,y:0}).slice(0,2)
  const fit=vector||!v||lab||mall||ship?[width,height]:v.coordinateRotation===180?[Math.abs(west-east)*units,Math.abs(south-north)*units]:[Math.abs(south-north)*units,Math.abs(west-east)*units]
  atlas[id]={name,en:slug.replaceAll('-',' '),base,art,main,floors,short,width,height,units,center,fit,labels,defaults:[],stairs:[],estimated:!lab&&!mall,quests,keys,keySpawns,padlocks,switches,exits,bosses}
  if(!v)depot(atlas[id],pts)
  console.log(id,quests.length,pointsCount(quests),keys.length,exits.length,bosses.length)
}
// Merge variants using the same coordinate system.
const merge=(target,extra,key=JSON.stringify)=>{
  const seen=new Set(target.map(row=>key(row)))
  for(const row of extra)if(!seen.has(key(row))){target.push(row);seen.add(key(row))}
}
for(const [target,variant] of [['ground-zero','ground-zero-21'],['factory','night-factory']]){
  const ground=atlas[target],high=atlas[variant]
  for(const quest of high.quests){
    const existing=ground.quests.find(q=>q.id===quest.id)
    if(!existing){ground.quests.push(quest);continue}
    for(const point of quest.points){
      const i=existing.points.findIndex(p=>p.id===point.id)
      if(i<0)existing.points.push(point)
      else if(existing.points[i].unlocated&&!point.unlocated)existing.points[i]=point
    }
  }
  for(const key of ['keys','padlocks','switches','bosses'])merge(ground[key],high[key])
  merge(ground.exits,high.exits,e=>e[1])
  for(const [kind,rows] of Object.entries(locations[variant]))merge(locations[target][kind]??=[],rows)
  delete atlas[variant]
  delete locations[variant]
}
function pointsCount(quests){return quests.flatMap(q=>q.points).filter(p=>!p.unlocated).length}
fs.writeFileSync('public/threats.js','// Generated by tools/import.mjs from Tarkov.dev\nexport const threats = '+JSON.stringify(threats)+'\n')
if(!process.argv.includes('--threats'))for(const [file,k,data] of [['atlas','atlas',atlas],['poi','locations',locations]])
  fs.writeFileSync('public/'+file+'.js','// Generated by tools/import.mjs from Tarkov.dev\nexport const '+k+' = '+JSON.stringify(data)+'\n')
