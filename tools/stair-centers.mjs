// Run from the repository root after regenerating the survey plans.
import fs from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { maps } from '../public/catalog.js'

const round = value => Math.round(value * 100) / 100

// Keep the plan's group transforms: source paths and landings use different units.
function flights(m, floor) {
  const svg = fs.readFileSync(`public/assets/plan-${m.id}-${floor}.svg`, 'utf8')
    .replace(/<path(?! class="(?:stair|stairstep)")[^>]*>/g, '')
  if (!svg.includes('class="stair')) return []
  const zoom = Math.max(2, Math.min(5, Math.floor(4800 / Math.max(m.width, m.height))))
  const { pixels, width, height } = new Resvg(svg, {fitTo:{mode:'zoom',value:zoom}}).render()
  const results = []
  const scale = zoom * m.units
  const queue = []
  function enqueue(i) {
    if (pixels[4*i+3] >= 60) {
      pixels[4*i+3] = 0
      queue.push(i)
    }
  }
  for (let i=0; i<width*height; i++) {
    if (pixels[4*i+3] < 60) continue
    queue.length = 0
    enqueue(i)
    let left = width, right = 0, top = height, bottom = 0
    for (let j=0; j<queue.length; j++) {
      const px = queue[j] % width, py = Math.floor(queue[j]/width)
      left = Math.min(left,px)
      right = Math.max(right,px)
      top = Math.min(top,py)
      bottom = Math.max(bottom,py)
      for (let y=Math.max(0,py-1); y<=Math.min(height-1,py+1); y++)
        for (let x=Math.max(0,px-1); x<=Math.min(width-1,px+1); x++) enqueue(y*width+x)
    }
    const size = Math.max(right-left+1,bottom-top+1) / scale
    if (size < 0.8 || size > 22 || queue.length < 0.5*scale*scale) continue
    // Bent flights can have empty space in the middle. Stay on a tread.
    const cx = (left+right)/2, cy = (top+bottom)/2
    let best = Infinity, x, y
    for (const p of queue) {
      const d = (p%width-cx)**2 + (Math.floor(p/width)-cy)**2
      if (d < best) {
        best = d
        x = (p%width+0.5) / zoom
        y = (Math.floor(p/width)+0.5) / zoom
      }
    }
    results.push({
      x:round(x), y:round(y), left:round(left/zoom), top:round(top/zoom),
      w:round((right-left+1)/zoom), h:round((bottom-top+1)/zoom)
    })
  }
  return results
}

// Some flights are visible only one or two floors below the upper landing.
// Match surveyed exceptions by floor and midpoint rather than an array index.
// Entries contain lower floor, rounded landing midpoint, then the common pin.
const surveyed = {
  factory: [
    [0,336,236,344.1,237.1], // East of two parallel tunnel stairs
    [2,135,197,132.7,196.7], [2,135,309,132.7,308.7], // Office return flights
    [1,403,218,404.6,218], [2,396,218,397.7,218], // Lab switchback
    [1,131,144,129.2,147.2], [1,212,223,214.2,221.5], // Booth stairs
    [1,240,418,241.7,421.7], [1,315,418,315,421.7]
  ],
  icebreaker: [
    // The projected pump-room flights share a symbol but a bulkhead divides them.
    [2,340,56,339,59.1], [2,340,130,339,127.7],
    [1,340,58,339,59.1], [1,340,129,339,127.7],
    [1,329,58,329,59.1], [1,329,129,329,127.7],
    // The engine-room stairs are drawn only on the lower deck. Their ends
    // are offset by the entire width of the passage on the deck above.
    [0,358,62,357.5,62.1], [0,358,126,357.5,125.6],
    [0,304,62,304.3,62.1], [0,304,126,304.3,125.6],
    [3,196,111,195.5,110.8], [2,140,131,139,130],
    [9,450,61,450,60], [9,450,126,450,126.7],
    [11,495,116,494.5,115.5]
  ],
  'ground-zero': [
    // The short entrance steps at the feet of the three parallel flights
    // are part of the same crossing, not additional paths to the floor above.
    [0,126,174,125.9,171.7], [0,133,174,133.3,171.7], [0,139,174,139.9,171.7],
    [0,219,295,216.1,298.1], [1,214,303,216.1,300.5]
  ]
}

