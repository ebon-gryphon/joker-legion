// Summarize only complete actor x seed blocks. No comparison treats an early
// defeat as a short clear. Set the same output path as measure-build-diversity.
import assert from 'node:assert/strict'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {arms,single,directed,roster} from './measure-build-diversity.mjs'
import {PERFORMERS} from '../src/performers.js'
import {FUSION_COST,FUSION_PRICES} from '../src/forge.js'
import {TRAINING_COST} from '../src/orders.js'

const [dir='output/mvp116-core/diversity',first='37',count='72']=process.argv.slice(2)
const seeds=Array.from({length:+count},(_,i)=>+first+i)
const legacyFusionPrice=5
const strategies=[...arms,...single,...directed,...roster]
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const won=r=>r.phase==='won'
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0)
const mean=(a,f)=>a.length?+(sum(a,f)/a.length).toFixed(2):null
const spent=r=>r.study+r.fusion+r.buy
const tally=a=>Object.fromEntries(Object.entries(Object.groupBy(a,x=>x))
  .map(([k,v])=>[k,v.length]).sort((a,b)=>b[1]-a[1]))
const common=(rows,names)=>rows.filter(obj=>names.every(k=>won(obj[k])))
const primary=w=>w.army.map(([job])=>job).sort().join('+')
const ref={roles:0,gold:0}
const inputs=[]
assert(seeds.length && seeds[0]>0 && Number.isSafeInteger(+first) && Number.isSafeInteger(+count))
for(const {id} of PERFORMERS){
  const rows=['','-once','-directed','-roster'].flatMap(suffix=>read(resolve(dir,id+suffix+'.json')))
  const blocks=Object.groupBy(rows,r=>r.seed)
  assert.equal(rows.length,seeds.length*strategies.length)
  const baseline='output/mvp114-core/roles/'+id+'.json'
  // The original 1.15 records predate tiered prices and omit per-partner fees.
  const tiered=rows.some(r=>r.waves.some(w=>w.partners.some(p=>p.fee!=null)))
  const gold=tiered?'output/mvp116-core/gold/runs.json':'output/mvp115-core/gold/runs.json'
  const roles=existsSync(baseline)?read(baseline).filter(r=>r.arm==='role'):[]
  const sleeve=id==='sleeve' && existsSync(gold)?read(gold):[]
  for(const seed of seeds){
    const block=Object.fromEntries(blocks[seed].map(r=>[r.arm,r]))
    assert.deepEqual(Object.keys(block).sort(),[...strategies].sort())
    for(const r of blocks[seed]){
      assert.equal(r.id,id)
      assert.equal(r.wave,r.waves.length)
      if(won(r))assert.equal(r.wave,12)
      if(single.includes(r.arm))assert(r.waves.filter(w=>spent(w)).length<=1 && spent(r)<=Math.max(TRAINING_COST,FUSION_COST))
      if(roster.includes(r.arm)){
        const jobs=r.waves.flatMap(w=>w.army.flat())
        if(r.arm!=='partner:noPike')assert(!jobs.includes('priest'))
        if(r.arm!=='partner:noPriest')assert(!jobs.includes('pike'))
      }
      for(const w of r.waves){
        if(tiered)assert(w.partners.every(p=>FUSION_PRICES.includes(p.fee)))
        assert.equal(w.fusion,sum(w.partners,p=>tiered?p.fee:legacyFusionPrice))
      }
      assert.equal(r.fusion,sum(r.waves,w=>w.fusion))
      for(const key of ['study','extra','partner'])if(!r.arm.includes(key))assert.equal(r[{extra:'buy',partner:'fusion',study:'study'}[key]],0)
      const old=r.arm==='save'?roles.find(a=>a.seed===seed):null
      const previous=sleeve.find(a=>a.seed===seed && a.arm===r.arm)
      for(const row of [old,previous].filter(Boolean)){
        for(const k of ['phase','wave','life','rng','deaths','losses'])assert.equal(r[k],row[k])
        assert.deepEqual(r.waves.map(w=>w.hands),row.waves.map(w=>w.hands.map(h=>[h.key,h.score,h.target])))
        if(row===previous){
          for(const k of ['study','buy','fusion','seconds','balance'])assert.equal(r[k],row[k])
          ref.gold++
        }else ref.roles++
      }
    }
    inputs.push(block)
  }
}

