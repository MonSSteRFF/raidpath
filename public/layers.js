import {txt} from './i18n.js'
import {botZones} from './pve.js'

export const exitGroup={pmc:txt("Выходы ЧВК"),scav:txt("Выходы Диких"),shared:txt("Общие выходы"),transit:txt("Переходы на другие локации")}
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
export function filterGroups(m,poi,bossCount=m.bosses?.length){
  const counts={
    pmc:m.exits.filter(p=>p.side==='pmc'||p.side==='shared').length,
    scav:m.exits.filter(p=>p.side==='scav'||p.side==='shared').length,
    transits:m.exits.filter(p=>p.transit).length,keySpawns:m.keySpawns?.length,
    keys:m.keys.length,padlocks:m.padlocks.length,stairs:m.stairs.length,
    switches:m.switches.length,bosses:bossCount,bots:botZones(m).length
  }
  function group(id,name,items){
    const rows=items.map(([key,label,icon,color])=>{
      const count=counts[key]??poi[key]?.length
      return {key,label,icon,color,count,available:!!count}
    })
    return {id,name,rows,keys:rows.filter(r=>r.available).map(r=>r.key)}
  }
  return [
    group('map',txt("Слои карты"),[
      ['pmc',txt("Выходы ЧВК"),'log-out','mint'],['scav',txt("Выходы Диких"),'log-out','gold'],
      ['transits',txt("Переходы на другие локации"),'signpost','violet'],
      ...(counts.keySpawns?[['keySpawns',txt("Спавны ключей"),'key-round','blue']]:[]),
      ['stairs',txt("Переходы между этажами"),'stairs-arrow-up-right','blue'],
      ['spawns',txt("Старт ЧВК"),'navigation','violet']
    ]),
    group('access',txt("Двери и питание"),[
      ['keys',txt("Запертые двери"),'key-round','gold'],['padlocks',txt("Навесные замки"),'key-round','gray'],
      ['switches',txt("Кнопки и питание"),'zap','orange']
    ]),
    group('enemies',txt("Противники"),[
      ['scavs',txt("Дикие"),'crosshair','gold'],['snipers',txt("Снайперы"),'crosshair','rose'],
      ['raiders',txt("Рейдеры"),'shield-check','orange'],
      ...(poi.division?.length?[['division','Black Division','shield-check','rose']]:[]),
      ['bots',txt("ЧВК-боты · PvE"),'shield-check','violet'],
      ['bosses',txt("Боссы"),'skull','rose'],['guards',txt("Другие группы"),'shield-check','gray']
    ]),
    group('loot',txt("Лут"),[
      ...(poi.caches?[['caches',txt("Тайники"),'archive','gold']]:[]),
      ['weapons',txt("Оружие и боеприпасы"),'crosshair','orange'],['meds',txt("Медицина"),'briefcase-medical','rose'],
      ['pc',txt("Компьютеры"),'monitor','blue'],['bags',txt("Сумки, куртки и тела"),'backpack','violet'],
      ['supplies',txt("Инструменты и ящики"),'wrench','mint'],['drawers',txt("Кассы, шкафы и сейфы"),'vault','gold'],
      ['loose',txt("Лут вне контейнеров"),'backpack','mint']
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
