// Replay the same free-promotion policy as output/core-audit/check.mjs.
// Run with argument "align" to issue orders to the predicted trainee instead.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as E from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'
import {professionId} from '../src/professionFusion.js'
import {playMuster} from './measure-muster.mjs'

function trial(seed,difficulty,actor,captain,align){
  const game=E.createGame({seed,difficulty,doctrine:actor.doctrine})
  let n=0,losses=0,firstLoss=null,merges=0
  const harm=[]
  let changes=0,aligned=0
  function recipient(unit){
    const best=game.allies.filter(u=>professionId(u)===professionId(unit) && u.level===unit.level && u.level<3)
      .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
    return best || game.allies[n%game.allies.length]
  }
  function assign(){
    while(game.pendingRecruit){
      const {unit}=game.pendingRecruit
      const receiver=recipient(unit)
      const target=receiver.id
      if(game.pendingRecruit.preview?.target===receiver.type)aligned++
      n++
      const gold=game.gold, earned=game.stats.goldEarned,plan=E.pendingMerge(game,target)
      if(plan?.kind==='promote')assert.equal(plan.cost,0)
      if(plan?.kind==='promote' && E.resolveRecruit(game,unit.id,'quick-fusion',target))merges++
      else assert(E.resolveRecruit(game,unit.id,'training',target))
      // An order may award diamonds via a partner. Verify spend independently.
      assert.equal(game.gold-gold,game.stats.goldEarned-earned)
    }
  }
  while(game.phase==='ready'){
    if(captain && game.wave===4){
      const id=game.allies[0].id
      assert(E.designateChampion(game,id))
      assert(E.toggleSoldierLock(game,id))
    }
    for(let i=0;i<3 && game.handsLeft;i++){
      const ids=E.recommendHand(game)
      if(!ids?.length)break
      for(const id of ids)assert(E.selectCard(game,id))
      const p=E.previewHand(game)
      if(!p.canDeploy)break
      // The face-up recruit at its guaranteed grade, never its hidden roll.
      if(align && game.wave>=4 && p.reserve[0]){
        const {type}=recipient(p.reserve[0])
        if(type!==p.target){
          assert(E.setOrderTarget(game,type))
          changes++
        }
      }
      assert(E.deploy(game))
      assign()
    }
    assert(E.beginBattle(game))
    while(game.phase==='battle')E.tick(game,.25)
    const damage=game.lifeEvents.filter(e=>e.kind==='loss' && e.wave===game.wave && e.amount>0).length
    harm.push(damage)
    if(damage)firstLoss??=game.wave
    losses+=damage
    if(game.phase!=='shop')break
    const reward=game.rewards[0],k=reward.payload?.handKey
    const branch=game.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
    assert(E.chooseReward(game,reward.id,branch))
    assert(E.nextWave(game))
    assign()
  }
  assert(['lost','won'].includes(game.phase))
  const summary={phase:game.phase,wave:game.wave,seconds:game.waveTime,losses,firstLoss,merges,spent:0,n,life:game.baseHp,rng:game.rng}
  if(!align && actor.doctrine==='iron'){
    const ref=playMuster(seed,difficulty,'specialists',null,false,{captain:captain?'unlocked':false})
    for(const key of ['phase','wave','seconds','losses','firstLoss','merges','n','life','rng'])assert.equal(summary[key],ref[key],key)
  }
  return {seed,difficulty,actor:actor.name,doctrine:actor.doctrine,captain,align,changes,aligned,...summary,coins:game.gold,blue:game.crystals,harm}
}

const align=process.argv[2]==='align'
const out=new URL('../output/order-growth/'+(align?'directed':'default')+'/',import.meta.url)
mkdirSync(out,{recursive:true})
for(const actor of PERFORMERS){
  const rows=[]
  for(const difficulty of ['standard','veteran'])for(let seed=37;seed<=60;seed++)
    for(const captain of [false,true])rows.push(trial(seed,difficulty,actor,captain,align))
  writeFileSync(new URL(actor.doctrine+'.json',out),JSON.stringify(rows,null,1)+'\n')
  for(const difficulty of ['standard','veteran']){
    const group=rows.filter(row=>row.difficulty===difficulty)
    console.log(actor.name,difficulty,group.length,group.filter(r=>r.phase==='won').length,group.filter(r=>!r.losses).length)
  }
}
