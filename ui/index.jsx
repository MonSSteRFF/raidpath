import {txt,english} from './i18n.js'
import '@mantine/core/styles.css'
import {useLayoutEffect,useState,useSyncExternalStore} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal,flushSync} from 'react-dom'
import {Burger,MantineProvider,createTheme,NativeSelect,Button,UnstyledButton as Plain,Progress,ColorSwatch,Modal,Switch,NumberInput} from '@mantine/core'
import {Character,ProgressHub} from './ProgressHub.jsx'
import {Inventory} from './Inventory.jsx'
import {correctionCount,downloadCorrections} from './corrections.js'
import {maps} from './catalog.js'
import {$,get,set,countQuests,plural} from './shared.js'
import {Icon,Small,Search,useQuestSearch,Choices,Selected} from './quests.jsx'
import {Panel,Floors,Zoom} from './panel.jsx'
import {modeLabel} from './RouteTools.jsx'
import {duration} from './pace.js'
import {GoalDialog} from './goal.jsx'
export {bossZones} from './zones.js'

const destinations=Object.values(maps)
const palette={'Оливковый':'#c8da90','Мятный':'#73dbc3','Голубой':'#82c4ff','Сиреневый':'#b8a4ff','Коралловый':'#ff9b88','Янтарный':'#f6c173'}
const theme=createTheme({
  fontFamily:'Golos, Arial, sans-serif',fontFamilyMonospace:'Mono, monospace',defaultRadius:'md',
  scale:16/14,components:{Button:Button.extend({defaultProps:{autoContrast:true}})}
})

function Settings({opened,close,controls,map,api}){
  const [traders,expand]=useState(false)
  const [reserve,adjust]=useState(()=>get('raidReserve',10))
  const saveReserve=()=>{
    const value=reserve===''?10:Math.min(180,Math.max(0,Number(reserve)))
    adjust(value)
    if(value===get('raidReserve',10))return
    if(controls)controls.action('reserve',value)
    else set('raidReserve',value)
  }
  const [accent,change]=useState(()=>Object.values(palette).includes(get('accent'))?get('accent'):palette.Оливковый)
  const [resume,update]=useState(()=>get('resume',true))
  useLayoutEffect(()=>{document.documentElement.style.setProperty('--accent',accent)},[accent])
  const finish=()=>{saveReserve();close()}
  return <Modal title={txt("Настройки")} opened={!!opened} onClose={finish} centered size={traders?'1080px':'744px'} yOffset={12} xOffset={12} classNames={{content:'settingsDialog'}} closeButtonProps={{'aria-label':txt("Закрыть настройки")}}>
    <div className="settingsGrid">
    <section className="settingsGeneral">
    <p className="settingsTitle">{txt("Акцентный цвет")}</p>
    <div className="swatches">
      {Object.entries(palette).map(([name,value])=><ColorSwatch key={name} component="button" color={value} size={34}
        aria-label={txt(name)} title={txt(name)} aria-pressed={accent===value} onClick={()=>{change(value);set('accent',value)}}>
        {accent===value&&<Icon name="check" size={20}/>}
      </ColorSwatch>)}
    </div>
    <Switch label={txt("Открывать последнюю карту при запуске")} color="var(--accent)" checked={resume}
      onChange={e=>{update(e.target.checked);set('resume',e.target.checked)}}/>
    <p className="settingsTitle">{english?'Raid time':'Время рейда'}</p>
    <div className="raidDetails">
      <div className="between"><b>{map.name}</b><b>{controls?.minutes??map.raidDuration} {txt('мин')}</b></div>
      {controls&&map.nightDuration&&<Switch label={english?'Night raid':'Ночной рейд'} color="var(--accent)" checked={controls.night}
        onChange={e=>controls.action('night',e.currentTarget.checked)}/>}
      {controls&&<div>{modeLabel(controls)}</div>}
      {controls?.budget&&<div className="between">
        {controls.budget.left>=0?(english?'After route and searches':'После пути и обыска'):(english?'Over raid time':'Сверх времени рейда')}
        <strong className={controls.budget.shortfall?'orange':'lime'}>{duration(Math.abs(controls.budget.left))}</strong>
      </div>}
    </div>
    <NumberInput mt="xs" id="raidReserve" min={0} max={180} allowDecimal={false} value={reserve}
      data-autofocus={opened==='reserve'||undefined}
      onChange={adjust} onBlur={saveReserve} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
      label={english?'Minimum time left after the route, min':'Минимум времени после маршрута, мин'}
      description={english?'Applies to all maps. Warn me if the route leaves less time.':'Для всех карт. Если останется меньше, появится предупреждение.'}/>
    <Button fullWidth mt="md" variant="default" id="exportCorrections" onClick={()=>downloadCorrections()}>
      {english?'Export map edits':'Выгрузить исправления'} · JSON ({opened?correctionCount():0})
    </Button>
    </section>
    <Character api={api} traders={traders} expand={expand}/>
    </div>
    <div className="settingsFooter">
      <div className="buildVersion">
        {english?'Version':'Версия'} {document.querySelector('meta[name="raidpath-version"]')?.content||'dev'}
      </div>
      <Button color={accent} onClick={finish}>{txt("Готово")}</Button>
    </div>
  </Modal>
}

