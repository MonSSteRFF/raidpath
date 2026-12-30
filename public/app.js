import { maps, canonicalMapId } from './catalog.js'
import {ticketPairs} from './ticket.js'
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
let selected,done,controller,counts
const root=$('#root')
const sessions=new Map()
function load(link=false){
  const hasSelection=link&&params.has('q')
  const ids=hasSelection?params.get('q').split(','):get(map.id+'-selection',map.defaults)
  selected=new Set(map.quests.filter(q=>ids.includes(q.id)).map(q=>q.id))
  done=new Set(get(map.id+'-done',[]))
  const season=get('season-2',{})
  for(const q of map.quests)for(const p of q.points)if(p.shared&&season[p.id]?.done)done.add(p.id)
  if(link&&params.has('done'))for(let id of params.get('done').split(',')){
    if(map.quests.some(q=>q.points.some(p=>p.id===id)))done.add(id)
  }
  counts={}
  const saved=get(map.id+'-counts',{})
  const shared=new Map((link?params.get('kills')||'':'').split(',').map(s=>s.split(':')))
  for(const p of map.quests.flatMap(q=>q.points))if(p.limit){
    const n=Number(shared.get(p.id)??(p.shared?season[p.id]?.count:saved?.[p.id]))
    counts[p.id]=done.has(p.id)?p.limit:Number.isInteger(n)&&n>0&&n<p.limit?n:0
  }
  if(map.id==='terminal')for(const [base,guide] of ticketPairs){
    if(done.has(base)||done.has(guide)){done.add(base);done.add(guide)}
  }
  set('lastMap',map.id)
}
load(true)
const chosen=()=>map.quests.filter(q=>selected.has(q.id))
const points=()=>chosen().flatMap(q=>q.points)
function toggleDone(id,delta){
  const p=points().find(v=>v.id===id)
  if(!p)return
  if(p.limit){
    const n=counts[id]
    counts[id]=delta==null?(n===p.limit?0:p.limit):Math.max(0,Math.min(p.limit,n+delta))
    if(!p.shared)set(map.id+'-counts',counts)
    if(counts[id]===p.limit)done.add(id);else done.delete(id)
  }else if(done.has(id))done.delete(id);else done.add(id)
  if(map.id==='terminal'){
    const pair=ticketPairs.find(ids=>ids.includes(id))
    for(const key of pair||[])if(done.has(id))done.add(key);else done.delete(key)
  }
  if(p.shared){
    const season=get('season-2',{})
    season[id]={done:done.has(id),count:counts[id]}
    set('season-2',season)
  }else{
    const local=map.quests.flatMap(q=>q.points).filter(p=>!p.shared&&done.has(p.id))
    set(map.id+'-done',local.map(p=>p.id))
  }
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
  document.title='RaidPath • '+(view==='map'?map.name:'Планировщик рейда')
  renderShell({view,map,selected,done,counts,changeMap:id=>navigate('map',id)})
  if(view==='map'){
    set('openedMap',true)
    controller=mountMap({root,map,chosen,points,done,counts,toggleDone,sync,params:state})
    sync()
  }else history.replaceState({planner:true},'',url())
}

