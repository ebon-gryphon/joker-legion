import test from 'node:test'
import assert from 'node:assert/strict'
import {computed, reactive} from 'vue'
import * as E from './engine.js'
import {formationHint,pickFormationHint} from './formationHint.js'
import {pickLine,playLines} from './roleLines.js'
import {roleCheckpoint} from '../scripts/measure-role-play.mjs'

const addFront=(game,pattern='high')=>E.addUnit(game,'knight','ally',1,{identity:{suit:'♠',rank:'4',pattern}})
const open=seed=>E.createGame({seed,doctrine:'arcane'})

test('按阵容只读公开手牌和在场军团，六名小丑满编前后预选、续档均与手动操作一致',()=>{
  for(const id of ['ghost','mirror','bell','voice','sleeve','escape']){
    for(const wave of [1,3]){
      const before=roleCheckpoint(id,41,wave,'base')
      const g=E.restoreGame(before)
      const original=structuredClone(g), regular=E.recommendHand(g)
      const hidden=new Proxy(g,{get(target,key){
        assert(!['deck','seed','rng'].includes(key),'unexpected '+String(key))
        return target[key]
      }})
      const hint=formationHint(hidden)
      assert(hint)
      assert.equal(hint.overflow,wave===3)
      assert.deepEqual(hint,formationHint(g))
      assert.deepEqual(E.recommendHand(g),regular)
      assert.deepEqual(g,original)
      assert(pickLine(g,hint))
      const manual=E.restoreGame(before)
      for(const card of hint.ids)assert(E.selectCard(manual,card))
      assert(E.setOrderTarget(manual,hint.target))
      assert.deepEqual(g,manual)
      const p=E.previewHand(E.restoreGame(E.snapshotGame(g)))
      assert.deepEqual([p.key,p.profession,p.cost,p.score.total,p.target],
        [hint.key,hint.profession,hint.cost,hint.score,hint.target])
      assert.equal(formationHint(g),null)
      assert(!pickFormationHint(g,hint))
      assert.deepEqual(g,manual)
    }
  }
})

test('按阵容区分已经生效的副职、后续传承和候补，兼修枪兵可让两对改为补治疗',()=>{
  const g=open(3)
  const unit=addFront(g,'straight')
  assert.equal(formationHint(g).why,'补群攻')
  assert.equal(formationHint(g).key,'twoPair')
  unit.fusionJobs=['cavalry','pike','priest']
  assert.equal(formationHint(g).key,'pair')
  assert.equal(formationHint(g).why,'补持续治疗')
  E.addUnit(g,'healer','ally',1,{reserve:true,identity:{suit:'♥',rank:'3',pattern:'pair'}})
  assert.equal(formationHint(g).why,'补持续治疗')
  unit.fusionJobs=['cavalry','priest','pike']
  assert.equal(formationHint(g).why,'补群攻')
})

test('长弓副职不改变主职射程，满编时说明替换才能补后排，锁定全员不能许诺替换',()=>{
  const g=open(1)
  const leader=addFront(g)
  leader.fusionJobs=['blade','archer']
  const draft=formationHint(g)
  assert.equal(draft.key,'three')
  assert.equal(draft.why,'补后排火力')
  while(g.allies.length<E.FIELD_LIMIT)addFront(g)
  const full=formationHint(g)
  assert(full.overflow)
  assert.equal(full.why,'可替换上阵补后排')
  assert.equal(full.target,'knight')
  assert(!pickLine(g,draft))
  g.allies.forEach(u=>u.locked=true)
  assert.doesNotMatch(formationHint(g).why,/替换/)
  assert(!pickLine(g,full))
  assert.deepEqual(g.selected,[])
})

test('按阵容只在有金币且能兼修时提示付费，免费升星不收费，售出搭档后原选牌仍可正常使用',()=>{
  const g=open(3)
  while(g.allies.length<E.FIELD_LIMIT)addFront(g)
  const hint=formationHint(g)
  const compare=structuredClone(g)
  assert(pickFormationHint(compare,hint))
  assert(E.deploy(compare))
  const fusion=E.pendingMerge(compare,compare.allies[0].id)
  assert.equal(fusion.kind,'profession')
  assert.equal(hint.why,'可花 '+fusion.cost+' 金融合补治疗')
  g.gold=0
  assert.doesNotMatch(formationHint(g).why,/融合补治疗/)
  assert(!pickLine(g,hint))
  const free=open(9)
  while(free.allies.length<E.FIELD_LIMIT)addFront(free)
  free.gold=0
  const promotion=formationHint(free)
  assert.match(promotion.why,/升星/)
  assert(pickFormationHint(free,promotion))
  assert(E.deploy(free))
  const result=E.pendingMerge(free,free.allies[0].id)
  assert.deepEqual([result.kind,result.cost],['promote',0])
  const bank=E.createGame({seed:41,doctrine:'sleeve'})
  bank.jokers=[]
  assert.deepEqual(playLines(bank),[])
  const fallback=formationHint(bank)
  assert.doesNotMatch(fallback.why,/赚金/)
  assert(pickLine(bank,fallback))
})

test('推荐不会发令、支付或消耗戏法，过期选择和伪造分数均拒绝，模拟时钟不引发逐帧重算',()=>{
  const g=reactive(open(1))
  let calls=0
  const hint=computed(()=>{calls++;return formationHint(g)})
  const row=hint.value
  E.tick(g,.25)
  assert.deepEqual(hint.value,row)
  assert.equal(calls,1)
  assert(!pickLine(g,{...row,score:row.score+1}))
  for(const change of [{phase:'battle'},{energy:0},{pendingRecruit:{}},{handsLeft:0},{selected:[row.ids[0]]}]){
    const view={...g,...change}
    assert.equal(formationHint(view),null)
    assert(!pickFormationHint(view,row))
  }
  const prepaid={...g,energy:0,paidHandsLeft:1}
  assert.equal(formationHint(prepaid).cost,0)
  assert(!pickFormationHint(prepaid,row))
  assert.deepEqual(g.selected,[])
  assert.equal(g.trickUsed,false)
  assert.equal(g.combatLedger.orders.length,0)
})

test('按阵容给牌谱三条选择实际受令游侠，鬼手改点后仍需本人确认出牌',()=>{
  const g=open(1)
  addFront(g)
  g.handLevels.three=2
  g.handBranches.three='volley'
  const hint=formationHint(g)
  assert.deepEqual([hint.key,hint.target],['three','ranger'])
  assert(pickLine(g,hint))
  assert.equal(E.previewHand(g).branch.id,'volley')
  const ghost=E.createGame({seed:3,doctrine:'iron'})
  const queen=ghost.hand.find(c=>c.rank==='Q')
  assert(E.useTrick(ghost,queen.id,1))
  const order=formationHint(ghost)
  assert.equal(order.key,'twoPair')
  assert(order.ids.includes(queen.id))
  assert(pickLine(ghost,order))
  assert.equal(ghost.tacticsReport.signature,undefined)
  assert(E.deploy(ghost))
  const [member]=ghost.tacticsReport.signature.members
  assert.equal(member.id,ghost.allies[0].id)
})
