// Each row starts at a legally reached guard checkpoint. Compare only one wave,
// without letting the result of the test battle change the next checkpoint.
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import * as E from '../src/engine.js'
import {huntOptions,canFocus} from '../src/tactics.js'
import {playMuster} from './measure-muster.mjs'

export function result(g) {
  const {tacticsReport:t,totals,enemyEvents}=g.lastCombatReport
  const sum=kind=>enemyEvents.reduce((n,e)=>n+(e.kind===kind?e.amount:0),0)
  return {phase:g.phase,life:g.baseHp,deaths:totals.deaths,seconds:+g.waveTime.toFixed(2),
    tolls:t.tolls,bounty:t.bounty,healing:sum('heal'),chase:sum('bonus'),guard:sum('guard'),
    focus:t.focus ?? null,rng:g.rng}
}

export function comparePriority(save, type) {
  const g=E.restoreGame(save)
  assert.equal(g.phase,'ready')
  if(g.formation!=='hunt') assert(E.setFormation(g,'hunt'))
  if(type)assert(E.setHuntPriority(g,type))
  assert.equal(g.rng,save.rng)
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  return result(g)
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const rows=[]
  for(const policy of ['focus','spreadTraining','partners','rotate']){
    for(const difficulty of ['standard','veteran'])for(let seed=1;seed<=12;seed++){
      playMuster(seed,difficulty,policy,(g,played,complete)=>{
        if(!complete || !g.allies.some(canFocus))return
        const options=huntOptions(g.schedule)
        if(!options.length)return
        const save=E.snapshotGame(g)
        const auto=comparePriority(save,null)
        for(const type of options)rows.push({policy,difficulty,seed,wave:g.wave,type,auto,pick:comparePriority(save,type)})
      })
    }
  }
  const count=(list,match)=>list.filter(({auto,pick})=>match(auto,pick)).length
  const summary=[...new Set(rows.map(r=>r.type))].map(type=>{
    const list=rows.filter(r=>r.type===type)
    return {type,pairs:list.length,changed:count(list,(a,b)=>b.focus.redirected>0),
      saved:count(list,(a,b)=>a.phase==='lost'&&b.phase!=='lost'),
      lost:count(list,(a,b)=>a.phase!=='lost'&&b.phase==='lost'),
      fewerDeaths:count(list,(a,b)=>b.deaths<a.deaths),moreDeaths:count(list,(a,b)=>b.deaths>a.deaths),
      fewerTolls:count(list,(a,b)=>b.tolls<a.tolls),lessHealing:count(list,(a,b)=>b.healing<a.healing)}
  })
  console.table(summary)
  const dir=resolve(process.argv[2] || 'output/mvp13/priorities')
  mkdirSync(dir,{recursive:true})
  writeFileSync(resolve(dir,'pairs.json'),JSON.stringify({rows,summary})+'\n')
}
