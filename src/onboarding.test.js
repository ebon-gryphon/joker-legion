import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame,deploy,beginBattle,nextWave,addUnit,setFormation,moveInCamp,useTrick,snapshotGame,restoreGame,recommendHand,previewHand,buyExtraHand } from './engine.js'
import { PERFORMERS } from './performers.js'
import { ONBOARDING_STEPS,initOnboarding,updateOnboarding,skipOnboarding,featureVisible,onboardingView,validOnboarding,migrateOnboarding,handRestHint } from './onboarding.js'

function deal(game,faces) {
  const stock=[...game.hand,...game.deck]
  const picked=faces.map(face=>stock.find(card=>card.suit+card.rank===face))
  assert.ok(picked.every(Boolean))
  const rest=stock.filter(card=>!picked.includes(card))
  game.hand=[...picked,...rest.slice(0,8-picked.length)];game.deck=rest.slice(8-picked.length);game.selected=picked.map(card=>card.id)
}
function newLearner(doctrine='iron') {const game=createGame({doctrine,seed:'tutorial'});initOnboarding(game);return game}
function advance(game) {game.phase='shop';game.rewardChosen='supply';assert.ok(nextWave(game));updateOnboarding(game,'nextWave')}
function fill(game,type='knight') {return addUnit(game,type,'ally')}

test('only explicit new-game opt-in enables coaching; old saves and disabled runs keep every feature',()=>{
  const old=createGame()
  assert.equal(onboardingView(old),null);assert.equal(old.onboarding,undefined)
  for (const key of ['orders','trick','forge','brief','feint','press','advanced']) assert.equal(featureVisible(old,key),true)
  assert.equal(migrateOnboarding(undefined),undefined)
  assert.ok(restoreGame(snapshotGame(old)))
  const game=createGame();initOnboarding(game,{enabled:false})
  assert.equal(game.onboarding.status,'skipped');assert.equal(onboardingView(game),null);assert.ok(featureVisible(game,'advanced'))
})

test('first-wave objectives follow actual recruits and front-line shields, and one pair can satisfy both effects',()=>{
  const game=newLearner()
  assert.equal(onboardingView(game).stepId,'w1-front')
  updateOnboarding(game,'deploy');assert.deepEqual(game.onboarding.done,[])
  deal(game,['♠3']);assert.ok(deploy(game));updateOnboarding(game,'deploy')
  assert.equal(onboardingView(game).stepId,'w1-healer')
  deal(game,['♥2','♦2']);game.orderTarget='knight';assert.ok(deploy(game));updateOnboarding(game,'deploy')
  assert.deepEqual(game.onboarding.done,['w1-front','w1-healer','w1-shield'])
  assert.equal(onboardingView(game).completed,3);assert.equal(onboardingView(game).stepId,null)
  assert.equal(game.handsLeft,1);assert.ok(beginBattle(game))
})

test('recruiting a priest without shielding the frontline does not finish the shield lesson',()=>{
  const game=newLearner();deal(game,['♠3']);deploy(game);updateOnboarding(game,'deploy')
  deal(game,['♥2','♦2']);game.orderTarget='healer';assert.ok(deploy(game));updateOnboarding(game,'deploy')
  assert.ok(game.onboarding.done.includes('w1-healer'));assert.ok(!game.onboarding.done.includes('w1-shield'))
  assert.equal(onboardingView(game).stepId,'w1-shield')
})

