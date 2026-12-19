// Compare fixed veteran role policies with 1.15 on the same actor/seed pairs.
// node scripts/measure-finale.mjs [first seed] [count] [output] [baseline] [--summary]
// With --two, compare three capped policies to the current full-spend controls
// already measured by the command above. No game rules or priorities change.
// --reprise replays only study+reprise after a multiplier change, retaining
// the other seven measured campaigns with their original seeds and receipts.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {campaign,finales,limitedFinales} from './measure-build-diversity.mjs'
import {PERFORMERS} from '../src/performers.js'
import {FINALE} from '../src/finale.js'
import {FUSION_PRICES} from '../src/forge.js'

const args=process.argv.slice(2)
const limited=args.includes('--two'), summary=args.includes('--summary'), reprise=args.includes('--reprise')
assert(!limited || !reprise)
const retest='study+reprise'
const measure='output/mvp116-core/measure'
const [first='37',count='24',dir=limited?measure+'-two':reprise?measure+'-reprise':measure,
  baseline=limited || reprise?measure:'output/build-diversity',archive='output/build-diversity']=
  args.filter(k=>!['--two','--summary','--reprise'].includes(k))
assert([first,count].every(n=>Number.isSafeInteger(+n)&&+n>0))
assert.notEqual(resolve(dir),resolve(baseline))
assert.notEqual(resolve(dir),resolve(archive))
const start=Date.now(), full='study+partner+extra'
const base=['save','study','partner','partner:noPriest',full]
const arms=limited?Object.keys(limitedFinales):[...base,...Object.keys(finales)]
const seeds=Array.from({length:+count},(_,i)=>+first+i)
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const save=(name,rows)=>writeFileSync(resolve(dir,name),JSON.stringify(rows)+'\n')
const settings={first:+first,count:+count,arms,prices:FUSION_PRICES,finale:FINALE}
// The archived campaigns live under gitignored output/. A fresh checkout
// can still measure all current policies, without claiming a 1.15 comparison.
const legacyDir=reprise?archive:baseline
const hasLegacy=!limited && existsSync(legacyDir)
if(!limited && !hasLegacy)console.warn('缺少 1.15 离线基线 '+legacyDir+'，本次只比较当前版本的八种策略。')
if(limited || reprise){
  for(const file of ['runs.json','settings.json'])assert(existsSync(resolve(baseline,file)),
    '缺少当前对照 '+resolve(baseline,file)+'，请先运行 node scripts/measure-finale.mjs '+first+' '+count+' '+baseline)
}
const controls=limited || reprise?read(resolve(baseline,'runs.json')):null
const reference=controls && read(resolve(baseline,'settings.json'))
const key=(id,seed,arm)=>JSON.stringify([id,seed,arm])
const originals=new Map(controls?.map(r=>[key(r.id,r.seed,r.arm),r]))
if(reprise){
  assert.deepEqual(reference.prices,settings.prices)
  if(!summary)assert.deepEqual({...reference.finale,reprise:settings.finale.reprise},settings.finale)
  settings.replayed=[retest]
  settings.reused={source:baseline,arms:arms.filter(a=>a!==retest),previousReprise:reference.finale.reprise}
}
mkdirSync(dir,{recursive:true})
if(!summary){
  const rows=[]
  save('settings.json',settings)
  for(const seed of seeds){
    for(const {id} of PERFORMERS)for(const arm of arms){
      const run=reprise && arm!==retest?originals.get(key(id,seed,arm)):campaign(id,seed,arm)
      assert(run)
      rows.push(run)
    }
    save('runs.json',rows)
    console.log(seed,rows.length,Math.round((Date.now()-start)/1000)+'s')
  }
}
const measured=read(resolve(dir,'settings.json'))
assert.deepEqual([measured.first,measured.count,measured.arms],[+first,+count,arms])
const runs=read(resolve(dir,'runs.json'))
assert.equal(runs.length,seeds.length*PERFORMERS.length*arms.length)
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0)
const mean=(rows,fn)=>rows.length?+(sum(rows,fn)/rows.length).toFixed(2):null
const won=r=>r.phase==='won'
const uses=r=>r.waves.filter(w=>w.finale).length
const fee=r=>sum(r.waves,w=>w.finale?.price??0)
const spent=r=>r.study+r.buy+r.fusion+fee(r)
if(controls)assert.deepEqual(reference.prices,measured.prices)
if(reprise)assert.deepEqual({...reference.finale,reprise:measured.finale.reprise},measured.finale)
const blocks=[]
for(const {id} of PERFORMERS){
  const before=limited?controls:hasLegacy?['','-roster'].flatMap(s=>read(resolve(legacyDir,id+s+'.json'))):[]
  for(const seed of seeds){
    const sample=rows=>Object.fromEntries(rows.filter(r=>r.id===id && r.seed===seed).map(r=>[r.arm,r]))
    const old=sample(before), now=sample(runs)
    if(limited){
      assert(old[full] && !uses(old[full]))
      now[full]=old[full]
    }else if(hasLegacy){
      for(const arm of base){
        assert(old[arm])
        now['1.15/'+arm]=old[arm]
      }
      // No change in price or policy in the two free-of-fusion controls.
      for(const arm of ['save','study'])assert.deepEqual(now[arm],old[arm])
    }
    for(const arm of arms){
      const row=now[arm]
      if(reprise && arm!==retest)assert.deepEqual(row,originals.get(key(id,seed,arm)))
      assert.equal(row.wave,row.waves.length)
      if(won(row))assert.equal(row.wave,12)
      assert.equal(row.fusion,sum(row.waves,w=>sum(w.partners,p=>p.fee)))
      for(const wave of row.waves){
        if(limited)assert(wave.army.filter(j=>j.length>1).length<=2)
        if(arm.includes(':noPriest'))assert(!wave.army.flat().includes('priest'))
        if(wave.finale){
          assert.equal(wave.finale.id,arm.split('+').at(-1))
          assert.equal(wave.finale.price,measured.finale.price)
          assert(wave.finale.members.length && wave.wave>=measured.finale.fromWave)
        }else if(limited || finales[arm])assert(wave.unavailable)
      }
    }
    blocks.push(now)
  }
}

