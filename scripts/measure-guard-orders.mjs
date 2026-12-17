// Compare real opening pairs before any other play that wave. All trials
// share the same hand, training recipient and formation within a row.
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {playMuster} from './measure-muster.mjs'
import {guardLine} from '../src/tactics.js'
import * as E from '../src/engine.js'

function run(save,ids,role) {
  const g=E.restoreGame(save)
  for (const id of ids)assert(E.selectCard(g,id))
  assert(E.setOrderTarget(g,role))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  assert(E.beginBattle(g))
  const start=[g.lastDeploy.score,g.gold,g.energy,g.rng]
  while(g.phase==='battle')E.tick(g,.25)
  const {prevented,guardLine:line}=g.lastCombatReport.tacticsReport
  return {start,line,prevented,life:g.baseHp,deaths:g.lastCombatReport.totals.deaths,
    phase:g.phase,seconds:+g.waveTime.toFixed(2),rng:g.rng}
}

const rows=[]
for (const policy of ['rotate','partners'])for(const difficulty of ['standard','veteran'])
  for(let seed=1;seed<=12;seed++)playMuster(seed,difficulty,policy,(g,n,done)=>{
    if(done || n!==0 || g.allies.length!==E.FIELD_LIMIT || guardLine(g.allies)!=='unled')return
    const other=g.allies.find(u=>u.type!=='knight')
    if(!other)return
    const cards=g.hand.find(c=>g.hand.some(x=>c.rank===x.rank && c.id!==x.id))
    if(!cards)return
    const pair=g.hand.filter(c=>c.rank===cards.rank).slice(0,2)
    const ids=pair.map(c=>c.id)
    const save=E.snapshotGame(g)
    const guard=run(save,ids,'knight'),elsewhere=run(save,ids,other.type)
    assert.deepEqual(guard.start,elsewhere.start)
    assert.equal(guard.line,'ordered')
    assert.equal(elsewhere.line,'unled')
    assert.equal(elsewhere.prevented,0)
    rows.push({policy,difficulty,seed,wave:g.wave,cards:pair.map(c=>c.suit+c.rank),other:other.type,guard,elsewhere})
  })
const summary={pairs:rows.length,
  rescued:rows.filter(r=>r.guard.phase!=='lost' && r.elsewhere.phase==='lost').length,
  reverse:rows.filter(r=>r.guard.phase==='lost' && r.elsewhere.phase!=='lost').length,
  fewerDeaths:rows.filter(r=>r.guard.deaths<r.elsewhere.deaths).length,
  moreDeaths:rows.filter(r=>r.guard.deaths>r.elsewhere.deaths).length}
console.log(summary)
const dir=resolve(process.argv[2] || 'output/mvp13-company/orders')
mkdirSync(dir,{recursive:true})
writeFileSync(resolve(dir,'pairs.json'),JSON.stringify({rows,summary})+'\n')
