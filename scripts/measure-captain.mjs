// node scripts/measure-captain.mjs DIR [measure-company/unlocked.json]
// Both runs use the same hand, lead, placement and reward policies. A changed
// recipient persists as in the UI, so later recommendations may diverge.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as E from '../src/engine.js'
import {playMuster,summarize} from './measure-muster.mjs'

const dir=resolve(process.argv[2] || 'output/captain-review')
const reference=process.argv[3] && JSON.parse(readFileSync(process.argv[3],'utf8'))
mkdirSync(dir,{recursive:true})
const captain=g=>g.allies.find(u=>u.id===g.champion?.unitId && u.hp>0 && !u.dead && u.echoUntil==null)

function run(seed,difficulty,policy,priority){
  const waves=[]
  let kings=0, switches=0, opening
  function beforeDeploy(g,plan){
    if(!plan.scoreTrace.scoringCards.some(c=>c.rank==='K'))return
    kings++
    const unit=captain(g)
    if(!priority || !unit || unit.type===plan.target)return
    const rng=g.rng
    assert(E.setOrderTarget(g,unit.type))
    assert.equal(E.previewHand(g).target,unit.type)
    assert.equal(g.rng,rng)
    switches++
  }
  function onReady(g,n,complete){
    if(!complete)return
    const unit=captain(g)
    opening=unit ? {unitId:unit.id,type:unit.type,level:unit.level,xp:unit.trainingXp || 0,
      attack:unit.atk,heal:unit.heal || 0,maxHp:unit.maxHp} : null
  }
  function onWave(g,losses){
    const report=g.lastCombatReport
    assert.equal(report.wave,g.wave)
    const {march,valor}=report.tacticsReport
    const hero=opening && report.units.find(row=>row.unitId===opening.unitId && row.participated)
    if(opening)assert(hero)
    if(march || valor){
      assert.equal(!!march,g.royalMarch)
      assert.deepEqual(march,g.tacticsReport.march)
      assert.deepEqual(valor,g.tacticsReport.valor)
    }
    // Legacy reports have no breakdown. Never infer valor from total damage.
    waves.push({wave:g.wave,phase:g.phase,won:g.phase!=='lost',life:g.baseHp,losses,
      noLoss:losses===0,deaths:report.totals.deaths,seconds:g.waveTime,rng:g.rng,kings,switches,
      captain:hero ? {...opening,damage:hero.damage,healed:hero.healed,deaths:hero.deaths} : null,
      royalMarch:g.royalMarch,march:march ?? null,valor:valor ?? null})
    kings=0
    switches=0
  }
  const result=playMuster(seed,difficulty,policy,onReady,true,{captain:'unlocked',beforeDeploy,onWave})
  assert.equal(waves.length,result.wave)
  return {...result,waves}
}

const total=(rows,value)=>rows.reduce((sum,row)=>sum+value(row),0)
for(const strategy of ['natural','king']){
  const rows=[], summary=[]
  for(const policy of ['focus','rotate','partners','spreadTraining','specialists']){
    const group=[]
    for(const difficulty of ['standard','veteran'])for(let seed=1;seed<=36;seed++){
      const result=run(seed,difficulty,policy,strategy==='king')
      if(reference && strategy==='natural'){
        const {waves,...actual}=result
        const {waves:companyWaves,...expected}=reference.rows[rows.length]
        assert.equal(waves.length,companyWaves.length)
        assert.deepEqual(actual,expected)
      }
      rows.push(result)
      group.push(result)
    }
    const late=group.flatMap(row=>row.waves.filter(w=>w.wave>=6))
    const valor=late.filter(w=>w.valor)
    const metrics={...summarize(group),waves6Plus:late.length,lateDeaths:total(late,w=>w.deaths),
      lateSeconds:total(late,w=>w.seconds),lateSwitches:total(late,w=>w.switches),
      lateMarches:late.filter(w=>w.royalMarch).length,lateValorReports:valor.length,
      lateValor:valor.length ? Object.fromEntries(['orders','uses','damage','healed'].map(key=>
        [key,total(valor,w=>w.valor[key])])) : null}
    console.log(strategy,JSON.stringify(metrics))
    summary.push(metrics)
  }
  if(reference && strategy==='natural')assert.equal(reference.rows.length,rows.length)
  writeFileSync(resolve(dir,strategy+'.json'),JSON.stringify({strategy,summary,rows})+'\n')
}
