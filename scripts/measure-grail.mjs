// Node 24. Copy this script into both versions. The no-argument run follows
// measure-order-growth's default policy. No trick, paid fusion or shop spend.
// 1.9: node scripts/measure-grail.mjs out/old [natural|ghost|mute]
// 1.10: node scripts/measure-grail.mjs out/new [natural|five] [escape|iron|...] [align]
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'

const [, ,out='output/grail',mode='natural',actor='escape',order='default']=process.argv
assert(['natural','ghost','mute','five'].includes(mode))
assert(['default','align'].includes(order))
const doctrine=mode==='ghost'?'iron':actor
// Only the two diagnostic controls change a module, in this process alone.
// Explicitly fail on a different rule revision rather than measuring a no-op.
if(mode==='mute' || mode==='five'){
  const [path,from,to]=mode==='mute'
    ? ['combatHealth.js',"damage+=damageUnit(game, enemy, 15, 0, {system:'heart-engine',label:'荆棘圣杯'})","damage+=0"]
    : ['campaignRules.js','threshold:70, damage:15, targets:3','threshold:70, damage:15, targets:5']
  const target=new URL('../src/'+path,import.meta.url).href
  let changed=false
  const hook=registerHooks({load(url,ctx,next){
    const loaded=next(url,ctx)
    if(url!==target)return loaded
    const text=String(loaded.source)
    assert.equal(text.split(from).length,2,'Unexpected rule in '+path)
    changed=true
    return {...loaded,source:text.replace(from,to)}
  }})
  await import('../src/engine.js')
  hook.deregister()
  assert(changed)
}
const E=await import('../src/engine.js')
const {professionId}=await import('../src/professionFusion.js')
const {BUILD_ROUTES,runBuildStrategy}=await import('./verify-builds.mjs')
const faces=cards=>cards.map(c=>c.suit+c.rank)
const sum=(list,key)=>list.reduce((s,r)=>s+r[key],0)
function run(seed,difficulty,captain){
  const g=E.createGame({seed,difficulty,doctrine})
  assert.equal(g.doctrine,doctrine)
  if(mode==='ghost')g.jokers=[{...E.JOKERS.find(j=>j.id==='heart-engine'),triggers:0,flash:0}]
  const opening=[...faces(g.hand),...faces(g.deck).reverse()]
  let n=0
  const waves=[]
  const recipient=u=>g.allies.filter(a=>professionId(a)===professionId(u) && a.level===u.level && a.level<3)
    .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0] || g.allies[n%g.allies.length]
  function assign(){
    while(g.pendingRecruit){
      const {unit}=g.pendingRecruit,target=recipient(unit).id
      n++
      const plan=E.pendingMerge(g,target)
      if(plan?.kind==='promote'){
        assert.equal(plan.cost,0)
        if(E.resolveRecruit(g,unit.id,'quick-fusion',target))continue
      }
      assert(E.resolveRecruit(g,unit.id,'training',target))
    }
  }
  while(g.phase==='ready'){
    if(captain && g.wave===4){
      assert(E.designateChampion(g,g.allies[0].id))
      assert(E.toggleSoldierLock(g,g.allies[0].id))
    }
    const hands=[]
    for(let i=0;i<3 && g.handsLeft;i++){
      const ids=E.recommendHand(g)
      if(!ids?.length)break
      for(const id of ids)assert(E.selectCard(g,id))
      const p=E.previewHand(g)
      if(!p.canDeploy)break
      if(order==='align' && g.wave>=4 && p.reserve[0]){
        const {type}=recipient(p.reserve[0])
        if(type!==p.target)assert(E.setOrderTarget(g,type))
      }
      hands.push(faces(ids.map(id=>g.hand.find(c=>c.id===id))))
      assert(E.deploy(g))
      assign()
    }
    const roster=g.allies.map(u=>[u.jobId,u.level,u.grade,u.trainingXp])
    const decision=createHash('sha256').update(JSON.stringify([hands,faces(g.hand),roster,
      g.combatLedger.orders.map(o=>[o.key,o.target,o.score])])).digest('hex')
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    const r=g.lastCombatReport,item=r.systems.find(row=>row.id==='heart-engine')
    const pulses=r.itemEvents.filter(e=>e.id==='heart-engine' && e.triggered)
    const grail=item?.damage||0
    if(mode==='mute')assert.equal(grail,0)
    waves.push({wave:g.wave,seconds:g.waveTime,decision,rng:g.rng,owned:g.jokers.some(j=>j.id==='heart-engine'),
      deaths:r.totals.deaths,tolls:r.tacticsReport.tolls,healed:r.totals.healed,damage:r.totals.damage,grail,
      pulses:pulses.length,targets:pulses.reduce((s,e)=>s+e.targetIds.length,0),
      losses:sum(g.lifeEvents.filter(e=>e.kind==='loss'),'amount')})
    if(g.phase!=='shop')break
    const reward=g.rewards[0],k=reward.payload?.handKey
    const branch=g.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
    assert(E.chooseReward(g,reward.id,branch))
    assert(E.nextWave(g))
    assign()
  }
  assert(['lost','won'].includes(g.phase))
  return {seed,difficulty,captain,opening,phase:g.phase,wave:g.wave,life:g.baseHp,seconds:g.waveTime,
    rng:g.rng,losses:sum(waves,'losses'),waves}
}

const rows=[],summary=[]
for(const difficulty of ['standard','veteran']){
  const group=[]
  for(let seed=37;seed<=60;seed++)for(const captain of [false,true])group.push(run(seed,difficulty,captain))
  const wins=group.filter(r=>r.phase==='won'),waves=group.flatMap(r=>r.waves)
  summary.push({difficulty,runs:group.length,wins:wins.length,noLossWins:wins.filter(r=>!r.losses).length,
    losses:sum(group,'losses'),deaths:sum(waves,'deaths'),tolls:sum(waves,'tolls'),
    meanFinalSeconds:wins.length?sum(wins,'seconds')/wins.length:null,
    pulses:sum(waves,'pulses'),targets:sum(waves,'targets'),grail:sum(waves,'grail'),damage:sum(waves,'damage')})
  rows.push(...group)
}
const fixed=mode==='natural' && doctrine==='escape' && order==='default' ? BUILD_ROUTES.map(route=>{
  const {result,finalSnapshot:g}=runBuildStrategy(route,{fixtures:false})
  const {phase,wave,gate,kills,gold,heartEngineDamage,redEchoHealing}=result
  return {seed:route.seed,phase,wave,gate,kills,gold,heartEngineDamage,redEchoHealing,rng:g.rng,seconds:g.waveTime}
}):null
console.table(summary)
const file=resolve(out,[mode,doctrine,order].join('-')+'.json')
mkdirSync(resolve(out),{recursive:true})
writeFileSync(file,JSON.stringify({mode,doctrine,order,summary,fixed,rows})+'\n')
console.log(file)
