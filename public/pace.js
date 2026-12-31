import {txt} from './i18n.js'
// Planning estimates for Strength 0 / Endurance 0 without encumbrance.
// SPT globals.config.Stamina suggests 115 / 4 s running and 115 / 4.5 s
// recovering. Round towards a slower trip. Speeds are adjustable assumptions.
export const paceFields=[
  ['runSpeed',txt("Спринт, м/с"),5,0.1,15,0.1],
  ['walkSpeed',txt("Медленный шаг, м/с"),1.2,0.1,5,0.1],
  ['runTime',txt("До усталости, с"),28,1,180,1],
  ['walkTime',txt("До восстановления, с"),26,1,180,1],
  ['reserve',txt("Запас времени, %"),15,0,100,1]
]
export const defaultPace=Object.freeze(Object.fromEntries(paceFields.map(([key,,value])=>[key,value])))

export function validPace(p){
  return paceFields.every(([key,,,min,max])=>Number.isFinite(p?.[key])&&p[key]>=min&&p[key]<=max)
    &&p.runSpeed>p.walkSpeed
}

// One continuous stamina cycle across the entire polyline, including changes
// of floor. Stop as soon as the remaining distance is covered, even mid-walk.
export function travelTime(meters,pace=defaultPace){
  if(!Number.isFinite(meters)||meters<0||!validPace(pace))throw RangeError(txt("Проверь расстояние и параметры движения"))
  const {runSpeed,walkSpeed,runTime,walkTime,reserve}=pace
  const sprint=runSpeed*runTime
  const cycle=sprint+walkSpeed*walkTime
  const cycles=Math.floor(meters/cycle)
  const tail=meters-cycles*cycle
  const run=cycles*runTime+Math.min(sprint,tail)/runSpeed
  const walk=cycles*walkTime+Math.max(0,tail-sprint)/walkSpeed
  const seconds=Math.ceil(run+walk-1e-8)||0
  return {seconds,running:Math.round(run),walking:seconds-Math.round(run),budget:Math.ceil(seconds*(100+reserve)/100)}
}

export function duration(seconds){
  const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60,rest=seconds%60
  return [hours&&hours+` ${txt("ч")}`,minutes&&minutes+` ${txt("мин")}`,(rest||!seconds)&&rest+` ${txt("с")}`].filter(Boolean).join(' ')
}