function result(rows){
  const victories=rows.filter(won)
  const waves=rows.flatMap(r=>r.waves),patterns=waves.flatMap(w=>w.hands.map(h=>h[0]))
  const teams=rows.map(r=>r.waves[4]).filter(Boolean)
  const partners=waves.flatMap(w=>w.partners)
  const rosters=teams.map(primary)
  const final=victories.map(r=>r.waves.at(-1).army)
  return {
    n:rows.length,wins:victories.length,clean:victories.filter(r=>!r.losses).length,
    noDeaths:victories.filter(r=>!r.deaths).length,paid:rows.filter(spent).length,
    losses:rows.filter(r=>!won(r)).map(r=>[r.id,r.seed,r.wave,r.waves.at(-1).failure]),
    meanSpentOnWin:mean(victories,spent),meanLeftOnWin:mean(victories,r=>r.balance),
    minLeftOnWin:victories.length?Math.min(...victories.map(r=>r.balance)):null,
    patterns:tally(patterns),orders:tally(waves.flatMap(w=>w.hands.map(h=>h[2]))),
    fifth:teams.length,uniqueRosters:new Set(rosters).size,common:Object.entries(tally(rosters)).slice(0,3),
    present:tally(teams.flatMap(w=>[...new Set(w.army.map(([job])=>job))])),
    partners:tally(partners.map(p=>p.job)),combinations:Object.entries(tally(partners.map(p=>p.primary+'+'+p.job))).slice(0,4),
    firstPartnerWave:tally(rows.map(r=>r.waves.find(w=>w.fusion)?.wave).filter(Boolean)),
    finalActive:tally(final.flatMap(units=>[...new Set(units.flat())])),
    withPriestAndPike:final.filter(units=>['priest','pike'].every(job=>units.flat().includes(job))).length,
    fifthWithBoth:teams.filter(w=>['priest','pike'].every(job=>w.army.some(([primary])=>primary===job))).length,
    fivePartners:final.filter(units=>units.filter(j=>j.length>1).length===5).length,
    partnersAtEnd:mean(victories,r=>r.waves.at(-1).army.filter(j=>j.length>1).length)
  }
}
function compare(blocks,a,b){
  const both=common(blocks,[a,b])
  const flips=(x,y)=>blocks.filter(t=>!won(t[x]) && won(t[y])).map(({save:r})=>[r.id,r.seed])
  const change=(x,y)=>both.filter(t=>t[x].seconds-t[y].seconds>1e-6).length
  return {a,b,rescued:flips(a,b),lost:flips(b,a),both:both.length,faster:change(a,b),slower:change(b,a),
    secondsSaved:mean(both,t=>t[a].seconds-t[b].seconds),
    fewerDeaths:mean(both,t=>t[a].deaths-t[b].deaths),extraCost:mean(both,t=>spent(t[b])-spent(t[a]))}
}
function paired(blocks,names){
  const victories=common(blocks,names)
  return {both:victories.length,stats:Object.fromEntries(names.map(a=>[a,{
    fastest:victories.filter(t=>names.every(k=>k===a || t[k].seconds-t[a].seconds>1e-6)).length,
    meanSeconds:mean(victories,t=>t[a].seconds),meanCost:mean(victories,t=>spent(t[a])),
    meanDeaths:mean(victories,t=>t[a].deaths),meanFinalBoss:mean(victories,t=>t[a].waves.at(-1).seconds)
  }]))}
}
function report(blocks){
  const pairs=[['save','study'],['save','extra'],['study','extra'],['extra','partner'],['study','partner'],
    ['save','directed'],['directed','directed+partner'],['save','partner'],['study','study+partner'],
    ['extra','partner+extra'],['study+extra','study+partner+extra'],['partner','study+partner+extra'],
    ...single.map(a=>['save',a]),...roster.map(a=>['partner',a])]
  return {n:blocks.length,results:Object.fromEntries(strategies.map(k=>[k,result(blocks.map(t=>t[k]))])),
    original:paired(blocks,arms.slice(0,4)),eight:paired(blocks,arms),one:paired(blocks,['save',...single]),
    rosters:paired(blocks,['partner',...roster]),
    contrasts:pairs.map(([a,b])=>compare(blocks,a,b))}
}

const summary={seeds:[seeds[0],seeds.at(-1)],runs:inputs.length*strategies.length,ref,
  all:report(inputs),byRole:Object.fromEntries(PERFORMERS.map(({id})=>[id,report(inputs.filter(t=>t.save.id===id))])),
  sample:Object.fromEntries(['37-72','73-108'].map((name,i)=>{
    const part=inputs.filter(t=>t.save.seed>=37+36*i && t.save.seed<=72+36*i)
    return [name,Object.fromEntries(strategies.map(a=>[a,[part.filter(t=>won(t[a])).length,part.length]]))]
  }))}
writeFileSync(resolve(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n')
const keys=['id','seed','arm','phase','wave','life','losses','deaths','seconds','study','fusion','buy','balance','rng']
const csv=[keys.concat('wave5Primary','firstPartner','lastArmy','failure').join(',')]
for(const t of inputs)for(const r of Object.values(t)){
  csv.push([...keys.map(k=>r[k]),r.waves[4]?primary(r.waves[4]):'',r.waves.flatMap(w=>w.partners)[0]?.job,r.waves.at(-1).army.map(j=>j.join('+')).join('|'),r.waves.at(-1).failure].join(','))
}
writeFileSync(resolve(dir,'runs.csv'),csv.join('\n')+'\n')
console.log(summary.runs,ref,summary.sample)
console.table(Object.fromEntries(strategies.map(k=>{
  const {wins,clean,noDeaths,meanSpentOnWin,meanLeftOnWin}=summary.all.results[k]
  return [k,{wins,clean,noDeaths,meanSpentOnWin,meanLeftOnWin}]
})))
