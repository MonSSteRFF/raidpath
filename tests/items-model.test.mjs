import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {itemCatalog,hideout} from '../public/itemData.js'
import {tasks,evaluate} from '../public/taskModel.js'
import {allocate,changeEdition,changeLevel,itemPlan,levelOf,selectVariant,setStock,sums,undoItems} from '../public/itemModel.js'

const id='57347c77245977448d35f6e2',alt='57347c5b245977448d35f6e1'
const fixture=[{id:'one',objectives:['findItem','giveItem'].map(type=>({type,id:type,count:2,items:[id],foundInRaid:true}))}]
const station={id:'bench',levels:[{level:1,items:[[id,2,0,0]]}]}
const plan=(items={},progress={})=>itemPlan(fixture,{items,progress},{},[station])
const stock={[id]:[3,1]}

test('Items · all base cards are localized, illustrated and ordinary loot',()=>{
  const {cards,sources}=itemPlan(tasks,{},evaluate(tasks,{}))
  assert.ok(cards.size>340)
  assert.ok(sources.some(r=>r.group==='story'))
  assert.ok(sources.some(r=>r.task?.id==='loyalty-buyout'&&r.total===1000000))
  assert.equal(hideout.length,27)
  for(const entry of cards.values()){
    assert.ok(entry.ru&&entry.en&&entry.categoryEn&&entry.categoryRu&&!entry.quest,entry.id)
    assert.ok(entry.img,entry.id)
  }
  for(const entry of Object.values(itemCatalog))if(entry.img)assert.ok(existsSync('public/assets/item-'+entry.id+'.webp'))
})

test('Items · Unheard provides stash and circle, preserves manual progress',()=>{
  const station=id=>hideout.find(s=>s.id===id)
  const items=changeLevel({},station('workbench'),2,'standard')
  const upgraded=changeEdition(items,'unheard')
  assert.equal(levelOf(station('stash'),upgraded,'unheard'),4)
  assert.equal(levelOf(station('cultist-circle'),upgraded,'unheard'),1)
  assert.equal(levelOf(station('workbench'),upgraded,'unheard'),2)
  const normal=changeEdition(upgraded,'standard')
  assert.equal(levelOf(station('stash'),normal,'standard'),1)
  assert.equal(levelOf(station('workbench'),normal,'standard'),2)
  const result=itemPlan([],{items:upgraded,edition:'unheard'},{}).sources
  assert.ok(!result.some(r=>r.station.id==='stash'&&r.total>r.paid))
  assert.ok(result.some(r=>r.station.id==='workbench'&&r.total>r.paid))
})

test('Items · shared physical inventory, FIR reservations, hand-in and undo',()=>{
  const held={stock}
  const a=plan(held)
  const c=a.cards.get(id)
  assert.equal(c.rows.length,2)
  assert.equal(sums(c.rows).need,4)
  const b=allocate(held,a,c.rows[1],'reserve',2)
  assert.deepEqual(b.reserved[c.rows[1].id][id],[2,0])
  const p=plan(b)
  assert.equal(allocate(b,p,p.cards.get(id).rows[0],'reserve',2),null)
  const assigned=allocate(b,p,p.cards.get(id).rows[0],'reserve',1)
  const locked=plan(assigned)
  const card=locked.cards.get(id)
  assert.equal(sums(card.rows).missing,1)
  assert.equal(sums(card.rows).fir,2)
  assert.equal(setStock(assigned,locked,id,3,2),null)
  assert.equal(allocate(assigned,locked,card.rows[1],'reserve',1),null)
  const given=allocate(assigned,locked,card.rows[0],'submit',1)
  assert.deepEqual(given.stock[id],[2,0])
  assert.equal(given.undo.objective.after,1)
  assert.equal(sums(plan(given,{one:{counts:{giveItem:1}}}).cards.get(id).rows).need,3)
  assert.deepEqual(undoItems(given).reserved,assigned.reserved)
  assert.deepEqual(undoItems(given).stock,stock)
  assert.equal(plan(assigned,{one:{status:'failed'}}).cards.get(id).held,2)
  assert.deepEqual(assigned.stock,stock)
})

test('Items · alternative hand-ins share a counter, keys do not multiply',()=>{
  const altTask={id:'mix',objectives:[{id:'give',type:'giveItem',count:3,items:[id,alt]}]}
  const p=itemPlan([altTask],{items:{stock}},{},[])
  const row=p.cards.get(id).rows[0]
  assert.equal(row.undecided,true)
  const held=allocate({stock},p,row,'reserve',1)
  const changed=selectVariant(held,row,alt)
  const next=itemPlan([altTask],{items:changed},{},[])
  assert.equal(next.cards.get(alt).rows[0].need,2)
  assert.equal(next.cards.get(id).rows[0].need,1)
  const keys=['A','B'].map(q=>({id:q,neededKeys:[id],objectives:[]}))
  assert.equal(sums(itemPlan(keys,{}, {},[]).cards.get(id).rows).need,1)
})
