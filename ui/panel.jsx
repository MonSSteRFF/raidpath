import {visibleExit,exitGroup,spawnLayer} from './layers.js'
import {Fragment,useState} from 'react'
import {Button,Checkbox,UnstyledButton as Plain,NativeSelect,Tabs,Switch,Tooltip,Popover} from '@mantine/core'
import {floorLabel,goals} from './shared.js'
import {duration} from './pace.js'
import {squad} from './zones.js'
import {Icon,Small,Search,Choices,useQuestSearch,Selected,Objective,Counter,RouteToggle} from './quests.jsx'

export function Floors({map,action,route,hiddenSheets}){
  if(map.floors.length===1)return null
  const floors=['Все этажи',...map.floors].map((s,i)=>({value:i?String(i-1):'all',label:i===1&&map.id==='interchange'?'Паркинг':s}))
  if(map.id==='icebreaker')floors.shift()
  const many=map.floors.length>5
  const count=map.floors.length-(hiddenSheets?.size||0)
  return <div id="floors" className={'tools'+(many?' many':'')} role="group" aria-label="Этажи">
    <NativeSelect id="floorChoice" aria-label="Этаж" data={[...floors,{value:'split',label:'Рядом'}]} onChange={e=>action('floor',e.currentTarget.value)}/>
    {!many&&floors.map(f=><Plain key={f.value} data-action="floor" data-id={f.value}>
      {!map.estimated&&route?.segments.some(seg=>seg.floor===Number(f.value))&&<i className={'line'+f.value}/>}
      {f.label}
    </Plain>)}
    <Plain data-action="floor" data-id="split" title="Показать этажи рядом">Рядом</Plain>
    <select id="sheetColumns" title="Столбцы · потяни границы между картами" aria-label="Столбцы карт">
      {Array.from({length:count},(_,i)=><option key={i} value={i+1}>{i+1} × {Math.ceil(count/(i+1))}</option>)}
    </select>
  </div>
}
function SheetPicker({map,hiddenSheets}){
  const [opened,setOpen]=useState(false)
  const count=map.floors.length-hiddenSheets.size
  return <Popover position="bottom-end" opened={opened} onChange={setOpen} trapFocus shadow="md" width={252}>
    <Popover.Target>
      <Plain className="sheetPicker tool" aria-label="Видимые этажи" title="Выбрать этажи для показа рядом" onClick={()=>setOpen(!opened)}>
        <Icon name="layers" size={16}/><span>{count}/{map.floors.length}</span>
      </Plain>
    </Popover.Target>
    <Popover.Dropdown className="sheetMenu">
      <div className="between">
        <b>Видимые этажи</b>
        <Plain className="link" data-action="sheet" data-id="all" onClick={()=>setOpen(false)} disabled={!hiddenSheets.size}>Показать все</Plain>
      </div>
      {map.floors.map((name,i)=>{
        const shown=!hiddenSheets.has(String(i))
        return <Plain className="sheetOption" role="checkbox" key={i} data-action="sheet" data-id={i}
          aria-checked={shown} disabled={shown&&count===1}>
          <Checkbox.Indicator size="xs" checked={shown} color="var(--accent)" iconColor="#151a19"/>
          {name}
        </Plain>
      })}
    </Popover.Dropdown>
  </Popover>
}
export function Zoom({map,locked=true,hiddenSheets,heat=false}){
  const label=locked?'Этажи двигаются и масштабируются вместе. Нажми, чтобы управлять каждым отдельно.':'Этажи двигаются отдельно. Нажми, чтобы выровнять их по последнему активному этажу.'
  return <>
    {map.floors.length>1&&hiddenSheets&&<SheetPicker {...{map,hiddenSheets}}/>}
    <Tooltip label="Опасность в PvE. От зелёного к красному риск растёт. Учитываются боты и открытые участки." position="bottom" multiline w={240} withArrow openDelay={200}>
      <Plain className="tool heatToggle" data-action="heat" aria-label="Тепловая карта PvE" aria-pressed={heat}>
        <Icon name="flame" size={17}/>
      </Plain>
    </Tooltip>
    <Tooltip label={label} position="bottom" multiline w={240} withArrow openDelay={200} events={{hover:true,focus:true,touch:false}}>
      <Plain className="sheetLock tool" data-action="sheetLock" aria-label="Синхронизация этажей" aria-pressed={locked}>
        <Icon name={locked?'lock-keyhole':'lock-keyhole-open'} size={17}/>
      </Plain>
    </Tooltip>
    {[['minus','minus','Отдалить'],['plus','plus','Приблизить'],['fit','locate-fixed','Вписать карту'],['full','maximize','На весь экран']]
      .map(([action,icon,label])=><Small className="tool" key={action} {...{action,icon,label}} size={34}/>)}
  </>
}
function Quests({map,chosen,done,counts,completed,expanded,hidden,skipped}){
  const state=useQuestSearch(map.quests.filter(q=>!chosen.includes(q)),completed)
  const {filter,quests}=state
  return <>
    <div className="questBrowse">
      <Search state={state} placeholder="Поиск среди доступных"/>
      <div className="available" aria-label="Доступные квесты">
        <Choices compact {...{quests,filter,done,counts,completed}}/>
        {!quests.length&&<p className="caption">{state.hiddenCount?'Все найденные квесты выполнены':filter?'Квесты не найдены':'Все квесты выбраны'}</p>}
      </div>
    </div>
    <div className="grip y questDivider" role="separator" aria-orientation="horizontal" aria-label="Высота списка квестов" tabIndex={0} title="Потяни, чтобы изменить высоту. Двойной щелчок — сброс."/>
    <div className="sideHead selectedTitle"><h3>В рейде <span className="count">{chosen.length}</span></h3>
      {!!chosen.length&&<Plain data-action="hideAll" className="link">{hidden.size?'Показать все':'Скрыть все'}</Plain>}
    </div>
    <div className="sideScroll picked" aria-label="В рейде">
      {chosen.map(q=><Selected key={q.id} {...{q,map,done,counts,completed,expanded,hidden,skipped}}/>)}
    </div>
  </>
}
function Filters({groups,openGroups,map:m,on,spawns,mutedKeys,bossNames,shownBosses}){
  return <div className="sideScroll filters">
    {groups.map(({id,name,rows,keys})=>{
      const open=openGroups.has(id)
      const active=keys.filter(key=>on.has(key)).length
      const all=active===keys.length&&!(keys.includes('keySpawns')&&mutedKeys.size)
        &&(!keys.includes('bosses')||shownBosses.size===bossNames.length)
      return <section className="filterGroup" key={id}>
        <div className="filterHeading">
          <Plain className="filterTitle" data-action="section" data-id={id} aria-expanded={open} aria-controls={'filters-'+id}>
            <Icon name={open?'chevron-down':'chevron-right'} size={16}/>
            {name}<small>{active} / {keys.length}</small>
          </Plain>
          <div className="filterToggle" role="group" aria-label={name}>
            <Plain data-action="groupOn" data-id={id} disabled={!keys.length} aria-pressed={!!keys.length&&all}
              aria-label={'Включить всё · '+name} title={'Включить всё · '+name}>Вкл</Plain>
            <Plain data-action="groupOff" data-id={id} disabled={!keys.length} aria-pressed={!active}
              aria-label={'Выключить всё · '+name} title={'Выключить всё · '+name}>Выкл</Plain>
          </div>
        </div>
        <div id={'filters-'+id} hidden={!open}>
          {rows.map(({key,label,icon,color,count,available})=>{
            const checked=available&&on.has(key)
            return <Fragment key={key}>
              <Plain className="layerRow" data-action="layer" data-id={key} role="switch" aria-checked={checked} disabled={!available}>
                <span className={color}><Icon name={icon} size={16}/></span>{label}
                {!available?<small>нет данных</small>:key==='bosses'&&bossNames.length>1?
                  <small>{shownBosses.size} / {bossNames.length}</small>:count?<small>{count}</small>:null}
                <Switch checked={checked} readOnly size="xs" color="var(--accent)" tabIndex={-1} aria-hidden="true"/>
              </Plain>
              {key==='scav'&&m.exits.some(p=>p.side==='shared')&&<p className="caption">Голубые выходы доступны обеим сторонам. Проверь условия выхода.</p>}
              {key==='bosses'&&bossNames.length>1&&<div className="spawnList bossList">{bossNames.map(boss=>
                <Plain key={boss} role="switch" aria-checked={shownBosses.has(boss)} data-action="boss" data-id={boss}>
                  <span>{boss}{boss==='The Goons'&&<small>{squad}</small>}</span>
                </Plain>)}</div>}
              {key==='keySpawns'&&checked&&<div className="spawnList">{spawns.map(([label,places],i)=>
                <Plain key={label} role="switch" aria-checked={!mutedKeys.has(spawnLayer(i))} data-action="keySpawn" data-id={spawnLayer(i)}>
                  <span>{label}</span><small>{places.length}</small>
                </Plain>)}</div>}
              {key==='keys'&&checked&&<details className="doorList"><summary>Ключи по этажам</summary>
                {m.keys.map(([name,,,f],i)=><Plain key={i} data-action="door" data-id={i}>{m.floors[f]} · {name}</Plain>)}
              </details>}
              {key==='transits'&&checked&&m.exits.filter(p=>p.transit).map(p=>
                <Plain key={p.id} className="link transitLink" data-action="transit" data-id={p.id}><Icon name="locate-fixed" size={14}/>{p.name}</Plain>)}
            </Fragment>
          })}
        </div>
      </section>
    })}
  </div>
}
function Route({map,route,chosen,custom,start,finish,pending,counts,skipped,omitted,action,graphReady,on,chapter,done,finished}){
  const guide=chosen.find(q=>q.chapters)
  return <div className="sideScroll routeBody">
    {guide&&<NativeSelect label="Борей · этап прохождения" id="raidChoice" value={String(chapter)} onChange={e=>action('chapter',e.currentTarget.value)}
      data={guide.chapters.map((name,i)=>({value:String(i+1),label:(i+1)+'. '+name+(guide.points.every(p=>p.chapter!==i+1||done.has(p.id))?' · готово':'')}))}/>}
    <div className="sideHead"><h3>Старт и выход</h3></div>
    <div className="startRow">
      <Button variant="default" fullWidth disabled={!graphReady} data-action="start">{start?'Изменить старт':'Указать старт'}</Button>
      {start&&<Small action="unset" label="Убрать старт" icon="x"/>}
    </div>
    <NativeSelect id="exit" aria-label="Завершить у выхода или перехода" value={finish?.id||''} onChange={e=>action('exit',e.currentTarget.value)}>
      <option value="">Без выхода</option>
      {Object.entries(exitGroup).map(([side,label])=>{
        const exits=map.exits.filter(e=>e.side===side&&(visibleExit(e,on)||e===finish))
        return exits.length?<optgroup key={side} label={label}>{exits.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>:null
      })}
    </NativeSelect>
    {!!route&&<>
      <div className="caption">{!pending.length?(omitted.length?'Нет оставшихся целей на пути':'Все цели выполнены'):route.distance===0?'Укажи старт или выход, чтобы рассчитать путь':goals(pending.length)+' · '+(route.guided?(guide?'Борей · этап '+chapter:'Билет · южный обход'):route.safe?'С обходом опасных зон PvE':route.exact===false?'Приближённый порядок':map.estimated?'Порядок по расстоянию':'Кратчайший путь по схеме')}</div>
      <div className="stepList" key={chapter}>{route.steps.map((s,i)=>{
        if(!s.stop)return <Plain className={'stairStep'+(finished(s.target)?' completed':'')} key={i} data-action="step" data-id={i}>
          <Icon name={s.to>s.floor?'arrow-up':'arrow-down'} size={16}/> {map.stairs[s.stairs][6]} → {map.floors[s.to]}
        </Plain>
        const p=s.stop,q=chosen.find(t=>t.id===p.q),checked=finished(p)
        return <Fragment key={i}>
          <div className={'routeStep'+(p.custom?' own':'')+(checked?' completed':'')}>
            <Plain data-action="step" data-id={i}><strong>{s.number}</strong>
              <span>{p.name}<small>{p.stage!=null?p.tip:floorLabel(map,p)+(q?' · '+q.name:p.custom?' · Моя точка':'')}</small></span>
            </Plain>
            {p.custom&&<Small action="editPoint" id={p.id} label="Изменить точку" icon="sliders-horizontal"/>}
            {(p.q||p.custom)&&<Plain className="stepCheck" role="checkbox" aria-checked={checked} aria-label={'Выполнено · '+p.name}
              data-action={p.custom?'togglePoint':'done'} data-id={p.id}>
              <Checkbox.Indicator size="sm" checked={checked} color="var(--completed)" iconColor="#101619"/>
            </Plain>}
            {(p.q||p.custom)&&<RouteToggle {...{p,skipped}}/>}
          </div>
          <Counter {...{p,counts}}/>
        </Fragment>
      })}</div>
      <div className="grip y routeDivider" role="separator" aria-orientation="horizontal" aria-label="Высота списка маршрута" tabIndex={0} title="Высота списка маршрута · Двойной щелчок — сброс"/>
    </>}
    {!!omitted.length&&<section className="excludedStops" aria-label="Вне маршрута">
      <div className="sideHead"><h3>Вне маршрута <span className="count">{omitted.length}</span></h3></div>
      {omitted.map(p=><Plain key={p.id} className="addStop" data-action="skip" data-id={p.id}
        aria-label={'Вернуть в маршрут · '+p.name}>
        <span><s>{p.name}</s>{p.limit?' · '+counts[p.id]+'/'+p.limit:''}</span>
        Вернуть
      </Plain>)}
    </section>}
    <div className="sideHead customHead"><h3>Мои точки <span className="count">{custom.length}</span></h3>
      <Plain className="link" disabled={!graphReady} data-action="pickPoint">Добавить</Plain></div>
    {custom.map(p=><Objective key={p.id} {...{p,map,skipped}}>
      <Small action="editPoint" id={p.id} icon="sliders-horizontal" label="Изменить точку"/>
      <Small action="deletePoint" id={p.id} icon="trash-2" label="Удалить точку"/>
    </Objective>)}
    {!custom.length&&<p className="caption">Нажми ПКМ на карте, чтобы добавить остановку.</p>}
    {route&&<p className="hint">Проверь ключи и доступность выхода в рейде. На схеме нет мелких преград.</p>}
  </div>
}

export function Panel(props){
  const {tab,map,pending,routing,time,meters,profile,route,pace,chosen,done,graphReady}=props
  return <>
    <Tabs value={tab} color="var(--accent)" keepMounted={false} className="mapTabs">
      <Tabs.List grow>
        {[['filters','Фильтры'],['quests','Квесты'],['steps','Маршрут']].map(([value,label])=>
          <Tabs.Tab key={value} value={value} data-action="routeTab" data-id={value}>{label}</Tabs.Tab>)}
      </Tabs.List>
      <Tabs.Panel value="quests" className="questPanel"><Quests {...props}/></Tabs.Panel>
      <Tabs.Panel value="filters"><Filters {...props}/></Tabs.Panel>
      <Tabs.Panel value="steps"><Route {...props}/></Tabs.Panel>
    </Tabs>
    <div className="sideBottom">
      {tab==='steps'&&<NativeSelect id="routeStyle" className="routeStyle" aria-label="Тип маршрута"
        value={props.mode} onChange={e=>props.action('mode',e.currentTarget.value)}
        data={[{value:'short',label:'Самый короткий'},{value:'safe',label:'Самый сейвовый'}]}/>}
      {time&&<Plain className="tripStats" data-action="pace" aria-haspopup="dialog" title="Расчёт времени и настройки темпа">
        <span className="between"><span className="distance">{meters}</span><strong className="travelTime">≈ {duration(time.seconds)}</strong></span>
        <span className="between"><span>{profile}</span><span>{pace.reserve?'С запасом '+duration(time.budget):'Настроить темп'}</span></span>
      </Plain>}
      {route&&(route.safe||map.estimated)&&<p className="routeWarning">{route.direct||route.approach?'Линия доходит до ближайшего известного прохода.':route.safe?(route.guided?'Порядок этапов сохранён. Риск PvE учтён на свободных участках.':'Риск PvE оценён по карте. Боты могут перемещаться.'):'Путь примерный. Учитывай закрытые двери и условия переходов.'}</p>}
      {!routing&&!pending.length&&chosen.some(q=>q.points.some(p=>p.unlocated&&!done.has(p.id)))&&<p className="hint">У некоторых целей нет координат. Добавь свои точки на карте.</p>}
      {!routing&&<div className="between"><span>Целей в маршруте</span><strong>{pending.length}</strong></div>}
      {routing&&tab!=='steps'?<Button fullWidth size="md" className="mainAction" data-action="routeTab" data-id="steps">К маршруту · {goals(pending.length)}</Button>:
        <Button fullWidth size="md" className={routing?'':'mainAction'} variant={routing?'default':'filled'} data-action="route"
          disabled={!routing&&(!pending.length||!graphReady)}>{routing?'Закрыть маршрут':'Построить маршрут'}</Button>}
    </div>
  </>
}

