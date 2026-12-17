import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {runBuildStrategy,replayBuild,BUILD_ROUTES} from './verify-builds.mjs'
import {restoreGame,snapshotGame,waveSchedule,tick} from '../src/engine.js'
import {MAX_ENEMIES} from '../src/campaignRules.js'

const output=new URL('../output/endless/',import.meta.url)
await mkdir(output,{recursive:true})
const results=[],fixtures=new Map()
// Choose a real split that remains observable through a browser paint and a
// pause click. In wave 5 the first pair dies just three simulation ticks later.
function visibleSplit(game,event){
  if(!event || event.children.length!==2)return false
  const probe=restoreGame(snapshotGame(game))
  assert(probe,'restore after split')
  for(let i=0;i<3;i++)tick(probe,.25)
  return event.children.every(id=>probe.enemies.some(u=>u.id===id && u.parentId===event.actor && u.hp>0))
}
const routes=[{...BUILD_ROUTES[0],mode:'standard'},...BUILD_ROUTES.map(base=>({...base,mode:'endless',stopWave:60})),
  {...BUILD_ROUTES[2],seed:8,mode:'endless',stopWave:60},
  ...[9,7].map(seed=>({...BUILD_ROUTES[1],mode:'endless',seed,difficulty:'veteran',stopWave:60})),
  {...BUILD_ROUTES[2],seed:6,mode:'endless',stopWave:30,evidenceOnly:true},
  // Also retain route B's seed 6 as an independent child crossing in wave 34.
  {...BUILD_ROUTES[1],seed:6,mode:'endless',stopWave:34,evidenceOnly:true}]
for(const config of routes){
  const route=runBuildStrategy(config,{fixtures:false})
  const events=route.waves.flatMap(w=>w.report.enemyEvents)
  const lives=route.waves.flatMap(w=>w.report.lifeEvents)
  for(const w of route.waves){
    const force=w.report.enemyForce
    assert.equal(force.regular,waveSchedule(route.seed,w.wave,route.difficulty,config.mode).length)
    assert.equal(force.total,force.regular+force.summoned+force.brood)
  }
  if(config.mode==='endless' && !config.evidenceOnly){
    const firstLoss=route.waves.find(w=>w.report.lifeEvents.some(e=>e.kind==='loss' && e.amount>0))
    assert.ok(firstLoss && firstLoss.phase==='shop' && firstLoss.wave<route.result.wave,'no transition for seed '+route.seed)
    results.push({seed:route.seed,doctrine:config.doctrine,difficulty:route.difficulty,wave:route.result.wave,phase:route.result.phase,
      life:route.result.life,lowest:Math.min(...lives.map(e=>e.after)),cause:lives.findLast(e=>e.failed)?.source || '战后主动结束',
      actions:route.actions.length,behaviors:Object.fromEntries(['guard','hunt','bonus','split','heal'].map(kind=>[kind,events.filter(e=>e.kind===kind && (e.amount??1)>0).length]))})
  }
  const bonusWave=route.waves.find(w=>w.report.enemyEvents.some(e=>e.kind==='bonus' && e.amount>0))?.wave
  const breachWave=route.waves.find(w=>w.wave>=13 && w.report.lifeEvents.some(e=>e.source==='breach' && e.unitType==='brood' && e.amount===1))?.wave
  const bellWave=route.waves.find(w=>w.report.lifeEvents.some(e=>e.kind==='bell-summon'))?.wave
  const timeoutWave=route.waves.find(w=>w.report.lifeEvents.some(e=>e.source==='timeout'))?.wave
  let prev
  replayBuild(route,{onAction:({action,before,after})=>{
    if(action.type==='battle-start' && !fixtures.has('scout') && before.wave>=7 && before.allies.some(u=>u.type==='healer'))fixtures.set('scout',before)
    if(action.type==='battle-start'){
      assert.equal(after.waveTime,0)
      assert.equal(after.spawnIndex,after.schedule.length)
      assert.equal(after.enemies.length,after.schedule.length)
      assert.ok(after.schedule.every(slot=>slot.at===0))
      prev=snapshotGame(after)
      if(after.wave>=30 && after.wave%6 && !fixtures.has('opening'))fixtures.set('opening',prev)
    }
  },onTick:g=>{
    assert.ok(g.enemies.length<=MAX_ENEMIES)
    if(g.phase==='battle' && !fixtures.has('boss-cast') && g.bossTelegraph?.remaining>.7 && g.wave===12)
      fixtures.set('boss-cast',snapshotGame(g))
    if(g.phase==='battle' && !fixtures.has('late-field') && g.wave>=30 && g.wave%6!==0 && g.enemies.length>=7 && g.enemies.some(u=>u.chanting))
      fixtures.set('late-field',snapshotGame(g))
    const key=config.mode==='standard'?'standard12':'endless12'
    const wantsCombat=g.wave<=12 && (!fixtures.has('heal')||!fixtures.has('hunt')||!fixtures.has('split')||!fixtures.has('guard')||!fixtures.has('chant'))
    const wantsLoss=g.wave===breachWave && !fixtures.has('late-loss')
    const wantsBonus=g.wave===bonusWave && !fixtures.has('bonus')
    const wantsBell=g.wave===bellWave && !fixtures.has('bell')
    const wantsTimeout=g.wave===timeoutWave && !fixtures.has('timeout')
    if(!wantsBell && !wantsTimeout && !wantsCombat && !wantsBonus && !wantsLoss && !(g.wave===12 && !fixtures.has(key)))return
    const save=(name,condition)=>{if(condition && prev?.phase==='battle' && !fixtures.has(name)) fixtures.set(name,prev)}
    const recent=g.combatLedger.enemyEvents.slice(prev?.combatLedger.enemyEvents.length)
    if(!fixtures.has('split'))save('split',visibleSplit(g,recent.find(e=>e.kind==='split' && e.amount===2)))
    for(const kind of ['guard','hunt','heal','bonus'])save(kind,recent.some(e=>e.kind===kind && (kind==='hunt'?g.allies.some(u=>u.id===e.target && u.type==='healer'):(e.amount??1)>0)))
    if(wantsBell)save('bell',g.lifeEvents.some(e=>e.kind==='bell-summon'))
    if(wantsTimeout)save('timeout',!!g.waveTimeout)
    save('chant',g.enemies.some(e=>e.chanting))
    if(wantsLoss)save('late-loss',g.lifeEvents.some(e=>e.kind==='loss' && e.source==='breach' && e.unitType==='brood' && e.amount===1))
    save(key,g.wave===12 && (g.phase==='shop' || g.phase==='won'))
    prev=snapshotGame(g)
  }})
  assert.ok(restoreGame(route.finalSnapshot),'restore final '+config.seed)
  console.log(config.mode,route.seed,route.result.wave,route.result.phase)
}
for(const name of ['standard12','endless12','guard','hunt','split','chant','heal','bonus','scout','late-loss','boss-cast','late-field','opening','bell','timeout']){
  const data=fixtures.get(name)
  assert.ok(data && restoreGame(data),'missing or invalid checkpoint '+name)
  await writeFile(new URL(name+'.json',output),JSON.stringify(data))
}
await writeFile(new URL('routes.json',output),JSON.stringify(results,null,2)+'\n')