// Picking a point and opening a route on mobile also change the panel state.
function watchPanel(update){
  const observer=new MutationObserver(update)
  observer.observe($('#root'),{attributes:true,attributeFilter:['class']})
  return ()=>observer.disconnect()
}
function PanelToggle({items}){
  const mapOpen=useSyncExternalStore(watchPanel,()=>!$('#root').classList.contains('closed'))
  const open=items?items.open:mapOpen
  return <div className="topTools">
    <Small action={items?'itemPanel':'panel'} label={open?txt("Скрыть панель"):txt("Открыть панель")} size={34}
      onClick={items?()=>items.setOpen(!open):undefined} aria-controls={items?'itemPanel':'side'}
      aria-expanded={open} icon={open?'panel-left-close':'panel-left-open'}/>
  </div>
}
function Header({view,map,changeMap,controls,selected,done,settings,show,api,itemPanel}){
  const [inventory,openKit]=useState(false)
  const [suggestProfile,suggest]=useState(()=>!location.search&&!get('profiles')&&!get('profileSuggested',false))
  useLayoutEffect(()=>{
    if(!suggestProfile)return
    set('profileSuggested',true)
    const hide=e=>{if(!e.target.closest('.profileHint'))suggest(false)}
    document.addEventListener('pointerdown',hide)
    return ()=>document.removeEventListener('pointerdown',hide)
  },[suggestProfile])
  const [menu,toggleMenu]=useState(false)
  useLayoutEffect(()=>{
    if(!menu)return
    const media=matchMedia('(max-width:890px)')
    const close=()=>toggleMenu(false)
    function escape(event){
      if(event.key!=='Escape'||document.querySelector('.sheetMenu'))return
      event.stopPropagation()
      close()
      $('#mobileMenu').focus()
    }
    media.addEventListener('change',close)
    document.addEventListener('keydown',escape,true)
    return ()=>{
      media.removeEventListener('change',close)
      document.removeEventListener('keydown',escape,true)
    }
  },[menu])
  const inMap=view==='map'
  return <div className="top wrap" onClick={e=>{
    if(menu&&e.target.closest('[data-action]:not([data-action=sheet]),#inventory,a'))toggleMenu(false)
  }}>
    {(inMap||view==='items')&&<PanelToggle items={view==='items'?itemPanel:null}/>}
    <Burger id="mobileMenu" opened={menu} onClick={()=>toggleMenu(!menu)} color="currentColor" size={19}
      aria-label={english?'Menu':'Меню'} aria-expanded={menu} aria-controls="headerMenu"/>
    <a className="brand" href="./" data-action="home" aria-label={txt("RaidPath · Планировщик")}>
      <svg width="33" height="33" viewBox="0 0 42 42" fill="var(--accent)" aria-hidden="true"><path d="M22 1 41 38 22 29 3 38l4.7-9.4L22 22l6.6 3.2L22 12l-5.3 10.1-7.5 3.4z"/></svg>
      <b>RAID<span>PATH</span></b>
    </a>
    {menu&&<div className="menuShade" onClick={()=>toggleMenu(false)}/>}
    <div id="headerMenu" data-open={menu} onChange={e=>{
      if(e.target.matches('select'))toggleMenu(false)
    }}>
      <nav>
        <Plain data-action="home" className={view==='home'?'current':''}>{txt("Планировщик")}</Plain>
        <Plain data-action="map" className={inMap?'current':''}>{txt("Карта")}</Plain>
        <Plain data-action="quests" className={view==='quests'?'current':''}>{english?'Quest map':'Карта квестов'}</Plain>
        <Plain data-action="items" className={view==='items'?'current':''}>{english?'Items':'Предметы'}</Plain>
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
        <Plain id="inventory" className="kitButton" aria-haspopup="dialog" title={english?'Raid inventory':'Инвентарь рейда'}
          aria-label={english?'Raid inventory':'Инвентарь рейда'} onClick={()=>openKit(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 11V8a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v3M2 11h8m4 0h8v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-8M6 4v16M18 4v16"/>
            <rect x="10" y="9" width="4" height="5" rx="1"/>
          </svg>
        </Plain>
        <Plain className="language" data-action="language" aria-label={english?'Переключить на русский':'Switch to English'}
          title={english?'Переключить на русский':'Switch to English'}>{english?'RU':'EN'}</Plain>
        <Small component="a" label={txt("Сообщить об ошибке")} icon="bug" size={34} target="_blank" rel="noopener noreferrer"
          href="https://github.com/MonSSteRFF/raidpath/issues/new?template=bug_report.yml"/>
        <Small action="help" label={txt("Как пользоваться")} icon="circle-help" size={34}/>
        {inMap&&<Button variant="default" data-action="share" aria-label={txt("Поделиться")} leftSection={<Icon name="share-2" size={16}/>}>{txt("Поделиться")}</Button>}
      </div>
    </div>
    <div className="headerSettings">
      <Small action="settings" label={txt("Настройки")} icon="settings-2" size={34} onClick={()=>show(true)}/>
    </div>
    {suggestProfile&&<div className="profileHint">
      <Plain onClick={()=>{suggest(false);show(true)}}>
        {english?'Progress is saved in Default.':'Прогресс сохранён в профиле «Основной».'}
        <span>{english?'Name this profile':'Дать профилю имя'}</span>
      </Plain>
      <Small icon="x" label={txt("Закрыть")} onClick={()=>suggest(false)}/>
    </div>}
    <Settings opened={settings} close={()=>show(false)} controls={controls} map={map} api={api}/>
    {inventory&&<Inventory map={map} points={controls?.pending??map.quests.filter(q=>selected.has(q.id)).flatMap(q=>q.points).filter(p=>!done.has(p.id))}
      exits={controls?.exits??[]} visited={controls?.visited} onClose={()=>openKit(false)}/>}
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
function Shell({shell,panel}){
  const [settings,show]=useState(false)
  const [open,toggle]=useState(()=>window.innerWidth>760&&get('itemPanelOpen',true))
  useLayoutEffect(()=>{
    if(shell.view!=='items')return
    const media=matchMedia('(max-width:760px)')
    const adapt=()=>toggle(!media.matches&&get('itemPanelOpen',true))
    media.addEventListener('change',adapt)
    return ()=>media.removeEventListener('change',adapt)
  },[shell.view])
  const itemPanel={open,setOpen(value){
    toggle(value)
    if(window.innerWidth>760)set('itemPanelOpen',value)
  }}
  return <>
    {createPortal(<Header {...shell} controls={panel} settings={settings} show={show} itemPanel={itemPanel}/>,$('#header'))}
    {shell.view==='home'&&createPortal(<Planner key={shell.map.id} {...shell}/>,$('#root'))}
    {(shell.view==='quests'||shell.view==='items')&&createPortal(<ProgressHub view={shell.view}
      api={{...shell.api,settings:()=>show(true),itemPanel}}/>,$('#root'))}
    {panel&&createPortal(<Panel {...panel} editReserve={()=>show('reserve')}/>,$('#side'))}
    {panel?.goal&&<GoalDialog {...panel} changeMap={shell.changeMap}/>}
  </>
}
function commit(){
  flushSync(()=>root.render(<MantineProvider theme={theme} forceColorScheme="dark">
    {shell&&<Shell shell={shell} panel={panel}/>}
  </MantineProvider>))
}
export function renderShell(props){shell=props;commit()}
export function renderPanelUI(props){panel=props;commit()}
export function clearView(){shell=panel=null;commit();$('#root').replaceChildren()}

