// Compare legal full-roster decisions. No shop purchases, manual inheritance,
// formations or adapted enemy stats. All policies play the same recommendation.
import {writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import * as E from '../src/engine.js'
import { preferLead } from '../src/musterLead.js'
import { REGIMENTS, leadingCard } from '../src/orders.js'
import { professionJobs } from '../src/professionFusion.js'
// Read-only observation hook for paired trials. Return false to stop at a
// checkpoint. The final observation also covers waves with fewer than 3 hands.
export function playMuster(seed,difficulty,policy,onReady,alignLead=false,{captain=false,beforeDeploy,onWave,doctrine='iron'}={}) {
  const g=E.createGame({seed,difficulty,doctrine})
  let target, n=0, merges=0, spent=0, losses=0, firstLoss=null
  function assign(){
    while(g.pendingRecruit){
      const unit=g.pendingRecruit.unit
      target??=g.allies[0].id
      if(['rotate','spreadTraining','partners'].includes(policy))target=g.allies[n%g.allies.length].id
      if(policy==='specialists'){
        // Same training rotation as the control, but take free same-job
        // promotions first. Break ties by XP, then original roster order.
        const promotion=g.allies.filter(u=>u.jobId===unit.jobId && u.level===unit.level && u.level<3)
          .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
        target=(promotion || g.allies[n%g.allies.length]).id
      }
      n++
      const prev=g.gold
      const known=professionJobs(g.allies.find(u=>u.id===target))
      const novel=professionJobs(unit).some(id=>!known.includes(id))
      const fuse=policy==='rotate' || policy==='focus' || (policy==='novel' && novel) ||
        (policy==='specialists' && E.pendingMerge(g,target)?.kind==='promote') ||
        (policy==='partners' && known.length===1 && novel)
      if(fuse && E.resolveRecruit(g,unit.id,'quick-fusion',target)){
        merges++;spent+=prev-g.gold
      }else assert(E.resolveRecruit(g,unit.id,'training',target))
    }
  }
  while(g.phase==='ready'){
    if(captain && g.wave===4){
      const id=g.allies[0].id
      assert(E.designateChampion(g,id))
      // Designation locks the soldier. Unlock explicitly for a fair
      // comparison of the same fusion policy, or test the locked fallback.
      if(captain==='unlocked')assert(E.toggleSoldierLock(g,id))
    }
    let i=0
    for(;i<3 && g.handsLeft;i++){
      if(onReady?.(g,i,false)===false)return
      let ids=E.recommendHand(g)
      if(!ids?.length)break
      if(alignLead && g.allies.length === E.FIELD_LIMIT && ['rotate','partners'].includes(policy)){
        const leader=g.allies[n%g.allies.length]
        const cards=E.previewHand(g,ids).scoreTrace.scoringCards
        const suit=REGIMENTS[leader.type].suit
        const rank=leadingCard(cards).rank
        const best=cards.find(c=>c.suit===suit && c.rank===rank)
        if(best)ids=preferLead(ids,cards,best.id)
      }
      for(const id of ids)assert(E.selectCard(g,id))
      const plan=E.previewHand(g)
      if(!plan.canDeploy)break
      beforeDeploy?.(g,plan)
      assert(E.deploy(g));assign()
    }
    if(onReady?.(g,i,true)===false)return
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    const damage=g.lifeEvents.filter(e=>e.kind==='loss'&&e.wave===g.wave&&e.amount>0).length
    if(damage)firstLoss??=g.wave
    losses+=damage
    onWave?.(g,damage)
    if(g.phase!=='shop')break
    const reward=g.rewards[0],k=reward.payload?.handKey
    const branch=g.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
    assert(E.chooseReward(g,reward.id,branch))
    assert(E.nextWave(g));assign()
  }
  return {seed,difficulty,policy,phase:g.phase,wave:g.wave,seconds:g.waveTime,losses,firstLoss,merges,spent,n,life:g.baseHp,atk:Math.max(...g.allies.map(u=>u.atk)),rng:g.rng}
}
export function summarize(rows){
  const won=rows.filter(r=>r.phase==='won')
  const mean=(sample,key)=>sample.length?Number((sample.reduce((sum,s)=>sum+s[key],0)/sample.length).toFixed(1)):null
  return {policy:rows[0].policy,games:rows.length,wins:won.length,noLossWins:won.filter(r=>r.losses===0).length,
    meanWave:mean(rows,'wave'),meanFusions:mean(rows,'merges'),meanSpent:mean(rows,'spent'),meanFinalSeconds:mean(won,'seconds')}
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const policies=['focus','rotate','training','spreadTraining','novel','partners']
  const rows=policies.flatMap(policy=>['standard','veteran'].flatMap(difficulty=>
    Array.from({length:12},(_,i)=>playMuster(i+1,difficulty,policy))))
  const summary=policies.map(policy=>summarize(rows.filter(r=>r.policy===policy)))
  console.table(summary)
  const out=new URL('../output/mvp11/',import.meta.url)
  mkdirSync(out,{recursive:true})
  writeFileSync(new URL('muster.json',out),JSON.stringify({summary,rows},null,2)+'\n')
}
