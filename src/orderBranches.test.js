import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {activeBranch,completeLegacyBook} from './orderBranches.js'
import {damageUnit} from './combatHealth.js'
import {unitStep} from './combatActions.js'
import {finishCombatStats} from './combatStats.js'
import {JOKER_BY_ID} from './campaignRules.js'
import {acquireBuildPassive} from './buildPassives.js'
import {createRewardOffer,createRewardShelf} from './waveRewards.js'
import {refreshShop} from './fieldShop.js'
import {firstRescueCamp} from '../scripts/rescue-route.mjs'
import {describeRescue} from './bookRescue.js'
import {regroupArmy} from './campaign.js'

const hands={high:['♠8'],pair:['♠8','♥8'],three:['♣8','♥8','♠8']}
function selectHand(g,key,rank='8'){
  dealFaces(g,hands[key].map(face=>face[0]+rank))
}
function dealFaces(g,faces){
  const stock=[...g.deck,...g.hand],cards=faces.map(face=>stock.find(c=>c.suit+c.rank===face))
  assert.ok(cards.every(Boolean))
  const rest=stock.filter(c=>!cards.includes(c))
  g.hand=[...cards,...rest.slice(0,8-cards.length)];g.deck=rest.slice(8-cards.length);g.selected=cards.map(c=>c.id)
}
function setup(key,id,level){
  const g=E.createGame({seed:'branch-check'});g.handLevels[key]=level;g.handBranches[key]=id
  const ally=E.addUnit(g,key==='three'?'ranger':'healer','ally',1)
  g.orderTarget=ally.type
  selectHand(g,key)
  const control=structuredClone(g);control.handBranches[key]=null
  const p=E.previewHand(g),base=E.previewHand(control)
  for(const field of ['grade','profession','cost','score','statBonus','recruits','scoringIds'])assert.deepEqual(p[field],base[field])
  assert.equal(g.rng,control.rng)
  return {g,ally,p,base}
}
for(const level of [2,3]){
  test('高牌·强攻 Lv.'+level+' 在逐项取整前增强攻疗',()=>{
    const {g,ally,p}=setup('high','assault',level),old={...ally}
    const force=Math.round(3*(1+Math.sqrt(p.score.total)/48)*(level===2?1.2:1.55))
    assert.equal(p.bonus.force,force);assert.ok(E.deploy(g))
    assert.equal(ally.atk-old.atk,force);assert.equal(ally.heal-old.heal,force)
    assert.equal(g.combatLedger.bookEvents[0].attack,force-Math.round(3*(1+Math.sqrt(p.score.total)/48)))
  })
  test('高牌·坚守 Lv.'+level+' 仅给实际受令成员，真实护盾可吸收伤害',()=>{
    const {g,ally,p,base}=setup('high','hold',level),shield=level===2?10:18
    const outsider=E.addUnit(g,'mage','ally',1),bench=E.addUnit(g,'knight','ally',1,{reserve:true,identity:{grade:4,pattern:'high',suit:'♠',rank:'3'}})
    assert.deepEqual(p.bonus,base.bonus);assert.ok(E.deploy(g));assert.equal(ally.shield,shield)
    assert.equal(outsider.shield,0);assert.equal(bench.shield,0);assert.ok(E.beginBattle(g))
    assert.equal(damageUnit(g,ally,shield+2),2);assert.equal(ally.shield,0)
  })
  test('对子·铁壁 Lv.'+level+' 逐次结算列盾',()=>{
    const {g,ally,p}=setup('pair','bulwark',level)
    const shield=Math.round(24*(1+Math.sqrt(p.score.total)/48)*(level===2?1.25:1.40))
    ally.shield=4;assert.equal(p.bonus.shield,shield);assert.ok(E.deploy(g));assert.equal(ally.shield,4+shield)
    selectHand(g,'pair','9');const next=E.previewHand(g);assert.ok(E.deploy(g));assert.equal(ally.shield,4+shield+next.bonus.shield)
  })
  test('对子·救护 Lv.'+level+' 列盾后签发，跨团按真实伤害顺序救一名正式伤员',()=>{
    const {g,p,base}=setup('pair','rescue',level),heal=level===2?18:30
    const a=E.addUnit(g,'mage','ally',1),b=E.addUnit(g,'mage','ally',1),echo=E.addUnit(g,'mage','ally',1),bench=E.addUnit(g,'mage','ally',1,{reserve:true,identity:{grade:4,pattern:'high',suit:'♠',rank:'3'}})
    a.hp=b.hp=echo.hp=bench.hp=110;a.maxHp=b.maxHp=echo.maxHp=bench.maxHp=110;echo.echoUntil=99
    assert.deepEqual(p.bonus,base.bonus);assert.ok(E.deploy(g));const row=g.combatLedger.bookEvents[0]
    assert.equal(row.rescueState,'armed');assert.equal(row.healed,0);assert.ok(E.beginBattle(g))
    for(const u of [echo,bench]){damageUnit(g,u,100);assert.equal(u.hp,10);assert.equal(row.rescueState,'armed')}
    const [first,other]=[a,b].sort((x,y)=>y.id.localeCompare(x.id))
    damageUnit(g,first,100);damageUnit(g,other,100)
    assert.equal(first.hp,10+heal);assert.equal(other.hp,10)
    assert.equal(row.patient,first.id);assert.equal(row.healed,heal);assert.equal(row.rescueState,'used')
  })
  test('三条·齐射 Lv.'+level+' 在飞行结束后结算，可从飞行中续档',()=>{
    const {g,ally}=setup('three','volley',level)
    assert.ok(E.deploy(g));assert.ok(E.beginBattle(g))
    const foe=g.enemies[0];foe.hp=foe.maxHp=4000;foe.shield=0
    ally.x=foe.x-16;ally.y=foe.y;ally.cooldown=0
    unitStep(g,ally,.03)
    const r=g.combatLedger.bookEvents[0];assert.equal(r.shots,1);assert.equal(r.damage,0)
    const power=ally.atk*(level===2?.4:.65);foe.shield=1
    for(const u of [...g.enemies,...g.allies])u.cooldown=10
    const copy=E.restoreGame(E.snapshotGame(g));assert.ok(copy)
    for(const state of [g,copy])E.tick(state,.4)
    assert.ok(Math.abs(r.damage-(power-1))<1e-8);assert.equal(r.blocked,1)
    assert.deepEqual(g.combatLedger.bookEvents,copy.combatLedger.bookEvents);assert.equal(g.rng,copy.rng)
  })
  test('三条·狙杀 Lv.'+level+' 首领与行为单位结算增量，普通敌军不受影响',()=>{
    const {g,ally}=setup('three','snipe',level);assert.ok(E.deploy(g))
    const other=E.addUnit(g,'ranger','ally',1)
    assert.ok(E.beginBattle(g))
    const extra=level===2?25:40
    for(const type of ['boss','finalBoss','hunter','banner','cantor','splitter','brood','raider','bat','archer']){
      const foe=E.addUnit(g,type,'enemy',1);assert.ok(foe,type)
      foe.hp=foe.maxHp=1000;foe.shield=10
      const expected=['raider','bat','archer'].includes(type)?0:extra
      assert.equal(damageUnit(g,foe,100,0,other),90)
      assert.equal(damageUnit(g,foe,100,0,ally),100+expected,type);g.enemies.pop()
    }
    assert.equal(g.combatLedger.bookEvents[0].damage,7*extra)
  })
}
test('研习与补选原子提交，未选择、串用、换支和重复提交均不扣费',()=>{
  const g=E.createGame({seed:7});g.phase='shop';g.rewardChosen='supply';g.gold=30
  const snapshot=structuredClone(g)
  for(const id of [null,'rescue','constructor']){assert.equal(E.trainOrder(g,'high',id),false);assert.deepEqual(g,snapshot)}
  assert.ok(E.trainOrder(g,'high','hold'));assert.equal(g.gold,25);assert.equal(E.trainOrder(g,'high'),false)
  g.trainedHere=false;assert.equal(E.trainOrder(g,'high','assault'),false);assert.ok(E.trainOrder(g,'high'))
  assert.deepEqual(g.handBranches,{high:'hold',pair:null,three:null});assert.equal(g.rng,snapshot.rng)
  const old=E.snapshotGame(E.createGame({seed:8}));old.handLevels.pair=3
  for(const field of [undefined,{},'broken',{pair:'volley',high:'hold'}]){
    old.handBranches=field;const restored=E.restoreGame(old);assert.ok(restored);assert.equal(activeBranch(restored,'pair'),null)
    assert.ok(completeLegacyBook(restored,'pair','rescue'));assert.equal(completeLegacyBook(restored,'pair','bulwark'),false)
    assert.equal(activeBranch(E.restoreGame(E.snapshotGame(restored)),'pair').value,30)
    assert.deepEqual([restored.gold,restored.rng],[old.gold,old.rng])
  }
})
test('相同选择重放一致，两个分支购买后的牌序、货架和奖励抽选一致',()=>{
  function play(branch){
    const g=E.createGame({seed:3});g.phase='shop';g.rewardChosen='supply';g.gold=10;assert.ok(E.trainOrder(g,'high',branch))
    refreshShop(g);assert.ok(E.nextWave(g))
    return g
  }
  const a=play('hold'),b=play('assault');assert.deepEqual(a,play('hold'))
  assert.deepEqual(createRewardShelf(a),createRewardShelf(b))
  for(const key of ['rng','deck','hand','shop','gold','energy'])assert.deepEqual(a[key],b[key])
})
test('免费牌谱奖励使用相同分支校验，一次领取',()=>{
  const g=E.createGame({seed:2});g.phase='shop';g.rewardChosen=false;g.rewardState={wave:g.wave,claimedId:null}
  let offer;do{offer=createRewardOffer(g,'order-notes')}while(offer.payload.handKey!=='three')
  g.rewards=[offer];const before=structuredClone(g)
  assert.equal(E.chooseReward(g,offer.id),false);assert.deepEqual(g,before)
  assert.ok(E.chooseReward(g,offer.id,'snipe'));assert.equal(g.rng,before.rng);assert.equal(g.gold,before.gold)
  assert.equal(E.chooseReward(g,offer.id,'volley'),false);assert.equal(g.handBranches.three,'snipe')
})
test('救护满血签发、半血不触发，治疗加成和缺血上限走真实入口',()=>{
  for(const maxHp of [20,100]){
    const {g,ally,p}=setup('pair','rescue',2);assert.match(p.branch.description,/将签发救护令/)
    g.jokers.push({...JOKER_BY_ID['healer-brooch'],quantity:2})
    assert.ok(E.deploy(g));assert.ok(E.beginBattle(g));const row=g.combatLedger.bookEvents[0]
    assert.equal(row.healed,0);ally.hp=ally.maxHp=maxHp
    damageUnit(g,ally,ally.shield);assert.equal(ally.hp,maxHp);assert.equal(row.rescueState,'armed')
    damageUnit(g,ally,maxHp/2);assert.equal(row.rescueState,'armed')
    damageUnit(g,ally,1);assert.equal(row.healed,Math.min(maxHp/2+1,18*1.04))
    assert.equal(g.combatLedger.systems.find(s=>s.id==='book-rescue').healed,row.healed)
  }
})
test('救护不会把致命伤、保命、死亡或敌人解释为可治疗的伤员',()=>{
  for(const protection of [null,'lifeline','royalWard']){
    const {g,ally}=setup('pair','rescue',2);assert.ok(E.deploy(g));assert.ok(E.beginBattle(g))
    const row=g.combatLedger.bookEvents[0],enemy=g.enemies[0]
    damageUnit(g,enemy,enemy.hp*.6,0,ally);assert.equal(row.rescueState,'armed')
    if(protection)ally[protection]=true
    damageUnit(g,ally,ally.shield+ally.hp+10,0,enemy)
    assert.equal(row.rescueState,'armed');assert.equal(row.healed,0)
    if(!protection){assert.equal(ally.hp,0);damageUnit(g,ally,1);assert.equal(ally.hp,0)}
    else assert.ok(ally.hp>0)
    assert.equal(g.combatLedger.systems.some(s=>s.id==='book-rescue'),false)
  }
})
test('已签发后在备战中受伤也不能提前消耗救护令',()=>{
  const {g,ally}=setup('pair','rescue',2)
  assert.ok(E.deploy(g))
  damageUnit(g,ally,ally.shield+ally.hp*.6)
  const row=g.combatLedger.bookEvents[0]
  assert.ok(ally.hp<ally.maxHp*.5)
  assert.equal(row.rescueState,'armed');assert.equal(row.healed,0)
  assert.ok(E.beginBattle(g));assert.equal(row.rescueState,'armed')
  damageUnit(g,ally,1,0,g.enemies[0]);assert.equal(row.rescueState,'used')
})
test('重复对子只保留最高救护令；归队和未触发的波末均释放机会',()=>{
  const {g}=setup('pair','rescue',2);assert.ok(E.deploy(g));selectHand(g,'pair','9')
  assert.match(E.previewHand(g).branch.description,/已有|已持有/)
  assert.ok(E.deploy(g));const [first,duplicate]=g.combatLedger.bookEvents
  assert.equal(first.rescueState,'armed');assert.match(describeRescue(duplicate),/本次未叠加/)
  // Exercise renewal independently of the shop, which normally only changes levels between waves.
  g.handLevels.pair=3;selectHand(g,'pair','J');assert.ok(E.deploy(g))
  const stronger=g.combatLedger.bookEvents.at(-1)
  assert.equal(first.rescueState,'superseded');assert.equal(stronger.value,30);assert.equal(stronger.rescueState,'armed')
  const camp=E.restoreGame(E.snapshotGame(g));regroupArmy(camp)
  assert.equal(camp.combatLedger.bookEvents.at(-1).rescueState,'expired')
  assert.ok(E.beginBattle(g))
  const report=finishCombatStats(g,'cleared')
  assert.equal(stronger.rescueState,'expired');assert.match(describeRescue(report.bookEvents.at(-1)),/实际治疗 0/)
  assert.equal(g.combatLedger.systems.some(s=>s.id==='book-rescue'),false)
})
test('满血归队后正常出对子：真实敌军伤害触发，签发、伤前、伤后及战后续档均不重放',()=>{
  function route(reload){
    let g=firstRescueCamp()
    const checkpoint=()=>{
      if(reload){g=E.restoreGame(E.snapshotGame(g));assert.ok(g)}
    }
    const order=()=>g.combatLedger.bookEvents[0]
    assert.ok(E.chooseReward(g,'supply'));assert.ok(E.trainOrder(g,'pair','rescue'));assert.ok(E.nextWave(g))
    for(const card of g.hand.filter(c=>c.rank==='7'))assert.ok(E.selectCard(g,card.id))
    const preview=E.previewHand(g)
    assert.equal(preview.bonus.shield,29);assert.match(preview.branch.description,/本手将签发救护令/)
    assert.doesNotMatch(preview.branch.description,/预计有效治疗|没有伤员/)
    assert.ok(E.deploy(g))
    assert.equal(order().rescueState,'armed');assert.equal(order().healed,0)
    assert.ok(g.allies.every(u=>u.hp===u.maxHp))
    assert.ok(g.allies.some(u=>order().targets.includes(u.id) && u.shield>=preview.bonus.shield))
    checkpoint();assert.ok(E.beginBattle(g));E.tick(g,.25);checkpoint()
    assert.equal(order().rescueState,'armed');assert.equal(order().patient,undefined)
    while(g.phase==='battle' && order().rescueState==='armed')E.tick(g,E.STEP)
    assert.equal(g.phase,'battle');assert.equal(order().rescueState,'used')
    const used=structuredClone(order()),enemy=g.enemies.find(u=>u.id===used.injury.source)
    assert.ok(enemy);assert.equal(used.healed,18);assert.ok(used.injury.hp>0 && used.injury.hp<used.injury.maxHp/2)
    assert.equal(g.allies.find(u=>u.id===used.patient).hp,used.injury.hp+used.healed)
    checkpoint();assert.deepEqual(order(),used)
    while(g.phase==='battle')E.tick(g,E.STEP)
    assert.equal(g.phase,'shop');assert.deepEqual(g.lastCombatReport.bookEvents[0],used)
    assert.equal(g.lastCombatReport.systems.find(s=>s.id==='book-rescue').healed,18)
    checkpoint();assert.deepEqual(g.lastCombatReport.bookEvents[0],used)
    const result=E.snapshotGame(g)
    assert.ok(E.chooseReward(g,g.rewards.find(r=>r.id!=='order-notes' && E.rewardAvailability(g,r.id).available).id))
    assert.ok(E.nextWave(g));assert.equal(g.combatLedger.bookEvents,undefined)
    return result
  }
  assert.deepEqual(route(false),route(false))
  assert.deepEqual(route(true),route(false))
})
test('旧救护迁移保留选择、历史治疗和其他战报；损坏的凭据不能重新治疗',()=>{
  const {g}=setup('pair','rescue',2);assert.ok(E.deploy(g));assert.ok(E.beginBattle(g))
  for(const kind of ['old-zero','old-paid','corrupt']){
    const save=E.snapshotGame(g),row=save.combatLedger.bookEvents[0]
    if(kind==='corrupt'){row.rescueState='used';row.triggeredAt=-1}
    else{delete row.rescueState;if(kind==='old-zero')row.reason='上阵友军无需治疗，实际治疗 0。'
      else{row.patient=g.allies[0].id;row.healed=3}}
    const copy=E.restoreGame(save);assert.ok(copy);assert.equal(copy.handBranches.pair,'rescue')
    const after=copy.combatLedger.bookEvents[0]
    assert.equal(after.rescueState,{'old-zero':'armed','old-paid':'legacy-used',corrupt:'invalid'}[kind])
    assert.deepEqual(copy.combatLedger.units,g.combatLedger.units);assert.equal(copy.rng,g.rng)
    const target=copy.allies[0];damageUnit(copy,target,target.shield+target.hp*.6)
    assert.equal(after.healed,kind==='old-zero'?18:kind==='old-paid'?3:0)
    assert.ok(E.restoreGame(E.snapshotGame(copy)))
  }
})
test('三条没有受令游侠仍能征兵与下令；重复三条不会叠伤或双储箭',()=>{
  for(const id of ['volley','snipe']){
    const {g,ally}=setup('three',id,2);assert.ok(E.deploy(g));selectHand(g,'three','9');assert.ok(E.deploy(g))
    const [first,second]=g.combatLedger.bookEvents;assert.ok(first.armed.includes(ally.id));assert.ok(!second.armed.includes(ally.id))
    const {g:miss}=setup('three',id,2);const knight=E.addUnit(miss,'knight','ally',1);miss.orderTarget='knight'
    assert.match(E.previewHand(miss).branch.description,/本手没有受令游侠/);const before=knight.atk
    assert.ok(E.deploy(miss));assert.ok(knight.atk>before);assert.equal(miss.combatLedger.bookEvents[0].targets.length,0)
  }
})
test('梅花猎令、双生箭、齐射各记各的命中，齐射不会伤害尸体',()=>{
  const {g,ally}=setup('three','volley',3);assert.ok(acquireBuildPassive(g,'club-hunt'))
  g.jokers.push({...JOKER_BY_ID.crossfire,triggers:0,flash:0})
  dealFaces(g,['♣2','♣3','♣5','♣7','♣J'])
  assert.ok(E.deploy(g));assert.ok(g.buildPassives.wave.counters.clubHuntUsed)
  selectHand(g,'three');assert.ok(E.deploy(g))
  assert.ok(E.beginBattle(g));ally.cooldown=0;ally.attacks=2
  for(const e of g.enemies){e.x=ally.x+12;e.y=ally.y;e.hp=1;e.shield=0}
  for(const u of g.allies)if(u!==ally)u.cooldown=10
  unitStep(g,ally,.04);E.tick(g,.45)
  const ledger=g.combatLedger
  assert.ok(g.buildPassives.events.some(r=>r.id==='club-hunt' && r.effects.arrows===1))
  assert.ok(ledger.itemEvents.some(r=>r.id==='crossfire' && r.effects.damage===1))
  assert.equal(ledger.bookEvents[0].shots,1);assert.equal(ledger.bookEvents[0].damage,0)
  assert.deepEqual(finishCombatStats(g,'cleared').bookEvents,ledger.bookEvents)
})
test('已受理的满编分支订单刷新后仅结算一次，非法分支修复后仍可安置',()=>{
  const {g}=setup('high','hold',2)
  while(g.allies.length<E.FIELD_LIMIT)E.addUnit(g,'knight','ally',1)
  assert.ok(E.deploy(g));const save=E.snapshotGame(g);assert.ok(save.pendingRecruit)
  for(const damaged of [false,true]){
    const snap=structuredClone(save)
    if(damaged){snap.handBranches.high='rescue';snap.pendingRecruit.preview.branch.id='foreign'}
    const copy=E.restoreGame(snap);assert.ok(copy)
    const u=copy.pendingRecruit.unit,target=copy.allies[0]
    assert.ok(E.resolveRecruit(copy,u.id,'training',target.id))
    assert.equal(E.resolveRecruit(copy,u.id,'training',target.id),false)
    assert.equal(copy.combatLedger.bookEvents?.length || 0,damaged?0:1)
    assert.ok(E.restoreGame(E.snapshotGame(copy)))
  }
})
test('同种子同分支走完真实战斗后，整份存档、RNG、战报与货架一致',()=>{
  function replay(){
    const {g}=setup('three','volley',3);assert.ok(E.deploy(g));assert.ok(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    assert.ok(g.lastCombatReport.bookEvents[0].shots>0)
    assert.ok(E.restoreGame(E.snapshotGame(g)))
    return E.snapshotGame(g)
  }
  assert.deepEqual(replay(),replay())
})

test('旧版三级强攻已付费的满编订单按原值完成，下一手使用新配置',()=>{
  const {g}=setup('high','assault',3)
  while(g.allies.length<E.FIELD_LIMIT)E.addUnit(g,'knight','ally',1)
  assert.ok(E.deploy(g))
  const snapshot=E.snapshotGame(g),p=snapshot.pendingRecruit.preview
  const force=Math.round(3*(1+Math.sqrt(p.score.total)/48)*1.35)
  p.branch.value=p.scoreTrace.order.branch.value=35
  p.bonus.force=p.scoreTrace.order.bonus.force=force
  const copy=E.restoreGame(snapshot);assert.ok(copy)
  assert.equal(copy.pendingRecruit.preview.bonus.force,force)
  assert.ok(E.resolveRecruit(copy,copy.pendingRecruit.unit.id,'training',copy.allies[0].id))
  assert.equal(copy.combatLedger.bookEvents[0].value,35)
  const continued=E.restoreGame(E.snapshotGame(copy));assert.ok(continued)
  assert.deepEqual(continued.combatLedger.bookEvents,copy.combatLedger.bookEvents)
  selectHand(continued,'high','9')
  assert.equal(E.previewHand(continued).branch.value,55)
})

for(const [key,id] of [['high','assault'],['high','hold'],['pair','bulwark']]){
  test(id+' 连续两手各自发令，不向倒下成员发放加成',()=>{
    const {g,ally}=setup(key,id,2)
    const down=E.addUnit(g,ally.type,'ally',1);down.hp=0
    const initial=[down.atk,down.heal,down.shield]
    for(const rank of ['8','9']){
      selectHand(g,key,rank)
      const plan=E.previewHand(g),before={...ally}
      assert.ok(E.deploy(g))
      const row=g.combatLedger.bookEvents.at(-1)
      assert.ok(row.targets.includes(ally.id));assert.ok(!row.targets.includes(down.id))
      if(id==='assault')assert.equal(ally.atk-before.atk,plan.bonus.force)
      else assert.equal(ally.shield-before.shield,(plan.bonus.shield || 0)+(id==='hold'?10:0))
      assert.deepEqual([down.atk,down.heal,down.shield],initial)
    }
    assert.equal(new Set(g.combatLedger.bookEvents.map(r=>r.hand)).size,2)
  })
}
