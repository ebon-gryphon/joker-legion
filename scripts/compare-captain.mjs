// Run after measure-captain on both revisions. Old reports lack valor details.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const [before,after,destination]=process.argv.slice(2)
assert(destination,'node scripts/compare-captain.mjs BEFORE AFTER OUTPUT.csv')
const sum=(rows,field)=>rows.reduce((n,r)=>n+r[field],0)
const mean=(rows,field)=>(sum(rows,field)/rows.length).toFixed(2)
const key=r=>[r.policy,r.difficulty,r.seed]
const csv=['revision,orders,policy,difficulty,seed,result,wave,life,losses,firstLoss,finalSeconds,rng,lateWaves,lateDeaths,lateMarches,lateOrders,lateUses,lateDamage,lateHealing']
let baseline
for (const [revision,path] of [['before',before],['after',after]]) {
  const [natural,king]=['natural','king'].map(mode=>JSON.parse(readFileSync(join(path,mode+'.json'),'utf8')).rows)
  assert.equal(natural.length,king.length)
  if (baseline) assert.deepEqual(natural.map(key),baseline.map(key))
  baseline=natural
  for (const [i,a] of natural.entries()) {
    const b=king[i]
    assert.deepEqual(key(a),key(b))
    const first=b.waves.findIndex(w=>w.switches)
    if (first===-1) assert.deepEqual(a,b)
    else assert.deepEqual(a.waves.slice(0,first),b.waves.slice(0,first))
  }
  for (const [orders,rows] of Object.entries({natural,king})) {
    for (const r of rows) {
      assert.equal(r.waves.length,r.wave)
      assert.equal(sum(r.waves,'losses'),r.losses)
      assert.equal(r.waves.at(-1).rng,r.rng)
      assert.equal(r.waves.at(-1).phase,r.phase)
      for (const w of r.waves) {
        assert(w.switches<=w.kings)
        if (w.royalMarch) assert(w.kings>0)
        if (w.valor) assert(w.valor.uses<=w.valor.orders)
      }
      const late=r.waves.filter(w=>w.wave>=6)
      const valor=late.filter(w=>w.valor).map(w=>w.valor)
      csv.push([revision,orders,...key(r),r.phase,r.wave,r.life,r.losses,r.firstLoss,r.seconds.toFixed(2),r.rng,
        late.length,sum(late,'deaths'),late.filter(w=>w.royalMarch).length,
        ...['orders','uses','damage','healed'].map(k=>valor.length ? +sum(valor,k).toFixed(3) : '')].join(','))
    }
    const won=rows.filter(r=>r.phase==='won')
    const late=rows.flatMap(r=>r.waves.filter(w=>w.wave>=6))
    console.log(revision,orders,JSON.stringify({runs:rows.length,wins:won.length,noLeaks:won.filter(r=>!r.losses).length,
      lateWaves:late.length,deaths:sum(late,'deaths'),marches:late.filter(w=>w.royalMarch).length,
      meanSeconds:mean(late,'seconds'),ordinaryClear:mean(late.filter(w=>w.won && w.wave%6),'seconds'),
      finalClear:mean(won,'seconds')}))
  }
  const changes=natural.filter((r,i)=>r.phase!==king[i].phase)
  console.log(revision,'changed outcomes',changes.map(r=>[...key(r),r.phase==='lost'?'gained':'lost']))
}
writeFileSync(destination,csv.join('\n')+'\n')
