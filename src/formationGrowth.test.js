import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as E from './engine.js'
import { DETACHMENTS } from './recruitment.js'
import { leadOptions, preferLead } from './musterLead.js'
import { compareGrowth, growthCases } from '../scripts/measure-growth.mjs'
import { mergeWarning } from './forge.js'
import { restedSoldier } from './standingArmy.js'
import { soldierValue, trainingBonus, trainingPreview } from './training.js'
import { deliverEnlistments } from './campArmy.js'

// Start with a prepared army. All contracts below use the actual opening deck,
// score trace, quality roll and generated talents of the indicated seed.
function camp({seed=8, grade=0, partner=null, other=true, main='high'}={}) {
  const g=E.createGame({seed})
  g.gold=40
  function add(pattern,grade=0) {
    const face=DETACHMENTS[pattern].members[0]
    return E.addUnit(g,face.type,'ally',1,{identity:{...face,pattern,grade}})
  }
  const hero=add(main,grade)
  if(partner) assert.ok(E.forgeUnit(g,hero.id,add(partner).id,'profession',{skip:true}))
  const ally=add('twoPair')
  if(other) assert.ok(E.forgeUnit(g,ally.id,add('three').id,'profession',{skip:true}))
  add('pair')
  add('high')
  add('three')
  assert.equal(g.allies.length,E.FIELD_LIMIT)
  return g
}

function choose(g,...faces) {
  for(const face of faces) {
    const card=g.hand.find(c=>c.suit+c.rank===face)
    assert.ok(card,face)
    assert.ok(E.selectCard(g,card.id))
  }
}

function play(g,...faces) {
  choose(g,...faces)
  assert.ok(E.deploy(g))
  return g.pendingRecruit.unit
}

// Verify both the displayed fraction and the actual split between training
// growth and the material's untrained base. None of these fixtures has buffs.
function checkMerge(g,kind,share) {
  const hero=g.allies[0], donor=g.pendingRecruit.unit
  const snap=E.snapshotGame(g)
  const merge=E.pendingMerge(g,hero.id)
  assert.equal(merge.kind,kind)
  assert.equal(mergeWarning(g,hero.id,donor.id,kind).share,share)
  const xp=hero.trainingXp+soldierValue(donor)
  const before=trainingBonus(hero.trainingXp,g.wave), after=trainingBonus(xp,g.wave)
  const {result}=merge
  assert.equal(result.trainingXp,xp)
  assert.equal(result.atk,hero.atk+after.atk-before.atk+Math.round(donor.atk*share))
  assert.equal(result.maxHp,hero.maxHp+after.hp-before.hp+Math.round(donor.maxHp*share))
  assert.equal(result.hp,result.maxHp)
  assert.deepEqual(E.snapshotGame(g),snap)
  return result
}

function confirm(g,preview,choice) {
  const hero=g.allies[0], id=g.pendingRecruit.unit.id
  const {gold,rng}=g
  const action=choice?'fusion':'quick-fusion'
  const cost=E.pendingMerge(g,hero.id).cost
  assert.ok(E.resolveRecruit(g,id,action,hero.id,choice))
  assert.equal(g.gold,gold-cost)
  assert.equal(g.rng,rng)
  assert.equal(g.allies.length,E.FIELD_LIMIT)
  assert.equal(g.pendingRecruit,null)
  const settled=restedSoldier(hero)
  for(const key of ['atk','heal','maxHp','level','trainingGrowth','trainingXp','fusionJobs','lessons'])
    assert.deepEqual(settled[key],preview[key],key)
  const snapshot=E.snapshotGame(g)
  assert.equal(E.resolveRecruit(g,id,action,hero.id,choice),false)
  assert.deepEqual(E.snapshotGame(g),snapshot)
  return settled
}

test('满编首副职按同点先选判定，忽略更大的踢脚牌、受令战团和新兵本身花色',()=>{
  const outcomes=[]
  for(const matched of [true,false]) {
    const g=camp()
    assert.ok(E.setOrderTarget(g,'healer'))
    const donor=matched ? play(g,'♣K','♠10','♣10') : play(g,'♠Q','♣10','♠10')
    assert.equal(g.pendingRecruit.preview.target,'healer')
    assert.equal(donor.jobId,'priest')
    assert.equal(E.pendingMerge(g,g.allies[0].id).cost,5)
    const result=checkMerge(g,'profession',matched ? .5 : 0)
    assert.equal(result.heal,result.trainingGrowth.atk+(matched?Math.round(donor.heal*.5):0))
    const hero=confirm(g,result,{id:'all-support'})
    assert.deepEqual(hero.talents,[{id:'all-support',level:2}])
    assert.deepEqual(hero.fusionJobs,['blade','priest'])
    outcomes.push([g.lastDeploy.score,g.energy,g.gold,g.rng,hero.trainingXp,hero.trainingGrowth])
  }
  assert.deepEqual(outcomes[0],outcomes[1])
})