function result(rows){
  const wins=rows.filter(won)
  const final=wins.map(r=>r.waves.at(-1).army)
  const present=job=>final.filter(u=>u.flat().includes(job)).length
  const payments=rows.flatMap(r=>r.waves.filter(w=>w.finale).map(w=>w.finale))
  return {n:rows.length,wins:wins.length,noDeaths:wins.filter(r=>!r.deaths).length,clean:wins.filter(r=>!r.losses).length,
    uses:payments.length,usedBy:rows.filter(uses).length,meanUses:mean(rows,uses),paid:sum(rows,fee),
    spent:sum(rows,spent),deaths:sum(rows,r=>r.deaths),losses:sum(rows,r=>r.losses),
    meanSpentOnWin:mean(wins,spent),meanLeftOnWin:mean(wins,r=>r.balance),meanSecondsOnWin:mean(wins,r=>r.seconds),
    fivePartners:final.filter(u=>u.filter(j=>j.length>1).length===5).length,
    priest:present('priest'),pike:present('pike'),both:final.filter(u=>u.flat().includes('pike') && u.flat().includes('priest')).length,
    lost:rows.filter(r=>!won(r)).map(r=>[r.id,r.seed,r.wave,r.waves.at(-1).failure])}
}
function compare(rows,a,b){
  const pairs=rows.filter(r=>won(r[a]) && won(r[b]))
  const flips=(x,y)=>rows.filter(r=>!won(r[x]) && won(r[y])).map(t=>[t[a].id,t[a].seed])
  const summary=arm=>({
    seconds:mean(pairs,r=>r[arm].seconds),spent:mean(pairs,r=>spent(r[arm])),
    deaths:mean(pairs,r=>r[arm].deaths),losses:mean(pairs,r=>r[arm].losses),
    left:mean(pairs,r=>r[arm].balance),uses:mean(pairs,r=>uses(r[arm]))})
  const faster=(x,y)=>pairs.filter(r=>r[x].seconds+1e-6<r[y].seconds).length
  return {a,b,both:pairs.length,rescued:flips(a,b),lost:flips(b,a),faster:faster(b,a),slower:faster(a,b),
    before:summary(a),after:summary(b),secondsSaved:mean(pairs,r=>r[a].seconds-r[b].seconds)}
}
const labels=limited?[full,...arms]:hasLegacy?[...base.map(a=>'1.15/'+a),...arms]:arms
function summarize(rows){
  const same=rows.filter(r=>labels.every(a=>won(r[a])))
  return {
    results:Object.fromEntries(labels.map(a=>[a,result(rows.map(r=>r[a]))])),
    common:{n:same.length,seconds:Object.fromEntries(labels.map(a=>[a,mean(same,r=>r[a].seconds)]))},
    contrasts:limited?arms.map(a=>compare(rows,full,a)):[...(hasLegacy?arms:[]).map(a=>compare(rows,'1.15/'+(finales[a] || a),a)),
      ...Object.entries(finales).map(([b,a])=>compare(rows,a,b)),
      ...Object.keys(finales).map(b=>compare(rows,'partner',b))],
  }
}
const report={settings:measured,legacyComparison:hasLegacy,runs:runs.length,all:summarize(blocks),roles:Object.fromEntries(PERFORMERS.map(({id})=>
  [id,summarize(blocks.filter(t=>t[full].id===id))]))}
if(reprise){
  const previous='prior/'+retest
  const pairs=blocks.map(t=>({[previous]:originals.get(key(t[full].id,t[full].seed,retest)),[retest]:t[retest]}))
  report.retest={replayed:pairs.length,reused:runs.length-pairs.length,
    previous:result(pairs.map(t=>t[previous])),contrast:compare(pairs,previous,retest)}
}
writeFileSync(resolve(dir,'summary.json'),JSON.stringify(report,null,2)+'\n')
const csv=['id,seed,arm,phase,wave,life,deaths,losses,seconds,uses,fee,study,buy,fusion,spent,balance,rng,lastArmy']
for(const block of blocks)for(const arm of labels){
  const r=block[arm]
  csv.push([r.id,r.seed,arm,r.phase,r.wave,r.life,r.deaths,r.losses,r.seconds,uses(r),fee(r),r.study,r.buy,r.fusion,
    spent(r),r.balance,r.rng,r.waves.at(-1).army.map(j=>j.join('+')).join('|')].join(','))
}
writeFileSync(resolve(dir,'runs.csv'),csv.join('\n')+'\n')
console.table(Object.fromEntries(labels.map(k=>{
  const {wins,noDeaths,uses,meanSpentOnWin,deaths,losses,fivePartners,priest,pike,both}=report.all.results[k]
  return [k,{wins,noDeaths,uses,meanSpentOnWin,deaths,losses,fivePartners,priest,pike,both,commonSeconds:report.all.common.seconds[k]}]
})))