// Project only audited, visibly absent flights. Key by destination floor,
// then [source floor, source tread x, y]. A nearby landing alone is not
// evidence of a missing symbol (many spans are split or sealed on purpose).
const projections = {
  'factory': {
    1: [[0,409.5,60.1],[0,245.3,62.5],[0,425.5,75.5],[0,243.5,152.7],[0,332.1,188.3],[0,425.9,188.9],[0,327.9,237.1],[0,244.5,289.1],[0,210.9,291.7],[0,140.3,342.7],[0,344.1,237.1]],
    2: [[1,132.7,203.7],[1,132.7,301.7],[1,401.1,217.9],[1,132.7,196.7],[1,132.7,308.7]],
    3: [[1,132.7,196.7],[1,132.7,308.7],[1,401.1,217.9]],
  },
  'customs': {
    0: [[1,392.63,388.13],[1,489.88,424.13],[1,508.88,431.38],[1,374.13,500.88],[1,361.38,514.63],[1,357.88,535.38],[1,584.13,511.63],[1,587.38,517.63]],
    1: [[2,433.38,513.88],[2,602.63,514.38],[2,435.63,536.38],[2,439.63,550.88],[2,431.38,562.63]],
    4: [[3,433.63,513.13],[3,447.63,560.63]],
  },
  'lighthouse': {
    0: [[1,694.25,304.25],[1,592.25,935.25]],
  },
  'shoreline': {
    1: [[2,805.83,599.17]],
  },
  'reserve': {
    1: [[0,266.9,272.1],[0,271.9,279.3],[0,422.9,334.7],[0,394.1,349.1],[0,384.9,379.3],[0,396.3,417.3],[0,398.3,426.1],[0,437.1,428.1],[0,430.9,434.9],[0,403.9,502.9],[0,397.7,506.7],[0,422.7,517.5],[2,223.7,325.9],[2,434.5,441.9]],
    2: [[3,294.1,328.7],[3,365.3,359.9],[3,364.3,373.7],[3,368.5,379.5]],
    3: [[4,463.9,409.9]],
    5: [[4,463.9,409.9],[4,464.1,417.3],[4,398.1,432.9],[4,404.3,431.9],[4,428.7,440.5]],
  },
  'streets-of-tarkov': {
    1: [[0,332.9,188.1],[0,236.3,468.3],[0,558.5,501.1],[0,59.5,668.1],[2,427.9,265.1],[2,403.3,267.7],[2,196.1,259.5],[2,473.9,291.5],[2,435.9,400.7],[2,103.9,469.9],[2,494.3,592.3],[2,262.9,598.3],[2,259.9,629.1],[2,381.1,757.1],[2,501.1,757.3]],
    2: [[3,268.3,152.5],[3,487.3,686.3]],
  },
  'ground-zero': {
    1: [[0,222.1,114.5],[0,204.1,138.1],[0,222.1,162.7],[0,197.7,202.9],[0,133.1,80.3],[0,183.5,117.5],[0,133.3,171.7],[0,139.9,171.7],[0,136.3,226.1],[0,226.9,272.5],[0,252.9,280.5],[2,356.3,171.1],[2,188.7,381.3]],
  },
  'icebreaker': {
    1: [[2,333.9,59.1],[2,333.9,127.7]],
    3: [[2,425.7,60.1],[2,333.9,59.1],[2,333.9,127.7],[2,286.7,35.3]],
    4: [[3,276.5,92.7]],
    5: [[4,424.3,53.1]],
  },
  'end-of-the-line': {
    0: [[1,221.9,278.7],[1,254.1,278.5],[1,221.9,322.9],[1,254.1,355.9],[1,221.9,391.9],[1,254.1,391.7],[1,254.1,403.9],[1,221.9,418.3],[1,254.1,481.7],[1,221.9,514.7],[1,254.1,514.5]],
    1: [[2,309.1,282.7],[2,313.5,407.9]],
    2: [[3,287.5,397.3],[3,373.5,434.7]],
    3: [[4,293.5,360.5],[4,288.7,373.1]],
  },
}

function missingFlights(m, levels) {
  const result = {}
  for (const [floor, sources] of Object.entries(projections[m.id] ?? {})) {
    for (const [source, x, y] of sources) {
      const match = p => Math.hypot(p.x-x,p.y-y) < 0.3*m.units
      const p = levels[source].find(match)
      if (!p) throw new Error(`${m.id}: no source stair at ${source} / ${x},${y}`)
      if (levels[floor].some(match)) continue
      const box = [source,p.left,p.top,p.w,p.h]
      if (!result[floor]) result[floor] = []
      result[floor].push(box)
    }
  }
  return result
}

const centers = {}, missing = {}
for (const m of Object.values(maps).filter(m => m.estimated && m.floors.length > 1)) {
  const levels = m.floors.map((_, f) => flights(m,f))
  missing[m.id] = missingFlights(m,levels)
  const corrections = new Set(surveyed[m.id])
  let estimated = 0, unmatched = 0
  centers[m.id] = m.stairs.map(([a,x,y,b,u,v,name]) => {
    const mid = [round((x+u)/2),round((y+v)/2)]
    if (name.startsWith('Примерн')) {
      estimated++
      return mid
    }
    const custom = surveyed[m.id]?.find(([f,x,y]) =>
      a===f && Math.round(mid[0])===x && Math.round(mid[1])===y)
    if (custom) {
      corrections.delete(custom)
      return custom.slice(3)
    }
    // A landing near the end of a broad flight can be several metres
    // from its centre. Ignore distant stairs in adjacent rooms.
    let best = Infinity, result
    for (const p of [...levels[a],...levels[b]]) {
      const dx = Math.abs(p.x-mid[0]), dy = Math.abs(p.y-mid[1])
      const offset = Math.hypot(Math.max(0,dx-p.w/2),Math.max(0,dy-p.h/2))
      const distance = Math.hypot(dx,dy)
      if (distance > 4*m.units || offset > 2.5*m.units || distance >= best) continue
      result = [p.x,p.y]
      best = distance
    }
    if (!result) unmatched++
    return result ?? mid
  })
  if (corrections.size) throw new Error(`${m.id}: stale corrections ${JSON.stringify([...corrections])}`)
  console.log(m.id, m.stairs.length-estimated-unmatched, 'aligned,', estimated, 'estimated,', unmatched, 'without matching geometry')
}
const output = '// Generated by tools/stair-centers.mjs in survey stair order.\nexport const surveyStairs = {\n' +
  Object.entries(centers).map(([id,list])=>`  "${id}": ${JSON.stringify(list)},`).join('\n') + '\n}\n'
fs.writeFileSync('public/survey-stairs.js',output)
const boxes = '// Generated by tools/stair-centers.mjs. Entries are [source floor, left, top, width, height].\nexport const missingFlights = {\n' +
  Object.entries(missing).map(([id,floors])=>`  "${id}": ${JSON.stringify(floors)},`).join('\n') + '\n}\n'
fs.writeFileSync('tools/missing-flights.mjs',boxes)
