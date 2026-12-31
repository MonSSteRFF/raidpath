import {txt,english} from './i18n.js'
import { maps, canonicalMapId } from './catalog.js'
import {questTracker} from './progress.js'
import { $, notify, showModal, get, set } from './shared.js'
import { mountMap } from './map.js'
import { renderShell, clearView } from './ui.js'

for(const [old,target,flag] of [['ground-zero-21-','ground-zero-','mergedGroundZero'],['night-factory-','factory-','mergedFactory']]){
  if(get(flag,false))continue
  for(const key of ['selection','done','waypoints']){
    const legacy=get(old+key,[])
    if(legacy.length)set(target+key,[...new Set([...get(target+key,[]),...legacy])])
  }
  const scores=get(target+'counts',{})
  for(const [id,n] of Object.entries(get(old+'counts',{})))scores[id]=Math.max(scores[id]||0,n)
  set(target+'counts',scores)
  set(flag,true)
}

const params=new URLSearchParams(location.search)
const mapId=canonicalMapId(params.get('map')??get('lastMap','interchange'))
let map=Object.hasOwn(maps,mapId)?maps[mapId]:maps.interchange
let view=params.has('map')||(!history.state?.planner&&get('openedMap',false)&&get('resume',true))?'map':'home'
const tracker=questTracker(maps,get,set)
let selected,done,controller,counts,completed
const root=$('#root')
const sessions=new Map()
function load(link=false){
  const hasSelection=link&&params.has('q')
  const ids=hasSelection?params.get('q').split(','):get(map.id+'-selection',map.defaults)
  selected=new Set(map.quests.filter(q=>ids.includes(q.id)).map(q=>q.id))
  const progress=tracker.load(map,link?params:null)
  done=progress.done
  counts=progress.counts
  completed=progress.completed
  set('lastMap',map.id)
}
load(true)
const chosen=()=>map.quests.filter(q=>selected.has(q.id))
const points=()=>chosen().flatMap(q=>q.points)
function toggleDone(id,delta){
  const p=points().find(v=>v.id===id)
  if(!p)return
  tracker.togglePoint(p,delta)
  if(controller)controller.update(id)
  else render()
}
function url(){
  const url=new URL(location.pathname,location.origin)
  if(view==='map'){
    url.searchParams.set('map',map.id)
    url.searchParams.set('q',[...selected].join(','))
    const finished=points().filter(p=>done.has(p.id))
    if(finished.length)url.searchParams.set('done',finished.map(p=>p.id).join(','))
    const partial=points().filter(p=>p.limit&&counts[p.id]&&!done.has(p.id))
    if(partial.length)url.searchParams.set('kills',partial.map(p=>p.id+':'+counts[p.id]).join(','))
    controller?.serialize(url.searchParams)
  }
  return url.href.replaceAll('%2C',',').replaceAll('%3A',':')
}
function sync(){history.replaceState(null,'',url())}
function navigate(next,id=map.id){
  if(view===next&&map.id===id)return
  if(controller){
    const saved=new URLSearchParams()
    controller.serialize(saved)
    if(next==='map'){
      saved.set('q',[...selected].join(','))
      sessions.set(map.id,saved)
    }
    else {sessions.delete(map.id);set(map.id+'-selection',[...selected])}
    controller.destroy()
    controller=null
  }
  clearView()
  if(id!==map.id){
    map=maps[id]
    load()
    if(sessions.has(id))selected=new Set(sessions.get(id).get('q').split(',').filter(Boolean))
  }
  view=next
  history.pushState({planner:next==='home'},'',url())
  render(sessions.get(map.id)??new URLSearchParams())
}
window.onpopstate=()=>location.reload()

function render(state=params){
  document.body.className=view
  document.title='RaidPath • '+(view==='map'?map.name:txt("Планировщик рейда"))
  renderShell({view,map,selected,done,counts,completed,changeMap:id=>navigate('map',id)})
  if(view==='map'){
    set('openedMap',true)
    controller=mountMap({root,map,chosen,points,done,counts,completed,toggleDone,sync,params:state})
    sync()
  }else history.replaceState({planner:true},'',url())
}

