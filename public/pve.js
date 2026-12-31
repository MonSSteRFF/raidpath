import {threats} from './threats.js'
import {extremeBoss} from './season-map.js'
import {locations} from './poi.js'
import {clearance} from './passages.js'
import {smoothStep} from './heat.js'

// Approximate PvE patrol and early encounter areas, not player start points.
// [floor, x, y, radius in metres, landmark]. See docs/pve.md.
const reports={
  factory:[[1,410,414,10,'Медпалатка'],[1,236,346,10,'Яма'],[1,175,250,11,'У офисов'],[3,138,260,8,'Главный офис']],
  customs:[[1,501,719,27,'Общежития'],[1,303,603,26,'Новая АЗС'],[1,508,440,30,'Крепость'],[1,920,446,33,'Красный склад'],[1,228,506,27,'Депо'],[1,632,559,28,'Старая стройка']],
  woods:[[0,1094,515,58,'Деревня'],[0,319,430,45,'Лагерь USEC'],[0,797,1140,52,'База МЧС'],[0,365,1030,47,'Хижина'],[0,599,902,58,'Лесопилка']],
  lighthouse:[[0,571,712,31,'Магазин'],[0,677,771,45,'Коттеджи'],[0,503,834,38,'Стройка'],[0,622,945,36,'Нижнее шале']],
  shoreline:[[1,709,1114,40,'АЗС'],[1,778,623,54,'Санаторий'],[1,392,787,42,'Коттеджи'],[1,736,873,35,'ГЭС'],[1,112,812,42,'Деревня']],
  reserve:[[1,160,218,28,'Вокзал'],[1,281,246,31,'Ангары К'],[1,360,360,30,'Король'],[1,415,426,27,'Пешки'],[0,363,374,20,'Бункер']],
  interchange:[[1,220,431,30,'IDEA'],[1,630,437,36,'OLI'],[1,430,352,36,'Гошан'],[0,679,262,32,'Погрузочная рампа'],[0,173,263,29,'Рампа IDEA'],[0,472,758,35,'Лагерь Диких']],
  lab:[[1,153,183,12,'Парковка'],[1,540,372,13,'Ангар'],[1,330,354,15,'Рабочая зона'],[2,444,437,9,'Галерея у серверной'],[2,205,296,9,'Западная галерея'],[0,317,526,14,'Лифт медблока'],[1,317,513,10,'Лифт медблока']],
  'ground-zero':[[1,270,269,23,'Тарбанк'],[1,316,441,24,'Накатани'],[1,354,143,24,'TerraGroup'],[1,204,154,21,'Винный магазин']],
  'streets-of-tarkov':[[1,180,653,30,'Конкордия'],[1,362,363,33,'Pinewood'],[1,456,259,30,'ТЦ Климова'],[1,222,230,33,'Кардинал'],[1,489,688,36,'Кинотеатр'],[1,109,421,26,'Школа']],
  'the-labyrinth':[[0,360,333,7,'Восточный сектор'],[0,101,58,7,'Северный сектор'],[0,327,386,7,'Южный сектор'],[0,41,270,7,'Западный сектор']],
  'end-of-the-line':[[0,426,166,18,'Северный тоннель'],[0,466,412,21,'Развязка у парковки'],[1,315,535,21,'Южная галерея'],[1,138,421,17,'Западная галерея']]
}
export function botZones(m){
  return (reports[m.id]||[]).map(([floor,x,y,r,name])=>({floor,x,y,radius:r*m.units,bot:true,
    name:'ЧВК-боты · '+name,icon:'shield-check',type:'minor',color:'violet',
    tip:'PvE · Предполагаемый район спавна или патруля. Боты перемещаются в течение рейда.'}))
}

