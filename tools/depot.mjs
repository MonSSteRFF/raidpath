import fs from 'node:fs'
// Surveyed points from https://tarkovmappro.com/maps/end-of-the-line/ (CC BY-NC-SA 4.0).
const names='Парковка|Ангар депо|Ж/д тоннели|Ж/д тоннели|КПП ВС РФ|Грузовой тоннель|Лифт|Диспетчерская|Зал реактора|Тоннель реактора|Пульт реактора|Досмотр|Охрана|Оружейная|Раздевалка|Комната отдыха|Холл лаборатории|Коридор|Погрузка|Офис лаборатории|Лаборатория|Лаборатория|Склад лаборатории|Зона опытов|Переговорная|Офис|Охрана груза|Грузовой зал|Грузовой вход|Шахта лифта|Столовая|Радиорубка|Склад|Спортзал|Оружейная|Душевые|Вестибюль|Прачечная|Общежитие|Общежитие|Винтовая лестница|Морг|Хирургия|Реанимация|Столовая|Техническая|Процедурная|Лаборатория|Лаборатория|Верхний зал|Верхний тоннель|Серверная|Ремонт серверов|Администрация|Секционная|Комната охраны'.split('|')
const ids=['ground','depot-upper-level','terragroup-floor','residential-floor','medical-floor','upper-floor']
const containers={
  'Plastic suitcase':['bags','Пластиковый чемодан'],Suitcase:['bags','Чемодан'],'Wooden crate':['supplies','Деревянный ящик'],Safe:['drawers','Сейф'],
  Jacket:['bags','Куртка'],'Weapon box':['weapons','Оружейный ящик'],'Gun safe':['weapons','Оружейный сейф'],Medcase:['meds','Медицинский кейс'],
  Medbag:['meds','Медсумка'],Toolbox:['supplies','Ящик с инструментами'],'PC block':['pc','Системный блок'],'Old PC':['pc','Старый ПК'],
  'Wooden ammo box':['weapons','Патронный ящик'],'Grenade box':['weapons','Ящик гранат'],'Technical supply crate':['supplies','Технический ящик'],
  Drawer:['drawers','Картотечный шкаф'],'Cash register':['drawers','Касса'],'Duffle bag':['bags','Спортивная сумка']
}
export function depot(m,poi){
  const read=s=>JSON.parse(fs.readFileSync('tools/data/depot'+s+'.json'))
  m.labels=read('-labels').flatMap(({x,y,f},i)=>f.map(k=>[names[i],x,y,ids.indexOf(k)]))
  m.art=['Depot']
  m.keys.push(['Кодовый контейнер',592,375,0,'Введи код на терминале контейнера.'])
  m.exits[0][5]='Отключи воду в диспетчерской над депо и сними рюкзак.'
  m.exits[1][5]='Понадобится схема Поводыря.'
  m.stairs=[[3,316,368,4,316,368,'Винтовая лестница'],[4,316,368,5,316,368,'Винтовая лестница']]
  m.bounds=[[378,322,756,644],[253,394,360,337],[348,406,228,311],[330,402,165,190],[310,404,148,160],[318,406,140,126]]
  for(const {k,n,x,y,f} of read('')){
    if(k==='switch'){m.switches.push(['Откачка воды в подвале',x,y,ids.indexOf(f)]);continue}
    const [layer,title]=containers[n]
    ;(poi[layer]??=[]).push([x,y,ids.indexOf(f),title])
  }
}
