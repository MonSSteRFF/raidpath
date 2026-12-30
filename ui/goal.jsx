import {useState} from 'react'
import {Button,Checkbox,Modal} from '@mantine/core'
import {floorLabel} from './shared.js'
import {Counter,Small,Wiki} from './quests.jsx'
import {photosFor} from './photos.js'

function Gallery({frames,name}){
  const [index,select]=useState(0)
  const [failed,fail]=useState(false)
  const [file,caption]=frames[index]
  function move(delta){
    fail(false)
    select((index+delta+frames.length)%frames.length)
  }
  return <figure className="goalPhoto" onKeyDown={e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      move(e.key==='ArrowLeft'?-1:1)
    }
  }}>
    {failed?<p role="status">Не удалось загрузить снимок. Открой страницу задания в вики.</p>:
      <img key={file} src={'./assets/quest-'+file+'.webp'} alt={name+' · '+caption} onError={()=>fail(true)}/>}
    <figcaption className="between">
      <span aria-live="polite">{caption}</span>
      {frames.length>1&&<div className="flex">
        <Small label="Предыдущий снимок" icon="chevron-left" onClick={()=>move(-1)}/>
        {index+1} / {frames.length}
        <Small label="Следующий снимок" icon="chevron-right" onClick={()=>move(1)}/>
      </div>}
    </figcaption>
  </figure>
}

export function GoalDialog({map,goal:p,chosen,counts,skipped,action,finished,toggleDone}){
  const quest=chosen.find(q=>q.id===p.q)
  const frames=photosFor(map,p)
  const toggle=()=>p.custom?action('togglePoint',p.id):toggleDone(p.id)
  return <Modal opened centered onClose={()=>action('closeGoal')} classNames={{content:'goalDialog'}}
    title={p.name} size={frames.length?760:460} closeButtonProps={{'aria-label':'Закрыть цель'}}>
    <div className="between goalMeta">
      <span>{quest?.name||'Моя точка'} · {floorLabel(map,p)}</span>
      {quest&&<Wiki q={quest}/>}
    </div>
    {!!frames.length&&<Gallery frames={frames} name={p.name}/>}
    {p.tip&&<p>{p.tip}</p>}
    <Counter {...{p,counts}}/>
    <div className="between goalFooter">
      <Checkbox label="Выполнено" checked={finished(p)} onChange={toggle} color="var(--completed)" iconColor="#101619"/>
      <Button variant="subtle" color="gray" data-action="skip" data-id={p.id}>
        {skipped.has(p.id)?'Вернуть в маршрут':'Убрать из маршрута'}
      </Button>
      {p.custom&&<Button variant="default" data-action="editPoint" data-id={p.id}>Изменить</Button>}
      {map.floors.length>1&&<Button variant="default" onClick={()=>action('locateGoal')}>На карте</Button>}
    </div>
  </Modal>
}
