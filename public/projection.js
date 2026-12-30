// The survey, graph and saved links always use the original map coordinates.
// Rotate only at the boundary between those coordinates and the viewport.
export function project(map,x,y){
  return map.id==='interchange'?[map.height-y,x]:[x,y]
}
export function unproject(map,u,v){
  return map.id==='interchange'?[v,map.height-u]:[u,v]
}
export function dimensions(map,width=map.width,height=map.height){
  return map.id==='interchange'?[height,width]:[width,height]
}
export function routeBounds(map,route,match=()=>true){
  const pts=route.segments.filter(match).flatMap(s=>s.pts)
    .concat(route.stops.filter(match).map(p=>[p.x,p.y]))
  return pts.map(([x,y])=>project(map,x,y))
}
