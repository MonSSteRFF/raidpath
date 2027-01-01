// Build an offline index with the same snapshots as tools/raid-items.mjs.
// node tools/items-catalog.mjs --refresh --images
import {existsSync,readFileSync,writeFileSync} from 'node:fs'

const raw=(file,base='tmp')=>JSON.parse(readFileSync(base+'/'+file+'.json','utf8')).data
const images=process.argv.includes('--images')
if(process.argv.includes('--refresh'))for(const name of ['hideout','hideout_en','hideout_ru','crafts']){
  const r=await fetch('https://json.tarkov.dev/regular/'+name)
  if(!r.ok)throw Error('Missing '+name)
  writeFileSync('tmp/items-'+name+'.json',await r.text())
}
const {items}=raw('live-items')
const ru=raw('live-items_ru','tools/data'),en=raw('locale-items_en')
const {tasks,questItems}=raw('live-tasks','tools/data')
const questRu=raw('live-tasks_ru','tools/data'),questEn=raw('live-tasks_en','tools/data')
const stations=raw('items-hideout'),hRu=raw('items-hideout_ru'),hEn=raw('items-hideout_en')
const ids=new Set(),art=new Set()
function need(id,icon=true){
  if(!id)return
  ids.add(id)
  if(icon)art.add(id)
}
for(const t of Object.values(tasks)){
  for(const o of t.objectives){
    for(const id of o.items||o.useAny||[])need(id,o.items?.length<500||o.type!=='sellItem')
    for(const id of [o.item,o.markerItem,o.questItem,...o.containsAll||[]])need(id)
  }
  for(const group of t.neededKeys||[])for(const id of group.keys)need(id)
}
for(const id of Object.keys(questItems))need(id)
// Story chapters use ordinary loot which isn't always a trader objective.
for(const id of '5449016a4bdc2d6f028b456f 5696686a4bdc2da3298b456a 569668774bdc2da2298b4568 590a358486f77429692b2790 590a3b0486f7743954552bdb 590c2e1186f77425357b6124 59faff1d86f7746c51718c9c 699f09de81a6c812900a77b7 69bb41c03b5fb75517065960 59f32bb586f774757e1e8442 59f32c3b86f77472a31742f0'.split(' '))need(id)
for(const id of Object.keys(rawForRaid()))need(id)
function rawForRaid(){return JSON.parse(readFileSync('ui/raidItems.json','utf8')).items}
for(const id of ['69bb4203f94327bc0f0230cd','69bb424e99f3fda8f107247d','6389c8fb46b54c634724d847','67586af7036d7f3da60c3612','67458730df3c1da90b0b052b'])need(id)
for(const id of Object.keys(items))if(items[id].categories?.includes('57864ada245977548638de91'))need(id)
if(existsSync('public/taskData.js')){
  const {taskData}=await import('../public/taskData.js')
  for(const task of taskData)for(const o of task.objectives)
    for(const id of o.items||[])if(items[id])need(id,o.items.length<500||o.items[0]===id)
}
const hideout=Object.values(stations).map(s=>({
  id:s.normalizedName,ru:s.normalizedName==='stash'?'Схрон':hRu[s.name],en:hEn[s.name],
  levels:s.levels.map(l=>({
    level:l.level,
    required:l.stationLevelRequirements.filter(a=>a.station!==s.id).map(a=>[stations[a.station].normalizedName,a.level]),
    traders:l.traderRequirements.map(a=>[a.trader,a.value]),
    skills:l.skillRequirements.map(a=>[a.skill,a.level]),
    items:l.itemRequirements.map(a=>{
      need(a.item)
      return [a.item,a.count,+!!a.attributes.foundInRaid,+!!a.attributes.tool]
    })
  }))
}))
const crafts={}
for(const c of raw('items-crafts')){
  const id=c.productItem.item
  if(!ids.has(id)||!stations[c.station])continue
  ;(crafts[id]??=[]).push({station:stations[c.station].normalizedName,level:c.level,count:c.productItem.count,
    ingredients:c.requiredItems.map(a=>[a.item,a.count,+!!a.attributes.tool])})
  for(const a of c.requiredItems)ids.add(a.item)
}
const imagePath=id=>'public/assets/item-'+id+'.webp'
if(images){
  const pending=[...art].filter(id=>!existsSync(imagePath(id)))
  if(process.argv.includes('--icons-first'))pending.reverse()
  console.log('Missing images',pending.length)
  const failed=[]
  async function download(){
    while(pending.length){
      const id=pending.pop(),item=items[id]||questItems[id]
      if(!item||existsSync(imagePath(id)))continue
      const links=process.argv.includes('--icons-first')?[item.iconLink,item.gridImageLink]:[item.gridImageLink,item.iconLink]
      for(const src of [...links,item.baseImageLink,item.image512pxLink]){
        if(!src?.startsWith('https://assets.tarkov.dev/'))continue
        try{
          const r=await fetch(src,{signal:AbortSignal.timeout(11000)})
          if(!r.ok)continue
          const bytes=Buffer.from(await r.arrayBuffer())
          if(bytes.toString('ascii',8,12)!=='WEBP')continue
          writeFileSync(imagePath(id),bytes,{flag:'wx'})
          break
        }catch{}
      }
      if(!existsSync(imagePath(id)))failed.push(id)
    }
  }
  await Promise.all(Array.from({length:6},download))
  console.log('Missing art after fetch',failed)
}
const catalog={}
for(const id of [...ids].sort()){
  const quest=!!questItems[id],item=questItems[id]||items[id]
  if(!item){console.warn('Missing',id);continue}
  const a=quest?questRu:ru,b=quest?questEn:en,cat=item.handbookCategories?.find(c=>ru[c]&&en[c])
  const name=b[item.name]||item.normalizedName
  catalog[id]=[a[item.name]||name,name,a[item.shortName],b[item.shortName],quest?'Квестовый':ru[cat]||'Другое',quest?'Quest':en[cat]||'Other',existsSync(imagePath(id))?1:0,quest?1:0]
}
const out='// Generated by tools/items-catalog.mjs from Tarkov.dev. See docs/credits.md.\n'+
  'export const itemCatalog=Object.fromEntries(Object.entries('+JSON.stringify(catalog)+').map(([id,[ru,en,shortRu,shortEn,categoryRu,categoryEn,img,quest]])=>[id,{id,ru,en,shortRu,shortEn,categoryRu,categoryEn,img:!!img,quest:!!quest}]))\n'+
  'export const hideout='+JSON.stringify(hideout)+'\n'+
  'export const crafts='+JSON.stringify(crafts)+'\n'
writeFileSync('public/itemData.js',out)
console.log(ids.size,'items',art.size,'required icons',hideout.length,'stations',Object.keys(crafts).length,'craftable')
