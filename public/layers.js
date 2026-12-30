export const exitGroup={pmc:'Выходы ЧВК',scav:'Выходы Диких',shared:'Общие выходы',transit:'Переходы на другие локации'}
export function visibleExit(exit,on){
  if(exit.side==='transit')return on.has('transits')
  return exit.side==='shared'?on.has('pmc')||on.has('scav'):on.has(exit.side)
}
export const spawnLayer=i=>'key'+i
export function spawnGroups(m){
  const groups=new Map()
  for(const [name,x,y,floor,random] of m.keySpawns||[]){
    if(!groups.has(name))groups.set(name,[])
    groups.get(name).push({x,y,floor,random})
  }
  return [...groups].sort(([a],[b])=>a.localeCompare(b,'ru'))
}
