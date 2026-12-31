import {english,accessLabel} from './i18n.js'

const tr=(ru,en)=>english?en:ru
const flare='6217726288ed9f0845317459'
const climb=['5c0126f40db834002a125382','5c12688486f77426843c7d32']
const gps='6b0c1d4a64f2b83e5e03d3f8'
const icebreaker={items:['6a8c4c7999baf8bd5802f7fe']}
const lab={cards:['5c94bbff86f7747ee735c08f']}

// Indices reference the map's physical controls and doors, never loose key
// spawns. Order is significant. See docs/extraction-requirements.md.
const switchAt=(index,ru,en)=>({access:'switches',index,ru,en})
const door=index=>({access:'keys',index})
const car=fee=>({fee,uncertain:true})
const signal={items:[flare]}
const coop={coop:true}
export const extractionRules={
  interchange:{
    car:car(150),coop,river:signal,
    safe:{steps:[
      switchAt(0,'Подать питание на ТЭЦ','Restore power at the power station'),
      switchAt(3,'Применить #11SR в Burger Spot','Swipe #11SR at Burger Spot'),
      switchAt(4,'Закрыть дверь безопасной комнаты','Close the saferoom door')
    ],keys:[11],reader:1}
  },
  lab:{
    hangar:{steps:[switchAt(0,'Открыть ворота ангара','Open hangar gate')]},
    parking:{steps:[switchAt(1,'Открыть ворота парковки','Open parking gate')]},
    sewer:{steps:[switchAt(6,'Откачать воду из коллектора','Drain the sewer')]},
    cargo:{steps:[switchAt(5)]},
    main:{steps:[switchAt(4)]},
    medical:{steps:[switchAt(3)]}
  },
  factory:{
    'exit-4b93f765fc':{steps:[door(0)]},
    'exit-f261d229a5':{steps:[door(1)]},
    'exit-99c2f21880':{steps:[door('gate0')]},
    'exit-51efd2aabf':{inRaid:'675aaaf674a7619a5304c233'},
    'transit-14':lab
  },
  customs:{
    'exit-d2cefbb74b':{uncertain:true},
    'exit-457b313c6c':coop,
    'exit-1dd5cede4f':signal,
    'exit-3f7e27d7ba':{steps:[switchAt(0),door(34)]},
    'exit-f4cdf3dbe5':{items:[gps]},
    'exit-19695d05e0':car(150),
    'exit-c1e0123c42':{inRaid:'675aaab74bca0b001d02f356'},
    'exit-cdae9cc1c4':{inRaid:'675aaab74bca0b001d02f356'}
  },
  woods:{
    'exit-66f71d2b38':{uncertain:true},
    'exit-5e2529edb8':{items:[gps]},
    'exit-d71465c843':signal,
    'exit-c89cb62078':{steps:[door(1)],uncertain:true},
    'exit-ab12f6c1f4':coop,
    'exit-5c838439af':{inRaid:'675aaa9a3107dac100063331'},
    'exit-7fc08de080':car(150)
  },
  lighthouse:{
    'exit-a2f8464f5b':{items:climb},
    'exit-147a3f816c':{inRaid:'675aaa8f7f3c962069072b27'},
    'exit-2c1d67e0a4':coop,
    'transit-51':icebreaker
  },
  shoreline:{
    'exit-f7da3681df':{items:climb},
    'exit-eeddbe9a84':{items:climb},
    'exit-40f2f8a829':coop,
    'exit-ef41c42e56':{items:[gps]},
    'exit-aef6de6ce5':{uncertain:true},
    'exit-e9f00531aa':{inRaid:'675aab0d6b6addc02a08f097'},
    'exit-0809aa45bd':car(200),
    'transit-43':{steps:[door(32)],cards:['679b9819a2f2dd4da9023512']},
    'transit-51':icebreaker
  },
  reserve:{
    'exit-1cef4b3cdf':{inRaid:'675aaa003107dac10006332f'},
    'exit-c22a209b9f':{items:climb},
    'exit-b166214093':{steps:[switchAt(1),switchAt(2)]},
    'exit-819ea4a9c6':{steps:[switchAt(0)]},
    'exit-c5ec07b1e9':coop
  },
  'streets-of-tarkov':{
    'exit-85a39576dc':coop,
    'exit-d93214582e':signal,
    'exit-dfe286a04c':{uncertain:true},
    'exit-503af4b685':{inRaid:'675aaae1dcf102478202c537'},
    'exit-f71570c07f':car(200),
    'transit-5':lab
  },
  'ground-zero':{
    'exit-d36aaa1e03':coop,
    'exit-c0be13ca1d':{inRaid:'675aaae75a3ab8372d0b02a7'},
    'exit-22f281b913':signal,
    'exit-b12fdc2e9b':car(100)
  },
  'the-labyrinth':{
    'exit-8fd7a20a58':{steps:[door('ariadne')]}
  },
  icebreaker:{
    'exit-9bf65c4c24':{items:[flare],fee:2400}
  },
  'end-of-the-line':{
    'exit-40a2db97ab':{steps:[switchAt(0)]},
    'exit-e7b016f030':{inRaid:'6b1054ec890e372afd0ae56f'}
  }
}

// Missing from the imported lock layer. Use the door threshold on each
// floor plan and reuse the map's regular controls, photos and route logic.
const extraDoors={
  factory:['gate0','Ключ от выхода с Завода','Factory emergency exit key',70,556,1],
  'the-labyrinth':['ariadne','Ключ с меткой Ариадны','Ariadne symbol key',169,313,0]
}
export function addExitDoors(map){
  // The upstream Customs snapshot repeats the ZB-1013 power switch on
  // every extract, including Scav exits and the vehicle.
  if(map.id==='customs')for(const exit of map.exits){
    if(exit.id!=='exit-3f7e27d7ba')exit.tip=exit.tip?.replace(/ · (?:Нужно активировать переключатель|Activate the switch)$/,'')
  }
  const entry=extraDoors[map.id]
  if(!entry)return
  const [id,ru,en,x,y,floor]=entry
  const index=map.keys.findIndex(row=>row[1]===x&&row[2]===y&&row[3]===floor)
  if(index>=0)return index
  const row=[tr(ru,en),x,y,floor,id==='ariadne'?tr('Ключ с меткой Ариадны нужно добыть в рейде.','Find the Ariadne symbol key during the raid.'):tr('Запертая дверь у ворот 0.','Locked door at Gate 0.')]
  if(english)row.sourceName=ru
  return map.keys.push(row)-1
}

export function exitLabel(map,exit){
  const rule=extractionRules[map.id]?.[exit.id]
  if(rule?.coop)return exit.name.replace(/\s*\((?:совм\.?|co-?op)\)$/i,'')+tr(' (совм.)',' (co-op)')
  return exit.name+(rule?.uncertain?' (50/50)':'')
}

export function exitActions(map,exit){
  const steps=extractionRules[map.id]?.[exit.id]?.steps||[]
  return steps.map((step,n)=>{
    const {access,ru,en}=step,index=typeof step.index==='string'?addExitDoors(map):step.index
    const [label,x,y,floor,hint]=map[access][index]
    const key=access==='keys',accessName=accessLabel(label)
    const name=ru?tr(ru,en):key?tr('Открыть дверь','Unlock door')+' · '+accessName:accessName
    const tip=[exit.name,hint].filter(Boolean).join(' · ')
    return {id:'access-'+exit.id+'-'+n,name,x,y,floor,tip,access,index,accessName,exitAction:true,
      icon:key?'key-round':'zap',color:key?'gold':'orange'}
  })
}
