// A sliding window and a transpose let both axes use the same linear pass.
// Missing samples beyond the edge contribute zero mass and zero coverage.
function blurRows(src,out,w,h,r){
  const scale=1/(2*r+1)
  for(let y=0;y<h;y++){
    const start=y*w
    let sum=0
    for(let i=0;i<Math.min(w,r);i++)sum+=src[start+i]
    for(let x=0;x<w;x++){
      if(x+r<w)sum+=src[start+x+r]
      if(x>r)sum-=src[start+x-r-1]
      out[x*h+y]=sum*scale
    }
  }
}

export function smoothStep(x){
  const t=Math.max(0,Math.min(1,x))
  return t*t*(3-2*t)
}

// Average scalar exposure before applying colour. Blurring RGBA directly
// mixes red and green into brown, and treats walls like safe cells.
export function heatRaster({values,w,h,dx,dy},units){
  const step=Math.max(1,Math.floor(1.7/Math.max(dx,dy)))
  // Three box passes approximate a Gaussian in world space. Only the cached
  // overlay uses this filter, so a narrow minefield still costs the full risk.
  // Extend the texture to zero opacity even where a plan ends at the grid edge.
  const sigma=units>1.5?4.5:7
  const rx=Math.max(3,Math.round(sigma/(dx*step)-.5))
  const ry=Math.max(3,Math.round(sigma/(dy*step)-.5))
  const left=3*rx+1,top=3*ry+1
  const width=Math.ceil(w/step)+2*left,height=Math.ceil(h/step)+2*top
  const mass=new Float32Array(width*height),weight=new Float32Array(mass.length)
  const area=1/(step*step)
  for(let y=0;y<h;y++){
    const row=(Math.floor(y/step)+top)*width+left
    for(let x=0;x<w;x++){
      const v=values[y*w+x]
      if(!v)continue
      const k=row+Math.floor(x/step)
      mass[k]+=v*area
      weight[k]+=area
    }
  }
  const scratch=new Float32Array(mass.length)
  for(const a of [mass,weight])for(let n=0;n<3;n++){
    blurRows(a,scratch,width,height,rx)
    blurRows(scratch,a,height,width,ry)
  }
  const pixels=new Uint8ClampedArray(mass.length*4)
  for(let i=0;i<mass.length;i++){
    if(weight[i]<.001)continue
    const r=mass[i]/weight[i],k=4*i
    const violet=Math.max(0,(r-1)/.36),risk=Math.min(r,1)
    pixels[k]=26+229*Math.min(1,risk*2)-93*violet
    pixels[k+1]=211-175*Math.max(0,2*risk-1)+32*violet
    pixels[k+2]=137-85*Math.min(1,2*risk)+203*violet
    pixels[k+3]=(66+94*r)*weight[i]*(2-weight[i])
  }
  return {pixels,width,height,left,top,sx:dx*step,sy:dy*step}
}