const about=`<p>${txt("Планы этажей —")} <a href="https://github.com/the-hideout/tarkov-dev-svg-maps/" target="_blank" rel="noopener">${txt("Shebuka и участники проекта Tarkov.dev")}</a>${txt(". Адаптация цветов, поворот, подписи и граф проходов распространяются по")} <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>.</p>
<p>${txt("Подложки, задания и координаты —")} <a href="https://tarkov.dev/api/" target="_blank" rel="noopener">Tarkov.dev</a>, <a href="https://www.tarkovquesting.com/wiki/ru/maps/interchange" target="_blank" rel="noopener">TarkovQuesting</a> ${txt("и TarkovLab. Расположение объектов может измениться после обновления игры.")}</p>
<p>${txt("Детальные контуры помещений и планы «Конца пути» предоставлены проектом")} <a href="https://tarkovmappro.com/maps/end-of-the-line/" target="_blank" rel="noopener">Tarkov Map Pro</a>${txt(". Схема Ледокола основана на данных TarkovBOT.eu. Для маршрута по Терминалу использованы")} <a href="https://www.reddit.com/r/EscapefromTarkov/comments/1qiyr15/my_route_and_guide_to_terminal/" target="_blank" rel="noopener">${txt("разбор игрока на Reddit")}</a> ${txt("и")} <a href="https://tarkov.help/en/article/guide-terminal" target="_blank" rel="noopener">${txt("прохождение Tarkov.help")}</a>${txt(". Часть остановок указывает район поиска. Описания заданий сверялись с")} <a href="https://tarkov.help/ru/quest/na-povodu-priglashenie" target="_blank" rel="noopener">Tarkov.help</a> ${txt("и")} <a href="https://www.tarkovhead.com/ru/quest/regular/the-ticket" target="_blank" rel="noopener">TarkovHead</a>.</p>
<p>${txt("Снимки из Escape from Tarkov Wiki, Tarkov.help и руководств игроков.")} <a href="https://github.com/MonSSteRFF/raidpath/blob/main/docs/quest-photos.md" target="_blank" rel="noopener">${txt("Авторы и оригиналы")}</a>.</p>
<p>${txt("Escape from Tarkov принадлежит Battlestate Games. RaidPath — неофициальный справочник без связи с игровым клиентом.")}</p>`
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-action]')
  if(!button)return
  e.preventDefault()
  const {action,id}=button.dataset
  switch(action){
    case 'language':{
      set('language',english?'ru':'en')
      const current=new URL(location.href)
      current.searchParams.set('lang',english?'ru':'en')
      history.replaceState({...history.state,tab:controller?.activeTab()},'',current)
      location.reload()
      break
    }
    case 'map':case 'home':navigate(action);break
    case 'location':if(map!==maps[id]){map=maps[id];load();render()}break
    case 'select':case 'clear':
      if(action==='clear')selected.clear()
      else if(selected.has(id))selected.delete(id)
      else selected.add(id)
      set(map.id+'-selection',[...selected])
      if(controller)controller.selectionChanged(id,selected.has(id))
      else render()
      break
    case 'questDone':{
      const q=map.quests.find(q=>q.id===id)
      if(!q)break
      tracker.toggleQuest(q)
      if(controller)controller.update()
      else render()
      break
    }
    case 'done':toggleDone(id);break
    case 'plusKill':toggleDone(id,1);break
    case 'minusKill':toggleDone(id,-1);break
    case 'resetKill':toggleDone(id,-Infinity);break
    case 'help':showModal(txt("Как пользоваться"),`<p><b>${txt("1. Собери план.")}</b> ${txt("Выбери локацию и отметь квесты. Галочка «Выполнено» закрывает весь квест на всех его локациях. В поиске можно скрыть выполненные задания. Раскрой квест в блоке «В рейде», чтобы отметить отдельные цели.")}</p>
      <p><b>${txt("2. Открой карту.")}</b> ${txt("Нажми на цель на карте или в списке слева. Открой миниатюру, чтобы увеличить снимок. Листай стрелками. Кнопка «К галерее» вернёт к миниатюрам. Перетащи карточку за заголовок, чтобы сверить снимок с картой. Пометка «Ориентир» указывает на знакомое место в районе поиска. Крестик или Esc закроет карточку. Чтобы скрыть выполненные задания, нажми на глаз в поиске.")}</p>
      <p><b>${txt("3. Добавь свои точки.")}</b> ${txt("Нажми правой кнопкой на место или значок лута. Проверь этаж, задай название и добавь точку. Повторный ПКМ по своей точке открывает редактирование и удаление. На телефоне нажми «Добавить» в разделе «Мои точки».")}</p>
      <p><b>${txt("4. Построй маршрут.")}</b> ${txt("Он учитывает твои точки и видимые цели на всех этажах. Укажи старт, выход или переход на другую локацию. Во вкладке «Квесты» можно менять задания прямо на карте. Вкладка «Фильтры» меняет слои прямо на маршруте.")}</p>
      <p><b>${txt("5. Сравни этажи.")}</b> ${txt("В режиме «Рядом» закрой ненужный этаж крестиком. Вернуть его можно в меню «Видимые этажи» рядом с замком. Скрытие этажа сохраняет маршрут через него. Открой замок для раздельного управления картами.")}</p>
      <p><b>${txt("6. Отметь прогресс.")}</b> ${txt("Выполненная цель и путь к ней станут зелёными. Чтобы проложить новый путь только по оставшимся целям, закрой маршрут и построй его ещё раз. В боевых заданиях меняй счётчик кнопками «+» и «−». Чтобы исключить точку из расчёта, нажми минус рядом с галочкой или «Убрать из маршрута» в карточке. Вернуть точку можно в разделе «Вне маршрута». Пропуск сохраняет счётчик и отметку о выполнении. Прогресс сохраняется. Круг обозначает район поиска, цветная область с черепом показывает примерную зону появления босса.")}</p>
      <p><b>${txt("7. Выбери тип маршрута.")}</b> ${txt("Внизу вкладки «Маршрут» выбери «Самый короткий» или «Самый сейвовый». Второй вариант старается обойти открытые места, позиции ботов, снайперов и зоны боссов. Нажми на время, чтобы задать свой темп.")}</p>
      <p>${txt("Кнопка с огнём рядом с замком показывает риск PvE. Зелёный означает меньший риск, красный — больший. На общем плане показан основной уровень. Для других уровней выбери этаж или вид «Рядом». Фильтры меняют только видимость меток.")}</p>
      <p>${txt("Фиолетовый цвет отмечает особо опасные зоны.")} ${txt("Штриховка под 45° обозначает закрытые участки по схеме. Стрелки указывают направление маршрута.")}</p>
      <p>${txt("Риск оценён по схеме и возможным местам появления противников. Живые игроки не учитываются. Боты перемещаются, а наличие ключей и доступность выхода нужно проверить в рейде. Линия заканчивается у ближайшего известного прохода.")}</p>
      <p><b>${english?'8. Adjust your route.':'8. Измени порядок.'}</b> ${english?'Drag a stop by its handle. Hover over the mode button or press and hold to compare routes. Add exits in order to continue from one to the next.':'Перетащи точку за ручку справа. Наведи курсор на кнопку режима или удерживай её для сравнения. Добавляй выходы по очереди, чтобы идти от одного к другому.'}</p>
      <p><b>${english?'9. Prepare for the raid.':'9. Подготовься к рейду.'}</b> ${english?'The chest lists known requirements for remaining objectives. Toggle loot beside the routing mode. Planning starts with the full map duration. A selected key adds two minutes for searching. Checking the walkable area of a room takes extra time, counted once even with several loot stops. Settings show your mode and let you change the minimum time left after the route.':'Сундук показывает известные требования для оставшихся целей. Включи лут рядом с режимом маршрута. Время считается от начала рейда на выбранной карте. На обыск по выбранному ключу заложено две минуты. Осмотр доступной площади комнаты добавляется один раз, даже если внутри несколько точек лута. В настройках можно посмотреть режим и указать, сколько минут должно остаться после маршрута.'}</p>
      <p><b>${english?'10. Correct a passage.':'10. Исправь проход.'}</b> ${english?'Right-click the map to mark a blocked area or one-way crossing. Use Settings to export your local edits as JSON.':'Нажми ПКМ на карте и отметь непроходимую область или односторонний участок. Выгрузить личные исправления в JSON можно в настройках.'}</p>
      <button class="link" data-action="about">${txt("Данные и авторы карт")}</button>`);break
    case 'about':showModal(txt("Данные и авторы карт"),about);break
    case 'close':$('#dialog').close();break
    case 'share':{
      sync()
      const shareUrl=window.ipc?'https://monssterff.github.io/raidpath/'+location.search:location.href
      try{await navigator.clipboard.writeText(shareUrl);notify(txt("Ссылка на карту скопирована"))}
      catch{showModal(txt("Ссылка на карту"),'<input id="link" readonly>');$('#link').value=shareUrl;$('#link').select()}
      break
    }
    default:controller?.action(action,id,e)
  }
})
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.target.matches('input,textarea,select')&&!$('#dialog').open){e.preventDefault();$('#query')?.focus()}
  if(e.key==='Escape'&&!document.querySelector('dialog[open],[aria-modal=true]'))controller?.action('escape')
})
$('#dialog').onclick=e=>{if(e.target===$('#dialog')&&e.target.getBoundingClientRect().top>e.clientY)e.target.close()}
render()
