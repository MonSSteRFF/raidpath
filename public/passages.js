// Trace centre to centre. Touching a corner requires both neighbouring
// passages, so a diagonal cannot slip through two meeting walls.
export function trace(x,y,u,v,allowed){
  const nx=Math.abs(u-x),ny=Math.abs(v-y),sx=Math.sign(u-x),sy=Math.sign(v-y)
  let i=0,j=0
  while(i<nx||j<ny){
    const d=(2*i+1)*ny-(2*j+1)*nx
    const a=x+(d<=0?sx:0),b=y+(d>=0?sy:0)
    if(!allowed(x,y,a,b))return false
    if(d<=0)i++
    if(d>=0)j++
    x=a;y=b
  }
  return true
}

export function sight(w,walk){
  const allowed=(x,y,a,b)=>walk[b*w+a]&&(a===x||b===y||walk[y*w+a]&&walk[b*w+x])
  return (x,y,u,v)=>!!(walk[y*w+x]&&trace(x,y,u,v,allowed))
}

// Manhattan distance to hard cover. Two linear sweeps avoid repeated
// neighbourhood searches during path finding.
export function clearance(w,walk){
  const field=new Uint16Array(walk.length)
  for(let i=0;i<walk.length;i++)if(walk[i])
    field[i]=1+Math.min(i%w?field[i-1]:0,i>=w?field[i-w]:0)
  for(let i=walk.length-1;i>=0;i--)if(field[i])
    field[i]=Math.min(field[i],1+Math.min((i+1)%w?field[i+1]:0,field[i+w]||0))
  return field
}

// Keep bends at real obstacles and door thresholds. Prefer parallel runs
// in straight corridors over a long line that drifts from wall to wall.
export function displayLine(pts,floor,g,safe){
  if(pts.length<3||!g.clear)return pts
  const out=[pts[0]],unit=g.resolution
  const risk=safe?g.danger.risk:null
  const ok=(a,b)=>g.clear(a,b,floor,safe)
  for(let i=0;i<pts.length-1;){
    const a=pts[i]
    if(g.portal?.has(a)||g.portal?.has(pts[i+1])){out.push(pts[++i]);continue}
    let end=i+1
    while(end+1<pts.length&&!g.portal?.has(pts[end+1]))end++
    let j=end
    for(;j>i+1;j--){
      const b=pts[j],dx=b[0]-a[0],dy=b[1]-a[1]
      const len=Math.hypot(dx,dy)
      if(!len||!ok(a,b))continue
      // Do not straighten a deliberate detour back into exposed terrain.
      let peak=0,cost=0,d=0
      if(risk){
        for(let k=i+1;k<=j;k++){
          const [x,y]=pts[k],[u,v]=pts[k-1],r=risk(x,y,floor),step=Math.hypot(x-u,y-v)
          peak=Math.max(peak,r)
          cost+=step*(r+risk(u,v,floor))/2;d+=step
        }
        let sum=0,unsafe=false
        const n=Math.max(1,Math.ceil(len/unit))
        for(let k=0;k<n;k++){
          const t=(k+.5)/n,r=risk(a[0]+t*dx,a[1]+t*dy,floor)
          if(r>peak+.08){unsafe=true;break}
          sum+=r
        }
        if(unsafe||sum/n>cost/d+.03)continue
      }
      break
    }
    const b=pts[j],dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1])
    const shift=Math.min(dx,dy),run=Math.max(dx,dy)
    if(shift>0&&shift<run*.22&&shift<=unit*3&&run>unit*5){
      const corners=[[b[0],a[1]],[a[0],b[1]]]
      // Only align inside a corridor. In wide outdoor areas a straight
      // diagonal is clearer than manufacturing an extra dogleg.
      const [x,y]=[(a[0]+b[0])/2,(a[1]+b[1])/2]
      const cross=dx>dy?[0,unit*3]:[unit*3,0]
      if(!ok([x-cross[0],y-cross[1]],[x+cross[0],y+cross[1]])){
        const corner=corners.find(c=>ok(a,c)&&ok(c,b)&&(!risk||risk(...c,floor)<=Math.max(risk(...a,floor),risk(...b,floor))+.06))
        if(corner)out.push(corner)
      }
    }
    out.push(b);i=j
  }
  return out
}
