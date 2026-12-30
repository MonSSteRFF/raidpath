import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {questTracker} from '../public/progress.js'

const quest=(map,id)=>map.quests.find(q=>q.id===id)
const {interchange,customs,lab,terminal,woods}=maps
function profile(){
  const data=new Map()
  const get=(k,fallback)=>structuredClone(data.get(k)??fallback)
  const set=(k,v)=>data.set(k,structuredClone(v))
  return ()=>questTracker(maps,get,set)
}

test('marking the whole quest and undoing it after a restart preserves prior objectives',()=>{
  const start=profile(),first=start(),q=quest(interchange,'files')
  const state=first.load(interchange)
  first.togglePoint(q.points[0])
  assert.ok(!state.completed.has(q.id))
  first.toggleQuest(q)
  assert.ok(state.completed.has(q.id))
  assert.equal(state.done.size,3)
  const second=start(),restored=second.load(interchange)
  assert.ok(restored.completed.has(q.id))
  second.toggleQuest(q)
  assert.deepEqual(restored.done,new Set(['goshan']))
  for(const p of q.points.slice(1))second.togglePoint(p)
  assert.ok(restored.completed.has(q.id))
  second.toggleQuest(q)
  assert.equal(restored.done.size,2)
  assert.ok(!restored.completed.has(q.id))
})

test('partial local and shared kill counts survive completion and undo',()=>{
  const start=profile()
  for(const [id,destination] of [['ultra',interchange],['peace-begins-with-me',customs]]){
    const tracker=start(),q=quest(interchange,id),p=q.points[0]
    const state=tracker.load(interchange)
    tracker.togglePoint(p,2)
    tracker.toggleQuest(q)
    assert.equal(state.counts[p.id],p.limit)
    const other=start()
    assert.ok(other.load(destination).completed.has(id))
    other.toggleQuest(quest(destination,id))
    const after=tracker.load(interchange)
    assert.equal(after.counts[p.id],2)
    assert.ok(!after.completed.has(id))
  }
})

test('a multi-map quest stays in search until every part is finished',()=>{
  const tracker=profile()(),q=quest(interchange,'lay-the-cable')
  const state=tracker.load(interchange)
  for(const p of q.points)tracker.togglePoint(p)
  assert.ok(!state.completed.has(q.id))
  tracker.toggleQuest(q)
  assert.ok(state.completed.has(q.id))
  const next=tracker.load(customs)
  assert.ok(next.completed.has(q.id))
  tracker.toggleQuest(quest(customs,q.id))
  assert.equal(next.done.size,0)
  assert.equal(tracker.load(interchange).done.size,q.points.length)
})

test('legacy IDs link the same quest across maps without merging faction variants',()=>{
  const tracker=profile()()
  tracker.load(interchange)
  tracker.toggleQuest(quest(interchange,'camera'))
  assert.ok(tracker.load(woods).completed.has('informed-means-armed'))
  const state=tracker.load(lab)
  tracker.toggleQuest(quest(lab,'drip-out-part-1-bear'))
  assert.ok(state.completed.has('drip-out-part-1-bear'))
  assert.ok(!state.completed.has('drip-out-part-1-usec'))
})

test('Ticket objectives remain linked to the guide without finishing the entire walkthrough',()=>{
  const tracker=profile()(),q=quest(terminal,'ticket')
  const state=tracker.load(terminal)
  tracker.toggleQuest(q)
  assert.ok(state.done.has('guide-boat')&&state.done.has('guide-pier'))
  assert.ok(!state.completed.has('ticket-route'))
  tracker.toggleQuest(q)
  assert.equal(tracker.load(terminal).done.size,0)
})

test('changing a quest leaves unrelated saved progress and temporary link data alone',()=>{
  const start=profile(),a=start(),b=start()
  const state=a.load(interchange,new URLSearchParams('done=book1&kills=ultra-kills:3'))
  assert.ok(state.done.has('book1'))
  assert.equal(state.counts['ultra-kills'],3)
  b.load(interchange)
  b.togglePoint(quest(interchange,'success').points[1])
  a.toggleQuest(quest(interchange,'files'))
  const after=start().load(interchange)
  assert.ok(after.done.has('book2'))
  assert.ok(!after.done.has('book1'))
  assert.equal(after.counts['ultra-kills'],0)
})