test('seed 4 hints preserve the pair, recruit the priest and shield the front without changing general recommendations',()=>{
  const game=createGame({seed:4,doctrine:'iron',difficulty:'standard'})
  initOnboarding(game)
  const first=onboardingView(game)
  assert.deepEqual(first.suggestedIds,[game.hand.find(c=>c.suit==='♠' && c.rank==='K').id])
  game.selected=first.suggestedIds
  assert.ok(deploy(game));updateOnboarding(game,'deploy')
  const before=snapshotGame(game),step=onboardingView(game)
  assert.equal(step.stepId,'w1-healer')
  assert.match(step.body,/牧师.*列盾.*受令战团.*铁卫/)
  assert.match(step.hint,/提示.*按 H.*对子/)
  assert.equal(previewHand(game,recommendHand(game)).key,'twoPair')
  assert.deepEqual(step.suggestedIds,game.hand.filter(c=>c.rank==='Q').map(c=>c.id))
  assert.deepEqual(onboardingView(restoreGame(before)).suggestedIds,step.suggestedIds)
  assert.deepEqual(snapshotGame(game),before)
  const plan=previewHand(game,step.suggestedIds)
  assert.equal(plan.key,'pair');assert.equal(plan.score.total,60);assert.equal(plan.target,'knight')
  assert.equal(plan.bonus.shield,28)
  game.selected=step.suggestedIds
  assert.ok(deploy(game));updateOnboarding(game,'deploy')
  assert.equal(game.allies[0].shield,28);assert.equal(game.allies[1].jobId,'priest')
  assert.equal(onboardingView(game).suggestedIds,undefined)
  const skipped=restoreGame(before)
  assert.ok(skipOnboarding(skipped,'all'));assert.equal(onboardingView(skipped),null)
  assert.equal(previewHand(skipped,recommendHand(skipped)).key,'twoPair')
})

test('guided hints use actual faces, leave legal pairs intact and respect the prepaid hand',()=>{
  const game=newLearner()
  deal(game,['♠A','♥A','♣K','♦9','♠8','♥7','♣4','♦2'])
  assert.deepEqual(onboardingView(game).suggestedIds,[game.hand[2].id])
  game.selected=onboardingView(game).suggestedIds
  assert.ok(deploy(game));updateOnboarding(game,'deploy')
  deal(game,['♠2','♥4','♣5','♦6','♠7','♥8','♣9','♦10']);game.selected=[]
  const first=game.hand[0],next=game.hand[1]
  assert.ok(useTrick(game,next.id,1))
  game.energy=2
  assert.deepEqual(onboardingView(game).suggestedIds,[])
  assert.match(onboardingView(game).hint,/军令不足/)
  assert.ok(buyExtraHand(game))
  const ids=onboardingView(game).suggestedIds
  assert.deepEqual(ids,[next.id,game.hand[2].id]);assert.ok(!ids.includes(first.id))
  assert.equal(previewHand(game,ids).key,'pair');assert.equal(previewHand(game,ids).cost,0)
})

test('missing a pair or exhausting hands offers an exit and never rewrites the deck, resources or legal battle entry',()=>{
  const game=newLearner();deal(game,['♠3']);deploy(game);updateOnboarding(game,'deploy')
  deal(game,['♠2','♥4','♣5','♦6','♠7','♥8','♣9','♦10']);game.selected=[]
  const before=snapshotGame(game)
  assert.match(onboardingView(game).hint,/没有对子/)
  assert.match(onboardingView(game).hint,/换牌.*免费/)
  assert.deepEqual(onboardingView(game).suggestedIds,[])
  assert.deepEqual(snapshotGame(game),before)
  game.discards=0;assert.match(onboardingView(game).hint,/换牌.*2 金币/)
  game.gold=0;assert.match(onboardingView(game).hint,/金币不足.*跳过/)
  game.handsLeft=0;assert.match(onboardingView(game).hint,/次数已用完/)
  assert.doesNotMatch(handRestHint(game),/继续组牌|加一手/);assert.match(handRestHint(game),/调整站位后出战/)
  game.gold=8;assert.match(handRestHint(game),/加一手或出战/)
  assert.ok(beginBattle(game));updateOnboarding(game,'battle')
  assert.ok(!game.onboarding.done.includes('w1-healer'))
  assert.equal(onboardingView(game).action,null)
  assert.ok(skipOnboarding(game,'step'));assert.ok(game.onboarding.skipped.includes('w1-healer'))
})

