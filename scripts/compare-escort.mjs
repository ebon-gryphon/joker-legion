// node scripts/compare-escort.mjs [1.11 checks directory] [1.12 checks directory]
// Input: measure-market-builds.mjs with 24 seeds starting at 37, then 12 at 61.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {ESCORT_ITEMS} from '../src/campaignRules.js'

const [before='output/mvp111-core/checks',after='output/mvp112-core/checks']=process.argv.slice(2)
const strategies=['none','matched','first']
const key=r=>[r.strategy,r.doctrine,r.seed].join('/')
const sum=(rows,k)=>rows.reduce((a,r)=>a+r[k],0)
const rounded=n=>Number(n.toFixed(2))

function read(dir){
  const runs=new Map()
  for(const [set,first,count] of [['final',37,24],['holdout',61,12]]){
    const data=JSON.parse(readFileSync(join(dir,set,'results.json'),'utf8'))
    assert.deepEqual([data.first,data.count],[first,count])
    assert.equal(data.rows.length,strategies.length*6*count)
    for(const r of data.rows){
      assert(!runs.has(key(r)) && strategies.includes(r.strategy))
      assert(r.seed>=first && r.seed<first+count && ['won','lost'].includes(r.phase))
      assert.equal(r.wave,r.waves.length)
      runs.set(key(r),r)
    }
  }
  return runs
}

function results(rows){
  const wins=rows.filter(r=>r.phase==='won')
  return {games:rows.length,wins:wins.length,winPercent:rounded(100*wins.length/rows.length),
    noLossWins:wins.filter(r=>r.losses===0).length,lifeLost:sum(rows,'losses'),
    meanRemainingLife:rounded(sum(rows,'life')/rows.length),deaths:sum(rows,'deaths'),
    meanWinningFinalSeconds:wins.length?rounded(sum(wins,'seconds')/wins.length):null}
}

function contribution(items){
  const effects={}
  for(const row of items)for(const [k,v] of Object.entries(row.effects))effects[k]=(effects[k] || 0)+v
  for(const k of Object.keys(effects))effects[k]=rounded(effects[k])
  // Historical missing fields are unknown, even when a trigger was observed.
  return {heldWaves:items.length,triggers:sum(items,'triggers'),
    effective:items.every(i=>i.effective!=null)?sum(items,'effective'):null,effects}
}

function purchases(rows,id){
  const waves=rows.flatMap(r=>r.waves)
  const items=waves.flatMap(w=>w.items).filter(i=>i.id===id && i.paid===i.quantity)
  return {bought:waves.filter(w=>w.shop?.id===id).length,...contribution(items)}
}

// Compare all measured wave fields except changes to these items' telemetry.
// The saved rows do not include every combat frame or unplayed card.
function comparable({escort,items,...wave}){
  return {...wave,items:items.filter(i=>!ESCORT_ITEMS.includes(i.id))}
}

const old=read(before),current=read(after)
const summary=[],roles=[],purchased=[],fromHands=[],changes=[]
for(const strategy of strategies){
  const rows=[...current.values()].filter(r=>r.strategy===strategy)
  const previous=rows.map(r=>old.get(key(r)))
  const actors=new Set(rows.map(r=>r.actor))
  assert.equal(actors.size,6)
  const outcomes=(runs)=>({before:results(runs.map(r=>old.get(key(r)))),after:results(runs)})
  for(const actor of actors){
    const runs=rows.filter(r=>r.actor===actor)
    assert.equal(runs.length,36)
    roles.push({strategy,actor,...outcomes(runs)})
  }
  const events=rows.flatMap(r=>r.waves.flatMap(w=>w.escort || []))
  for(const id of ESCORT_ITEMS){
    const prior=purchases(previous,id),now=purchases(rows,id)
    purchased.push({strategy,id,before:prior,after:now})
    const held=events.filter(e=>e.id===id)
    assert.equal(held.filter(e=>e.source==='purchased').length,now.heldWaves,'missing order audit for '+id)
    for(const source of new Set(held.map(e=>e.source))){
      const items=held.filter(e=>e.source===source)
      fromHands.push({strategy,id,source,...contribution(items),
        ...(id==='royal-command'?{neededExtras:sum(items,'neededExtras')}:{})})
    }
  }
  let issued=0,rngChanged=0,winsGained=0,winsLost=0
  const changedFields={}
  for(const r of rows){
    const p=old.get(key(r))
    assert.equal(r.actor,p.actor)
    const first=r.waves.find(w=>w.escort?.some(i=>i.id!=='royal-command' && i.triggers>0))
    if(first)issued++
    const fields=new Set()
    let split
    for(const w of r.waves){
      const prior=p.waves[w.wave-1]
      if(!prior){split ??= w.wave;break}
      const a=comparable(prior),b=comparable(w)
      for(const field of new Set([...Object.keys(a),...Object.keys(b)])){
        if(isDeepStrictEqual(a[field],b[field]))continue
        fields.add(field)
        split ??= w.wave
      }
    }
    for(const field of Object.keys(r))if(field!=='waves' && r[field]!==p[field])fields.add(field)
    if(!fields.size)continue
    const wave=split ?? r.wave
    assert(first && first.wave<=wave,'diverged without a preceding red/black effect: '+key(r))
    for(const field of fields)changedFields[field]=(changedFields[field] || 0)+1
    if(r.rng!==p.rng)rngChanged++
    if(p.phase!==r.phase)r.phase==='won'?winsGained++:winsLost++
    const end=({phase,wave,life,losses,deaths,seconds,rng})=>({phase,wave,life,losses,deaths,seconds:rounded(seconds),rng})
    changes.push({strategy,actor:r.actor,seed:r.seed,firstOrder:first.wave,firstDifference:wave,fields:[...fields],
      sources:first.escort.filter(i=>i.triggers && i.id!=='royal-command').map(({id,source})=>({id,source})),
      before:end(p),after:end(r)})
  }
  const changed=changes.filter(c=>c.strategy===strategy).length
  summary.push({strategy,...outcomes(rows),issued,changed,changedFields,rngChanged,winsGained,winsLost})
}

console.table(summary.flatMap(({strategy,before,after})=>[{strategy,version:'1.11',...before},{strategy,version:'1.12',...after}]))
console.table(summary.map(({before,after,...stats})=>stats))
console.table(fromHands)
writeFileSync(join(after,'comparison.json'),JSON.stringify({
  seeds:[37,72],pairs:current.size,summary,roles,purchased,fromHands,changes,
  notes:[
    'purchased 为纯购买层的全部触发，含阵亡。旧版未记载的有效次数用 null，未计量的贡献省略。',
    'fromHands 为新版与出牌关联的子集，分购买、赠送等来源。引爆兑现按同一手合并，不能再与 purchased 相加。',
    'changes 排除三件物品的记账差异。firstOrder 是首次随牌护阵或引爆签发，firstDifference 是首次观测分流。后续战局可继续分化。'
  ]
},null,2)+'\n')
