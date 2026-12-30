import fs from 'node:fs'
import {Resvg} from '@resvg/resvg-js'

// Keep an odd number of samples so the centre of every cell has its own pixel.
export const resolution=m=>['woods','shoreline','customs','reserve','streets-of-tarkov','terminal'].includes(m.id)?9:7
const white=new Set(['ground','deck','gbuilding','bridge','roadramp','fslab','door'])
const black=new Set(['g-water','gclosed','iwall','bwall','fwall','gwall','gfence','rock','hazard','veh','railcar','wagon','barrier','cont','furn'])
export function sample(m,f,w,h){
  const n=resolution(m),W=w*n,H=h*n
  let src=fs.readFileSync(`public/assets/plan-${m.id}-${f}.svg`,'utf8')
  src=src.replace(/width="[^"]+" height="[^"]+"/,`width="${W}" height="${H}" preserveAspectRatio="none"`)
  src=src.replace(/<path class="([^"]+)"[^>]+>/g,(path,c)=>{
    // The furniture layers on these plans include floors of usable rooms
    // and floor-level fixtures. Use their structural walls for collision.
    if(c==='furn'&&['icebreaker','shoreline','customs','woods'].includes(m.id))return ''
    const fill=c==='stair'||c==='stairstep'?'red':white.has(c)?'white':black.has(c)?'black':''
    if(!fill)return ''
    // Prevent hairline walls from disappearing between samples. A door is
    // slightly wider than the wall outline, and is drawn after it.
    if(['gwall','bwall','iwall','fwall','gfence','door'].includes(c)){
      const door=m.id==='shoreline'?1:n===9?.65:.55
      const wall=n===9?.15:.18
      const width=(c==='door'?door:wall)*(path.includes('scale(.05)')?20:1)
      path=path.replace(/stroke-width="([0-9.]+)"/,(_,old)=>'stroke-width="'+Math.max(width,Number(old))+'"')
    }
    return path.replace(/fill="[^"]+"/,'fill="'+fill+'"').replace(/stroke="[^"]+"/,'stroke="'+fill+'"')
  })
  // The bridge is marked as a danger zone. Keep the actual deck along the
  // causeway available for quests that require access to the island.
  if(m.id==='lighthouse'&&!f)src=src.replace('</svg>','<path d="M197 1507L260 1519L340 1516L400 1515" stroke="white" fill="none" stroke-width="6"/></svg>')
  // Ticket opens the starting house and checkpoint, then drains the pump station.
  // Retain the narrow stair between the tanks and the pump room.
  if(m.id==='terminal')src=src.replace('</svg>','<path d="M667 894L679 891L692 887M235 802L238 808L246 810H284V812 M285 779L281.2 782V787L286 790 M292.5 135L293.6 140L294 143" stroke="white" fill="none" stroke-width="4"/></svg>')
  // The transverse treads across the Shoreline lighthouse footbridge are not
  // partitions. Follow its centreline up to the circular landing.
  if(m.id==='shoreline'&&f===m.main)src=src.replace('</svg>','<path d="M962 1236L974 1255" stroke="white" fill="none" stroke-width="2"/></svg>')
  // The Woods bunker is underneath the rock outline. Only join the short
  // entrance stair to its existing doorway, keeping the rest of the rock solid.
  if(m.id==='woods')src=src.replace('</svg>','<path d="M896 492L893 492L890 494L887 494" stroke="white" fill="none" stroke-width="1"/></svg>')
  // The tracks and rail cars cross the Customs road on an overpass.
  // Keep the lane below the span open between its supporting walls.
  if(m.id==='customs'&&f===m.main)src=src.replace('</svg>','<path d="M377 576.5L391 578.3" stroke="white" fill="none" stroke-width="3"/></svg>')
  // The small watchtower has a narrower landing than one sample cell.
  if(m.id==='customs'&&f===2)src=src.replace('</svg>','<circle cx="124" cy="577" r="2.8" fill="red"/></svg>')
  const pixels=new Resvg(src,{background:'black'}).render().pixels
  const cells=new Uint8Array(w*h),access=new Set()
  for(let j=0;j<w*h;j++){
    const origin=(j%w+Math.floor(j/w)*W)*n
    let amount=0
    for(let i=0;i<n;i++)for(let k=0;k<n;k++){
      const p=4*(origin+i+k*W)
      amount+=pixels[p]/255
      if(pixels[p]>140&&pixels[p+1]<110)access.add(j)
    }
    const center=origin+(W+1)*Math.floor(n/2)
    cells[j]=+(pixels[center*4]>=128&&amount>=n*n*(f===m.main?.35:.29))
  }
  // A thin wall can fall between two traversable cells. Check their shared
  // edge independently, including the two parts of every diagonal step.
  const barriers=new Set(),corners=new Set()
  for(let i=0;i<cells.length;i++)if(cells[i]){
    const center=(i%w+Math.floor(i/w)*W)*n+(W+1)*Math.floor(n/2)
    for(const [d,offset,axis] of [[1,1,0],[w,W,1],[w+1,W+1,0],[w-1,W-1,1]]){
      if(!cells[i+d]||Math.abs(i%w-(i+d)%w)>1)continue
      for(let j=1;j<=n;j++){
        const k=center+offset*j
        const diagonal=offset===W+1||offset===W-1
        if(pixels[k*4]<128||diagonal&&(pixels[(k-W)*4]<128||pixels[(k-offset+W)*4]<128)){
          if(d===1||d===w)barriers.add(i*2+axis)
          else corners.add(i*2+axis)
          break
        }
      }
    }
  }
  return {cells,access,barriers,corners,pixels,n}
}
