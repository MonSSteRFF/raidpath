import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {heatRaster} from '../public/heat.js'
import {prepare} from '../public/routing.js'

test('Сглаживание сохраняет жёлтый между зелёным и красным и не считает пустоту укрытием',()=>{
  const values=Float32Array.from({length:100*60},(_,i)=>i%100<35?.05:i%100<70?1:0)
  const {pixels,width,left,top}=heatRaster({w:100,h:60,values,dx:1,dy:1},1)
  const at=x=>{
    const i=((top+30)*width+left+x)*4
    return pixels.slice(i,i+4)
  }
  assert.ok(at(15)[1]>at(15)[0])
  assert.ok(at(35)[0]>230&&at(35)[1]>180&&at(35)[2]<65)
  assert.ok(at(70)[0]===255&&at(70)[1]<50&&at(70)[3]<at(55)[3])
  assert.ok(at(99)[3]===0)
})

test('Нет обрывов тепловой карты на соседних пикселях всех этажей',()=>{
  for(const m of Object.values(maps)){
    const graph=prepare(m,m.estimated?{}:JSON.parse(readFileSync('public/assets/'+m.id+'.graph.json')))
    for(let f=0;f<m.floors.length;f++){
      const data=(graph.grid||graph).danger.field(f)
      const {width:w,pixels:p}=heatRaster(data,m.units)
      let delta=0
      // Compare opacity and visible channel contributions over the dark map.
      function compare(i,j){
        delta=Math.max(delta,Math.abs(p[i+3]-p[j+3]))
        for(let c=0;c<3;c++){
          const a=(p[i+c]-40)*p[i+3],b=(p[j+c]-40)*p[j+3]
          delta=Math.max(delta,Math.abs(a-b)/255)
        }
      }
      for(let i=0;i<p.length;i+=4){
        if(i%(4*w))compare(i,i-4)
        if(i>=4*w)compare(i,i-4*w)
      }
      assert.ok(delta<=32,m.id+' floor '+f+' peak '+delta)
    }
  }
})