for (const actor of PERFORMERS) test(actor.name+' tutorial uses its actual trick timing and successful action',()=>{
  const game=newLearner(actor.doctrine);advance(game)
  assert.equal(onboardingView(game).stepId,'w2-trick')
  updateOnboarding(game,'trick');assert.ok(!game.onboarding.done.includes('w2-trick'))
  if (actor.id==='sleeve') {
    assert.match(onboardingView(game).hint,/战后/);assert.equal(onboardingView(game).usable,false)
    game.phase='shop';assert.equal(onboardingView(game).usable,true)
    assert.ok(useTrick(game,game.hand[0].id))
  } else if (actor.id==='ghost') {
    assert.ok(useTrick(game,game.hand.find(card=>card.rank!=='A').id,1))
  } else if (actor.id==='voice') {
    fill(game);fill(game,'healer');game.selected=[game.hand[0].id];game.orderTarget='knight'
    assert.ok(useTrick(game,'healer'))
  } else {
    const friend=fill(game);assert.ok(beginBattle(game))
    assert.equal(onboardingView(game).usable,true)
    assert.ok(useTrick(game,actor.id==='bell'?game.enemies[0].id:friend.id))
  }
  updateOnboarding(game,'trick');assert.ok(game.onboarding.done.includes('w2-trick'))
})

test('mirror teaches attachment in a full company and requires a successful cast',()=>{
  const game=newLearner('arcane');advance(game)
  for(let i=0;i<5;i++) fill(game)
  assert.match(onboardingView(game).hint,/满编.*追加基础攻击或治疗/)
  beginBattle(game);assert.equal(useTrick(game,'missing'),false)
  updateOnboarding(game,'trick',{success:false});assert.ok(!game.onboarding.done.includes('w2-trick'))
  const skipped=structuredClone(game)
  assert.ok(skipOnboarding(skipped,'step'));assert.ok(skipped.onboarding.skipped.includes('w2-trick'))
  assert.ok(useTrick(game,game.allies[0].id));assert.equal(game.allies.length,5)
  assert.equal(game.allies[0].mirrorUntil,game.time+6)
  updateOnboarding(game,'trick');assert.ok(game.onboarding.done.includes('w2-trick'))
})

test('third wave teaches real formation or placement plus a prepared bell interrupt',()=>{
  const game=newLearner();advance(game);advance(game);fill(game)
  assert.equal(onboardingView(game).stepId,'w3-formation')
  updateOnboarding(game,'formation',{previous:'guard'});assert.ok(!game.onboarding.done.includes('w3-formation'))
  const previous=game.formation;assert.ok(setFormation(game,'hunt'));updateOnboarding(game,'formation',{previous})
  assert.equal(onboardingView(game).stepId,'w3-bell')
  deal(game,['♥2','♦2']);assert.ok(deploy(game));updateOnboarding(game,'deploy')
  assert.ok(game.bellReady);assert.ok(game.onboarding.done.includes('w3-bell'))
  assert.equal(game.onboarding.status,'complete');assert.equal(onboardingView(game),null)
  assert.ok(featureVisible(game,'press'))
  const placement=newLearner();advance(placement);advance(placement);const unit=fill(placement)
  assert.ok(moveInCamp(placement,unit.id,220,230));updateOnboarding(placement,'move',{id:unit.id})
  assert.ok(placement.onboarding.done.includes('w3-formation'))
})

test('a read-only view recovers actual state after a missed event without falsely advancing old waves',()=>{
  const game=newLearner();deal(game,['♠3']);deploy(game)
  const before=snapshotGame(game)
  assert.equal(onboardingView(game).stepId,'w1-healer');assert.deepEqual(snapshotGame(game),before)
  updateOnboarding(game,'state');assert.deepEqual(game.onboarding.done,['w1-front'])
  advance(game);assert.deepEqual(game.onboarding.skipped,['w1-healer','w1-shield'])
  assert.ok(!game.onboarding.done.includes('w1-healer'))
})

