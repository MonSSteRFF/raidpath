// Run from the repository root. Reuses the same tarkov.dev snapshots as
// tools/import.mjs. Pass --items-dir tmp when English item names are there.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {maps,canonicalMapId} from '../public/catalog.js'
import {translate} from '../public/i18n.js'
import {wikiLink} from '../public/wiki.js'

const arg=process.argv.indexOf('--items-dir')
const read=(name,dir='tools/data')=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8')).data
const {tasks:source,prestige}=read('live-tasks')
const levels=new Map(prestige.map(p=>[p.id,p.prestigeLevel]))
// New Beginning is a different task on each run. Collector, on the other
// hand, is a general task also required to attain the higher ranks.
const prestigeTargets=new Map(prestige.flatMap(p=>p.conditions
  .filter(c=>c.type==='taskStatus'&&source[c.task]?.normalizedName.startsWith('new-beginning'))
  .map(c=>[c.task,p.prestigeLevel])))
const ru=read('live-tasks_ru'),en=read('live-tasks_en')
const itemsRU=read('live-items_ru'),itemsEN=read('locale-items_en',arg>0?process.argv[arg+1]:'tools/data')
const dealers=read('live-traders_ru')
const location=Object.fromEntries(Object.values(read('live-maps').maps).map(m=>[m.id,canonicalMapId(m.normalizedName==='the-lab'?'lab':m.normalizedName)]))
const all=Object.values(source)
const entries=new Map()
const notes=[]
function add(t){
  if(entries.has(t.id))throw Error('Duplicate quest '+t.id)
  entries.set(t.id,t)
  return t
}
const traderData=Object.fromEntries([...new Set(all.map(t=>t.trader))].map(id=>{
  const name=dealers[id+' Nickname']
  return [id,[name,translate(name)]]
}))
traderData.story=['Сюжет','Story']
traderData.season=['Сезон 2','Season 2']
const unique=arr=>[...new Set(arr.filter(Boolean))]
function rewards(t,lang){
  const prefix=lang?'Unlock':'Покупка'
  const item=id=>(lang?itemsEN:itemsRU)[id+' Name']||(lang?en:ru)[id+' Name']
  const rows=t.experience?[t.experience+' XP']:[]
  const r=t.finishRewards
  for(const p of r.traderStanding||[])if(traderData[p.trader])rows.push(traderData[p.trader][lang]+' '+(p.standing>0?'+':'')+p.standing)
  for(const p of r.items||[])if(item(p.item))rows.push(item(p.item)+' × '+p.count)
  for(const p of r.offerUnlock||[])if(item(p.item))rows.push(prefix+' · '+item(p.item)+' ('+traderData[p.trader][lang]+' LL'+p.level+')')
  for(const id of r.traderUnlock||[])if(traderData[id])rows.push((lang?'Trader':'Торговец')+' · '+traderData[id][lang])
  return rows
}
// Cross-check each global counter against an example of its tier at
// https://tarkov.aquapado.com/guide/en/quest/<slug>/ (slugs below).
// This is a task group, separate from a traderRequirements level gate.
const tiers={
  '6a2688488bba18e0b0187a04':2, // job-for-a-patriot
  '6a3cf95c6b35530c4a4f532e':3, // gunsmith-as-val-bear
  '6a5ba4c57cbb93b629051591':4, // the-guide
  '6a326525789ae12ecb0b2807':4, // unique-experience
  '6a56925b1c30ba5a77c7c518':4, // crisis
  '6a43a16dde81644a7951f31b':4, // the-huntsman-path-relentless
  '6a20540cf1b67a977cc5a088':1, // background-check
  '6a4e4ab3ecd1145894d00990':1, // shortage
  '6a4e4aed3ded7a18126603f6':2, // sanitary-standards
  '6a4e4b28629dc64c4001967c':3, // car-repair
  '6a59f3ba06c8949abad30871':1, // the-extortionist
  '6a5a111de1f417ac80a163e5':2, // stirrup
  '6a32651a811905ed0cac0973':3, // ironclad-proof-usec
  '6a5ba450a7851e16ce0bde44':2, // i-need-more-power
  '6a5ba40fe5c4eaef5610f232':1, // master-key
  '6a5ba48b8cfd0bddb3d4d2e1':3, // cargo-x
  '6a3171c927ca9591bf4db1c4':1, // gunsmith-aks-74u
  '6a3c0fefbea2d2ad581c090b':2, // ill-wisher
  '6a4b4e6a30dac4b01af220aa':2, // minibus
  '6a4b339f18db62e03b4f7ded':1, // dressed-to-kill
  '6a4b9c9a60b56d421cceea18':3, // living-high-is-not-a-crime
  '6a43a01ccc83aceedd35f09c':1, // the-tarkov-shooter-part-1
  '6a3d1c0990e9ffe15463e961':4, // shooter-born-in-heaven
  '6a5a115181116e807b55f258':3, // from-hand-to-hand
  '6a43a13633c97d216dfc85de':3, // the-huntsman-path-secured-perimeter
  '6a43a095bfef0cd74c298963':2, // courtesy-visit
  '6a5a1192efde11cc7105b18f':4, // night-sweep
}
// Non-seasonal starter pools checked on /guide/en/quests/<trader>/.
// Exclude ambiguous special tasks, prestige and seasonal variants.
const starters=new Set([
  'debut','search-mission','shooting-cans','oil-change','first-in-line','health-care-privacy-part-1',
  'operation-aquarius','supply-plans','war-never-changes','supplier','burning-rubber','consolation-prize',
  'gunsmith-mp-133','introduction','passion-for-ergonomics','saving-the-mole','chemical-experiments',
  'fuel-shortage','seizing-the-initiative','fresh-stock','fuel-crisis','make-ultra-great-again',
  'pathfinder','only-business','a-wedge-between-us','acquaintance','all-this-filth','rough-tarkov'
])
const ref=id=>source[id]?.normalizedName||id
function objective(o){
  const items=o.items||o.useAny||[o.item||o.questItem||o.markerItem]
  const row={id:o.id,ru:ru[o.description],en:en[o.description],type:o.type,optional:o.optional,count:o.count||1,
    items:unique(items),foundInRaid:!!o.foundInRaid,points:[]}
  for(const k of ['minDurability','maxDurability','dogTagLevel'])if(o[k]!=null)row[k]=o[k]
  if(o.type==='taskStatus'){row.taskId=ref(o.task);row.status=o.status}
  return row
}
for(const t of all){
  const failures=t.failConditions.filter(f=>f.type!=='taskStatus')
  const requires=t.taskRequirements.map(r=>({id:ref(r.task),status:r.status}))
  const conflicts=t.failConditions.filter(f=>f.type==='taskStatus'&&f.status.includes('complete')).map(f=>ref(f.task))
  const other=t.otherRequirements||[]
  const tier=tiers[other.find(r=>r.type==='globalVariable')?.variableId]
  for(const r of other)if(r.type!=='dialogue'&&!tiers[r.variableId])notes.push([t.normalizedName,r.type,r.variableId||r.id])
  add({id:t.normalizedName,gameId:t.id,ru:ru[t.name],en:en[t.name],traderId:t.trader,
    prestigeTarget:prestigeTargets.get(t.id),
    requiredPrestige:t.requiredPrestige?levels.get(t.requiredPrestige):prestigeTargets.has(t.id)?0:undefined,
    ll:t.traderRequirements.find(r=>r.trader===t.trader&&r.requirementType==='level')?.value??null,
    groupLevel:tier??(starters.has(t.normalizedName)?1:undefined),
    minLevel:t.minPlayerLevel||null,kappa:t.kappaRequired,lightkeeper:t.lightkeeperRequired,wiki:t.wikiLink,
    faction:t.factionName,restartable:t.restartable,objectives:t.objectives.map(objective),
    requires,conflicts,traderRequirements:t.traderRequirements.map(({id,...rest})=>rest),
    other,delayMin:t.availableDelaySecondsMin,delayMax:t.availableDelaySecondsMax,
    neededKeys:unique((t.neededKeys||[]).flatMap(r=>r.keys)),
    rewards:[rewards(t,0),rewards(t,1)],failures:[ru,en].map(labels=>failures.map(f=>labels[f.description]).filter(Boolean)),
    maps:unique([location[t.map],...t.objectives.flatMap(o=>o.maps||[]).map(id=>location[id])]).filter(id=>maps[id]),
    mapQuests:[]})
}

