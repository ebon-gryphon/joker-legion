import assert from 'node:assert/strict'
import * as E from '../src/engine.js'
import { initOnboarding } from '../src/onboarding.js'
import { professionId } from '../src/professionFusion.js'

// Follow the same no-purchase policy as measure-market-builds. Only the
// untreated run advances. Each branch starts from a separate real snapshot.
export function* lureRoute(seed, difficulty='veteran') {
  const g=E.createGame({seed,difficulty,doctrine:'scarlet',runId:'lure-'+difficulty+'-'+seed})
  initOnboarding(g,{enabled:false})
  let n=0
  function assign() {
    while (g.pendingRecruit) {
      const {unit}=g.pendingRecruit
      const promotion=g.allies.filter(u=>professionId(u)===professionId(unit) && u.level===unit.level && u.level<3)
        .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
      const target=(promotion || g.allies[n%g.allies.length]).id
      n++
      const plan=E.pendingMerge(g,target)
      if (plan?.kind==='promote') {
        assert.equal(plan.cost,0)
        if (E.resolveRecruit(g,unit.id,'quick-fusion',target)) continue
      }
      assert(E.resolveRecruit(g,unit.id,'training',target))
    }
  }
  while (g.phase==='ready') {
    for (let i=0;i<3 && g.handsLeft;i++) {
      const ids=E.recommendHand(g)
      if (!ids?.length) break
      for (const id of ids) assert(E.selectCard(g,id))
      assert(E.deploy(g))
      assign()
    }
    assert(E.beginBattle(g))
    let observed=false
    while (g.phase==='battle') {
      E.tick(g,E.STEP)
      if (g.phase!=='battle' || observed || g.wave<7) continue
      // Cast at the first visible warning near our edge, without using
      // future damage or whether this target would ultimately break through.
      const enemy=g.enemies.find(u=>(u.type==='bat' || u.summonedBy==='bellkeeper') && u.x<140)
      if (!enemy) continue
      const front=g.allies.reduce((a,b)=>!a || b.x>a.x ? b : a,null)
      if (!front || front.x<=enemy.x+50) continue
      observed=true
      yield {snapshot:E.snapshotGame(g),enemyId:enemy.id,frontId:front.id}
    }
    if (g.phase!=='shop') break
    const reward=g.rewards[0],key=reward.payload?.handKey
    const branch=g.handLevels[key]===1 ? ({high:'hold',pair:'rescue',three:'snipe'})[key] : undefined
    assert(E.chooseReward(g,reward.id,branch))
    assert(E.nextWave(g))
    assign()
  }
}

export function lureCheckpoint(seed=41,wave=7,difficulty='veteran') {
  for (const point of lureRoute(seed,difficulty)) {
    if (point.snapshot.wave===wave) return point
  }
  throw Error('No crossing on '+difficulty+' seed '+seed+' wave '+wave)
}
