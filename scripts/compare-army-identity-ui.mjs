import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {withBrowser} from './ui-browser.mjs'

// Run with two standalone HTML files. All saves are in a disposable Chrome profile.
const [before,after]=process.argv.slice(2).map(x=>pathToFileURL(x).href)
assert(before && after,'需要传入 1.6 和 1.7 两个离线 HTML 文件的路径')
const trials=[]
for(const policy of ['specialists','rotate']){
  playMuster(2,'standard',policy,(game,n,complete)=>{
    if(game.wave!==7 || !complete)return
    const ready=E.snapshotGame(game)
    assert(E.beginBattle(game))
    for(let i=0;i<32;i++)E.tick(game,.25)
    const battle=E.snapshotGame(game)
    assert.equal(battle.phase,'battle')
    trials.push({policy,ready,battle})
    return false
  },true,{captain:'unlocked'})
}
for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL('../output/comparison/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,wait,shot,pause,errors})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Network.enable')
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    for(const trial of trials)for(const step of ['battle','ready']){
      const g=trial[step],key='joker.legion.demo.v1'
      let ref
      for(const [version,url] of [['16',before],['17',after]]){
        await send('Page.navigate',{url:'about:blank'})
        await wait('location.href==="about:blank"')
        const source='localStorage.clear();localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(g))+')'
        const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
        await send('Page.navigate',{url})
        await click('.deal-resume')
        await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
        await wait('!!document.querySelector(".muster-roll")')
        // Check immediately on resume, before waiting for images. In preparation
        // the next autosave includes elapsed time even without any user input.
        const saved=await run('JSON.parse(localStorage.getItem("'+key+'"))')
        assert.equal(saved.phase,step)
        assert.equal(saved.rng,g.rng)
        assert.equal(saved.waveTime,g.waveTime)
        assert.equal(await run('!!document.querySelector("[data-army-colors]")'),version==='17')
        assert.equal(await run('document.querySelectorAll(".muster-roll button").length'),5)
        if(ref)assert.deepEqual(saved,ref)
        else ref=saved
        await waitForField(wait)
        if(step==='battle')await wait('document.querySelector(".field-controls")?.textContent.includes("继续")')
        await pause(350)
        await shot(version+'-'+trial.policy+'-'+step)
        console.log(width,version,trial.policy,step,saved.waveTime,saved.rng)
      }
    }
    assert.deepEqual(errors,[])
    console.log(width,'paired snapshots match, no console errors')
  })
}
