// Both the old and seasonal V-Ex objects are present in the regular map export.
// Retain their IDs for bookmarks, keeping faction-specific names when they differ.
export function currentExits(exits){
  const keep=[]
  for(const p of exits){
    const same=(other)=>other.floor===p.floor&&Math.hypot(other.x-p.x,other.y-p.y)<4
    if(p.transit){keep.push(p);continue}
    const un=exits.find(other=>same(other)&&other.name.startsWith('А-выход ООН'))
    if(un&&un!==p&&/^А-выход /i.test(p.name)){
      ;(un.legacyIds??=[]).push(p.id)
      continue
    }
    const match=keep.find(other=>!other.transit&&same(other)&&p.name===other.name)
    if(!match){keep.push(p);continue}
    if(match.side!==p.side){
      match.side='shared'
      match.tip=match.tip.replace(/^Выход (ЧВК и Диких|ЧВК|Диких)/,'Выход ЧВК и Диких')
    }
    ;(match.legacyIds??=[]).push(p.id)
  }
  return keep
}
export const findExit=(map,id)=>map.exits.find(p=>p.id===id||p.legacyIds?.includes(id))
export const extremeBoss=(map,name)=>name==='The Wedge'||map.id==='the-labyrinth'&&name==='Тагилла'

export function landmarks(maps){
  const changes={
    woods:{'Военный лагерь':'База МЧС','Домики':'Бараки лесопилки'},
    shoreline:{'Ферма Диких':'База контрабандистов','Домики':'Восточная часть деревни'},
    lighthouse:{'Pikes Peak Resort':'Нижнее шале','Большое шале':'Верхнее шале','Домики':'Старая деревня'},
    interchange:{'ГЭС':'ТЭЦ'},
    'streets-of-tarkov':{'Шестёрочка':null}
  }
  for(const [id,names] of Object.entries(changes)){
    const map=maps[id]
    map.labels=map.labels.flatMap(([label,...row])=>{
      const name=Object.hasOwn(names,label)?names[label]:label
      return name?[[name,...row]]:[]
    })
  }
  maps['streets-of-tarkov'].labels.push(['Академия МВД',572,431,null,90,0])
  // The waterfront house at the Seaside Vacation objective, south of the pier.
  maps.lighthouse.labels.push(['Доброкадр',376,868,null,90,0,-29],['Дебаркадер',382,1268,null,90,0])
  // The source plans mix Russian, English and untranslated shop signs.
  // Keep actual brand names, drop duplicates of the large floor captions.
  const extra={
    'Vestibules #1':'Шлюз №1','Vestibules #2':'Шлюз №2',
    'Infirmary Lvl 1':'Медпункт №1','Infirmary Lvl 2':'Медпункт №2',
    'Склад Tunnels':'Складские тоннели','Склад Gate':'Ворота склада',
    "Men's Locker Room":'Мужская раздевалка',"Women's Locker Room":'Женская раздевалка',
    'Boiler Room':'Котельная','Security Barracks':'Казарма охраны',
    'Security #1':'Пост №1','Security #2':'Пост №2','Offices #1':'Офисы №1','Offices #2':'Офисы №2',
    'Corridor To Building #2':'К корпусу №2','Negotiation Room':'Переговорная',
    'Four Camp':'Палатки','Wall Break':'Пролом в стене','Highway Construction':'Стройка на шоссе',
    'Book Store':'Книгоед','Fashion Store':'Магазин одежды','Sports':'Спорттовары'
  }
  maps.lab.labels=maps.lab.labels.filter(row=>Object.hasOwn(extra,row[0]))
  const duplicates=['Go Kart','Cargo Containers','Ramps','Oli Tower','Idea Tower','Scav Camp','Garage A','Garage B','Garage C','Garage D','Goshan','Texho','Arena','EMERCOM']
  maps.interchange.labels=maps.interchange.labels.filter(row=>!duplicates.includes(row[0]))
  for(const map of [maps.lab,maps.interchange])map.labels=map.labels.map(([name,...rest])=>[extra[name]||name,...rest])
  maps['the-labyrinth'].bosses=[['Тагилла','Центр лабиринта',0,241,238,
    [[131,168],[165,135],[309,135],[347,177],[347,290],[304,327],[171,327],[131,289]]]]
  const ship=maps.icebreaker
  ship.division=ship.bosses.filter(b=>b[0]==='Black Division')
  ship.bosses=ship.bosses.filter(b=>b[0]!=='Black Division')
}
