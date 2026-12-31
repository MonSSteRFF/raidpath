// Coordinates in the horizontal RaidPath plans. A stair starts on the indexed
// floor and ends on the next one. These pairs bypass the footprint heuristic:
// several decks look identical even though there is no way between them.
// Office approaches: https://tarkov.help/en/map/factory/extractions/office-window-extraction-point
// Ship decks: https://reemr.se/Icebreaker/ (the plan here numbers them one lower)
// Walkthrough: https://tarkov.help/ru/quest/borey
// https://tarkovtactical.ru/stories/boreas
const factory=[
  [1,135,202,135,203,'Северная лестница офиса'],
  [2,135,197,135,197,'Северная лестница офиса'],
  [1,135,304,135,303,'Южная лестница офиса'],
  [2,135,309,135,309,'Южная лестница офиса'],
  [1,130,143,130,143,'Лестница к времянке'],
  [1,129,327,129,327,'Лестница к платформе'],
  [1,129,387,129,387,'Лестница к платформе'],
  [1,359,213,359,211,'Наружная лестница лаборатории'],
  [1,403,218,403,218,'Лестница лаборатории'],
  [2,397,218,397,218,'Лестница лаборатории'],
  [1,232,111,233,110,'Лестница у цистерн'],
  [1,306,130,306,130,'Лестница у цистерн'],
  [1,210,222,215,223,'Лестница в будку'],
  [1,84,323,85,323,'Лестница в будку'],
  [1,397,128,397,128,'Лестница к мосткам'],
  [2,397,128,397,128,'Лестница к мосткам'],
  [1,241,418,241,418,'Лестница в будку'],
  [1,315,418,315,418,'Лестница в будку']
]

const icebreaker=[
  // Go down by the hospital stair. The stairwell on the landing above
  // the hospital is sealed, so it cannot lead straight to the canteen.
  [2,518,99,518,99,'Лестница медпункта'],
  // The cutscene room opens onto the passage to the north stair. The
  // south stair visible across the sealed corridor is not an entrance.
  [2,425,61,425,62,'К гермодверям машинного отделения'],
  [2,339,58,339,55,'Мостки машинного отделения'],
  [2,339,128,339,132,'Мостки машинного отделения'],
  // Bow and stern landings project onto the same stair symbol. They
  // belong to separate flights, connected only on the engine-room floor.
  [1,339,57,339,58,'Лестница у насосов'],
  [1,339,130,339,128,'Лестница у насосов'],
  [1,329,57,329,58,'Лестница у насосов'],
  [1,329,130,329,128,'Лестница у насосов'],
  [0,357,69,357,55,'Носовая лестница у двигателей'],
  [0,357,119,357,132,'Носовая лестница у двигателей'],
  [0,304,69,304,55,'Кормовая лестница у двигателей'],
  [0,304,119,304,132,'Кормовая лестница у двигателей'],
  [2,276,93,276,93,'Кормовая лестница'],
  [3,276,93,275,93,'К вертолётной площадке'],
  // Reach the opposite gunwale by going down twice and around the stern.
  [3,195,116,195,107,'Лестница слева у площадки'],
  [2,145,135,135,127,'Спуск к корме'],
  [2,286,35,286,38,'Подъём с кормы'],
  [3,392,35,392,40,'Наружная лестница правого борта'],
  [4,424,53,424,51,'К двери на цепи'],
  [5,518,99,518,99,'Лестница у столовой'],
  [6,518,99,518,99,'Лестница у архива'],
  [7,424,61,424,67,'Наружная лестница у конференц-зала'],
  [7,424,126,424,120,'Наружная лестница у конференц-зала'],
  [8,424,70,430,70,'К офицерской палубе'],
  [8,424,117,430,117,'К офицерской палубе'],
  [9,445,60,455,60,'Наружная лестница'],
  [9,445,127,455,127,'Наружная лестница'],
  [10,497,55,496,64,'Наружная лестница мостика'],
  [10,497,130,497,123,'Наружная лестница мостика'],
  [11,501,121,490,111,'На крышу мостика'],
  [11,508,93,506,93,'Люк · нужен резак']
]

export function connectLandings(m,levels,stairs,{w,dx,dy,pos}){
  const pairs={factory,icebreaker}[m.id]
  if(!pairs)return
  function landing(f,x,y){
    let best=-1,distance=6
    const level=levels[f]
    for(let i=0;i<level.ids.length;i++){
      if(level.ids[i]<0)continue
      const d=Math.hypot((i%w+.5)*dx-x,(Math.floor(i/w)+.5)*dy-y)
      if(d<distance){best=i;distance=d}
    }
    if(best<0)throw Error('Missing landing '+[m.id,f,x,y])
    return {f,i:best,level,component:level.components[level.ids[best]]}
  }
  const edges=pairs.map(([f,x,y,u,v,name])=>[landing(f,x,y),landing(f+1,u,v),name])
  // Some sections (a helipad, an office landing) can be reached only via
  // several intervening floors. Grow the accessible set from the spawn deck.
  for(let changed=true;changed;){
    changed=false
    for(const [a,b] of edges){
      if(a.level.walk[a.i]===b.level.walk[b.i])continue
      const next=a.level.walk[a.i]?b:a
      for(const i of next.component)next.level.walk[i]=1
      changed=true
    }
  }
  for(const [a,b,name] of edges){
    if(!a.level.walk[a.i]||!b.level.walk[b.i])throw Error('Unreachable stair '+[m.id,a.f,...pos(a.i),...pos(b.i),name])
    stairs.push([a.f,...pos(a.i),b.f,...pos(b.i),name])
  }
}
