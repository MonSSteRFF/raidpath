// Run from the project root using the same snapshots as tools/import.mjs.
// Supply live-items.json and locale-items_en.json with --items-dir if kept
// outside tools/data. Only the small derived index and WebP files ship.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {maps} from '../public/catalog.js'
import {addExitDoors,extractionRules} from '../public/extraction.js'

const snapshots='tools/data'
const arg=process.argv.indexOf('--items-dir')
const read=(file,dir=snapshots)=>JSON.parse(readFileSync(join(dir,file+'.json'),'utf8')).data
const itemDir=arg>0?process.argv[arg+1]:snapshots
const {tasks,questItems}=read('live-tasks')
const items=read('live-items',itemDir).items
const ru=read('live-items_ru'),en=read('locale-items_en',itemDir)
const ruQuest=read('live-tasks_ru'),enQuest=read('live-tasks_en')
const locations=Object.values(read('live-maps').maps)
const norm=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[^a-z0-9а-я]/gi,'')
const byName=new Map(Object.keys(items).filter(id=>ru[id+' Name']).map(id=>[norm(ru[id+' Name']),id]))
const byTask=Object.fromEntries(Object.values(tasks).map(t=>[t.normalizedName,t]))
const objectives=Object.fromEntries(Object.values(tasks).flatMap(t=>t.objectives.map(o=>[o.id,[o,t]])))
const data={keys:{},goals:{},items:{}}
const used=new Set(['569668774bdc2da2298b4568'])
for(const rules of Object.values(extractionRules))for(const r of Object.values(rules)){
  for(const id of r.items||[])used.add(id)
  for(const id of r.cards||[])used.add(id)
  if(r.inRaid)used.add(r.inRaid)
}

for(const m of Object.values(maps)){
  addExitDoors(m)
  const region=locations.find(l=>l.normalizedName===(m.id==='lab'?'the-lab':m.id))
  const ids=data.keys[m.id]=m.keys.map(([name],i)=>{
    if(name==='Кодовый контейнер')return null
    const id=region.locks[i]?.key||byName.get(norm(name.split(' · ').at(-1)))
    if(!id||norm(ru[id+' Name'])!==norm(name.split(' · ').at(-1)))throw Error(m.id+' '+name)
    used.add(id)
    return id
  })
  const goals=data.goals[m.id]={}
  for(const q of m.quests)for(const p of q.points){
    const row={}
    const add=(slot,id,count=1,choice=false)=>{
      if(!id)throw Error(m.id+' '+p.id)
      row[slot]=[id,count,...choice?[true]:[]]
      used.add(id)
    }
    const match=objectives[p.id.slice(4)]
    if(match&&p.id.startsWith('obj-')){
      const [o,t]=match
      if(o.type==='findQuestItem')add('out',o.questItem,o.count)
      if(o.type==='mark')add('bring',o.markerItem,o.count)
      if(o.type==='plantQuestItem')add('bring',o.questItem,o.count)
      if(o.type==='plantItem'||o.type==='useItem'){
        const options=o.items||o.useAny
        add('bring',options[0],o.count,options.length>1)
      }
      // Only accept declared quest keys, and bind each to the objective
      // actually inside its room. E.g. two different journals on Reserve.
      const keys=t.neededKeys?.filter(v=>v.map===region.id).flatMap(v=>v.keys)||[]
      if(keys.length){
        const eligible=ids.map((id,i)=>{
          const [,x,y,f]=m.keys[i]
          return {id,i,d:f===p.floor&&keys.includes(id)?Math.hypot(x-p.x,y-p.y)/m.units:Infinity}
        }).filter(k=>k.d<=28).sort((a,b)=>a.d-b.d)
        if(eligible.length)row.doors=[eligible[0].i]
        if(q.id==='golden-swag')row.doors=[o.type==='plantItem'?27:16]
        if(q.id==='your-car-needs-a-service')row.doors=[20,21]
        if(q.id==='the-secret-recipe')row.doors=[47]
      }
    }else{
      // Hand-placed objectives use durable short IDs instead of API ids.
      const task=byTask[q.progressId||q.id]
      const objectivesOf=type=>task?.objectives.filter(o=>o.type===type)||[]
      if(['success','files','loss','fame','case','quality','employee','crumbs'].includes(q.id)){
        const ids=['data','tape','book1','book2','goshan','oli','idea','logistics','mag','case-box','ledx']
        if(ids.includes(p.id)){
          const index=['success','files'].includes(q.id)?q.points.indexOf(p):0
          add('out',objectivesOf('findQuestItem')[index]?.questItem)
        }
      }
      if(q.id==='delivery'||q.id==='supervisor'){
        const o=objectivesOf('plantItem')[q.points.indexOf(p)]
        add('bring',o.items[0],q.id==='delivery'?2:o.count)
      }
      if(q.id==='provocation'&&p.id!=='ultra-ash'){
        const o=objectivesOf('plantItem')[q.points.indexOf(p)-1]
        add('bring',o.items[0],o.count)
      }
      if(q.id==='minibus'||q.id==='fuel'||['business-shoreline','business-customs'].includes(p.id))add('bring','5991b51486f77447b112d44f')
      if(p.id==='kiba-cam'||p.id==='quarantine-camera')add('bring','5b4391a586f7745321235ab2')
      if(m.id==='lab'&&p.id==='sample')add('bring','66a0f0926fee20fa70036da6')
      const required={
        interchange:{'case-box':[12],logistics:[4],'kiba-sausage':[10,13],'safe-moonshine':[11],'container-roll':[12]},
        lab:{test:[2],experiments:[12],tape:[0],work:[7],data:[7],sample:[7],'quarantine-camera':[12]}
      }[m.id]?.[p.id]
      if(required)row.doors=required
      if(m.id==='end-of-the-line'&&p.id==='tunnel-maps')add('out','6b0845d2e75ad38c4d093c41')
      if(m.id==='icebreaker'&&p.id==='boreas-5-tape')add('out','69bb4673d6c67f6265004aca')
    }
    if(Object.keys(row).length)goals[p.id]=row
  }
}

const urls=[]
for(const id of [...used].sort()){
  const quest=questItems[id],item=quest||items[id]
  if(!item)throw Error('Missing item '+id)
  const names=[(quest?ruQuest:ru)[item.name],(quest?enQuest:en)[item.name]]
  if(names.some(n=>!n))throw Error('Missing translation '+id)
  data.items[id]=[...names,item.width,item.height]
  urls.push([id,item.gridImageLink,item.iconLink])
}

if(process.argv.includes('--images')){
  const queue=urls.slice()
  const failed=[]
  async function fetchOne(){
    while(queue.length){
      const [id,...links]=queue.pop()
      const path='public/assets/item-'+id+'.webp'
      if(existsSync(path))continue
      for(const url of links){
        if(!url?.startsWith('https://assets.tarkov.dev/'))continue
        try{
          const r=await fetch(url,{signal:AbortSignal.timeout(14000)})
          if(!r.ok)continue
          const bytes=Buffer.from(await r.arrayBuffer())
          if(bytes.toString('ascii',8,12)!=='WEBP')continue
          writeFileSync(path,bytes)
          break
        }catch{}
      }
      if(!existsSync(path))failed.push(id)
    }
  }
  await Promise.all(Array.from({length:6},fetchOne))
  if(failed.length)throw Error('Missing images: '+failed.join(', '))
}
writeFileSync('ui/raidItems.json',JSON.stringify(data,null,2)+'\n')
console.log(urls.length+' items, '+Object.values(data.goals).reduce((n,g)=>n+Object.keys(g).length,0)+' quest objectives')
