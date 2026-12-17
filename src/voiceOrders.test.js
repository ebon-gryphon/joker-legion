import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {orderCue} from './tacticalBrief.js'

for(const [hand,branch,faces] of [['three','volley',['♠5','♦5','♣5']],['high','hold',['♠5']]]) {
  test('替嗓计分明细按真实主副队合计，不扣牌、不消耗戏法 · '+branch,()=>{
    const game=E.createGame({seed:4,doctrine:'voice'})
    for(let i=0;i<3;i++){
      for(const id of E.recommendHand(game))assert(E.selectCard(game,id))
      assert(E.deploy(game))
    }
    E.beginBattle(game)
    while(game.phase==='battle')E.tick(game,.25)
    assert(E.chooseReward(game,game.rewards[0].id))
    assert(E.trainOrder(game,hand,branch))
    assert(E.nextWave(game))
    assert(E.setOrderTarget(game,'knight'))
    for(const face of faces)assert(E.selectCard(game,game.hand.find(c=>c.suit+c.rank===face).id))
    const before=E.snapshotGame(game)
    const plan=secondary=>E.previewHand(game,game.selected,{secondary})
    assert.equal(plan().secondary,undefined)
    for(const invalid of ['knight','mage','unknown'])assert.deepEqual(plan(invalid),plan())
    const echo=plan('ranger')
    assert.equal(echo.secondary,'ranger')
    assert.deepEqual(echo.score,plan().score)
    assert.equal(echo.cost,plan().cost)
    assert.match(echo.branch.description,branch==='volley'?/游侠 2 名.*2 支备箭/:/受令 4 名/)
    if(branch==='hold'){
      const hunt={...game,formation:'spread',schedule:[{type:'hunter'}]}
      assert.match(orderCue(hunt,echo).text,/铁卫 3 人、游侠 1 人获盾/)
    }
    for(const invalid of [{...game,trickUsed:true},{...game,doctrine:'iron'}]){
      assert.equal(E.previewHand(invalid,invalid.selected,{secondary:'ranger'}).secondary,undefined)
    }
    assert.deepEqual(E.snapshotGame(game),before)
    assert(E.useTrick(game,'ranger'))
    const event=game.combatLedger.bookEvents[0]
    if(branch==='volley')assert.equal(event.armed.length,2)
    else assert.equal(event.shield,40)
    const restored=E.restoreGame(E.snapshotGame(game))
    for(const g of [game,restored]){
      assert(E.beginBattle(g))
      while(g.phase==='battle')E.tick(g,.25)
    }
    assert.deepEqual(restored.lastCombatReport,game.lastCombatReport)
    assert.equal(restored.rng,game.rng)
  })
}
