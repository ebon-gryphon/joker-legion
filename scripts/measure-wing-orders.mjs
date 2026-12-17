// Two identical final pairs, differing only in which real regiment receives the order.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {wingThreat,wingResult} from '../src/wingRaid.js'

function run(snapshot,ids,target){
  const g=E.restoreGame(snapshot)
  for(const id of ids)assert(E.selectCard(g,id))
  assert(E.setOrderTarget(g,target))
  const plan=E.previewHand(g)
  assert.equal(plan.key,'pair')
  assert(E.deploy(g))
  while(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  assert(E.beginBattle(g))
  assert.equal(g.tacticsReport.wings.length,target==='knight'?0:2)
  const start=[g.lastDeploy.score,g.energy,g.gold,g.rng]
  while(g.phase==='battle')E.tick(g,.25)
  const report=g.lastCombatReport
  return {start,life:g.baseHp,summary:wingResult(report),phase:g.phase,deaths:report.totals.deaths,
    seconds:+g.waveTime.toFixed(2),rng:g.rng}
}

const rows=[]
for(const policy of ['focus','rotate','partners','spreadTraining','specialists']){
  for(const difficulty of ['standard','veteran'])for(let seed=1;seed<=36;seed++){
    playMuster(seed,difficulty,policy,(g,n,done)=>{
      if(done || n!==2 || !wingThreat(g.wave,g.schedule,g.difficulty) || g.allies.length!==E.FIELD_LIMIT)return
      const other=g.allies.find(u=>u.type!=='knight')
      if(!other || !g.allies.some(u=>u.type==='knight'))return
      const first=g.hand.find(c=>g.hand.some(x=>x.rank===c.rank && x.id!==c.id))
      if(!first)return
      const pair=g.hand.filter(c=>c.rank===first.rank).slice(0,2)
      const ids=pair.map(c=>c.id)
      if(!E.previewHand(g,ids).canDeploy)return
      const save=E.snapshotGame(g)
      const guard=run(save,ids,'knight'),elsewhere=run(save,ids,other.type)
      assert.deepEqual(guard.start,elsewhere.start)
      assert.deepEqual(E.snapshotGame(g),save)
      rows.push({seed,difficulty,policy,wave:g.wave,cards:pair.map(c=>c.suit+c.rank),other:other.type,guard,elsewhere})
    },true,{captain:'unlocked'})
  }
}
const summary={pairs:rows.length,moreLife:rows.filter(r=>r.guard.life>r.elsewhere.life).length,
  lessLife:rows.filter(r=>r.guard.life<r.elsewhere.life).length,
  fewerDeaths:rows.filter(r=>r.guard.deaths<r.elsewhere.deaths).length,
  moreDeaths:rows.filter(r=>r.guard.deaths>r.elsewhere.deaths).length}
console.log(summary)
const dir=resolve(process.argv[2] || 'output/wing-orders')
mkdirSync(dir,{recursive:true})
writeFileSync(resolve(dir,'pairs.json'),JSON.stringify({summary,rows})+'\n')