// Local exposure independent of human traffic. Radii are in plan coordinates.
// Multiple ellipses let the perimeter and connecting corridors remain viable.
const hotspots={
  lab:[
    [1,324,354,145,116,.98],[1,324,205,114,106,.98],[1,322,277,79,91,.98],
    [2,324,354,145,116,.96],[2,324,205,114,106,.97],[2,322,277,79,91,.96],
    [2,222,228,60,101,.88],[2,214,317,54,93,.78],
    [0,317,526,71,55,.91],[1,317,520,59,46,.86],[2,317,519,52,43,.77]
  ],
  'streets-of-tarkov':[[1,254,594,52,61,.99],[1,319,589,31,76,.89],[1,226,550,48,18,.82],[1,192,603,42,19,.78],[1,230,640,48,20,.84]],
  lighthouse:[[0,582,365,155,145,.88],[0,502,550,81,49,.92],[0,525,619,43,113,.75]],
  reserve:[[1,277,243,64,42,.69],[0,348,369,56,35,.76]],
  factory:[[1,298,293,99,114,.73]],woods:[[0,597,891,176,145,.94]],
  customs:[[1,513,446,55,47,.88],[1,618,538,48,50,.65]],
  shoreline:[[1,749,885,55,55,.81],[1,787,616,109,45,.75]],
  interchange:[[1,435,468,68,61,.83],[1,545,529,37,43,.71]],
  'ground-zero':[[1,249,288,30,87,.8],[1,245,371,34,59,.8]],
  terminal:[[0,228,304,75,60,.99],[0,132,297,48,51,.99],[0,411,361,68,60,.85],[0,362,413,72,48,.84],[0,356,678,64,21,.72]],
  'the-labyrinth':[[0,243,243,75,72,.72]],
  icebreaker:[[4,133,91,92,65,.9],[0,335,90,81,40,.8],[7,493,94,58,33,.8]],
  'end-of-the-line':[[0,284,352,92,69,.81],[4,332,429,50,53,.95],[2,359,422,56,43,.72]]
}
// Facing is an estimate from the adjacent approach, not weapon telemetry.
// An arc extends past the gunner, including the intersection outside LexOs.
const fire={
  'streets-of-tarkov':[[258,561,308,533,104],[242,619,205,651,95],[251,599,328,601,123],[249,581,189,557,79],[237,618,296,650,94]],
  lighthouse:[[471,550,515,681,208],[522,548,543,675,195],[579,269,556,440,212]],
  'ground-zero':[[221,402,249,311,150],[262,253,262,142,115]],
  customs:[[513,470,502,554,117],[638,558,775,580,172]]
}
// The same spawn can have both a generic scav category and a named role.
export function enemyLayers(m){
  const source=locations[m.id],guards=source.guards||[]
  const snipers=(m.id==='woods'?[[524,758,0]]:threats[m.id].snipers)
    .map(([x,y,z])=>[x,y,z,'Снайпер'])
  const division=guards.filter(p=>p[3]==='Black Division')
  const special=new Set([...snipers,...division].map(p=>p.slice(0,3).join()))
  const scavs=source.scavs?.filter(p=>!special.has(p.slice(0,3).join()))
  return {...source,scavs,snipers,division,guards:guards.filter(p=>p[3]!=='Black Division')}
}

function inside(ring,x,y){
  let yes=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))yes=!yes
  }
  return yes
}
export function decode(bits,size){
  const bytes=atob(bits)
  const walk=new Uint8Array(size)
  for(let i=0;i<size;i++)walk[i]=bytes.charCodeAt(i>>3)>>(i&7)&1
  return walk
}

