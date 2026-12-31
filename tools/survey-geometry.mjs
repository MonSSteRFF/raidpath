import fs from 'node:fs'
import {sealedCorridor} from './plan-closures.mjs'
import {outdoorPassages} from './outdoor-passages.mjs'
import {urbanPassages} from './urban-passages.mjs'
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
  if(m.id==='lighthouse'&&!f){
    // Ridge trail east of Lower Chalet.
    const trail='M691 860L694 852'
    src=src.replace('</svg>',`<path d="M197 1507L260 1519L340 1516L400 1515" stroke="white" fill="none" stroke-width="6"/><path d="${trail}" stroke="white" fill="none" stroke-width="2"/></svg>`)
  }
  // Ticket opens the starting house and checkpoint, then drains the pump station.
  // Retain the narrow stair between the tanks and the pump room.
  if(m.id==='terminal'){
    // The crane's overhead frame covers the narrow exit between the fence
    // ends. Keep both fences and the rail cars on the other side solid.
    src=src.replace('</svg>','<path d="M667 894L679 891L692 887M235 802L238 808L246 810H284V812 M285 779L281.2 782V787L286 790 M292.5 135L293.6 140L294 143" stroke="white" fill="none" stroke-width="4"/><path d="M371 683H375" stroke="white" stroke-width="1.5"/></svg>')
  }
  // The transverse treads across the Shoreline lighthouse footbridge are not
  // partitions. Follow its centreline up to the circular landing.
  if(m.id==='shoreline'&&f===m.main)src=src.replace('</svg>','<path d="M962 1236L974 1255" stroke="white" fill="none" stroke-width="2"/></svg>')
  // The Woods bunker is underneath the rock outline. Only join the short
  // entrance stair to its existing doorway, keeping the rest of the rock solid.
  if(m.id==='woods')src=src.replace('</svg>','<path d="M896 492L893 492L890 494L887 494" stroke="white" fill="none" stroke-width="1"/></svg>')
  // The tracks and rail cars cross the Customs road on an overpass.
  // Keep the lane below the span open between its supporting walls.
  if(m.id==='customs'&&f===m.main){
    // Narrow crossings below the main bridge meet on the island. Water
    // underneath the two spans otherwise separates both banks.
    const lane='M377 576.5L391 578.3 M750 616L771 616 M778 608L795 611'
    src=src.replace('</svg>',`<path d="${lane}" stroke="white" fill="none" stroke-width="3"/></svg>`)
  }
  // The small watchtower has a narrower landing than one sample cell.
  if(m.id==='customs'&&f===2)src=src.replace('</svg>','<circle cx="124" cy="577" r="2.8" fill="red"/></svg>')
  if(m.id==='factory'){
    // At the office the floor outline intersects the vestibule landing.
    // The bridge door is shown swung open, and the shelving leaves a gap.
    const opening={1:'M152 204V209',3:'M155 201H161M152 230V243'}[f]
    if(opening)src=src.replace('</svg>',`<path d="${opening}" fill="none" stroke="white" stroke-width="2.4"/></svg>`)
  }
  if(m.id==='icebreaker'){
    // The hull is a background, not one continuous deck. Trim the engine
    // blocks, open shafts, sealed bulkheads and disconnected outer galleries
    // before sampling. The existing wall/door shapes remain authoritative.
    const blocked={
      0:'M270 40H390V61H270Z M270 125H390V145H270Z M300 75H361V90H300Z M300 97H361V113H300Z',
      1:'M279 63H380V124H279Z M280 60H315V64H280Z M349 60H380V64H349Z M280 123H315V128H280Z M349 123H380V128H349Z M333 0H335V181H333Z',
      2:[
        // Sealed warehouse corridor and service passage. Enter through
        // the engineer card reader, leave through the inner door at 438,120.
        sealedCorridor,'M436 123H439V136H436Z M437 39H440V54H437Z',
        // Follow the control-room corridor to the two doors and the stair.
        'M415 68H428V76H439V98H415Z M449 54H451V114H449Z M428 61H435V76H428Z',
        'M433 40H435V53H433Z M421 48H430V50H421Z M414 115H431V135H414Z M412 66H416V136H412Z M411 44H414V67H411Z',
        'M438 106H449V115H438Z M430 92H441V100H430Z M439 124H461V134H439Z',
        // Split the two flights on each side of the open engine shaft.
        'M333 48H335V64H333Z M333 122H335V139H333Z',
        // No walkable strip outside the stern rail or behind the pump room.
        'M0 0H319V26L166 31L100 37L60 46L31 63V121L60 140L100 151L166 157L319 161V181H0Z',
        'M94 61H184V81H94Z M137 80H186V106H137Z M148 116H186V129H148Z',
        // The warehouse and the two catwalks are separated by a bulkhead.
        'M379 19H381V168H379Z M313 18H316V52H313Z M313 137H316V170H313Z',
        'M286 61H373V124H286Z M258 45H379V50H258Z M258 138H379V143H258Z',
        'M258 52H267V137H258Z M265 122H280V133H265Z'
      ].join(' '),
      3:'M0 0H96V182H0Z M96 89H219V95H96Z M217 62H268V123H217Z M281 65H379V122H281Z M386 49H391V61H386Z M396 48H407V57H396Z M408 51H422V59H408Z M393 72H444V121H393Z M434 0H437V181H434Z M377 38H442V40H377Z M377 147H442V150H377Z M247 41H249V65H247Z M240 122H242V169H240Z M277 27H280V42H277Z M266 60H285V65H266Z M266 120H285V126H266Z M280 46H378V50H280Z M270 138H378V142H270Z',
      4:'M266 0H269V83H266Z M266 105H269V181H266Z M277 68H285V113H277Z M262 81H285V84H262Z M262 103H285V106H262Z',
      5:'M438 109H442V151H438Z',
      11:'M494 70H496V117H494Z'
    }[f]
    if(blocked)src=src.replace('</svg>',`<path d="${blocked}" fill="black" fill-rule="nonzero"/></svg>`)
  }
  if(m.id==='the-labyrinth'){
    // The ground outline extends past the steam trap walls. Enter through
    // the short connecting passage and the interior key door.
    src=src.replace('</svg>','<path d="M10 195H16V282H10Z M38.5 203H46L40 268V280H38.5Z M15 280H39V284H15Z M31 231H39V233H31Z" fill="black"/><path d="M41 201H34" stroke="white" stroke-width="2"/></svg>')
    // Narrow aisle beside the barricade in the Key 01 spawn and the
    // drained channel directly beyond the southern sluice door.
    src=src.replace('</svg>','<path d="M352 87L356 88L362 86 M393 92H401 M412 92H420 M434 95V102 M327 345L328 379" stroke="white" fill="none" stroke-width="2.4"/></svg>')
  }
  src=outdoorPassages(m,f,src)
  src=urbanPassages(m,f,src)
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
