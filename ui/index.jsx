import {txt,english} from './i18n.js'
import '@mantine/core/styles.css'
import {useLayoutEffect,useState,useSyncExternalStore} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal,flushSync} from 'react-dom'
import {MantineProvider,createTheme,NativeSelect,Button,UnstyledButton as Plain,Progress,ColorSwatch,Modal,Switch} from '@mantine/core'
import {maps} from './catalog.js'
import {$,get,set,countQuests,plural} from './shared.js'
import {Icon,Small,Search,useQuestSearch,Choices,Selected} from './quests.jsx'
import {Panel,Floors,Zoom} from './panel.jsx'
import {GoalDialog} from './goal.jsx'
export {bossZones} from './zones.js'

const destinations=Object.values(maps)
const palette={'Оливковый':'#c8da90','Мятный':'#73dbc3','Голубой':'#82c4ff','Сиреневый':'#b8a4ff','Коралловый':'#ff9b88','Янтарный':'#f6c173'}
const theme=createTheme({
  fontFamily:'Golos, Arial, sans-serif',fontFamilyMonospace:'Mono, monospace',defaultRadius:'md',
  scale:16/14,components:{Button:Button.extend({defaultProps:{autoContrast:true}})}
})

function Settings({opened,close}){
  const [accent,change]=useState(()=>Object.values(palette).includes(get('accent'))?get('accent'):palette.Оливковый)
  const [resume,update]=useState(()=>get('resume',true))
  useLayoutEffect(()=>{document.documentElement.style.setProperty('--accent',accent)},[accent])
  return <Modal title={txt("Настройки")} opened={opened} onClose={close} centered size="sm" closeButtonProps={{'aria-label':txt("Закрыть настройки")}}>
    <p className="settingsTitle">{txt("Акцентный цвет")}</p>
    <div className="swatches">
      {Object.entries(palette).map(([name,value])=><ColorSwatch key={name} component="button" color={value} size={34}
        aria-label={txt(name)} title={txt(name)} aria-pressed={accent===value} onClick={()=>{change(value);set('accent',value)}}>
        {accent===value&&<Icon name="check" size={20}/>}
      </ColorSwatch>)}
    </div>
    <Switch label={txt("Открывать последнюю карту при запуске")} color="var(--accent)" checked={resume}
      onChange={e=>{update(e.target.checked);set('resume',e.target.checked)}}/>
    <Button fullWidth mt="xl" color={accent} onClick={close}>{txt("Готово")}</Button>
  </Modal>
}

// Picking a point and opening a route on mobile also change the panel state.
function watchPanel(update){
  const observer=new MutationObserver(update)
  observer.observe($('#root'),{attributes:true,attributeFilter:['class']})
  return ()=>observer.disconnect()
}
function PanelToggle(){
  const open=useSyncExternalStore(watchPanel,()=>!$('#root').classList.contains('closed'))
  return <div className="topTools">
    <Small action="panel" label={open?txt("Скрыть панель"):txt("Открыть панель")} size={34}
      aria-controls="side" aria-expanded={open} icon={open?'panel-left-close':'panel-left-open'}/>
  </div>
}
function Header({view,map,changeMap,controls}){
  const [settings,show]=useState(false)
  const inMap=view==='map'
  return <div className="top wrap">
    {inMap&&<PanelToggle/>}
    <a className="brand" href="./" data-action="home" aria-label={txt("RaidPath · Планировщик")}>
      <svg width="33" height="33" viewBox="0 0 42 42" fill="var(--accent)" aria-hidden="true"><path d="M22 1 41 38 22 29 3 38l4.7-9.4L22 22l6.6 3.2L22 12l-5.3 10.1-7.5 3.4z"/></svg>
      <b>RAID<span>PATH</span></b>
    </a>
    <nav>
      <Plain data-action="home" className={!inMap?'current':''}>{txt("Планировщик")}</Plain>
      <Plain data-action="map" className={inMap?'current':''}>{txt("Карта")}</Plain>
    </nav>
    {inMap&&<NativeSelect className="mapPicker" id="locationSelect" aria-label={txt("Локация")} value={map.id}
      onChange={e=>changeMap(e.currentTarget.value)} data={destinations.map(m=>({value:m.id,label:m.name}))}/>}
    {inMap&&<div className="mapControls">
      <Floors map={map} action={controls?.action} route={controls?.route} hiddenSheets={controls?.hiddenSheets}/>
      <div className="mapButtons" role="group" aria-label={txt("Масштаб и вид карты")}>
        <Zoom heat={controls?.heat} map={map} locked={controls?.locked} hiddenSheets={controls?.hiddenSheets}/>
      </div>
    </div>}
    <div className="rightActions flex">
      <Plain className="language" data-action="language" aria-label={english?'Переключить на русский':'Switch to English'}
        title={english?'Переключить на русский':'Switch to English'}>{english?'RU':'EN'}</Plain>
      <Small component="a" label={txt("Сообщить об ошибке")} icon="bug" size={34} target="_blank" rel="noopener noreferrer"
        href="https://github.com/MonSSteRFF/raidpath/issues/new?template=bug_report.yml"/>
      <Small action="help" label={txt("Как пользоваться")} icon="circle-help" size={34}/>
      {inMap&&<Button variant="default" data-action="share" aria-label={txt("Поделиться")} leftSection={<Icon name="share-2" size={16}/>}>{txt("Поделиться")}</Button>}
      <Small action="settings" label={txt("Настройки")} icon="settings-2" size={34} onClick={()=>show(true)}/>
    </div>
    <Settings opened={settings} close={()=>show(false)}/>
  </div>
}

