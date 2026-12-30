// UNTAR Control, 30 December 2026. Sources and coverage in docs/maps.md.
// Only a known room, exit, or explicitly labelled search area can be routed.
const peacekeeper='Миротворец',jaeger='Егерь'
const field={
  'ground-zero':[252,229,1],interchange:[440,462,1],'streets-of-tarkov':[248,387,1],
  customs:[302,602,1],woods:[490,742,0],shoreline:[769,853,1],lighthouse:[577,864,0]
}
const regular={...field,reserve:[315,329,1],factory:[244,249,1]}
const withoutPin=(id,name,limit)=>({id,name,unlocated:true,limit,shared:true})
function area(id,name,[x,y,floor],tip,limit,radius=18){
  return {id,name,x,y,floor,tip:'Ориентир. '+tip,limit,area:'Район поиска',radius}
}
const target=(id,name,location,limit)=>({
  ...area(id,name,location,'Примерная зона поиска. Зачёт действует и в других подходящих местах.',limit,28),
  shared:true
})
const pending=[
  ['Radio Silence','Радиомолчание'],['Roll Call','Перекличка'],
  ['Battlefield Grapevine - Part 1','Слухи с фронта. Часть 1'],['Battlefield Grapevine - Part 2','Слухи с фронта. Часть 2'],
  ['Crisis of Confidence','Кризис доверия'],['Counterattack','Контратака'],['Winter Fishing','Зимняя рыбалка'],
  ['Field Tribunal','Полевой трибунал'],['Damage Control','Контроль ущерба'],
  ['A Contribution to a Worthy Cause','Вклад в общее дело'],['Quiet Shift!','Тихая смена'],
  ['A Second Life','Вторая жизнь'],['Catch Me If You Can','Поймай меня, если сможешь'],
  ['A Market of Our Own','Свой рынок'],['Cash in Circulation','Наличные в обороте'],
  ['Unjustified Risk','Неоправданный риск'],['Hardware Plant','Завод оборудования'],['The Powers That Be','Сильные мира сего']
]
export function addSeason(maps){
  function add(map,id,name,en,points,trader=peacekeeper,series='UNTAR Control',extra={}){
    const m=maps[map]
    if(m.quests.some(q=>q.id===id||q.name===name))return
    m.quests.push({id,name,trader,points,aliases:[en,series],season:series,color:'goal',...extra})
  }
  for(const [map,center] of Object.entries(field)){
    const p=target('untar-peace-kills','Устранить 5 Диких, не нападая на ООН',center,5)
    p.tip+=' Прогресс общий для семи локаций. Перед рейдом проверь рацию ООН.'
    add(map,'peace-begins-with-me','Мир начинается с меня','Peace Begins with Me',[p])
  }
  const cableTip='Оставь электронику или элемент питания. Не атакуй ООН. Ещё две закладки на другой карте.'
  add('interchange','lay-the-cable','Протянуть кабель','Lay the Cable',[
    area('untar-ural','Столы у «Урала» · переход на Таможню',[900,792,0],cableTip),
    area('untar-camp','Склад лагеря ООН у шоссе',[470,782,0],cableTip)
  ])
  add('customs','lay-the-cable','Протянуть кабель','Lay the Cable',[
    area('untar-crossroads','Времянка на блокпосту ООН',[1037,483,1],cableTip),
    area('untar-gas','Пост наблюдения на гряде над новой АЗС',[255,644,1],cableTip,null,34)
  ])
  add('woods','rerouting','Вы ушли с маршрута','Rerouting...',[
    target('untar-woods-kills','Устранить 10 любых целей в Лесу, не атаковать ООН',field.woods,10),
    area('untar-reports','Отчёты ООН у бункера Диких',[388,199,0],'Проверь два белых внедорожника у красной вышки и землю рядом с ними. Вынеси отчёты живым.'),
    withoutPin('untar-hand-in','Передать отчёты Миротворцу')
  ])
  add('reserve','in-and-out','Туда и обратно','In and Out',[
    area('untar-psp','Оставить РБ-ПСП1 или РБ-ПСП2',[227,235,0],'Ищи шкафчики между подземными складами ПСП.'),
    area('untar-psv','Оставить РБ-ПСВ1 или РБ-ПСВ2',[266,225,0],'Ищи жёлтый погрузчик у склада ПСВ2.'),
    area('untar-exit','Выжить и выйти в сторону Леса',[272,127,1],'Найди в этом рейде карту минного поля. Переход на Лес не подходит.')
  ],'Лыжник')
  for(const [map,m] of Object.entries(maps)){
    if(map==='terminal')continue
    const boss=m.bosses?.find(([n])=>!n.includes('Сектант'))
    if(boss){
      const [name,,floor,x,y]=boss
      const p=target('untar-bosses','Устранить любых трёх боссов',[x,y,floor],3)
      p.tip='Один из возможных районов появления · '+name+'. Можно выбрать другого босса. Счётчик общий для всех карт.'
      add(map,'decapitate-the-hydra','Обезглавить гидру','Decapitate the Hydra',[p])
    }
    for(const q of m.quests)if(q.id.endsWith('-pvp-zone'))q.season='PvP Zone'
  }
  for(const [map,center] of Object.entries(regular)){
    if(['interchange','streets-of-tarkov','customs','shoreline'].includes(map)){
      const joint=map==='interchange'||map==='streets-of-tarkov'
      add(map,'vanguard','Авангард','Vanguard',[target('untar-van-'+(joint?'city':map),
        joint?'Устранить 10 Диких на Развязке или Улицах':'Устранить 7 Диких · '+maps[map].name,center,joint?10:7)])
    }
    add(map,'full-disclosure','Полное раскрытие','Full Disclosure',
      ['Оружие','Бронежилеты','Рюкзаки','Разгрузки','Маски'].map((type,i)=>withoutPin('untar-gear-'+i,type+' Диких · найти в рейде и сдать, без снаряжения ООН',10)))
    add(map,'reshaping-the-market','Перестройка рынка','Reshaping the Market',[
      withoutPin('untar-fuel','Внести вклад в общую цель · сдать полные топливные баки Миротворцу')
    ])
    const drop=(id,name,en,objectives,trader)=>add(map,id,name,en,objectives,trader,'Winter Drops 2027')
    drop('undesirable-elements','Нежелательные элементы','Undesirable Elements',[
      target('drops-scavs','Устранить 30 Диких из оружия 5,56 × 45',center,30)])
    drop('a-package-for-good-people','Посылка хорошим людям','A Package for Good People',[
      withoutPin('drops-g36','Сдать модифицированную HK G36 по требованиям задания'),
      withoutPin('drops-helmet','Сдать шлем ООН'),withoutPin('drops-armor','Сдать бронежилет ООН')])
    drop('supply-disruptions','Перебои с поставками','Supply Disruptions',[
      withoutPin('drops-ammo','Сдать пачки патронов 5,45 × 39, 7,62 × 39 или 7,62 × 54R',5)],'Прапор')
    drop('empty-shelves','Пустые полки','Empty Shelves',[withoutPin('drops-meds','Сдать найденные в рейде медикаменты',10)],'Терапевт')
    drop('shortage','Дефицит','Shortage',[withoutPin('drops-bags','Сдать найденные в рейде рюкзаки',7)],'Барахольщик')
    drop('winter-stockpile','Запасы на зиму','Winter Stockpile',[withoutPin('drops-food','Сдать найденные в рейде консервы',5)],jaeger)
    if(map==='streets-of-tarkov')drop('whos-in-charge-here','Кто здесь главный?','Who’s in Charge Here',[
      area('drops-kaban','Устранить Кабана в автосалоне',[237,586,1],'Проверь территорию автосалона и двор.',1,32)])
    const ref=(id,name,en,points)=>add(map,id+'-pvp-zone',name+' [PVP ZONE]',en,points,'Реф','PvP Zone')
    ref('balancing-part-2','Баланс. Часть 2','Balancing - Part 2',[target('zone-paca','Устранить ЧВК в бронежилете PACA',center,2)])
    ref('easy-money-part-2','Лёгкие деньги. Часть 2','Easy Money - Part 2',[withoutPin('zone-water','Сдать найденные в рейде напитки',5),withoutPin('zone-food','Сдать найденную в рейде еду',5)])
    ref('against-the-conscience-part-2','Сделка с совестью. Часть 2','Against the Conscience - Part 2',[withoutPin('zone-arena','Устранить противников на Арене',100)])
    ref('surprise','Сюрприз','Surprise',[withoutPin('zone-plates','Сдать найденные в рейде плиты класса 4 и выше',3)])
    ref('postponed-reward','Отложенная награда','Postponed Reward',[withoutPin('zone-medal','Передать медаль Lega')])
    const winter=(id,name,en,points,trader)=>add(map,id,name,en,points,trader,'Зимние задания',{wiki:en.replaceAll(' ','_')})
    winter('christmas-dinner','Новогодний стол','Christmas Dinner',[
      ['Колбаса «Солёный Пёс»',5],['Зелёный горошек',5],['Майонез DevilDog',5],['Водка «Тарковская»',1],['Виски Dan Jackiel',1],['Солёные огурцы',3]
    ].map(([item,n],i)=>withoutPin('dinner-'+i,'Найти в рейде и сдать · '+item,n>1?n:undefined)),'Прапор')
    winter('cheer-up','Точка опоры','Cheer Up',[withoutPin('cheer-up-tree','Установить ёлку в Убежище')],'Прапор')
    winter('holiday-beyond-the-means','Праздник не по средствам','Holiday Beyond the Means',[
      target('holiday-pmcs','Устранить ЧВК в шапке и бороде Деда Мороза',center,10)],'Лыжник')
    if(['woods','shoreline','lighthouse','customs'].includes(map))
      winter('illegal-logging','Незаконная рубка','Illegal Logging',[
        withoutPin('logging-'+map,'Устранить Диких в лесном массиве с 22:00 до 10:00 · '+maps[map].name,5)],jaeger)
    if(map==='customs'||map==='shoreline'){
      const onCoast=map==='shoreline'
      winter('no-one-walks-away-from-this-business','Из этого бизнеса не уходят','No One Walks Away from This Business',[
        area('business-'+map,onCoast?'Пометить дорогу на Таможню':'Пометить трейлерный парк',onCoast?[1374,702,1]:[1032,338,1],'Оставь маркер MS-2000 в зоне выхода.'),
        ...(onCoast?[area('business-village','Устранить Диких в деревне',[246,769,1],'Держись в районе деревни.',10,70)]:[]),
        withoutPin('business-cargo','Найти товар с GPS-меткой'),withoutPin('business-return','Передать товар Барахольщику')
      ],'Барахольщик')
    }
    // No reliable map or objective yet. Searchable as a checklist only.
    for(const [en,ru] of pending){
      const id='untar-'+en.toLowerCase().replace(/!$/,'').replace(/[^a-z0-9]+/g,'-')
      add(map,id,en,ru,[withoutPin(id+'-tracked','Выполнить задание · условия уточняются')],'Сезон 2','UNTAR Control',{unconfirmed:true,aliases:[en,ru]})
    }
  }
  const hand=(map,id,name,en,points)=>add(map,'guiding-'+id,'На поводу. '+name,'The Guiding Hand - '+en,points,jaeger,'На поводу')
  hand('reserve','retreat','Сорванный отход','Failed Retreat',[
    area('guard-first','Проверить первую казарму ВОХР',[156,124,1],'Одноэтажные казармы с буквой «В» за депо.'),
    area('guard-second','Проверить вторую казарму ВОХР',[127,129,1],'Осмотри второе здание по пути к переходу.'),
    area('guard-woods','Осмотреть переход на Лес',[93,146,1],'Проверь разрыв в ограде у знака снайпера. Не переходи на другую карту.')
  ])
  for(const [map,to,pos] of [['lighthouse','Берег',[879,877,0]],['woods','Маяк',[113,1253,0]],['customs','Резерв',[55,696,1]]])
    hand(map,'trails','Тропы','Trails',[area('trail-'+map,'Записка · переход на '+to,pos,'Найди и прочитай записку Поводыря около перехода.')])
  for(const [map,where,pos] of [['lighthouse','мешки с песком у перевала',[704,934,0]],['reserve','красный ящик у спуска со скалы',[318,557,1]],['shoreline','под елью у тропы альпиниста',[734,333,1]]])
    hand(map,'mark','Метка','The Mark',[area('mark-'+map,'Спрятать нож убийцы · '+where,pos,'Ищи место закладки у выхода.')])
  for(const map of ['woods','reserve','lighthouse'])
    hand(map,'blind','Слепцы','Blind Ones',[target('hand-pmc','Устранить двух ЧВК без смерти',regular[map],2)])
  for(const map of ['woods','interchange','lighthouse','customs'])
    hand(map,'dark','Хозяин во тьме','Master of The Dark',[target('night-'+map,'Устранить три цели с 22:00 до 06:00',regular[map],3)])
  for(const map of ['woods','reserve','lighthouse','customs','interchange','shoreline'])
    hand(map,'skin','В волчьей шкуре',"In Beast's Skin",['Метка','Слепцы','Хозяин во тьме'].map((name,i)=>withoutPin('hand-skin-'+i,'Завершить испытание «'+name+'»')))
}