test('两对取最高一对中先选的牌，不能让先选的小对子决定材料份额',()=>{
  const g=camp()
  play(g,'♣4','♥4','♠10','♣10')
  assert.equal(g.pendingRecruit.preview.key,'twoPair')
  confirm(g,checkMerge(g,'profession',.5))
})

test('铁卫、牧师、游侠、术士分别认自己的战团花色，与主兵牌面和出牌目标无关',()=>{
  for(const [main,seed,match,miss] of [
    ['twoPair',8,'♠Q','♥4'], ['pair',8,'♥4','♠Q'], ['three',8,'♣7','♥4'], ['flush',4,'♦J','♠K'],
  ]) {
    for(const card of [match,miss]) {
      const g=camp({seed,main})
      play(g,card)
      confirm(g,checkMerge(g,'profession',card===match ? .5 : 0))
    }
  }
})

test('改选、放弃特技替换、待安置读档与最终确认不提前结算，快捷和手动放弃实战同档',()=>{
  const g=camp()
  const before=E.snapshotGame(g)
  choose(g,'♠10','♣10')
  assert.equal(E.previewHand(g).key,'pair')
  choose(g,'♠10','♣10')
  assert.deepEqual(E.snapshotGame(g),before)
  const donor=play(g,'♣10','♠10')
  const snapshot=E.snapshotGame(g)
  const result=checkMerge(g,'profession',0)
  assert.equal(E.resolveRecruit(g,donor.id,'fusion',g.allies[0].id,{id:'all-salute'}),false)
  assert.deepEqual(E.snapshotGame(g),snapshot)
  const restored=E.restoreGame(snapshot)
  assert.ok(restored)
  assert.deepEqual(checkMerge(restored,'profession',0),result)
  const a=confirm(g,result), b=confirm(restored,result,{skip:true})
  assert.deepEqual(a.talents,before.allies[0].talents)
  assert.deepEqual(a,b)
  for(const state of [g,restored]) {
    assert.ok(E.beginBattle(state))
    while(state.phase==='battle') E.tick(state,.25)
    assert.equal(state.phase,'shop')
  }
  assert.equal(g.rng,restored.rng)
  assert.deepEqual(E.snapshotGame(g),E.snapshotGame(restored))
})

test('多名双职兵同职升星看花色，专职升星和唯一双职兵始终保留 80%',()=>{
  for(const [partner,other,face,share] of [
    ['three',true,'♣7',0],['three',true,'♠Q',.8],[null,true,'♣7',.8],['three',false,'♣7',.8],
  ]) {
    const g=camp({partner,other})
    play(g,face)
    const hero=confirm(g,checkMerge(g,'promote',share))
    assert.equal(hero.level,2)
  }
})

test('已有首副职再融新职业或重复职业，各自保留原份额或只获得经验与能力',()=>{
  for(const [partner,share] of [['three',.25],['pair',.075]]) {
    for(const matched of [true,false]) {
      const g=camp({partner})
      play(g,...(matched?['♠10','♣10']:['♣10','♠10']))
      const hero=confirm(g,checkMerge(g,'profession',matched?share:0))
      assert.equal(hero.lessons.filter(id=>id==='priest').length,1)
    }
  }
})

test('没有其他在场双职兵时不检查花色，阵亡兵和镜像不占名额',()=>{
  for(const state of ['none','down','echo']) {
    const g=camp({other:state!=='none'})
    if(state==='down')g.allies[1].hp=0
    if(state==='echo')g.allies[1].echoUntil=10
    play(g,'♣10','♠10')
    checkMerge(g,'profession',.5)
  }
})

test('品质晋升、无手牌的收编与工坊老兵合编不受花色约束',()=>{
  const g=camp({seed:104,grade:4,partner:'three'})
  assert.equal(play(g,'♦A').grade,4)
  assert.equal(confirm(g,checkMerge(g,'ascend',.5)).grade,5)

  const enlist=camp({partner:'three'})
  enlist.waveBonuses.active.enlistPatterns=['twoPair']
  deliverEnlistments(enlist)
  assert.equal(enlist.pendingRecruit.source,'enlist')
  confirm(enlist,checkMerge(enlist,'profession',.25))

  const workshop=camp({partner:'three'})
  const [hero,,donor]=workshop.allies
  assert.equal(mergeWarning(workshop,hero.id,donor.id,'profession').share,.25)
  const old=hero.atk, before=trainingBonus(hero.trainingXp,1)
  assert.ok(E.forgeUnit(workshop,hero.id,donor.id,'profession',{skip:true}))
  assert.equal(hero.atk,old+trainingBonus(hero.trainingXp,1).atk-before.atk+Math.round(donor.atk*.25))
})