test('a first-wave camp position or non-default formation cannot skip the third-wave layout lesson',()=>{
  let game=newLearner();const unit=fill(game)
  assert.ok(moveInCamp(game,unit.id,220,230));updateOnboarding(game,'move',{id:unit.id})
  assert.ok(setFormation(game,'hunt'));updateOnboarding(game,'formation',{previous:'guard'})
  assert.ok(moveInCamp(game,unit.id,240,240));updateOnboarding(game,'move',{id:unit.id})
  game=restoreGame(snapshotGame(game));assert.ok(game)
  advance(game);advance(game)
  assert.ok(game.allies.some(ally=>ally.campSpot));assert.equal(game.formation,'hunt')
  assert.equal(onboardingView(game).stepId,'w3-formation')
  updateOnboarding(game,'state');assert.ok(!game.onboarding.done.includes('w3-formation'))
  const previous=game.formation;assert.ok(setFormation(game,'spread'))
  updateOnboarding(game,'formation',{previous});assert.ok(game.onboarding.done.includes('w3-formation'))
  const restored=restoreGame(snapshotGame(game));assert.ok(restored)
  assert.ok(restored.onboarding.done.includes('w3-formation'));assert.equal(onboardingView(restored).stepId,'w3-bell')
})

test('feature visibility is UI-only and skipping all immediately exposes the complete interface',()=>{
  const game=newLearner();assert.ok(featureVisible(game,'orders'));assert.equal(featureVisible(game,'forge'),false)
  assert.equal(featureVisible(game,'brief'),false);assert.equal(featureVisible(game,'press'),false)
  advance(game);assert.ok(featureVisible(game,'forge'));assert.ok(featureVisible(game,'trick'));assert.equal(featureVisible(game,'brief'),false)
  advance(game);assert.ok(featureVisible(game,'brief'));assert.equal(featureVisible(game,'feint'),false)
  const before=snapshotGame(game);assert.ok(skipOnboarding(game,'all'))
  const after=snapshotGame(game);delete before.onboarding;delete after.onboarding;assert.deepEqual(after,before)
  for(const key of ['orders','trick','forge','brief','feint','press','advanced']) assert.ok(featureVisible(game,key))
  assert.equal(game.onboarding.status,'skipped');assert.ok(validOnboarding(game.onboarding));assert.equal(onboardingView(game),null)
})

test('saved progress is cloned and validated, with invalid IDs, overlap and forged finished states rejected',()=>{
  const game=newLearner();assert.ok(skipOnboarding(game,'step'))
  const copy=migrateOnboarding(game.onboarding);assert.deepEqual(copy,game.onboarding);copy.skipped.push('w1-healer')
  assert.notDeepEqual(copy,game.onboarding)
  for(const bad of [null,{},[],{...game.onboarding,version:2},{...game.onboarding,done:['w2-unknown']},
    {...game.onboarding,done:['w1-front']},{...game.onboarding,skipped:['w1-front','w1-front']},
    {...game.onboarding,status:'complete'},{...game.onboarding,status:'skipped'},{...game.onboarding,extra:true}]) assert.equal(validOnboarding(bad),false)
  assert.equal(ONBOARDING_STEPS.length,6)
})

test('new-game progress resumes intact while malformed optional tutorial state rejects the snapshot',()=>{
  const game=newLearner();deal(game,['♠3']);assert.ok(deploy(game));updateOnboarding(game,'deploy')
  const restored=restoreGame(snapshotGame(game));assert.ok(restored)
  assert.deepEqual(restored.onboarding,game.onboarding);assert.equal(onboardingView(restored).stepId,'w1-healer')
  const bad=snapshotGame(game);bad.onboarding.done.push('invented-step');assert.equal(restoreGame(bad),null)
})
