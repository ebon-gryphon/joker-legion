import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {BOOK_BRANCHES} from '../src/orderBranches.js'
import {BUILD_ROUTES,runBuildStrategy} from './verify-builds.mjs'
import {firstRescueCamp} from './rescue-route.mjs'

// Fork only at earned shop checkpoints. The two alternatives see the same deck and army.
function camps(){
  let third
  runBuildStrategy(BUILD_ROUTES[0],{fixtures:false,onBattleEnd:g=>{
    if(g.wave===3)third=E.snapshotGame(g)
  }})
  return {pair:E.snapshotGame(firstRescueCamp()),high:third,three:third}
}

// A shot can arrive after the ranged opener has already killed its target.
export function measureVolleyHits({seed=12,afterWave=9,...options}={}){
  let three
  runBuildStrategy({...BUILD_ROUTES[1],seed},{fixtures:false,onBattleEnd:g=>{
    if(g.wave===afterWave)three=E.snapshotGame(g)
  }})
  return measureBranches({...options,start:{three},only:'volley'})
}

function prepareCards(g,key){
  const count={high:1,pair:2,three:3}[key]
  const groups=Array.from(Map.groupBy(g.hand,c=>c.rank).values()).sort((a,b)=>b.length-a.length)
  const cards=groups[0].slice(0,count)
  if(cards.length<count){
    const others=g.hand.filter(c=>c.rank!==cards[0].rank).slice(0,count-cards.length)
    assert.ok(E.printCards(g,cards[0].id,others.map(c=>c.id)));cards.push(...others)
  }
  return cards.map(c=>c.id)
}

export function measureBranches({onHand,start=camps(),only,formation='hunt'}={}){
  const rows=[]
  for(const [key,choices] of Object.entries(BOOK_BRANCHES))for(const branch of choices){
    if(only && branch.id!==only)continue
    let g=E.restoreGame(start[key])
    for(const level of [2,3]){
      assert.equal(g.phase,'shop')
      const reward=g.rewards.find(r=>r.id==='supply') || g.rewards.find(r=>!['order-notes','enlist'].includes(r.id) && E.rewardAvailability(g,r.id).available)
      assert.ok(E.chooseReward(g,reward.id));assert.ok(E.trainOrder(g,key,level===2?branch.id:undefined))
      assert.ok(E.nextWave(g))
      if(key==='three')assert.ok(g.formation===formation||E.setFormation(g,formation))
      const ids=prepareCards(g,key)
      ids.forEach(id=>assert.ok(E.selectCard(g,id)))
      const target=key==='three'?'ranger':key==='high'?'knight':E.previewHand(g).target
      assert.ok(E.setOrderTarget(g,target))
      const before=E.snapshotGame(g)
      const plan=E.previewHand(g);assert.equal(plan.branch.id,branch.id);assert.equal(plan.key,key)
      assert.ok(E.deploy(g))
      if(g.pendingRecruit){
        const {unit,preview}=g.pendingRecruit
        assert.ok(E.resolveRecruit(g,unit.id,unit.grade===4?'reserve':'training',preview.trainerId || g.allies[0].id))
      }
      // Support the small first-wave company after the measured pair.
      if(key==='pair' && level===3 && g.allies.length<5){
        assert.ok(E.selectCard(g,g.hand[0].id));assert.ok(E.deploy(g))
      }
      const battleReady=E.snapshotGame(g)
      assert.ok(E.beginBattle(g))
      const opening=g.allies.map(u=>({id:u.id,atk:u.atk,shield:u.shield}))
      while(g.phase==='battle')E.tick(g,.25)
      const report=g.lastCombatReport, event=report.bookEvents.find(r=>r.id===branch.id)
      assert.equal(event.level,level)
      rows.push({seed:g.seed,wave:g.wave,key,id:branch.id,level,score:plan.score.total,
        bonus:plan.bonus,original:plan.originalBonus,seconds:Number(report.duration.toFixed(2)),
        targets:event.targets.length,attack:event.attack,shield:event.shield,healed:event.healed,shots:event.shots,
        hits:event.hits,damage:Number(event.damage.toFixed(2)),absorbed:report.units.reduce((n,u)=>n+u.absorbed,0),life:g.baseHp,phase:g.phase})
      onHand?.({before,battleReady,ids,target,opening,event,plan})
      const saved=E.restoreGame(E.snapshotGame(g));assert.ok(saved)
      assert.deepEqual(saved.lastCombatReport.bookEvents,report.bookEvents);assert.equal(saved.rng,g.rng);g=saved
    }
  }
  return rows
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const rows=[...measureBranches(),...measureVolleyHits()],dir=new URL('../output/mvp/',import.meta.url)
  mkdirSync(dir,{recursive:true});writeFileSync(new URL('branches.json',dir),JSON.stringify(rows,null,2)+'\n')
  console.table(rows.map(({id,level,score,targets,attack,shield,healed,shots,hits,damage,phase})=>({id,level,score,targets,attack,shield,healed,shots,hits,damage,phase})))
  const campaigns=[]
  for(const difficulty of ['standard','veteran'])for(const route of BUILD_ROUTES){
    const {result,waves}=runBuildStrategy({...route,difficulty},{fixtures:false})
    const battles=waves.map(({wave,report,life})=>({wave,life,seconds:Number(report.duration.toFixed(2))}))
    campaigns.push({seed:route.seed,difficulty,phase:result.phase,wave:result.wave,life:result.life,
      kills:result.kills,gold:result.gold,crystals:result.crystals,battles})
  }
  writeFileSync(new URL('campaigns.json',dir),JSON.stringify(campaigns,null,2)+'\n')
}