// Bind hand-authored map points by their checked objective order. The
// underlying snapshot keeps hand-ins as separate non-positional objectives.
const slots={supervisor:[0,2,4],camera:[1],needle:[1,2],peacekeeping:[3],shooter:[2],place:[2],sellout:[1],
  streets:[1,3,4,5],crumbs:[1,2,3,0],privacy:[2],consolation:[1]}
const custom=(id,name,enName,traderId,wiki)=>add({id,ru:name,en:enName,traderId,wiki,objectives:[],maps:[],mapQuests:[]})
for(const m of Object.values(maps))for(const q of m.quests){
  const id=q.id==='shortage'&&q.season?'winter-shortage':q.id==='ticket-route'?'ticket':q.id==='boreas-route'?'boreas':q.progressId||q.id
  const trader=Object.keys(traderData).find(k=>traderData[k][0]===q.trader)
  if(!trader)throw Error(q.trader)
  const t=entries.get(id)||custom(id,q.name,translate(q.name),trader,wikiLink(q))
  if(t.traderId!==trader)throw Error('Trader mismatch '+id)
  if(q.season)t.season=q.season
  if(!t.maps.includes(m.id))t.maps.push(m.id)
  if(q.id==='ticket-route')continue
  t.mapQuests.push({mapId:m.id,questId:q.id})
  for(const [i,p] of q.points.entries()){
    let o
    if(t.gameId){
      if(p.id.startsWith('obj-'))o=t.objectives.find(a=>a.id===p.id.slice(4))
      else if(p.id.startsWith('task-'))o=t.objectives.find(a=>a.type.startsWith('find'))||t.objectives[0]
      else o=t.objectives[slots[q.id]?.[i]??i]
      if(!o)throw Error('Cannot bind '+id+' '+p.id)
    }else{
      o=t.objectives.find(a=>a.id===p.id)
      if(!o){
        o={id:p.id,ru:p.name,en:translate(p.name),type:p.limit?'count':'visit',count:p.limit||1,
          optional:p.name.startsWith('По желанию'),points:[]}
        t.objectives.push(o)
      }
    }
    o.points.push({mapId:m.id,pointId:p.id})
  }
}
// The regular feed omits campaign chapters. Track the main milestones
// in both languages and identify optional paths separately. No guessed
// coordinates: only objectives already on a RaidPath plan have points.
// Chapter order: https://tarkov.aquapado.com/guide/en/story/
// Amounts: https://tarkov.help/en/quest/tour (Lighthouse fee changed to
// USD 8000, https://t.me/s/escapefromtarkovEN?before=6850), /falling-skies,
// /the-unheard, /the-ticket and /boreas. Each card links its own checklist.
const RUB='5449016a4bdc2d6f028b456f',USD='5696686a4bdc2da3298b456a'
const items=Object.values(read('live-items',arg>0?process.argv[arg+1]:'tools/data').items)
const category=id=>items.filter(i=>i.categories.includes(id)&&!i.types.includes('quest')).map(i=>i.id)
const materials=category('57864ada245977548638de91')
const dogtags=entries.get('the-punisher-part-6').objectives.find(o=>o.type==='giveItem'&&o.items.length>20).items
function chapter(id,ru,enName,levels,condition,steps,requires=[]){
  const slug=id==='ticket'?'the-ticket':id
  const t=entries.get(id)||custom(id,ru,enName,'story','https://escapefromtarkov.fandom.com/wiki/'+enName.replaceAll(' ','_'))
  const story=steps.map(([key,ru,en,items,count=1,fir=false,optional=false])=>({
    id:id+'-'+key,ru,en,items:items?[items].flat():[],type:items?'giveItem':'story',count,foundInRaid:fir,optional,points:[]
  }))
  Object.assign(t,{ru,en:enName,story:true,objectives:[...story,...t.objectives],maps:unique([...t.maps,...levels.split(' ')]),
    source:'https://tarkovtaskmap.github.io/tasks/story/'+slug+'/',
    other:condition?[{type:'story',id:'trigger-'+id,ru:condition[0],en:condition[1]}]:[],
    requires:requires.map(([task,...status])=>({id:task,status}))})
}
chapter('tour','Тур','Tour','ground-zero streets-of-tarkov interchange customs factory woods terminal shoreline reserve lighthouse lab',null,[
  ['zero','Выбраться с Эпицентра','Leave Ground Zero'],
  ['therapist','Оплатить доступ на Улицы у Терапевта','Pay Therapist for Streets access',RUB,250000],
  ['ragman','Разведать Развязку для Барахольщика','Scout Interchange for Ragman'],
  ['materials','Передать Лыжнику стройматериалы из рейда','Give Skier building supplies from raids',materials,5,true],
  ['customs','Пройти Таможню и сообщить Лыжнику','Scout Customs and report to Skier'],
  ['gun','Отдать Механику любое оружие','Give Mechanic a weapon of your choice'],
  ['factory','Разведать Завод','Scout Factory'],
  ['woods','Устранить цель в Лесу и закончить разведку','Eliminate a target and scout Woods'],
  ['port','Связаться с гарнизоном через интерком у Терминала','Reach the port intercom and call the garrison'],
  ['lighthouse','Передать Механику оплату за Маяк','Pay Mechanic for Lighthouse access',USD,8000],
  ['reserve','Передать Прапору найденные в рейде жетоны ЧВК','Give Prapor PMC tags from raids',dogtags,5,true],
  ['coast','Разведать Берег','Scout Shoreline'],
  ['lab','Войти в Лабораторию через переход или по карте','Enter the Lab with a card or via a transit'],
  ['intel','Проверить серверную и кабинеты руководства','Investigate the servers and executive offices'],
  ['drain','Найти путь к коллектору','Trace the drain extraction route']
])
chapter('falling-skies','Небеса в огне','Falling Skies','shoreline woods',
  ['В «Туре» завершить этап Завода','Finish the Factory leg of Tour'],[
  ['suv','Узнать у Терапевта о внедорожнике и выяснить судьбу самолёта','Ask Therapist about the SUV and investigate the crash'],
  ['drive','Найти флешку во внедорожнике и вернуть Прапору','Recover the drive from the SUV for Prapor'],
  ['cash','Заплатить Терапевту за сведения','Pay Therapist for information',USD,2000],
  ['standing','Достичь второй лояльности Прапора','Reach Prapor LL2'],
  ['plane','Найти самолёт в Лесу','Find the wreck in Woods'],
  ['recorder','Перенести бортовой самописец к месту закладки','Stash the recovered recorder at the drop'],
  ['tools','Передать Прапору наборы инструментов','Supply Prapor with toolsets','590c2e1186f77425357b6124',2,true],
  ['pcb','Передать Прапору печатные платы','Supply Prapor with circuit boards','590a3b0486f7743954552bdb',5,true],
  ['battery','Передать Прапору аккумуляторы','Supply Prapor with rechargeable batteries','590a358486f77429692b2790',3,true],
  ['transcript','Передать стенограмму пилотов и накопитель Электроника','Return the pilot transcript and Elektronik’s drive'],
  ['case','Разыскать бронекейс и решить, отдать его Прапору или оставить','Recover the armored case and choose whether to give it to Prapor']
],[['tour','active','complete']])
chapter('batya','Батя','Batya','customs woods shoreline reserve lighthouse interchange',
  ['Обнаружить следы спецотряда BEAR','Discover traces of the BEAR unit'],[
  ['patch','Найти шеврон и расспросить об отряде «Богатырь»','Identify the Bogatyr team from its patch'],
  ['nest','Проверить «Гнездо» и место засады','Inspect Gnezdo and the ambush site'],
  ['phone','Получить сведения из телефона Моремана','Recover evidence from Moreman’s phone'],
  ['intel','Улучшить разведцентр до уровня 3','Reach Intelligence Center level 3'],
  ['posts','Посетить посты «Рябина» и «Карусель»','Check Ryabina and Carousel posts'],
  ['gear','Собрать личные вещи отряда и передать Смотрителю','Bring the squad’s belongings to Lightkeeper'],
  ['stress','Прокачать стрессоустойчивость до 10','Reach level 10 Stress Resistance'],
  ['voevoda','Связаться с Воеводой и расспросить Прапора','Reach Voevoda and question Prapor'],
  ['report','Изучить отчёт о развёртывании сети агентов','Review the network deployment report']
])
chapter('the-unheard','Неизвестные','The Unheard','streets-of-tarkov ground-zero lab factory shoreline',
  ['Найти зацепку на Улицах Таркова','Find the lead on Streets'],[
  ['fuel','Проследить поставку катализатора TerraGroup','Trace the TerraGroup catalyst shipment'],
  ['car','Осмотреть машину Ржевского и извлечь диск','Inspect Rzhevsky’s vehicle and recover the drive'],
  ['blue','Изучить материалы по Blue Ice','Review Blue Ice research'],
  ['lab','Найти в Лаборатории сведения об А. П.','Look for A.P. at the Lab'],
  ['resort','Найти личные вещи и накопитель А. П. в санатории','Collect A.P.’s possessions and drive at the Resort'],
  ['cash','Оплатить помощь Механика','Pay Mechanic for technical help',RUB,5000000],
  ['drive','Передать флешку Механику','Bring the drive to Mechanic'],
  ['office','Открыть скрытую комнату и изучить протокол','Access the hidden office and investigate the protocol']
])
chapter('blue-fire','Синий огонь','Blue Fire','streets-of-tarkov lab ground-zero lighthouse',
  ['Обсудить ЭМИ с Механиком','Discuss the EMP with Mechanic'],[
  ['piece','Найти фрагмент устройства и передать Механику','Return the device fragment to Mechanic'],
  ['item','Изучить следы изделия 1156 и передать обломок','Investigate 1156 and turn over the fragment'],
  ['post','Проверить отделение и машину РусПочты','Investigate the Rus Post branch and vehicle'],
  ['plan','Получить чертёж изделия 1156','Recover the 1156 schematic']
])
chapter('they-are-already-here','Они уже здесь','They Are Already Here','lighthouse streets-of-tarkov factory customs woods shoreline ground-zero',
  ['Найти след сектантов или записку в меченой комнате','Find a cultist lead or a marked-room note'],[
  ['eye','Установить связь места пыток с Оком Мира','Relate the torture site to the Eye of the World'],
  ['victim','Найти квартиру жертвы и прочитать записку','Investigate the victim’s apartment and note'],
  ['cult','Осмотреть дом сектантов и найти ключ','Inspect the cultists’ house and recover the key'],
  ['power','Вернуть питание станции ARRS','Power up the ARRS station'],
  ['data','Передать Механику накопитель со станции','Bring station records to Mechanic'],
  ['restore','Отключить внешнее управление и восстановить резервную конфигурацию','Disconnect remote access and restore the backup configuration']
])
chapter('accidental-witness','Случайный свидетель','Accidental Witness','customs streets-of-tarkov shoreline',
  ['Найти записку на двери Козлова','Find the note on Kozlov’s door'],[
  ['leads','Расспросить торговцев об Анастасии','Ask around about Anastasia'],
  ['flat','Осмотреть квартиру сообщника Лыжника и вынести сведения с Улиц','Search the accomplice’s flat and survive Streets'],
  ['anastasia','Установить адрес Анастасии и проверить подъезд','Locate Anastasia’s building and check the entrance'],
  ['ambush','Найти след курьера Паши и осмотреть засаду','Trace Pasha and search the ambush site'],
  ['boss','Разведать тайник и времянку Решалы','Inspect Reshala’s cache and bunkhouse'],
  ['evidence','Забрать улики из укрытия Козлова','Recover evidence at Kozlov’s hideout']
])
chapter('the-labyrinth','Лабиринт','The Labyrinth','shoreline the-labyrinth',
  ['Расспросить торговцев об объекте под санаторием','Ask traders about the site below the Resort'],[
  ['cards','Дождаться ключ-карт от Егеря','Wait for the access cards from Jaeger'],
  ['entrance','Найти спуск под санаторием','Locate the way down under the Resort',null,1,false,true],
  ['bear','Проследить маршрут исчезнувшей группы BEAR','Follow the missing BEAR team’s trail'],
  ['tape','Передать аудиокассету Егерю','Bring Jaeger the recording'],
  ['research','Ознакомиться с отчётом об исследованиях','Review the facility’s research findings']
])
chapter('ticket','Билет','The Ticket','lab streets-of-tarkov terminal lighthouse reserve woods customs shoreline ground-zero factory interchange',
  ['Построить разведцентр и связаться с Керманом','Build the Intelligence Center and make contact with Kerman'],[
  ['case','Выяснить у Механика, как открыть кейс','Ask Mechanic how to open the case'],
  ['jammer','Добыть глушитель в Лаборатории и вскрыть кейс','Retrieve the jammer from the Lab and open the case'],
  ['instruction','Прочитать инструкцию и получить билет','Read the instructions and retrieve the ticket'],
  ['choice','Выбрать путь Кермана, Прапора или Смотрителя','Choose between Kerman, Prapor and Lightkeeper'],
  ['bitcoins','Ветка с оплатой Механику биткоинами','Optional Bitcoin payment to Mechanic','59faff1d86f7746c51718c9c',40,false,true],
  ['evidence','Передать доказательства Керману','Submit evidence to Kerman',null,1,false,true],
  ['terminal','Добраться до пропускного пункта и пройти контроль','Reach the port checkpoint and pass screening']
],[['falling-skies','complete']])
chapter('boreas','Борей','Boreas','woods lighthouse reserve customs shoreline icebreaker lab',
  ['Улучшить разведцентр до уровня 3','Reach Intelligence Center level 3'],[
  ['tower','Починить оборудование под вышкой в Лесу','Repair the gear at the Woods radio tower'],
  ['files','Передать Механику сведения о Paradigm Shipping','Report the Paradigm Shipping findings to Mechanic'],
  ['transport','Договориться о доставке на ледокол','Arrange passage to the ship'],
  ['oil','Передать Прапору гидравлическую жидкость','Bring Prapor AMG-10 fluid','699f09de81a6c812900a77b7'],
  ['comms','Передать Механику модули Ultralink','Deliver Ultralink modules to Mechanic','69bb41c03b5fb75517065960',3,true],
  ['ram','Сохранить серверную память Memento','Keep Memento RAM modules','69bb424e99f3fda8f107247d',4,true],
  ['processors','Сохранить процессоры Gigachad','Keep Gigachad processors','69bb4203f94327bc0f0230cd',2,true]
])
// Material requirements from the named seasonal stops in public/season.js.
// A set of allowed alternatives is a single shared counter.
function bind(id,key,type,items,fir=false){
  const o=entries.get(id).objectives.find(o=>o.id===key)
  if(!o||!items.length)throw Error('Missing stop or item '+key)
  Object.assign(o,{type,items:[items].flat(),foundInRaid:fir})
}
bind('winter-shortage','drops-bags','giveItem',category('5448e53e4bdc2d60728b4567'),true)
bind('in-and-out','untar-psp','plantItem',['5d80cb3886f77440556dbf09','5d95d6fa86f77424484aa5e9'])
bind('in-and-out','untar-psv','plantItem',['5d80cb5686f77440545d1286','5d95d6be86f77424444eb3a7'])
bind('a-package-for-good-people','drops-g36','buildWeapon','623063e994fc3f7b302a9696')
bind('a-package-for-good-people','drops-helmet','giveItem','5aa7d03ae5b5b00016327db5')
bind('a-package-for-good-people','drops-armor','giveItem','5ab8e4ed86f7742d8e50c7fa')
for(const m of ['shoreline','customs'])bind('no-one-walks-away-from-this-business','business-'+m,'mark','5991b51486f77447b112d44f')
const dinner=['635a758bfefc88a93f021b8a','57347d692459774491567cf1','5bc9b156d4351e00367fbce9','5d40407c86f774318526545a','5d403f9186f7743cac3f229b','67586af7036d7f3da60c3612']
dinner.forEach((id,i)=>bind('christmas-dinner','dinner-'+i,'giveItem',id,true))
for(const t of entries.values())if(t.traderId==='season'){
  t.other=[{id:'pending-'+t.id,type:'story',ru:'Проверь условия в сезонном журнале',en:'Check requirements in the season journal'}]
}

