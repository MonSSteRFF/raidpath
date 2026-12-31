import {txt} from './i18n.js'
import {project} from './projection.js'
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
export function drawLabels(ctx,map,floor,zoom,tx,ty,split){
  const n=floor==='all'?map.main:Number(floor)
  const list=(labels[map.base==='the-lab'?'lab':map.id]?.[n]||[]).slice()
  if(map.id==='interchange')list.push(...outside)
  const extras=map.labels.filter(([name,x,y,f])=>(f===n||f==null&&(n===map.main||map.id==='shoreline'&&/крыло|Админкорпус/.test(name)))&&!list.some(([s,u,v])=>s.toLowerCase()===name.toLowerCase()||Math.hypot(u-x,v-y)<11))
  ctx.save()
  ctx.lineJoin='round'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.strokeStyle='#1b2225'
  ctx.lineWidth=Math.min(1.9*zoom,3)
  function label(name,x,y,size,color,font,angle=0){
    name=txt(name)
    ctx.save()
    const [u,v]=project(map,x,y)
    ctx.translate(u*zoom+tx,v*zoom+ty)
    if(angle)ctx.rotate(angle*Math.PI/180)
    ctx.font=`600 ${Math.min(size*zoom,18)}px ${font},sans-serif`
    if(font==='Oswald'&&size>=10)ctx.letterSpacing='.05em'
    ctx.fillStyle=color
    ctx.strokeText(name,0,0)
    ctx.fillText(name,0,0)
    ctx.restore()
  }
  for(const [i,[name,x,y,large]] of list.entries()){
    if(large)label(name,x,y,map.id==='lab'?10:14,'#e2ebeb','Oswald')
    else if(outside.some(p=>p[0]===name)){
      if(!split||n===0)label(name,x,y,10,'#aeb9ad','Oswald')
    }else if(zoom>2.25||i%2===0)label(name,x,y,7,'#d6dfe0','Golos')
  }
  const size=map.id==='icebreaker'?Math.max(4,Math.min(9,12/zoom)):map.id==='end-of-the-line'?(n===0?10:3.3):list.length?3.5:Math.max(4,Math.min(...(map.bounds?.[n]?.slice(2)||[map.width,map.height]))/56)
  // Labels sharing a quest marker keep a fixed screen clearance at any zoom.
  if(!list.length||zoom>2.25)for(const [name,x,y,,,rotation,offset=0] of extras)
    label(name,x,y+offset/zoom,size,list.length?'#d1dbd7':'#f4f3df',list.length?'Oswald':'Golos',rotation)
  ctx.restore()
}
