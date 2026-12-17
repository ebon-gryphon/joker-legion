// Regenerate only after an intentional simulation or saved-state change.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {snapshotGame} from '../src/engine.js'
import {emptyLevels} from '../src/legacyRules.js'
import {BUILD_ROUTES,runBuildStrategy} from './verify-builds.mjs'

const directory=new URL('../docs/balance/',import.meta.url)
const scenarios=JSON.parse(readFileSync(new URL('legacy-baseline.json',directory)))
const rows=scenarios.map(({mode,seed,difficulty})=>{
  const base=BUILD_ROUTES[seed===4?0:[3,8].includes(seed)?2:1]
  const runId=JSON.stringify([String(seed),base.doctrine,difficulty,...(mode==='endless'?['endless']:[])])
  const hash=createHash('sha256')
  const run=runBuildStrategy({...base,mode,seed,difficulty,runId,legacyLevels:emptyLevels(),stopWave:60},{fixtures:false,onBattleEnd:game=>{
    const snapshot=snapshotGame(game)
    delete snapshot.runId;delete snapshot.inheritance
    hash.update(JSON.stringify(snapshot))
  }})
  return {mode,seed,difficulty,phase:run.result.phase,wave:run.result.wave,rng:run.finalSnapshot.rng,sha:hash.digest('hex')}
})
writeFileSync(new URL('talent-baseline.json',directory),JSON.stringify(rows,null,2)+'\n')