// Generate one field per requested floor. Rendering and search read exactly
// the same values. A hidden layer has no influence on the estimated risk.
export function dangerModel(m,geometry){
  const cache=new Map(),data=threats[m.id],poi=enemyLayers(m)
  function field(f){
    if(cache.has(f))return cache.get(f)
    const {w,h,walk,edges}=geometry(f)
    const dx=m.width/w,dy=m.height/h
    const values=new Float32Array(w*h)
    const cover=clearance(w,edges||walk)
    for(let i=0;i<values.length;i++)if(walk[i]){
      const meters=Math.max(0,cover[i]-1)*Math.min(dx,dy)/m.units
      values[i]=.05+.47*Math.min(1,meters/(m.units>1.5?6:20))
    }
    function stamp(x,y,rx,ry,value){
      const l=Math.max(0,Math.floor((x-rx)/dx)),r=Math.min(w-1,Math.floor((x+rx)/dx))
      const t=Math.max(0,Math.floor((y-ry)/dy)),b=Math.min(h-1,Math.floor((y+ry)/dy))
      for(let j=t;j<=b;j++)for(let i=l;i<=r;i++){
        const k=i+j*w
        if(!walk[k])continue
        const u=(i+.5)*dx,v=(j+.5)*dy
        const score=value(u,v,Math.hypot((u-x)/rx,(v-y)/ry))
        if(score>0)values[k]=Math.max(values[k],Math.min(Math.max(1,score),score+.08*values[k]))
      }
    }
    function spot(x,y,rx,ry,peak,core=.2){
      stamp(x,y,rx,ry,(_,__,d)=>peak*smoothStep((1-d)/(1-core)))
    }
    const footprint=(ring,amount,fade)=>{
      const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
      const x=Math.min(...xs),y=Math.min(...ys),a=(Math.max(...xs)-x)/2,b=(Math.max(...ys)-y)/2
      // Distance to the closest edge gives even a long or concave spawn a
      // continuous perimeter. A centre-based ellipse leaves abrupt red corners.
      stamp(x+a,y+b,a+dx+fade,b+dy+fade,(u,v)=>{
        if(inside(ring,u,v))return amount
        let min=fade*fade
        for(let i=0,j=ring.length-1;i<ring.length;j=i++){
          const [sx,sy]=ring[j],vx=ring[i][0]-sx,vy=ring[i][1]-sy
          const t=Math.max(0,Math.min(1,((u-sx)*vx+(v-sy)*vy)/(vx*vx+vy*vy||1)))
          min=Math.min(min,(sx+t*vx-u)**2+(sy+t*vy-v)**2)
        }
        return amount*smoothStep(1-Math.sqrt(min)/fade)
      })
    }
    const outdoor=m.id==='interchange'?0:m.main
    for(const [key,r,peak] of [['scavs',19,.36],['raiders',25,.66],['guards',29,.73]]){
      for(const [x,y,z] of poi[key]||[])if(z===f){
        const radius=r*m.units*(m.units>1.5?.6:1)
        spot(x,y,radius,radius,peak)
      }
    }
    for(const p of botZones(m))if(p.floor===f)spot(p.x,p.y,p.radius*1.35,p.radius*1.35,.61,.45)
    for(const [z,x,y,a,b,peak] of hotspots[m.id]||[])if(f===z)spot(x,y,a,b,peak,.65)
    for(const [x,y,z] of poi.division)if(z===f)spot(x,y,33*m.units,33*m.units,.98,.46)
    const snipers=poi.snipers
    for(const [x,y,z] of snipers)if(f===outdoor||f===z)spot(x,y,96*m.units,96*m.units,.78,.28)
    for(const [x,y,z,gun] of data.guns)if(f===outdoor||f===z){
      const r=gun==='AGS'?49:34
      spot(x,y,r*m.units,r*m.units,m.id==='lighthouse'||m.id==='streets-of-tarkov'?.91:.49)
    }
    if(f===outdoor)for(const [x,y,u,v,r] of fire[m.id]||[]){
      const a=u-x,b=v-y
      stamp(x,y,r,r,(i,j,d)=>{
        const cos=((i-x)*a+(j-y)*b)/(Math.hypot(a,b)*r*d||1)
        // The cone has no defined direction at the muzzle. Blend it into
        // the emplacement's own circular hazard instead of drawing a seam.
        return smoothStep((cos-.6)/.3)*smoothStep((1-d)*2.8)*smoothStep(d*6)*.97
      })
    }
    for(const [boss,,z,,,ring] of [...(m.bosses||[]),...(m.division||[])])if(z===f){
      const fade=m.id==='woods'&&boss==='Штурман'?85:m.units*(m.units>1.5?17:37)
      footprint(ring,extremeBoss(m,boss)?1.36:.97,fade)
    }
    // A room sheltered from the atrium can sit directly above its red zone.
    // Soften the transition on the approach and preserve the exposed balcony.
    if(m.id==='lab'){
      const shelter=(x,y,a,b,cap)=>{
        for(let j=Math.floor((y-b)/dy);j<(y+b)/dy;j++)for(let i=Math.floor((x-a)/dx);i<(x+a)/dx;i++){
          const k=i+j*w,d=Math.hypot(((i+.5)*dx-x)/a,((j+.5)*dy-y)/b)
          if(d<1&&values[k]>cap)values[k]=cap+(values[k]-cap)*smoothStep((d-.7)/.3)
        }
      }
      if(f===1)shelter(450,245,65,57,.16)
      if(f===2){
        shelter(324,175,76,45,.51)
        for(let i=0;i<6;i++)for(const side of [-1,1]){
          shelter(323+side*(28+i*7),194+i*9,20,19,.52)
        }
        shelter(319,367,43,38,.51)
        shelter(451,200,55,72,.24)
      }
    }
    for(const [,z,ring] of data.hazards)if(z===f)footprint(ring,1,m.units>1.5?6*m.units:27)
    const result={w,h,values,dx,dy}
    cache.set(f,result)
    return result
  }
  function risk(x,y,f){
    const {w,values,dx,dy}=field(f)
    return values[Math.floor(y/dy)*w+Math.floor(x/dx)]||.05
  }
  return {field,risk}
}
