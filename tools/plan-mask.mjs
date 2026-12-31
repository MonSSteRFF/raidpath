import {readFileSync} from 'node:fs'
import {Resvg} from '@resvg/resvg-js'
import {closures} from './plan-closures.mjs'

// Read the same floor outlines and obstacles as the map renderer. The dark
// "deck" behind a storey is a decorative border, not a walkable floor.
export function planMask(m,floor){
  const lab=m.id==='lab'
  const scale=2,w=m.width*scale,h=m.height*scale
  const plan=readFileSync('public/assets/plan-'+m.id+'-'+floor+'.svg','utf8')
  const floorLayers=['ground','gbuilding','bridge','stair','fslab','roadramp','g-asphalt','g-roaddirt','g-earth','g-dirt','g-gravel','g-stone','g-forest']
  const walls=['iwall','fwall','bwall','gwall','obj','veh','cont','furn','bin','pipe','heap']
  if(!lab)walls.push('g-water','gclosed','gfence','rock','hazard','railcar','wagon','barrier')
  // Open the seams at the pump-room threshold, pipe steps and extraction
  // gates. Each stroke is confined to the width of the corresponding opening.
  const openings=lab?[
    'M486 166V177 M485 253V271 M556 470V485 M470 115H491 M290 357V364 M357 358V364',
    // The lines across the medical corridor and its low fixtures leave
    // a continuous central lane from the blue room to the medical stairs.
    'M63 174H77 M600 354H614 M245 363L253 361 M122 520H326',
    // Low fixtures on the upper medical corridor leave the centre open.
    'M177 520H278'
  ]:[]
  const closed=closures(m.id,floor)
  let svg=plan.replace(/<path class="([\w-]+)"[^>]*>/g,(path,layer)=>{
    const door=layer==='door',solid=walls.includes(layer)
    if(!solid&&!door&&!floorLayers.includes(layer))return ''
    const color=solid?'black':'white'
    // Thin partitions and fences otherwise disappear between samples.
    // Door ink is applied last so a real doorway still interrupts the wall.
    const partition=!lab&&['gfence','gwall','bwall','iwall','fwall'].includes(layer)
    const width=partition?(floor?11:10):door?(lab?6:8):solid?2:0
    return path.replace(/fill="[^"]+"/,'fill="'+color+'"')
      .replace(/stroke="[^"]+"/,'stroke="'+color+'"')
      .replace(/stroke-width="[^"]+"/,'stroke-width="'+(width*(path.includes('scale(.05)')?1:.05))+'"')
  }).replace('</svg>',openings[floor]?'<path stroke="white" fill="none" stroke-width="4" d="'+openings[floor]+'"/></svg>':'</svg>')
  if(closed)svg=svg.replace('</svg>',`<path fill="black" d="${closed}"/></svg>`)
  // Graph points use integer sample coordinates. Centre the raster on
  // those points so a line parallel to a thin wall stays on its own side.
  if(!lab)svg=svg.replace(/<svg[^>]*>/,s=>s+'<g transform="translate(.25 .25)">').replace('</svg>','</g></svg>')
  const pixels=new Resvg(svg,{background:'black',fitTo:{mode:'zoom',value:scale}}).render().pixels
  const walk=new Uint8Array(w*h)
  // Keep the centre of the route off the painted edges of walls.
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=x+y*w
    walk[i]=Number(pixels[4*i]>127&&(!lab||pixels[4*(i-1)]>85&&pixels[4*(i+1)]>85&&pixels[4*(i-w)]>85&&pixels[4*(i+w)]>85))
  }
  return {w,h,walk,scale}
}