test('花色不合也可改选免费集训，每位接收者都获得原本的双倍历练成长',()=>{
  const g=camp({partner:'three'})
  const donor=play(g,'♣10','♠10')
  checkMerge(g,'profession',0)
  const xp=soldierValue(donor)
  for(const prior of g.allies) {
    const state=E.restoreGame(E.snapshotGame(g))
    const preview=trainingPreview(state,prior,xp)
    assert.ok(E.resolveRecruit(state,donor.id,'training',prior.id))
    const unit=restedSoldier(state.allies.find(u=>u.id===prior.id))
    const a=trainingBonus(prior.trainingXp,g.wave), b=trainingBonus(prior.trainingXp+xp,g.wave)
    assert.equal(unit.atk-prior.atk,2*(b.atk-a.atk))
    assert.equal(unit.maxHp-prior.maxHp,2*(b.hp-a.hp))
    assert.equal(unit.heal-prior.heal,preview.heal)
    assert.equal(unit.trainingXp,prior.trainingXp+xp)
    assert.deepEqual(unit.talents,prior.talents)
    assert.equal(state.gold,g.gold)
  }
})

test('同点换领牌只调整并列最高的计分牌，保留其他牌位置且不消耗资源',()=>{
  const g=camp()
  choose(g,'♣10','♠Q','♠10')
  const plan=E.previewHand(g)
  const options=leadOptions(g,plan)
  const cards=plan.scoreTrace.scoringCards
  const [first,kicker,second]=g.selected
  const before=E.snapshotGame(g)
  assert.equal(options.lead.id,first)
  assert.equal(options.tied.length,2)
  assert.equal(preferLead(g.selected,cards,kicker),g.selected)
  assert.equal(preferLead(g.selected,cards,'missing'),g.selected)
  const ids=preferLead(g.selected,cards,second)
  assert.deepEqual(ids,[second,kicker,first])
  assert.deepEqual(E.snapshotGame(g),before)
  g.selected=ids
  const changed=E.previewHand(g)
  const switched=leadOptions(g,changed)
  assert.equal(switched.lead.id,second)
  assert.equal(switched.regiment.name,'铁卫')
  assert.deepEqual(switched.tied,options.tied)
  assert.deepEqual(changed.score,plan.score)
  assert.equal(changed.cost,plan.cost)
  assert.equal(changed.target,plan.target)
  assert.equal(g.rng,before.rng)
  assert.equal(leadOptions(camp({other:false}),plan),null)
  assert.equal(leadOptions(g,{...plan,overflow:0}),null)
})

test('满编培养按已付费的出牌记录取领牌，缺少展示行仍能正确结算',()=>{
  const g=camp()
  play(g,'♣10','♠10')
  const save=E.snapshotGame(g)
  delete save.pendingRecruit.preview.scoreTrace.scoringCards
  const resumed=E.restoreGame(save)
  assert(resumed)
  checkMerge(resumed,'profession',0)
})

test('1.2 真实备战旧档保留原治疗力，同点换领牌仍会改变守王胜负',()=>{
  const checkpoint=JSON.parse(readFileSync(new URL('../scripts/fixtures/mvp12-rotate-3-w6.json',import.meta.url)))
  const boss=compareGrowth({...growthCases[0],checkpoint})
  assert.equal(boss.score,28)
  assert.deepEqual(boss.trials.map(t=>[t.cardSlot,t.leaderAfter.trainingXp,t.phase,t.deaths]),[
    ['♣2',17,'lost',5],['♠2',17,'shop',0],
  ])
})

test('同种子真实远征只换领牌，枪兵守王与刀兵、焰术师的培养取舍可复现',()=>{
  const [boss,team]=growthCases.map(compareGrowth)
  assert.equal(boss.score,28)
  assert.deepEqual(boss.trials.map(t=>[t.cardSlot,t.leaderAfter.trainingXp,t.phase,t.deaths,t.seconds,t.rngAfterBattle]),[
    ['♣2',17,'shop',4,35.5,604861270],['♠2',17,'shop',0,28.33,604861270],
  ])
  assert.deepEqual(team.trials.map(t=>[t.cardSlot,t.leaderAfter.atk,t.life]),[
    ['♠3',47,12],['♦3',37,12],['♠3',113,12],['♦3',123,12],
  ])
  assert.equal(new Set(team.trials.map(t=>t.rngAfterBattle)).size,1)
})
