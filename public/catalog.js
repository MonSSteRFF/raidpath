import {localize} from './i18n.js'
import {stairCenters} from './stairs.js'
import {ticketRoute,terminalLabels} from './ticket.js'
import {boreas,shipLabels} from './boreas.js'
import {addSeason} from './season.js'
import {currentExits,landmarks} from './season-map.js'
import {surveys} from './surveys.js'
import {atlas} from './atlas.js'
const point = (id, name, floor, x, y, tip, variants) => ({ id, name, floor, x, y, tip, variants })
const quest = (id, name, trader, icon, color, wiki, points, aliases = []) =>
  ({ id, name, trader, icon, color, wiki, points, aliases: [wiki.replaceAll('_',' '), ...aliases] })
const rag = 'Барахольщик', therapist = 'Терапевт', skier = 'Лыжник'
const van = 'Возьми три маркера MS2000. Пометь жёлтый микроавтобус и дождись конца таймера.'
const visit = 'Зайди внутрь магазина и дождись зачёта посещения.'
const oneRaid = 'Посети все зоны этого задания за один рейд. При новой попытке сними старые отметки.'
const key = 'Понадобится одноразовая ключ-карта с синей отметкой.'
const hunt=(id,name,floor,x,y,limit,radius,tip,area='Рекомендуемый район')=>
  ({...point(id,name,floor,x,y,tip),limit,radius,area})
