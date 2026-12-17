// node scripts/measure-lantern.mjs [output-directory] [seeds-per-difficulty] [first-seed]
// Only the no-shopping specialists run advances. At each affordable natural
// lantern offer, fork that shop and replay one identical wave with / without it.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import * as E from '../src/engine.js'
import {shopActionAvailability} from '../src/fieldShop.js'
import {playMuster} from './measure-muster.mjs'

const directory=resolve(process.argv[2] || 'output/lantern')
const count=Number(process.argv[3] ?? 36),first=Number(process.argv[4] ?? 1)
assert(Number.isSafeInteger(count) && count>0 && Number.isSafeInteger(first) && first>0)
const item='midnight-lantern'
const cases=[]
const clone=g=>E.restoreGame(E.snapshotGame(g))
const round=n=>Number(n.toFixed(4))

function trial(shop,buy){
  const g=clone(shop)
  const quote=shopActionAvailability(g,'buy',item)
  if(buy)assert(E.buyJoker(g,item))
  assert.deepEqual([g.crystals,g.gold,g.rng],[shop.crystals-(buy?quote.price:0),shop.gold,shop.rng])
  assert(E.nextWave(g))
  function assign(){
    while(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  }
  assign()
  const hands=[]
  for(let i=0;i<3 && g.handsLeft;i++){
    const ids=E.recommendHand(g)
    if(!ids?.length)break
    for(const id of ids)assert(E.selectCard(g,id))
    const p=E.previewHand(g)
    hands.push({faces:p.scoreTrace.selectedCards.map(c=>c.suit+c.rank),target:p.target,score:p.score.total})
    assert(E.deploy(g))
    assign()
  }
  assert(E.beginBattle(g))
  // Keep object references after removal. Match by spawn index, because a shop
  // purchase adds a log ID. Summons and brood were not present at wave start.
  const start={hands,rng:g.rng,enemies:g.enemies.map(u=>[u.type,u.x,u.y,u.hp,u.atk])}
  const units=g.enemies.slice()
  const attacks=units.map(u=>({id:u.id,type:u.type,cooldown:u.cooldown,first:null}))
  while(g.phase==='battle'){
    E.tick(g,E.STEP)
    for(const [i,u] of units.entries())if(u.attacks>0 && attacks[i].first===null)attacks[i].first=round(g.waveTime)
  }
  return {start,attacks,phase:g.phase,life:g.baseHp,seconds:round(g.waveTime),totals:g.lastCombatReport.totals}
}

function inspect(g){
  if(g.phase!=='shop' || !g.shop.includes(item))return
  const shop=clone(g)
  const reward=shop.rewards[0],key=reward.payload?.handKey
  const branch=shop.handLevels[key]===1?({high:'hold',pair:'rescue',three:'snipe'})[key]:undefined
  assert(E.chooseReward(shop,reward.id,branch))
  if(!shopActionAvailability(shop,'buy',item).available)return
  const control=trial(shop,false),lantern=trial(shop,true)
  assert.deepEqual(lantern.start,control.start)
  // This measures the resulting first attack, including any indirect changes
  // from another unit dying or changing targets. A missing attack is not zero.
  const events=control.attacks.map((a,i)=>{
    const b=lantern.attacks[i]
    return {type:a.type,cooldownDelta:round(b.cooldown-a.cooldown),control:a.first,lantern:b.first,
      shift:a.first===null || b.first===null?null:round(b.first-a.first)}
  })
  const changed=events.some(e=>e.control!==e.lantern)
  const totalsChanged=!isDeepStrictEqual(control.totals,lantern.totals)
  const outcome=s=>({phase:s.phase,life:s.life,seconds:s.seconds,totals:s.totals})
  cases.push({seed:g.seed,difficulty:g.difficulty,shopWave:g.wave,wave:g.wave+1,reward:reward.id,
    hands:control.start.hands,events,changed,totalsChanged,control:outcome(control),lantern:outcome(lantern)})
}

for(let seed=first;seed<first+count;seed++)for(const difficulty of ['standard','veteran']){
  playMuster(seed,difficulty,'specialists',undefined,false,{onWave:inspect})
}

const events=cases.flatMap(c=>c.events)
const active=events.filter(e=>e.control!==null)
const summary={
  firstSeed:first,seedsPerDifficulty:count,offers:cases.length,openingEnemies:events.length,
  increasedOpeningCooldown:events.filter(e=>e.cooldownDelta>0).length,
  firstAttacksControl:active.length,earliestControl:active.length?Math.min(...active.map(e=>e.control)):null,
  firstAttacksLantern:events.filter(e=>e.lantern!==null).length,
  later:events.filter(e=>e.shift>0).length,earlier:events.filter(e=>e.shift<0).length,
  onlyControl:active.filter(e=>e.lantern===null).length,
  onlyLantern:events.filter(e=>e.control===null && e.lantern!==null).length,
  changedFirstAttacks:events.filter(e=>e.control!==e.lantern).length,
  wavesWithChangedFirstAttack:cases.filter(c=>c.changed).length,
  wavesWithChangedTotals:cases.filter(c=>c.totalsChanged).length,
}
mkdirSync(directory,{recursive:true})
writeFileSync(resolve(directory,'lantern.json'),JSON.stringify({summary,cases},null,2)+'\n')
console.log(summary)
