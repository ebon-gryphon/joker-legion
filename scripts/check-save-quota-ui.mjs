import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {restoreGame} from '../src/engine.js'
import {storageKey} from '../src/expeditionStorage.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || new URL('../output/legion-demo.html',import.meta.url).href
const dir=new URL('../output/save-quota/',import.meta.url)
const current=tacticsCheckpoint(2,'standard','rotate',12,0)
const legacy=structuredClone(current)
delete legacy.talentVersion
for(const soldier of legacy.allies)delete soldier.talents
const migrated=restoreGame(legacy)
assert(migrated && migrated.allies.length===5)

// Only in withBrowser's disposable Chrome profile. Exercise Chrome's real
// synchronous quota, including the case where just the original save fits.
function prepare(key,raw,full){
  localStorage.clear()
  localStorage.setItem(key,raw)
  if(!full)return
  let low=0,high=8*1024*1024
  while(low+1<high){
    const mid=Math.floor((low+high)/2)
    try{
      localStorage.setItem('test.filler','x'.repeat(mid))
      low=mid
    }catch(error){
      if(error.name!=='QuotaExceededError')throw error
      high=mid
      window.quotaReached=true
    }
  }
}

const progress=g=>({
  wave:g.wave,phase:g.phase,rng:g.rng,life:g.baseHp,gold:g.gold,crystals:g.crystals,energy:g.energy,
  hand:g.hand,deck:g.deck,team:g.allies.map(u=>[u.id,u.talents,u.level,u.atk,u.maxHp]),
})

await mkdir(dir,{recursive:true})
await withBrowser(dir,async({send,run,wait,click,errors,shot})=>{
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false})
  if(url.startsWith('file:')){
    await send('Network.enable')
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  }
  const stored='JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+'))'
  const results=[]
  for(const [name,data,full] of [
    ['current-full',current,true],
    ['legacy-free',legacy,false],
    ['legacy-full',legacy,true],
  ]){
    const args=[storageKey,JSON.stringify(data),full]
    const source='('+prepare.toString()+')(...'+JSON.stringify(args)+')'
    const prior=await run('performance.timeOrigin')
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
    await send('Page.navigate',{url})
    await wait('performance.timeOrigin!=='+prior+' && !!document.querySelector(".joker-table")')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    assert.equal(await run('!!window.quotaReached'),full)
    const saved=await run(stored)
    if(full)assert.deepEqual(saved,data)
    else assert.equal(saved.talentVersion,1)
    assert.deepEqual(progress(restoreGame(saved)),progress(restoreGame(data)))
    assert.match(await run('document.querySelector(".deal-resume")?.innerText || ""'),/继续远征.*第 12 波/s)
    await shot(name)
    const result={name,full,wave:saved.wave,resume:true}
    if(name==='legacy-full'){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      assert.equal(await run('Number(document.querySelector(".wave-index b").innerText)'),12)
      assert.deepEqual(await run(stored),legacy)
      await run('localStorage.removeItem("test.filler")')
      await wait(stored+'.talentVersion===1')
      const recovered=await run(stored)
      assert.deepEqual(progress(restoreGame(recovered)),progress(migrated))
      const page=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+page+' && !!document.querySelector(".deal-resume")')
      const reloaded=await run(stored)
      assert.equal(reloaded.talentVersion,1)
      assert.deepEqual(progress(restoreGame(reloaded)),progress(migrated))
      result.migrationSaved=true
    }
    results.push(result)
    console.log(name,JSON.stringify(result))
  }
  assert.deepEqual(errors,[])
  await writeFile(new URL('checks.json',dir),JSON.stringify({results,errors},null,2)+'\n')
})