// A one-way failure condition is not a choice between equivalent hand-ins.
// In particular, completing a side task never cancels its own condition.
for(const t of entries.values())if(t.conflicts?.length){
  t.excludedBy=t.conflicts.filter(id=>!entries.get(id)?.conflicts?.includes(t.id))
  t.conflicts=t.conflicts.filter(id=>!t.excludedBy.includes(id))
}
const output='public/taskData.js'
const baseline=existsSync(output)?JSON.parse(readFileSync(output,'utf8').split('export const taskData=')[1]):[]
for(const old of baseline)if(!entries.has(old.id))notes.push([old.id,'removed'])
for(const t of entries.values()){
  for(const id of [...(t.requires||[]).map(r=>r.id),...(t.conflicts||[]),...(t.excludedBy||[])])if(!entries.has(id))notes.push([t.id,'missing reference',id])
  if(!t.ru||!t.en||t.objectives.some(o=>!o.ru||!o.en))notes.push([t.id,'missing translation'])
  if(new Set(t.objectives.map(o=>o.id)).size!==t.objectives.length)throw Error('Duplicate objective '+t.id)
}
console.log('tarkov.dev + RaidPath:',entries.size,'tasks.',notes.length,'conditions to verify')
const grouped=Object.groupBy(notes,([,reason,key])=>[reason,key].filter(Boolean).join(' '))
for(const [reason,rows] of Object.entries(grouped))console.log('live-tasks.json',reason,rows.map(([id])=>id).join(', '))
writeFileSync(output,'// Generated by tools/task-data.mjs from tarkov.dev, RaidPath and cited story guides.\nexport const traderData='+JSON.stringify(traderData)+'\nexport const taskData='+JSON.stringify([...entries.values()])+'\n')
