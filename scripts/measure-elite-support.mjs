// node scripts/measure-elite-support.mjs [folder]
// Pair each opening with the existing elite route. Only the placement of
// full-roster recruits changes. No new hands, orders or game rules here.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {PERFORMERS} from '../src/performers.js'
import {pendingMerge,resolveRecruit} from '../src/engine.js'
import {activeProfessionJobs as jobs, HEALING_JOBS, usesHealingPower} from '../src/professionFusion.js'
import {VETERAN_MARKS} from '../src/training.js'
import {campaign} from './measure-signature-builds.mjs'
import {place} from './measure-gold-play.mjs'

const strategies=[
  {key:'elite',name:'专职主将独享集训'},
  {key:'train',name:'仅分流集训',train:true},
  {key:'aid',name:'仅补治疗副职',aid:true},
  {key:'support',name:'补治疗副职与分流集训',aid:true,train:true},
]
const maxRank=VETERAN_MARKS.at(-1)
const total=(items,f)=>items.reduce((n,it)=>n+f(it),0)

// A single partner, only if no active profession heals. The captain keeps
// eligibility for elite. Never buy with as-yet-unsettled order income.
function support(g,p,action,decisions){
  const leader=g.allies.find(u=>u.id===g.champion?.unitId)
  const {unit}=g.pendingRecruit
  if(leader && action.aid && usesHealingPower(unit) && !g.allies.some(usesHealingPower)){
    const target=g.allies.filter(u=>u!==leader && !u.locked && jobs(u).length===1)
      .sort((a,b)=>b.range-a.range)
      .find(u=>pendingMerge(g,u.id)?.kind==='profession')
    const cost=target && pendingMerge(g,target.id).cost
    if(target && cost<=g.gold){
      assert(resolveRecruit(g,unit.id,'quick-fusion',target.id))
      assert(g.allies.some(usesHealingPower))
      decisions.push({wave:g.wave,action:'partner',target:target.id,material:unit.id,cost})
      p.n++
      return
    }
  }
  // Same free promotions as the control. At the last training milestone,
  // offer training to the least experienced member, breaking ties in field order.
  if(!leader || !action.train || leader.trainingXp<maxRank)return place(g,p,{})
  const shared={...p,trainingTarget(game){
    const [target]=game.allies.slice().sort((a,b)=>a.trainingXp-b.trainingXp)
    decisions.push({wave:game.wave,action:'train',target:target.id,xp:target.trainingXp,captainXp:leader.trainingXp})
    return target.id
  }}
  place(g,shared,{})
  p.n=shared.n
}

function run(id,seed,action){
  const decisions=[]
  const result=campaign(id,seed,'elite',{
    placeElite:action.key==='elite'?undefined:(g,p)=>support(g,p,action,decisions),
    onTick(g,w){
      if(g.phase==='battle')return
      const members=g.lastCombatReport.units.filter(u=>u.participated && !u.echo)
      w.dead=members.filter(u=>u.deaths).map(u=>u.unitId)
      w.healing=w.army.flat().some(job=>HEALING_JOBS.includes(job))
      assert.equal(w.dead.length,g.lastCombatReport.totals.deaths)
      const leader=[...g.allies,...(g.casualties||[])].find(u=>u.id===w.captain)
      assert(leader && jobs(leader).length===1)
      w.captainXp=leader.trainingXp
    }
  })
  assert(decisions.filter(d=>d.action==='partner').length<=1)
  return {...result,decisions}
}

function summarize(tag,action,rows){
  const waves=rows.flatMap(r=>r.waves)
  const wins=rows.filter(r=>r.won)
  const mean=(records,f)=>records.length?(total(records,f)/records.length).toFixed(2):'—'
  const changes=rows.flatMap(r=>r.decisions)
  return '| '+[tag,action.name,wins.length+'/'+rows.length,wins.filter(r=>!r.deaths).length,
    total(rows,r=>r.deaths),waves.filter(w=>w.dead.includes(w.captain)).length,
    total(waves,w=>w.healing?0:w.deaths),total(rows,r=>r.losses),mean(wins,r=>r.seconds),
    mean(rows,r=>r.waves.at(-1).captainXp),waves.filter(w=>w.finale==='elite').length,
    changes.filter(d=>d.action==='partner').length,total(changes,d=>d.cost || 0)].join(' | ')+' |'
}

const dir=resolve(process.argv[2]||'output/mvp118/elite')
mkdirSync(dir,{recursive:true})
const lines=['# 险境精兵主将 · 满编安置对照','',
  '六角色、每批十二个种子。四组共用原精兵的出牌、派令、升星、购买、战术和主动戏法策略。主将始终专职。分流组从主将达到 '+maxRank+' 经验开始，把原本预备给主将的集训改给全队经验最低者。补职组在缺少治疗职业时，把新招治疗兵作为副职给合法、可支付且射程最远的队友。两种并列都按在场顺序决定。','',
  '| 种子 | 策略 | 胜 / 局 | 无阵亡胜 | 阵亡 | 主将阵亡 | 无治疗职业时阵亡 | 失血 | 胜局交战均秒 | 主将末波平均经验 | 精兵支付次数 | 补职次数 | 补职总金币 |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
const all=new Map(strategies.map(s=>[s.key,[]]))
for(const start of [73,109]){
  for(const action of strategies){
    const rows=[]
    for(const {id} of PERFORMERS)for(let seed=start;seed<start+12;seed++){
      const r=run(id,seed,action)
      if(seed===start)assert.deepEqual(run(id,seed,action),r)
      rows.push(r)
    }
    all.get(action.key).push(...rows)
    const line=summarize(start+'–'+(start+11),action,rows)
    lines.push(line)
    console.log(line)
    writeFileSync(resolve(dir,start+'-'+action.key+'.json'),JSON.stringify(rows)+'\n')
  }
}
for(const action of strategies)lines.push(summarize('合计',action,all.get(action.key)))
lines.push('','无治疗职业按出战时实际主副职统计，仍可能得到道具或其他治疗。阵亡累计人次，失血不抵扣回血。每种策略的对照开局相同，后续手牌、金币和敌我行动可随结算改变。这些是固定出牌策略的模拟，不能推算玩家胜率。')
writeFileSync(resolve(dir,'summary.md'),lines.join('\n')+'\n')