const about=`<p>Планы этажей — <a href="https://github.com/the-hideout/tarkov-dev-svg-maps/" target="_blank" rel="noopener">Shebuka и участники проекта Tarkov.dev</a>. Адаптация цветов, поворот, подписи и граф проходов распространяются по <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>.</p>
<p>Подложки, задания и координаты — <a href="https://tarkov.dev/api/" target="_blank" rel="noopener">Tarkov.dev</a>, <a href="https://www.tarkovquesting.com/wiki/ru/maps/interchange" target="_blank" rel="noopener">TarkovQuesting</a> и TarkovLab. Расположение объектов может измениться после обновления игры.</p>
<p>Детальные контуры помещений и планы «Конца пути» предоставлены проектом <a href="https://tarkovmappro.com/maps/end-of-the-line/" target="_blank" rel="noopener">Tarkov Map Pro</a>. Схема Ледокола основана на данных TarkovBOT.eu. Для маршрута по Терминалу использованы <a href="https://www.reddit.com/r/EscapefromTarkov/comments/1qiyr15/my_route_and_guide_to_terminal/" target="_blank" rel="noopener">разбор игрока на Reddit</a> и <a href="https://tarkov.help/en/article/guide-terminal" target="_blank" rel="noopener">прохождение Tarkov.help</a>. Часть остановок указывает район поиска. Описания заданий сверялись с <a href="https://tarkov.help/ru/quest/na-povodu-priglashenie" target="_blank" rel="noopener">Tarkov.help</a> и <a href="https://www.tarkovhead.com/ru/quest/regular/the-ticket" target="_blank" rel="noopener">TarkovHead</a>.</p>
<p>Снимки квестовых мест Развязки — <a href="https://escapefromtarkov.fandom.com/wiki/Interchange" target="_blank" rel="noopener">Escape from Tarkov Wiki</a>. <a href="https://github.com/MonSSteRFF/raidpath/blob/main/docs/interchange-photos.md" target="_blank" rel="noopener">Авторы и оригиналы</a>.</p>
<p>Escape from Tarkov принадлежит Battlestate Games. RaidPath — неофициальный справочник без связи с игровым клиентом.</p>`
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-action]')
  if(!button)return
  e.preventDefault()
  const {action,id}=button.dataset
  switch(action){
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
    case 'done':toggleDone(id);break
    case 'plusKill':toggleDone(id,1);break
    case 'minusKill':toggleDone(id,-1);break
    case 'resetKill':toggleDone(id,-Infinity);break
    case 'help':showModal('Как пользоваться',`<p><b>1. Собери план.</b> Выбери локацию и отметь квесты. Раскрой квест в блоке «В рейде», чтобы отметить отдельные цели.</p>
      <p><b>2. Открой карту.</b> Наведи курсор на метку, чтобы прочитать подсказку. Нажми на цель, чтобы открыть её карточку. Для части мест на Развязке есть снимки из вики. Отметить выполнение можно в карточке или в списке слева. Колесо и жест двумя пальцами меняют масштаб.</p>
      <p><b>3. Добавь свои точки.</b> Нажми правой кнопкой на место или значок лута. Проверь этаж, задай название и добавь точку. Повторный ПКМ по своей точке открывает редактирование и удаление. На телефоне нажми «Добавить» в разделе «Мои точки».</p>
      <p><b>4. Построй маршрут.</b> Он учитывает твои точки и видимые цели на всех этажах. Укажи старт, выход или переход на другую локацию. Во вкладке «Квесты» можно менять задания прямо на карте. Вкладка «Фильтры» меняет слои прямо на маршруте.</p>
      <p><b>5. Сравни этажи.</b> В режиме «Рядом» закрой ненужный этаж крестиком. Вернуть его можно в меню «Видимые этажи» рядом с замком. Скрытие этажа сохраняет маршрут через него. Открой замок для раздельного управления картами.</p>
      <p><b>6. Отметь прогресс.</b> Выполненная цель и путь к ней станут зелёными. Чтобы проложить новый путь только по оставшимся целям, закрой маршрут и построй его ещё раз. В боевых заданиях меняй счётчик кнопками «+» и «−». Чтобы исключить точку из расчёта, нажми минус рядом с галочкой или «Убрать из маршрута» в карточке. Вернуть точку можно в разделе «Вне маршрута». Пропуск сохраняет счётчик и отметку о выполнении. Прогресс сохраняется. Круг обозначает район поиска, цветная область с черепом показывает примерную зону появления босса.</p>
      <p>Путь рассчитан по схеме. Препятствия, противники, ключи и доступность эвакуации в конкретном рейде не проверяются. Цели без точки остаются в списке. На новых картах путь приблизительный. Пунктир показывает направление по прямой там, где неизвестен проход. Нажми на время маршрута, чтобы задать свой темп.</p>
      <button class="link" data-action="about">Данные и авторы карт</button>`);break
    case 'about':showModal('Данные и авторы карт',about);break
    case 'close':$('#dialog').close();break
    case 'share':{
      sync()
      const shareUrl=window.ipc?'https://monssterff.github.io/raidpath/'+location.search:location.href
      try{await navigator.clipboard.writeText(shareUrl);notify('Ссылка на карту скопирована')}
      catch{showModal('Ссылка на карту','<input id="link" readonly>');$('#link').value=shareUrl;$('#link').select()}
      break
    }
    default:controller?.action(action,id,e)
  }
})
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.target.matches('input,textarea,select')&&!$('#dialog').open){e.preventDefault();$('#query')?.focus()}
  if(e.key==='Escape')controller?.action('escape')
})
$('#dialog').onclick=e=>{if(e.target===$('#dialog')&&e.target.getBoundingClientRect().top>e.clientY)e.target.close()}
render()