const anywhere=' Зачёт на всей локации. Круг показывает один из возможных районов поиска.'
export const maps = {
  interchange: {
    name: 'Развязка', en: 'Interchange', floors: ['Паркинг и улица','1 этаж','2 этаж'], short: ['П','1','2'],
    width: 947, height: 1128, units: 1.093, center: [424,445], fit: [825,620],
    // Approximate envelopes around the floor-specific spawn clusters from tarkov.dev.
    bosses:[
      ['Килла','IDEA',1,220,414,[[162,381],[217,373],[287,408],[290,457],[251,459],[162,422]]],
      ['Килла','Гошан',1,398,303,[[360,277],[431,277],[445,304],[435,338],[364,332]]],
      ['Килла','OLI',1,598,386,[[551,361],[661,350],[661,409],[596,415],[551,405]]],
      ['Килла','Центральная галерея',1,474,486,[[440,423],[505,423],[506,505],[491,553],[440,553]]],
      ['Килла','Верхняя галерея',2,394,496,[[363,466],[422,466],[422,528],[369,528]]],
      ['Тагилла','Паркинг под «Гошаном»',0,321,300,[[271,269],[356,262],[369,304],[354,340],[278,334]]]
    ],
    defaults: ['success','minibus','files'],
    quests: [
      quest('success','Секрет успеха',rag,'book-open','gold','The_Key_to_Success',[
        point('book1','Книга №1 · Музей истории',2,477,496,'На верхнем этаже найди книжный магазин над ADIK. Книга лежит на полу в куче книг у стеллажа. Вынеси её из рейда.'),
        point('book2','Книга №2 · Книгоед',1,334,439,'В книжном напротив KOSTIN подойди к среднему стеллажу. Проверь нижний ряд с книгами. Вынеси книгу и передай Барахольщику.')
      ]),
      quest('minibus','Маршрутка',rag,'bus-front','violet','Minibus',[
        point('bus1','Автобус №1 · контейнеры',0,797,594,'Снаружи, на площадке контейнеров со стороны OLI. '+van),
        point('bus2','Автобус №2 · разлом',0,454,493,'В паркинге под центральной частью ТЦ, недалеко от пролома. '+van),
        point('bus3','Автобус №3 · под OLI',0,547,419,'В глубине паркинга, рядом с безопасной комнатой. '+van)
      ]),
      quest('files','Картотека',rag,'files','blue','Inventory_Files',[
        point('goshan','Ведомость «Гошан»',1,310,390,'Пройди по коридору в сторону IDEA. В офисе с компьютерами проверь стол и вынеси ведомость.'),
        point('oli','Ведомость OLI',1,643,515,'Проверь стол у квадратной информационной стойки в торговом зале OLI. Вынеси документ.'),
        point('idea','Ведомость IDEA',1,163,472,'От главного входа IDEA иди налево в компьютерный офис. Проверь центральные столы и вынеси документ.')
      ],['database part 1','database - part 1','картотека часть 1','картотека 1','inventory files bear','inventory files usec']),
      quest('sale','Распродажа',rag,'shopping-bag','rose','Big_Sale',
        [['AVOKADO',510,437],['KOSTIN',369,447],['tRend',313,544],['DINO CLOTHES',351,577],['TOP BRAND',493,577]]
          .map(([n,x,y],i)=>point('sale'+i,n,1,x,y,visit))),
      quest('delivery','Горячая доставка',rag,'package','mint','Hot_Delivery',[
        point('headset','Наушники · AVOKADO',1,510,419,'Оставь две пары Peltor ComTac II в магазине.'),
        point('helmet','Шлемы · AVOKADO',1,510,419,'Оставь два оливковых шлема 6Б47 в том же месте.'),
        point('gzhel','Бронежилеты · сцена',0,438,671,'Оставь два бронежилета «Гжель-К» у сцены перед главным входом.')
      ]),
      quest('loss','Большая потеря',rag,'file-text','orange','A_Big_Loss',[
        point('logistics','Документы логистики OLI',1,614,568,'Открой ключом офис логистики OLI. Документы лежат на полке слева.')
      ],['database part 2','картотека часть 2','картотека 2']),
      quest('supervisor','Супервайзер',rag,'key-round','blue','Supervisor',[
        point('biz','Примерочная BIZARRO',1,374,406,'Спрячь ключ от касс «Гошана» в примерочной.'),
        point('till','Касса №9 в IDEA',1,218,501,'Спрячь ключ от касс IDEA у девятой кассы.'),
        point('oli-till','Кассы №7–8 в OLI',1,591,470,'Спрячь ключ от касс OLI между седьмой и восьмой кассами.')
      ]),
      quest('camera','Осведомлён значит вооружён',skier,'video','violet','Informed_Means_Armed',[
        point('kiba-cam','Камера напротив KIBA',1,442,483,'Установи Wi-Fi камеру напротив оружейного магазина. Здесь показана часть задания на Развязке.')
      ]),
      quest('pathfinder','Следопыт',rag,'signpost','gold','Pathfinder',[
        point('rail-visit','Выход на железной дороге',0,29,980,'Посети зону у железной дороги.'),
        point('em-visit','Блокпост ООН',0,766,133,'Посети бывший КПП МЧС за OLI.'),
        point('power-visit','А-выход ООН у ТЭЦ',0,82,198,'Посети зону у автомобильного выхода ТЭЦ.')
      ]),
      quest('needle','Иголка в стоге сена','Механик','search','mint','Needle_in_a_Haystack',[
        point('kart','Картинг-центр',0,213,649,'Осмотри площадку картинга перед IDEA.'),
        point('play','Детская площадка',1,246,520,'Осмотри детскую площадку в IDEA.')
      ]),
      quest('fame','Минута славы',skier,'notebook','rose','Minute_of_Fame',[
        point('mag','Журнал · Музей истории',2,476,494,'Ищи специальный выпуск журнала в магазине. Есть несколько возможных мест. В маршрут входит одна остановка у стеллажей.',[[477,490],[478,494],[480,489],[462,483],[469,495],[469,492],[483,502],[461,507]])
      ]),
      quest('case','Неудержимый интерес',skier,'briefcase','orange','Irresistible',[
        point('case-box','Оружейный ящик',0,775,625,'Включи питание на ТЭЦ. На площадке у OLI открой красный контейнер картой #21WS и вынеси оружейный ящик.')
      ]),
      quest('fuel','Топливный кризис',rag,'fuel','gold','Fuel_Crisis',[
        {...point('tank1','Цистерна у ТЭЦ',0,401,246,'Пометь одну из двух подходящих цистерн маркером MS2000. Маршрут выберет одну точку.'),alternative:[90,285]},
        {...point('tank2','Вторая цистерна',0,619,943,'Установи MS2000 на любой из двух цистерн второй группы.'),alternative:[819,518]}
      ],['the blood of war part 1','кровь войны часть 1']),
      quest('provocation','Провокация','Смотритель','target','rose','Provocation',[
        hunt('ultra-ash','Любые цели · ULTRA',1,440,462,20,59,'Устраняй цели из АШ-12 внутри ТЦ ULTRA. Маршрут ведёт к центральной галерее.'),
        point('kiba-sausage','Колбаса · KIBA',1,458,452,'Оставь «Солёного Пса» внутри оружейного магазина. В ТЦ также есть боевая задача с АШ-12.'),
        point('safe-moonshine','Самогон · безопасная комната',0,531,420,'Оставь бутылку самогона в безопасной комнате. Понадобятся питание и доступ по карте #11SR.'),
        point('container-roll','Бумага · контейнер',0,782,626,'Оставь рулон туалетной бумаги в схроне. Проверь наличие ключ-карты #21WS.')
      ]),
      quest('smugglers','Чужое добро',skier,'crosshair','violet','No_Swiping',[
        hunt('camp','База контрабандистов',0,641,954,10,78,'Устраняй любые цели около базы на Развязке или Берегу. Граница на схеме приблизительная.','Район базы')
      ]),
      quest('ultra','Вернём Ультре былое величие',rag,'crosshair','gold','Make_ULTRA_Great_Again',[
        hunt('ultra-kills','Любые цели · IDEA',1,220,418,10,55,'Устраняй цели, в том числе Диких.'+anywhere)
      ],['вернем ультре былое величие','убить диких','дикие']),
      quest('peacekeeping','Миротворческая миссия','Миротворец','shield-check','blue','Peacekeeping_Mission',[
        hunt('peace-scavs','Дикие · Гошан',1,385.5,294,12,43,'Устраняй Диких в шлеме UNTAR и бронежилете MF-UNTAR с оружием 5,56 × 45. Общая цель для Развязки и Эпицентра.'+anywhere)
      ],['убить диких','диких']),
      quest('long-line','Длинная очередь',rag,'crosshair','orange','Long_Line',[
        hunt('line-pmc','ЧВК · центр ТЦ',1,484,440,4,50,'Устраняй бойцов ЧВК.'+anywhere)
      ]),
      quest('shooter','Стрелок от бога','Механик','target','mint','A_Shooter_Born_in_Heaven',[
        hunt('shooter-pmc','ЧВК · шоссе',0,485,765,5,72,'Устраняй ЧВК выстрелом в голову из винтовки с продольно-скользящим затвором. Учитывается и Эпицентр.'+anywhere)
      ]),
      quest('place','Знай своё место!',rag,'crosshair','violet','Know_Your_Place!',[
        {...hunt('place-kills','Любые цели · центральный вход',1,471.5,536,5,43,'После перехода с Улиц Таркова устрани цели за один рейд. При новой попытке сбрось счётчик.'+anywhere),oneRaid:true}
      ]),
      quest('sellout','Путь охотника. Переучёт','Егерь','skull','rose','The_Huntsman_Path_-_Sellout',[
        hunt('kill-killa','Килла · центральная галерея',1,462,484,1,45,'Устрани Киллу и вынеси его шлем. Возможны другие места появления, включи слой «Боссы».')
      ],['переучёт','килла']),
    ],
    exits: [
      ['to-customs','Переход на Таможню',0,906,793,'Южный конец шоссе. Путь ведёт к краю схемы, дальше иди по дороге до зоны перехода.',null,true],
      ['to-streets','Переход на Улицы Таркова',0,14,799,'Северный конец шоссе. Путь ведёт к краю схемы, дальше иди по дороге до зоны перехода.',null,true],
      ['rail','Выход на железной дороге',0,19,991,'У путей, за стоянкой. Сверь доступные выходы в рейде.'],
      ['emer','Блокпост ООН',0,771,125,'У дороги за погрузочной зоной OLI. У Диких называется «КПП МЧС».'],
      ['car','А-выход ООН у ТЭЦ',0,84,186,'Платный автомобиль. Проверь его наличие и стоимость в рейде.'],
      ['hole','Дыра в заборе',0,442,233,'Для выхода сними рюкзак.'],
      ['safe','Безопасная комната',0,530,422,'Требуются питание и карта #11SR. Активируй считыватель в Burger Spot.'],
      ['coop','Лагерь Диких (Совм.)',0,470,760,'Совместный выход ЧВК и Дикого у шоссе.'],
      ['pipeline','Трубопровод у трассы',0,27,416,'Проверь доступность выхода в списке текущего рейда.'],
      ['rail-south','Выход к ж/д путям',0,903,974,'Проверь требования к навыку силы в текущем рейде.'],
      ['river','Тропа к реке (Сигнал)',0,560,1020,'Подход к сигнальной зоне. Дождись уведомления и выпусти зелёную ракету вверх перед выходом.']
    ],
    keys: [['KIBA · две двери',445,463,1],['МЧС',364,511,1],['МЧС',359,500,1],['МЧС',365,481,1],['Офис логистики OLI',608,565,1],['Офис OLI',596,567,1],['ULTRA Medical',527,548,2],['#11SR',532,417,0],['#21WS',770,627,0],['Аптека',204,549,1],['Электроподстанция',186,230,0],['Подсобка OLI',570,361,1]],
    switches:[['Электропитание ТЦ',92,254,0],['Сигнализация ТЦ',422,423,2],['Сигнализация KIBA',541,400,1],['Активация #11SR',345,417,2],['Сейф-комната',532,418,0],['Рычаг контейнера',529,422,0]],
    // Each transition links a pair of landings. Floor numbers start at the garage.
    stairs:[
      [0,192,555,1,192,534,'Вход IDEA'],[0,279,569,1,279,535,'Эскалатор IDEA'],
      [0,422,583,1,422,561,'Главный вход'],[0,576,556,1,576,534,'Вход OLI'],
      [0,567,443,1,567,415,'Эскалатор OLI'],[0,508,471,1,488,471,'Разлом'],
      [0,290,456,1,290,476,'Лестница у IDEA'],[0,553,454,1,553,475,'Лестница у OLI'],
      [0,161,263,1,164,330,'Рампа IDEA'],[0,681,260,1,680,331,'Рампа OLI'],
      [0,228,269,1,286,277,'Северная рампа'],[0,618,269,1,559,275,'Южная рампа'],
      [1,298,533,2,298,560,'Эскалатор IDEA'],[1,547,532,2,547,560,'Эскалатор Techlight'],
      [1,417,547,2,422,520,'Западный эскалатор'],[1,417,484,2,422,508,'Центральный эскалатор'],
      [1,417,459,2,422,431,'Эскалатор к «Гошану»']
    ]
  },
  lab: {
    name: 'Лаборатория', en: 'The Lab', floors:['Техэтаж','1 этаж','2 этаж'], short:['Т','1','2'],
    width:720, height:640, units:3, center:[352,320], fit:[735,660],
    defaults: ['streets','quality'],
    quests:[
      quest('streets','Непарадный Тарков',therapist,'building-2','gold','Beneath_The_Streets',[
        point('server','Серверная',2,435,458,'Проверь серверную со стороны верхней галереи. '+oneRaid),
        point('pass','Переход на Улицы',1,92,360,'Подойди к переходу на Улицы Таркова, не покидая локацию. '+oneRaid),
        point('dome','Лабораторный купол',1,235,356,'Проверь купол в основном рабочем зале. '+oneRaid),
        point('control','Комната управления',2,501,359,'Поднимись в диспетчерскую над складом. '+oneRaid)
      ]),
      quest('quality','Стандарт качества',therapist,'microscope','blue','Quality_Standard',[
        point('ledx','Образец LEDX',1,228,350,'Найди особый образец LEDX у лабораторного купола и вынеси его из рейда.')
      ]),
      quest('employee','Сотрудник TerraGroup','Миротворец','files','violet','TerraGroup_Employee',[
        point('data','Данные Санитара',2,344,472,'Забери сведения о работе Санитара. '+key),
        point('work','Рабочее место Санитара',2,340,474,'Осмотри кабинет Санитара. '+key)
      ]),
      quest('crumbs','След из хлебных крошек','Смотритель','cassette-tape','mint','Following_the_Bread_Crumbs',[
        point('test','Оружейная тест-зона',1,415,320,'Осмотри оружейную тест-зону. Обе двери открываются ключом от оружейной тест-зоны в TerraGroup Labs.'),
        point('experiments','Комната экспериментов',1,297,477,'Осмотри зону экспериментов над людьми. Проверь доступ по чёрной ключ-карте.'),
        point('tape','Кассета управляющего',2,324,359,'Обыщи кабинет управляющего. Кассета может появиться в разных местах комнаты. Для входа нужен ключ.',[[311,360],[325,370],[316,353],[319,345]])
      ]),
      quest('privacy','Врачебная тайна. Часть 6',therapist,'syringe','rose','Health_Care_Privacy_-_Part_6',[
        point('sample','Образец крови',2,340,474,'Оставь пробу крови рабочего в комнате Санитара. '+key)
      ],['врачебная тайна 6']),
      quest('quarantine','Загладить вину. Карантин','Механик','video','orange','Make_Amends_-_Quarantine',[
        point('quarantine-camera','Камера в карантинной зоне',1,297,485,'Установи Wi-Fi камеру внутри карантинной зоны. Проверь наличие чёрной ключ-карты.')
      ],['карантин']),
      quest('assessment','Оценка. Часть 3','Механик','crosshair','gold','Assessment_-_Part_3',[
        hunt('assessment-raiders','Рейдеры · западное крыло',1,162,264,7,90,'Устраняй рейдеров в Лаборатории. Сдача стимуляторов учитывается в игре.'+anywhere)
      ],['оценка 3','аттестация часть 3','рейдеров']),
      quest('decontamination','Служба дезинфекции',therapist,'shield-check','mint','Decontamination_Service',[
        hunt('mask-kills','Любые цели · лабораторный зал',1,229,242,40,86,'Используй противогаз или респиратор и устраняй цели с расстояния менее 60 м.'+anywhere)
      ]),
      quest('consolation','Утешительный приз',skier,'target','rose','Consolation_Prize',[
        hunt('lab-kills','Любые цели · восточное крыло',1,473,271,100,95,'Устраняй любые цели в Лаборатории. Отдельно отметь успешные выходы.'+anywhere)
      ])
    ],
    exits:[
      ['to-streets','Переход на Улицы Таркова',1,92,360,'У офиса с бильярдным столом, рядом с куполом. Для «Непарадного Таркова» достаточно подойти к зоне.',null,true],
      ['hangar','Ворота ангара',1,668,360,'Сначала включи открытие ворот в диспетчерской.'],
      ['parking','Ворота парковки',1,42,174,'Открой ворота из комнаты управления парковкой.'],
      ['sewer','Канализационный коллектор',0,575,464,'Активируй откачку воды и дождись снижения уровня.'],
      ['vent','Вентиляционная шахта',0,250,386,'Выход без рюкзака.'],
      ['cargo','Грузовой лифт',2,124,525,'Сначала включи питание лифта на техническом этаже.'],
      ['main','Главный лифт',0,349,35,'Подай питание, затем вызови лифт.'],
      ['medical','Лифт медблока',0,317,526,'Подай питание на лифт медицинского блока.']
    ],
    keys:[['Чёрная карта',301,478,1],['Синяя карта',112,503,1],['Зелёная карта',307,478,2],['Красная карта',386,101,2],['Фиолетовая карта',393,90,2],['Жёлтая карта',212,243,2],['Кабинет управляющего',324,350,2],['Карта с синей отметкой',340,474,2]],
    switches:[['Ворота ангара',505,359,2],['Ворота парковки',202,140,2],['Сигнализация',206,208,2],['Питание лифта медблока',409,496,0],['Питание главного лифта',252,56,0],['Питание грузового лифта',289,507,0],['Насос коллектора',586,460,0],['Резервное питание',44,533,1]],
    stairs:[
      [0,189,74,1,184,81,'Лестница у парковки'],[0,443,119,1,430,112,'Восточная лестница'],
      [0,289,361,1,283,366,'Западная лестница'],[0,359,360,1,365,366,'Восточная лестница зала'],
      [0,344,491,1,352,513,'Служебная лестница'],
      ...[[211,113,210,120],[282,106,282,125],[362,106,362,125],[212,243,210,236],
        [248,174,248,148],[398,174,398,148],[248,218,248,244],[398,218,398,244],
        [109,310,114,322],[205,303,205,296],[301,324,301,307],[347,324,347,307],
        [439,304,440,296],[517,329,517,334],[517,394,517,387],[109,411,114,399],
        [205,420,205,427],[301,399,301,415],[347,399,347,415],[439,420,440,427],
        [353,459,365,459],[501,526,501,512]].map(([x,y,u,v])=>[1,x,y,2,u,v,'Лестница']),
      [1,347,506,2,348,506,'Лестница медблока'],
      [1,104,537,2,104,534,'Лестница у жилого модуля'],
      [1,436,121,2,435,126,'Восточная лестница'],
      [1,497,251,2,507,244,'Лестница у лектория'],
      [0,104,543,1,104,543,'Лестница у жилого модуля']
    ]
  }
}
// Preserve hand-checked stops, legacy links and saved progress on the two original maps.
for(const [id,data] of Object.entries(atlas)){
  if(!maps[id]){
    maps[id]=data
    continue
  }
  const m=maps[id]
  const known=new Map(m.quests.map(q=>[normalize(q.name),q]))
  for(const q of data.quests){
    const original=known.get(normalize(q.name))
    if(!original){m.quests.push(q);continue}
    // Keep legacy URLs while matching the same task on other maps by catalogue ID.
    original.progressId=q.id
    if(q.wiki)original.wiki=q.wiki
    original.aliases.push(...q.aliases)
    if(original.id==='crumbs')original.points.push(hunt('crumbs-kills','Устранить любые цели',1,327,375,20,80,anywhere))
    if(original.id==='consolation')original.points.push(...q.points.filter(p=>p.unlocated))
  }
  for(const k of ['keys','padlocks','art','main','base','labels'])m[k]=data[k]
  m.padlocks=m.padlocks.filter(([,x,y])=>x>=0&&y>=0&&x<m.width&&y<m.height)
  if(id==='interchange')m.exits.push(...data.exits.filter(e=>e[1]==='Трансформаторы').map(e=>[e[0],e[1],0,166,180,...e.slice(5)]))
}
// The shopping centre and the pedestrian tunnel overlap the street plan.
// Bank_points_9 is at Y=6.08 and Bank_points_14 is at Y=-2.74.
for(const p of maps['streets-of-tarkov'].quests.find(q=>q.id==='pyramid-scheme').points){
  if(p.id==='obj-6573058d6a542c099ce5d92b')p.floor=2
  if(p.id==='obj-65730597d64537696cc661c6')p.floor=0
}
// Recent story objectives missing from the regular task feed. Points refer to
// rooms and search areas. Keep objectives with no reliable coordinates off the route.
const unused=(id,name)=>({id,name,unlocated:true})
const fieldQuest=(id,name,trader,points,aliases=[])=>({id,name,trader,points,aliases,color:'goal'})
const area=(id,name,floor,x,y,limit,radius=24)=>({...hunt(id,name,floor,x,y,limit,radius,'Приблизительный район. Конкретное место меняется от рейда к рейду.'),area:'Район поиска'})
for(const [i,t] of maps.woods.exits.filter(e=>e[1].startsWith('tr_woods_eol')).entries())t[1]='Переход на Конец пути · '+(i+1)
maps.woods.quests.unshift(fieldQuest('invitation','На поводу. Приглашение','Егерь',[
  {...point('node-entrance','Бункер · переход на Конец пути',0,877,493,'Проверь доступ к бункеру перед рейдом.'),alternative:[766,633]}
]))
maps.terminal.quests.push(fieldQuest('ticket','Билет','Сюжет',[
  unused('terminal-power','Проверить электрощиты и восстановить питание'),
  point('terminal-pier','Дверь к пирсу',0,679,891,'Нужен ключ от двери к пирсу. После открытия иди к кораблю.'),
  point('zubr','Эвакуироваться на «Зубре»',0,719,623,'Зона эвакуации в конце пирса.')
],['The Ticket']),fieldQuest('ticket-route','Билет (маршрут)','Сюжет',ticketRoute,['The Ticket','Terminal walkthrough']))
maps.terminal.labels.push(...terminalLabels)
maps.terminal.defaults=['ticket-route']
// Enter the crane cabs through the hatches on the overhead walkways.
// https://tarkov.help/en/quest/walls-have-eyes
for(const p of maps.factory.quests.find(q=>q.id==='the-walls-have-eyes').points){
  p.floor=3
  p.tip='Подойди к кабине по верхним мосткам. Спрыгни через люк в крыше и установи камеру внутри кабины.'
}
maps.icebreaker.quests.unshift(boreas)
maps.icebreaker.defaults=[boreas.id]
maps.icebreaker.labels.push(...shipLabels)
maps.icebreaker.exits[0][5]='Зелёный РСП-30 в центре площадки и оплата пилоту. Возьми 2 500 € с запасом.'
maps['end-of-the-line'].quests.push(
  fieldQuest('invitation','На поводу. Приглашение','Егерь',[
    unused('boris','Пройти по знакам и найти Бориса'),
    unused('message','Забрать последнее сообщение Бориса'),
    point('report','Отчёт Ростехнадзора',1,286,513,'Ищи в диспетчерской над депо.'),
    point('internal','Внутренние данные TerraGroup',1,286,513,'Проверь шкаф и перевёрнутый стол в диспетчерской.'),
    unused('tunnels','По желанию · карта тоннелей'),
    unused('captives','По желанию · помещение пленников'),
    unused('torture','По желанию · пыточная')
  ]),
  fieldQuest('science','На поводу. Цена научных открытий','Егерь',[
    area('followers','Ведомые · ангар депо',0,286,352,5,50),
    point('lab-hall','Проверить вестибюль',2,360,424,'Холл лаборатории.'),
    point('screening','Обыскать КПП',2,327,440,'Осмотри пост досмотра.'),
    point('operating','Осмотреть операционную',2,400,312,'Район секционной и лаборатории.'),
    point('scientist','Записка учёного',2,416,316,'Ищи за разбитым стеклом. Прочитай и вынеси записку.')
  ]),
  fieldQuest('last-trump','На поводу. Последний козырь','Егерь',[
    point('reactor','Обыскать холл реактора',2,278,434,'Проверь документы у КПП и стеклянной будки.')
  ]),
  fieldQuest('reserve-intel','Стратегический резерв. Разведка','Прапор',[area('tunnel-maps','Найти карты тоннелей',1,286,513,3)]),
  fieldQuest('air-out','Проветрить чердак','Прапор',[area('gunner','Ведомые · использовать пулемёт',0,286,352,10,50)]),
  fieldQuest('bills','Узловая станция',rag,[area('locomotive','Накладные на подножках тепловозов',0,286,352,1,65)]),
  fieldQuest('risk','Риск-менеджмент','Миротворец',[area('servers','Найти серверы NODE-3',2,388,480,2)]),
  fieldQuest('anamnesis','Подозрительный анамнез',therapist,[area('records','Медкарты пациентов',4,313,442,6,36)]),
  fieldQuest('prototype','Опасный прототип',therapist,[point('case','Кейс инъекторов',4,291,443,'Проверь нижнюю полку в реанимации. Возможны другие места.')]),
  fieldQuest('break-leash','Порвать повод','Егерь',[area('povodyr','Нейтрализовать Поводыря',4,329,428,1,50)]),
  fieldQuest('no-knock','Вход без стука','Егерь',[point('secret','Выйти по маршруту Поводыря',5,333,414,'Забери схему маршрута у Поводыря.')])
)
addSeason(maps)
landmarks(maps)
const sharedExits=new Set(['rail','emer','coop','pipeline'])
// Minutes from the map snapshot (Tarkov.dev raidDuration). Both Factory
// variants share the same floor plans and quest progress.
const raidMinutes={
  interchange:40,lab:30,factory:20,customs:35,woods:35,lighthouse:40,
  shoreline:45,reserve:40,'streets-of-tarkov':40,'ground-zero':30,
  terminal:50,'the-labyrinth':30,icebreaker:50,'end-of-the-line':40
}
maps.factory.nightDuration=25
export const allMaps = Object.keys(maps)
for (const [id,m] of Object.entries(maps)) {
  m.id = id
  m.raidDuration=raidMinutes[id]
  if(surveys[m.base]){
    m.bounds=surveys[m.base].bounds
    m.stairs=surveys[m.base].stairs
  }
  m.exits = m.exits.map(([id,name,floor,x,y,tip,variants,transit,faction])=>{
    // The source pin is beyond the yard. Stop between the open gate leaves.
    if(id==='exit-b1e817c368'){x=29.5;y=245.5}
    // Keep the Mira Avenue pin in the lane beside the median.
    if(id==='exit-22f281b913')x=104
    // Stop before the eastern edge of the Klimov signal area.
    if(id==='exit-d93214582e')x=585
    if(['exit-d71465c843','exit-1dd5cede4f','exit-d93214582e','exit-22f281b913'].includes(id))
      tip='Дождись уведомления о зоне сигнала и запусти зелёную ракету перед выходом.'
    if(m.id==='factory'&&['exit-b1e817c368','transit-12'].includes(id))
      tip='Во двор можно попасть через окно офиса на первом этаже.'
    const side=transit?'transit':m.id==='lab'?'pmc':faction||(sharedExits.has(id)?'shared':'pmc')
    const label={pmc:'Выход ЧВК',scav:'Выход Диких',shared:'Выход ЧВК и Диких',transit:''}[side]
    return {...point(id,name,floor,x,y,[label,tip].filter(Boolean).join(' · '),variants),transit:!!transit,side}
  })
  m.exits=currentExits(m.exits)
  for (const q of m.quests) for (const p of q.points) p.q = q.id
  localize(m)
  m.stairCenters=stairCenters(m)
}
export function normalize(str) {
  return str.toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]+/g,' ').trim()
}
export function canonicalMapId(id){
  if(['night-factory','Завод · ночь','Завод ночь'].includes(id))return 'factory'
  if(['ground-zero-21','ground-zero-tutorial','Эпицентр 21+'].includes(id))return 'ground-zero'
  return id==='the-lab-dark'?'lab':id
}
export function findMap(str) {
  str=canonicalMapId(str)
  return Object.values(maps).find(m => [m.id,m.name,m.en,...(m.id==='lab'?['лаба','laboratory','labs','the-lab']:[])].some(n=>normalize(n)===normalize(str)))
}
export function findQuest(m,str) {
  return m.quests.find(q=>[q.id,q.name,...q.aliases].some(n=>normalize(n)===normalize(str)))
}