function Planner({map,selected,done,counts,completed}){
  const [trader,setTrader]=useState('')
  const state=useQuestSearch(map.quests.filter(q=>!trader||trader===q.trader),completed)
  const {filter,quests}=state
  const chosen=map.quests.filter(q=>selected.has(q.id))
  const points=chosen.flatMap(q=>q.points),complete=points.filter(p=>done.has(p.id)).length
  useLayoutEffect(()=>{
    const list=$('.locList'),active=$('.location[aria-pressed=true]')
    if(innerWidth<=960)list.scrollLeft=active.offsetLeft-list.offsetLeft-list.clientWidth/2+active.clientWidth/2
    else list.scrollTop=Math.max(0,active.offsetTop-list.offsetTop-list.clientHeight+active.clientHeight+12)
  },[map])
  return <div className="wrap planner">
    <div className="columns">
      <aside className="locations" aria-label={txt("Локации")}>
        <h2>{txt("Локации")}</h2>
        <div className="locList">{destinations.map(m=><Plain key={m.id} data-action="location" data-id={m.id} className="location" aria-pressed={map===m}>
          <span>{m.name}</span><small>{m.quests.length}</small>
        </Plain>)}</div>
      </aside>
      <section className="list">
        <header className={'locationImage '+map.id} style={map.estimated?{'--art':'url(./assets/preview-'+map.id+'.webp)'}:undefined}>
          <h1>{map.name}</h1>
          <span>{map.reference?txt("Схема ориентиров"):plural(map.floors.length,txt("уровень"),txt("уровня"),txt("уровней"))} · {countQuests(map.quests.length)}</span>
        </header>
        <div className="section-title"><h2>{txt("Квесты")} <span className="count" id="matches">{quests.length}</span></h2>
          <NativeSelect id="trader" aria-label={txt("Торговец")} value={trader} onChange={e=>setTrader(e.currentTarget.value)}
            data={[{value:'',label:txt("Все торговцы")},...new Set(map.quests.map(q=>q.trader))]} size="sm"/>
        </div>
        <Search state={state} placeholder={txt("Поиск квеста или цели")}/>
        <div id="quests">
          <Choices {...{quests,filter,selected,done,counts,completed}}/>
          {!quests.length&&<div className="empty">{state.hiddenCount?txt("Все найденные квесты выполнены"):txt("Ничего не найдено")}</div>}
        </div>
      </section>
      <aside className="summary" id="plan">
        <div className="section-title"><h2>{txt("В рейде")} <span className="count lime">{chosen.length}</span></h2>
          <Plain className="link" data-action="clear" disabled={!chosen.length}>{txt("Очистить")}</Plain>
        </div>
        <div className="selectedRows">
          {chosen.map(q=><Selected key={q.id} {...{q,map,done,counts,completed}}/>)}
          {!chosen.length&&<div className="empty">{txt("Отметь квесты для этого рейда")}</div>}
        </div>
        <div className="progressHead">{txt("Выполнено целей")} <strong>{complete} <span>/ {points.length}</span></strong></div>
        <Progress value={100*complete/(points.length||1)} color="var(--accent)" size={5} my="md"/>
        <Button size="md" fullWidth className="mainAction" data-action="map">{txt("Открыть карту")}</Button>
        <div className="footnote">{txt("Прогресс сохраняется на этом устройстве")}</div>
      </aside>
    </div>
    <footer><span>{txt("RaidPath · Неофициальный планировщик Escape from Tarkov")}</span><Plain data-action="about">{txt("Данные и авторы карт")}</Plain></footer>
  </div>
}

const root=createRoot($('#uiHost'))
let shell=null,panel=null
function commit(){
  flushSync(()=>root.render(<MantineProvider theme={theme} forceColorScheme="dark">
    {shell&&createPortal(<Header {...shell} controls={panel}/>,$('#header'))}
    {shell?.view==='home'&&createPortal(<Planner key={shell.map.id} {...shell}/>,$('#root'))}
    {panel&&createPortal(<Panel {...panel}/>,$('#side'))}
    {panel?.goal&&<GoalDialog {...panel} changeMap={shell.changeMap}/>}
  </MantineProvider>))
}
export function renderShell(props){shell=props;commit()}
export function renderPanelUI(props){panel=props;commit()}
export function clearView(){shell=panel=null;commit();$('#root').replaceChildren()}

