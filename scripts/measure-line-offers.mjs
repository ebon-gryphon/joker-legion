// Same opening deal. Inspect opportunities without playing a suggested line,
// then issue the original H recommendation. No captain, discards or tricks.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as E from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'
import {playLines,pickLine} from '../src/roleLines.js'
import {faceOf} from '../src/gameState.js'

const dir=new URL('../output/mvp114-core/checks/',import.meta.url)
const rows=[],counts=[],same=arr=>new Set(arr.map(x=>JSON.stringify(x))).size===1
for(const {name,id,doctrine} of PERFORMERS){
  const tally={id,name,hands:0,offered:0,different:0,first:0,secondRoute:0}
  for(let seed=37;seed<=72;seed++){
    const g=E.createGame({seed,doctrine,difficulty:'veteran'})
    const row={seed,id,hands:[]}
    for(let i=0;i<3 && g.handsLeft;i++){
      const ids=E.recommendHand(g)
      if(!ids?.length)break
      const before=E.snapshotGame(g),lines=playLines(g)
      assert.deepEqual(E.snapshotGame(g),before)
      const h=E.previewHand(g,ids)
      const faces=keys=>keys.map(key=>faceOf(g.hand.find(c=>c.id===key))).sort()
      const base=[faces(ids),h.target,h.score.total]
      const offers=lines.map(line=>{
        const copy=E.restoreGame(before)
        assert(pickLine(copy,line,true))
        const p=E.previewHand(copy)
        assert(p.canDeploy)
        assert.deepEqual([p.score.total,p.cost,p.target,p.profession,copy.rng],[line.score,line.cost,line.target,line.profession,g.rng])
        const changed=!!(line.shift || line.secondary || !same([base,[faces(line.ids),line.target,line.score]]))
        return {title:line.title,changed,points:line.score,role:line.id==='role'||line.id==='medic'}
      })
      tally.hands++
      if(offers.some(l=>l.role)){
        tally.offered++
        if(i===0)tally.first++
        if(offers.length===2)tally.secondRoute++
        if(offers.some(l=>l.role && l.changed))tally.different++
      }
      row.hands.push({base,offers})
      for(const key of ids)assert(E.selectCard(g,key))
      assert(E.deploy(g))
    }
    rows.push(row)
  }
  counts.push(tally)
}
const deals=Array.from({length:36},(_,i)=>rows.filter(r=>r.seed===37+i).map(r=>r.hands.map(h=>h.base)))
const result={firstIdentical:deals.filter(d=>same(d.map(x=>x[0]))).length,
  wholeIdentical:deals.filter(same).length,counts}
console.log(result.firstIdentical,result.wholeIdentical)
console.table(counts)
mkdirSync(dir,{recursive:true})
writeFileSync(new URL('line-offers.json',dir),JSON.stringify({...result,rows},null,2)+'\n')
