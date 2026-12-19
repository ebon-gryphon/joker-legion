import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {usesHealingPower} from './professionFusion.js'
import {placementIdea,growthCompare} from './growthCompare.js'
import {VETERAN_MARKS} from './training.js'
import {signatureOf} from './signature.js'
import {placements} from '../scripts/build-placements.mjs'

const samples=placements()
for(const [name,snapshot] of Object.entries(samples)){
  test('满编建议 '+name+' 预览与确认分离，刷新不消耗新兵，再次点击不重复结算',()=>{
    const g=E.restoreGame(snapshot)
    const before=E.snapshotGame(g)
    const idea=placementIdea(g)
    assert(idea)
    assert.deepEqual(placementIdea(E.restoreGame(before)),idea)
    assert.deepEqual(E.snapshotGame(g),before)
    const {unit,action}=idea
    const id=g.pendingRecruit.unit.id
    const xp=unit.trainingXp
    const offer=growthCompare(g,unit.id)
    if(name==='train'){
      assert.equal(action,'training')
      assert.equal(xp,Math.min(...g.allies.map(u=>u.trainingXp)))
      assert.deepEqual(idea.gain,offer.training)
      assert.deepEqual([idea.gain.hp,idea.gain.atk,idea.gain.xp],[86,15,6])
      const copy=E.restoreGame(before)
      copy.allies.find(u=>u.id===copy.champion.unitId).trainingXp=VETERAN_MARKS.at(-1)-1
      assert(!placementIdea(copy))
    }else{
      assert.equal(action,'fusion')
      assert.equal(idea.cost,5)
      assert.equal(idea.cost,offer.merge.cost)
      const poor=E.restoreGame(before)
      poor.gold=4
      assert.notEqual(placementIdea(poor)?.action,'fusion')
      if(name==='aid'){
        assert(!g.allies.some(usesHealingPower))
        assert.notEqual(unit.id,g.champion.unitId)
      }
    }
    const op=action==='training'?action:'quick-fusion'
    assert(E.resolveRecruit(g,id,op,unit.id))
    assert(!placementIdea(g))
    assert.equal(g.gold,before.gold-(idea.cost||0))
    const after=g.allies.find(u=>u.id===unit.id)
    if(name==='train')assert.equal(after.trainingXp,xp+idea.gain.xp)
    if(name==='paladin')assert.equal(signatureOf(g,after).name,'不屈圣骑士')
    if(name==='aid')assert(usesHealingPower(after))
    const settled=E.snapshotGame(g)
    assert(!E.resolveRecruit(g,id,op,unit.id))
    assert.deepEqual(E.snapshotGame(g),settled)
    assert(E.restoreGame(settled))
  })
}
