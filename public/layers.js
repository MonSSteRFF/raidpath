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

// Use the same catalogue for the map, the per-layer switches and bulk changes.
export function filterGroups(m,poi){
  const counts={
    pmc:m.exits.filter(p=>p.side==='pmc'||p.side==='shared').length,
    scav:m.exits.filter(p=>p.side==='scav'||p.side==='shared').length,
    transits:m.exits.filter(p=>p.transit).length,keySpawns:m.keySpawns?.length,
    keys:m.keys.length,padlocks:m.padlocks.length,stairs:m.stairs.length,
    switches:m.switches.length,bosses:m.bosses?.length
  }
  function group(id,name,items){
    const rows=items.map(([key,label,icon,color])=>{
      const count=counts[key]??poi[key]?.length
      return {key,label,icon,color,count,available:!!count||key==='labels'||key==='finished'}
    })
    return {id,name,rows,keys:rows.filter(r=>r.available).map(r=>r.key)}
  }
  return [
    group('map','Слои карты',[
      ['pmc','Выходы ЧВК','log-out','mint'],['scav','Выходы Диких','log-out','gold'],
      ['transits','Переходы на другие локации','signpost','violet'],
      ...(counts.keySpawns?[['keySpawns','Спавны ключей','key-round','blue']]:[]),
      ['stairs','Переходы между этажами','stairs-arrow-up-right','blue'],
      ['keys','Запертые двери','key-round','gold'],['padlocks','Навесные замки','key-round','gray'],
      ['switches','Кнопки и питание','zap','orange'],['spawns','Старт ЧВК','navigation','violet'],
      ['labels','Названия мест','map-pin','gray'],['finished','Выполненные цели','circle-check','gray']
    ]),
    group('enemies','Противники',[
      ['scavs','Дикие','crosshair','gold'],['raiders','Рейдеры','shield-check','orange'],
      ['bosses','Боссы','skull','rose'],['guards','Другие группы','shield-check','gray']
    ]),
    group('loot','Лут',[
      ...(poi.caches?[['caches','Тайники','archive','gold']]:[]),
      ['weapons','Оружие и боеприпасы','crosshair','orange'],['meds','Медицина','briefcase-medical','rose'],
      ['pc','Компьютеры','monitor','blue'],['bags','Сумки, куртки и тела','backpack','violet'],
      ['supplies','Инструменты и ящики','wrench','mint'],['drawers','Кассы, шкафы и сейфы','vault','gold'],
      ['loose','Лут вне контейнеров','backpack','mint']
    ])
  ]
}

export function setGroup(group,enabled,on,mutedKeys){
  for(const {key,available} of group.rows){
    if(enabled&&available)on.add(key)
    else on.delete(key)
  }
  if(enabled&&group.keys.includes('keySpawns'))mutedKeys.clear()
}
