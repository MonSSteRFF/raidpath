import {useState} from 'react'
import {Modal} from '@mantine/core'
import {english} from './i18n.js'
import {raidInventory} from './raidInventory.js'
import './Inventory.css'

const t=(ru,en)=>english?en:ru
const labels={
  keys:t('Ключи и ключ-карты','Keys and keycards'),
  bring:t('Предметы с собой','Bring into the raid'),
  money:t('Деньги на выход','Extraction fees'),
  out:t('Квестовые предметы на вынос','Quest items to extract')
}
function quantity(section,count){
  if(section==='money')return count.toLocaleString(english?'en':'ru')+' €'
  if(section==='keys')return count+' '+t('откр.',count===1?'use':'uses')
  return '×'+count
}
function Section({section,group}){
  const [selected,select]=useState(null)
  const {entries,total}=group
  const active=entries.find(item=>item.id===selected)||entries[0]
  return <section className="kitSection" data-section={section} aria-label={labels[section]}>
    <h3>{labels[section]}<span>{section==='money'?quantity(section,total):section==='keys'?entries.length:total}</span></h3>
    <div className="kitGrid">
      {!active&&<p>{t('Не требуется','None required')}</p>}
      {entries.map(item=><button key={item.id} type="button" className="kitItem"
        aria-label={item.name+' · '+quantity(section,item.count)} aria-pressed={item===active}
        style={{gridColumn:'span '+item.width,gridRow:'span '+item.height}}
        onMouseEnter={()=>select(item.id)} onClick={()=>select(item.id)} onFocus={()=>select(item.id)}>
        <img src={'./assets/item-'+item.id+'.webp'} alt={item.name} draggable={false}/>
        <span>{section==='money'?quantity(section,item.count):'×'+item.count}</span>
      </button>)}
    </div>
    {active&&<div className="kitInfo">
      <strong>{active.name} · {quantity(section,active.count)}</strong>
      {active.choice&&<p>{t('Один из допустимых вариантов','One of the accepted options')}</p>}
      {active.inRaid&&<p>{t('Найти в текущем рейде','Find during this raid')}</p>}
      <p>{active.sources.join(' · ')}</p>
    </div>}
  </section>
}

export function Inventory({map,points,exits,visited,onClose}){
  const kit=raidInventory(map,points,exits,visited,english)
  return <Modal opened centered onClose={onClose} size={804} title={t('Инвентарь рейда','Raid inventory')}
    closeButtonProps={{'aria-label':t('Закрыть инвентарь','Close inventory')}}>
    <div className="raidKit">
      {Object.keys(labels).map(section=><Section key={section} section={section} group={kit[section]}/>)}
    </div>
    <p className="kitNote">{map.name} · {t('Расчёт по оставшимся целям и выходам.','Based on remaining objectives and exits.')}
      {kit.money.total>0&&' '+t('Сумму оплаты уточни в рейде.','Check the fee in raid.')}</p>
  </Modal>
}
