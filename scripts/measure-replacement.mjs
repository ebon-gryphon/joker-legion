// Try the same natural three, same recipient and same formation on four
// independent copies. Stop playing cards after the three in every arm.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as E from '../src/engine.js'
import {replacementOrder} from '../src/recruitOrder.js'
import {energyLimit} from '../src/legacyRun.js'
import {playMuster} from './measure-muster.mjs'
import {result} from './measure-priorities.mjs'

function fight(g){
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
}

function tryPlacement(save,id,action,choice){
  const g=E.restoreGame(save)
  if(!E.resolveRecruit(g,g.pendingRecruit.unit.id,action,id,choice)){
    assert.equal(action,'quick-fusion')
    return null
  }
  if(g.formation!=='hunt')assert(E.setFormation(g,'hunt'))
  // The hand was paid on deploy, but passives refund on placement.
  const {light,diamondRefund}=save.pendingRecruit.preview.buildPlan
  assert.equal(g.energy,Math.min(energyLimit(g),save.energy+light+diamondRefund))
  const gold=g.gold,readyRng=g.rng
  fight(g)
  const event=g.lastCombatReport.bookEvents.find(e=>e.id==='snipe')
  assert(event)
  return {...result(g),gold,readyRng,hits:event.hits,extra:event.damage}
}

const rows=[]
for(const policy of ['partners','rotate'])for(const difficulty of ['standard','veteran']){
  for(let seed=1;seed<=24;seed++)playMuster(seed,difficulty,policy,(source,played,complete)=>{
    if(!complete || source.wave===12 || source.allies.length!==E.FIELD_LIMIT ||
        source.allies.some(u=>u.type==='ranger'))return
    const ready=E.restoreGame(E.snapshotGame(source))
    fight(ready)
    if(ready.phase!=='shop')return
    const reward=ready.rewards[0],k=reward.payload?.handKey
    const branch=ready.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
    assert(E.chooseReward(ready,reward.id,branch))
    if(ready.handLevels.three!==1 || !E.trainOrder(ready,'three','snipe'))return
    assert(E.nextWave(ready))
    if(ready.pendingRecruit)return
    const start=E.snapshotGame(ready)
    for(const rank of new Set(ready.hand.map(c=>c.rank))){
      const cards=ready.hand.filter(c=>c.rank===rank)
      if(cards.length!==3)continue
      const g=E.restoreGame(start)
      for(const c of cards)assert(E.selectCard(g,c.id))
      const p=E.previewHand(g)
      if(!p.canDeploy || p.key!=='three')continue
      assert(E.deploy(g))
      const save=E.snapshotGame(g)
      for(const {id} of g.allies){
        if(!replacementOrder(g,id))continue
        const keep=tryPlacement(save,id,'replace')
        const send=tryPlacement(save,id,'replace',{orderTarget:'ranger'})
        assert.equal(keep.readyRng,send.readyRng)
        assert.equal(keep.gold,send.gold)
        assert.equal(keep.hits,0)
        rows.push({seed,difficulty,policy,wave:g.wave,rank,id,score:p.score.total,cost:p.cost,keep,send,
          training:tryPlacement(save,id,'training'),fusion:tryPlacement(save,id,'quick-fusion')})
      }
    }
  })
}
const pairs=rows.filter(r=>r.fusion)
const holds=r=>r.phase!=='lost'
const summary={
  hands:new Set(rows.map(r=>[r.seed,r.difficulty,r.policy,r.wave,r.rank].join('/'))).size,
  positions:rows.length,allFour:pairs.length,
  wonByRedirect:rows.filter(r=>!holds(r.keep)&&holds(r.send)).length,
  lostByRedirect:rows.filter(r=>holds(r.keep)&&!holds(r.send)).length,
  fasterWithNoWorseSurvival:pairs.filter(r=>holds(r.send)&&[r.keep,r.training,r.fusion].every(a=>
    r.send.life>=a.life && r.send.deaths<=a.deaths && r.send.seconds<a.seconds)).length,
  holds:Object.fromEntries(['keep','send','training','fusion'].map(key=>[key,pairs.filter(r=>holds(r[key])).length])),
}
const sample=rows.find(r=>r.seed===22 && r.difficulty==='standard' && r.policy==='partners' &&
  r.wave===6 && r.rank==='J' && r.id==='ally-60')
assert.equal(sample.send.hits,23)
assert.deepEqual([sample.keep,sample.send,sample.training,sample.fusion].map(a=>[a.life,a.deaths,a.seconds]),
  [[0,5,51.57],[12,3,45.43],[12,0,28.37],[12,0,27.53]])
console.log(summary)
const dir=resolve(process.argv[2] || 'output/mvp13/replacement')
mkdirSync(dir,{recursive:true})
writeFileSync(resolve(dir,'positions.json'),JSON.stringify({summary,rows})+'\n')
