// The survey, graph and saved links always use the original map coordinates.
// Rotate only at the boundary between those coordinates and the viewport.
export const clockwise=map=>map.id==='interchange'||map.id==='icebreaker'
export function project(map,x,y){
  return clockwise(map)?[map.height-y,x]:[x,y]
}
export function unproject(map,u,v){
  return clockwise(map)?[v,map.height-u]:[u,v]
}
export function dimensions(map,width=map.width,height=map.height){
  return clockwise(map)?[height,width]:[width,height]
}
export function routeBounds(map,route,match=()=>true){
  const pts=route.segments.filter(match).flatMap(s=>s.pts)
    .concat(route.stops.filter(match).map(p=>[p.x,p.y]))
  return pts.map(([x,y])=>project(map,x,y))
}
