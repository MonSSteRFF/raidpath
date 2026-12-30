import {findMap,findQuest,maps,normalize} from './public/catalog.js'
import {ensureSite,base} from './server.mjs'
import {pathToFileURL} from 'node:url'

export function catalog(location) {
  const values=location?[findMap(location)]:Object.values(maps)
  if(!values[0])throw Error('Такой локации нет в каталоге')
  return values.map(m=>({location:m.name,id:m.id,
    quests:m.quests.map(q=>({name:q.name,id:q.id,objectives:q.points.map(p=>({id:p.id,name:p.name,floor:m.floors[p.floor],limit:p.limit}))})),
    exits:m.exits.map(p=>({id:p.id,name:p.name,transit:p.transit}))}))
}
export function buildLink({location,quests,completed=[],route=false,exit,floor}){
  const m=findMap(location)
  if(!m)throw Error('Такой локации нет в каталоге')
  const chosen=[...new Set(quests.map(str=>{
    const q=findQuest(m,str)
    if(!q)throw Error(`Квест «${str}» не найден. ${m.name} — ${m.quests.map(q=>q.name).join(', ')}`)
    return q
  }))]
  const spots=chosen.flatMap(q=>q.points)
  const lookup=(options,term)=>{
    const matches=options.filter(p=>[p.id,p.name].some(s=>normalize(s)===normalize(term)))
    if(matches.length!==1)throw Error(`Уточни точку «${term}». Варианты — ${options.map(p=>p.name+' ('+p.id+')').join(', ')}`)
    return matches[0]
  }
  const done=[...new Set(completed.map(t=>lookup(spots,t).id))]
  const p=new URLSearchParams({map:m.id,q:chosen.map(q=>q.id).join(',')})
  if(done.length)p.set('done',done.join(','))
  if(exit)p.set('exit',lookup(m.exits,exit).id)
  if(floor!==undefined&&floor!=='all')p.set('floor',floor)
  if(route&&spots.some(t=>!t.unlocated&&!done.includes(t.id)))p.set('route','1')
  return {url:base+'/?'+p.toString().replaceAll('%2C',','),location:m.name,quests:chosen.map(q=>q.name),objectives:spots.filter(t=>!done.includes(t.id)).map(t=>t.name)}
}
export async function makeLink(args){
  const result=buildLink(args)
  await ensureSite()
  return result
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [location,...args]=process.argv.slice(2)
  if(location){
    const link=await makeLink({location,quests:args.filter(s=>!s.startsWith('--')),route:args.includes('--route'),
      completed:args.filter(s=>s.startsWith('--done=')).map(s=>s.slice(7)),exit:args.find(s=>s.startsWith('--exit='))?.slice(7)})
    console.log(link.url)
  }else console.log(await ensureSite())
}
