import {locations} from './poi.js'
const outside=[['ТЭЦ',111,238],['КАРТИНГ',206,648],['СЦЕНА',438,650],['КОНТЕЙНЕРЫ',801,547],['РАМПЫ',641,288],['БАШНЯ OLI',722,695],['БАШНЯ IDEA',91,525],['ЛАГЕРЬ ДИКИХ',470,784],['ШОССЕ',318,758],['СТОЯНКА',591,647]]
const labels={
  interchange:[
    [['ПАРКИНГ A',238,510,1],['ПАРКИНГ B',360,525,1],['ПАРКИНГ C',533,474,1],['ПАРКИНГ D',633,496,1]],
    [['IDEA',222,416,1],['ГОШАН',424,352,1],['OLI',635,439,1],['tRend',316,543],['Книгоед',335,430],['Dino Clothes',353,573],['МЧС',370,494],['KOSTIN',370,444],['BIZARRO',370,404],['VIKING',410,536],['Mantis',410,489],['The National',447,536],['Brutal',447,488],['KIBA',455,453],['ADIK',476,495],['Top Brand',500,574],['Rasmussen',510,495],['Avokado',511,433],['Техно',537,540],['DOM',536,480],['German',404,454],['Главный вход',422,602]],
    [['Tarkovstar',319,549],['Eastland',320,502],['Арена',340,551],['ТАРЗДРАВ',343,533],['МЕБЕЛЬ МК',343,496],['Burger Spot',370,444],['McDaniels',387,550],['Tarducks',407,544],['Coffee Joy',407,521],['ПУШКИН',396,437],['Underway',447,455],['Burger House',457,547],['Музей истории',482,492],['Papillon',501,574],['Figaro',511,495],['АПТЕКА',534,551],['SARA',534,532],['TECHLIGHT',541,573]]
  ],
  lab:[
    [['БЛОК УПРАВЛЕНИЯ',295,117,1],['Генераторная',247,82],['Тоннель',312,220],['Склад',474,214],['Коллектор',530,436],['Сервисный коридор',170,523]],
    [['ПАРКОВКА',121,181,1],['ЗОНА ОТДЫХА',320,182,1],['СКЛАД',563,371,1],['РАБОЧАЯ ЗОНА',327,375,1],['Медблок',227,510],['Карантин',301,464],['Лекторий',465,234],['Спортзал',451,178],['Приёмная',322,63],['Переговорная',238,483],['Серверная',427,477],['Купол',226,367],['Испытания',424,307]],
    [['Конференц-зал',323,172],['ОХРАНА',384,114,1],['Кафетерий',451,187],['Диспетчерская',501,359],['Офис управляющего',322,358],['Стерильная зона',239,481],['Санитар',345,466],['Серверная',431,459],['Администрация',258,84]]
  ]
}
export function drawLabels(map,floor){
  const n=floor==='all'?map.main:Number(floor)
  const list=(labels[map.base==='the-lab'?'lab':map.id]?.[n]||[]).slice()
  if(map.id==='interchange')list.push(...outside)
  const extras=map.labels.filter(([name,x,y,f])=>(f===n||f==null&&(n===map.main||map.id==='shoreline'&&/крыло|Админкорпус/.test(name)))&&!list.some(([s,u,v])=>s.toLowerCase()===name.toLowerCase()||Math.hypot(u-x,v-y)<11))
  return list.map(([name,x,y,large])=>`<text class="${large?'store':outside.some(p=>p[0]===name)?'outside':'room'}" x="${x}" y="${y}">${name}</text>`).join('')+
    extras.map(([name,x,y,,,rotation=0])=>`<text class="${list.length?'extra':'region'}" transform="translate(${x} ${y}) rotate(${rotation})" style="font-size:min(var(--label-size),${map.reference?(n===0?8:3.1):list.length?3.5:Math.max(4,Math.min(...(map.bounds?.[n]?.slice(2)||[map.width,map.height]))/72)}px)">${name}</text>`).join('')
}
function bitmap(name,attr=''){
  return `<image href="./assets/${name}.webp" preserveAspectRatio="none" ${attr}/>`
}
function drawingFor(m){
  if(m.base==='the-lab'){
    const w=175/.575*3
    return m.art.map((img,i)=>bitmap(img,`data-floor-image="${i}" width="${w}" height="${w}" x="${(451-281.2/.575)*3}" y="${(291-193.7/.575)*3}"`)).join('')
  }
  if(m.reference){
    const dots=Object.values(locations[m.id]).flat().map(([x,y,f])=>`<circle data-floor-image="${f}" cx="${x}" cy="${y}" r="1.25" fill="#93b3a5" opacity=".8"/>`).join('')
    return `<defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" stroke="#394042" fill="none"/></pattern></defs>
      <rect width="100%" height="100%" fill="url(#grid)"/>
      ${bitmap('Depot','data-ground="" width="756" height="644"')}${dots}`
  }
  const whole=`width="${m.width}" height="${m.height}"`
  const streets=m.base==='streets-of-tarkov',shore=m.base==='shoreline'
  // Shoreline SVG uses the surveyed resort bounds, not the full square of the satellite tile.
  const transform=shore?'x="16" y="279" width="1560" height="1033"':whole
  const overlay=i=>`data-floor-image="${i}" ${transform}`
  const base=streets?'StreetsOfTarkov_Ground_Level':m.art[m.main]
  if(m.base==='icebreaker')return m.art.map((img,i)=>bitmap(img,overlay(i))).join('')
  return bitmap(base,'data-ground="" '+whole)+
    (shore||streets?bitmap(shore?'Shoreline_First_Floor':'StreetsOfTarkov_First_Floor',overlay(m.main)):'')+
    m.art.map((img,i)=>i===m.main?'':bitmap(img,overlay(i))).join('')
}
export async function drawing(m){
  const start=`<svg class="planDrawing ${m.id}" width="${m.width}" height="${m.height}" viewBox="0 0 ${m.width} ${m.height}">`
  const end='<g class="labels"></g></svg>'
  if(m.id!=='interchange')return start+drawingFor(m)+end
  const txt=await (await fetch('./assets/Interchange.svg')).text()
  const svg=new DOMParser().parseFromString(txt,'image/svg+xml').documentElement
  const groups=[...svg.children].filter(g=>g.tagName==='g').slice(1)
  for(const [i,group] of groups.entries()){
    group.setAttribute('class','level level'+(i+1))
    group.setAttribute('transform','translate(0 1128) rotate(-90)')
  }
  const a=.23344884187488602,u=947/868,v=1128/1031
  const matrix=[0,-v/a/8,u/a/8,0,(442-129.91593049/a)*u,(433+149.4072588/a)*v].join(' ')
  const ground=bitmap(m.art[0],`class="level0" width="2048" height="2048" transform="matrix(${matrix})"`)
  const fixtures=['pc','supplies','weapons','drawers','meds'].flatMap(k=>locations.interchange[k]).filter(p=>p[2]>0)
  return start+ground+`<defs>
    <pattern id="lines" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="#222b2e"/><path d="M0 0V5" stroke="#313b3d" stroke-width="1"/></pattern>
    </defs>`+groups.map(g=>g.outerHTML).join('')+fixtures.map(([x,y,f])=>`<rect class="level${f}" x="${x-1}" y="${y-.6}" width="2" height="1.2" fill="#232b2e" stroke="#8b9899" stroke-width=".2"/>`).join('')+end
}
