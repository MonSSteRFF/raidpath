import clipping from 'polygon-clipping'
import {extremeBoss} from '../public/season-map.js'

const cache=new WeakMap()
export const squad='Knight, Big Pipe, Birdeye'

function contains(rings,x,y){
  let inside=false
  for(const ring of rings)for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i]
    if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))inside=!inside
  }
  return inside
}

// Each connected component gets one pin. A concave region can have its
// bounding-box centre outside the boundary, so keep a known spawn as fallback.
function component(boss,rings,rows){
  const sources=rows.filter(([,,,x,y])=>contains(rings,x,y))
  const xs=rings[0].map(p=>p[0]),ys=rings[0].map(p=>p[1])
  let x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2
  if(sources.length===1||!contains(rings,x,y)){
    const row=sources[0]
    ;[x,y]=row?[row[3],row[4]]:rings[0][0]
  }
  const levels=[...new Set(sources.map(r=>r[2]))].sort((a,b)=>a-b)
  const area=boss==='The Goons'?squad:[...new Set(sources.map(r=>r[1]))].join(', ')||'Зона появления'
  return {boss,rings,levels,floor:levels[0]??rows[0][2],x,y,name:boss+' · '+area,
    type:'minor',icon:'skull',color:'rose',
    tip:'Приблизительная зона возможного появления. Босс может уйти за её пределы.'}
}

// On the overview, combine projected footprints across storeys. In side-by-side
// mode and on a single floor, only that floor contributes to its outline.
export function bossZones(map,floor='all'){
  if(!cache.has(map))cache.set(map,new Map())
  const views=cache.get(map)
  if(views.has(floor))return views.get(floor)
  const groups=new Map(),zones=[]
  for(const row of map.bosses||[]){
    if(floor!=='all'&&row[2]!==Number(floor))continue
    if(!groups.has(row[0]))groups.set(row[0],[])
    groups.get(row[0]).push(row)
  }
  for(const [boss,rows] of groups){
    const polygons=clipping.union(...rows.map(row=>[row[5]]))
    for(const rings of polygons){
      const zone=component(boss,rings,rows)
      if(extremeBoss(map,boss))zone.color='violet'
      zones.push(zone)
    }
  }
  views.set(floor,zones)
  return zones
}
