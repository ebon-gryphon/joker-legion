// Reproduce the naturally offered lantern in seed 2. Use the UI for every
// action from the earned reward through the actual wave-four report.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {playMuster} from './measure-muster.mjs'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {storageKey} from '../src/expeditionStorage.js'
import * as E from '../src/engine.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
let source
playMuster(2,'standard','specialists',undefined,false,{onWave(g){
  if(g.wave===3)source=E.snapshotGame(g)
}})
assert.equal(source.phase,'shop')
assert(source.shop.includes('midnight-lantern'))
const reward=source.rewards[0].id

for(const [width,height] of [[1366,900],[1920,1080]]){
  const folder=new URL('../output/lantern-ui/'+width+'x'+height+'/',import.meta.url)
  await mkdir(folder,{recursive:true})
  const g=E.restoreGame(source)
  await withBrowser(folder,async({send,run,wait,click,button,shot,errors,pause})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("'+storageKey+'"))')
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("'+storageKey+'",'+JSON.stringify(JSON.stringify(source))+')'})
    await send('Page.navigate',{url})
    await click('.deal-resume')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    await waitForField(wait)
    await click('.wave-victory>button')
    await click('[data-reward="'+reward+'"]')
    assert(E.chooseReward(g,reward))
    await wait('!!document.querySelector("[data-market-fit=midnight-lantern]")')
    await shot('02-lantern-offer')
    await click('.purchase-button[aria-label^="购买迟暮提灯"]')
    assert(E.buyJoker(g,'midnight-lantern'))
    assert.equal((await saved()).crystals,g.crystals)
    assert.equal(g.crystals,7)
    await click('.field-advance')
    assert(E.nextWave(g))
    for(let turn=0;turn<3;turn++){
      const ids=E.recommendHand(g)
      for(const id of ids){
        const c=g.hand.find(c=>c.id===id)
        await click('.hand-section .playing-card[title^="'+c.suit+c.rank+' "]')
        assert(E.selectCard(g,id))
      }
      await click('.deploy-button')
      assert(E.deploy(g))
      while(g.pendingRecruit){
        const id=g.allies[0].id
        await click('[data-placement=training]')
        await click('[data-recipient="'+id+'"]')
        await click('.new-recruit .key-command')
        assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',id))
        await wait('!document.querySelector(".new-recruit")')
      }
      const receipt=await saved()
      assert.deepEqual([receipt.lastDeploy.score,receipt.rng],[g.lastDeploy.score,g.rng])
    }
    await click('.field-advance')
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    await wait('!!document.querySelector(".field-controls")')
    await button('.field-controls','暂停')
    const mid=await saved()
    assert.equal(mid.phase,'battle')
    assert(mid.enemies.some(e=>e.lanternPending) && E.restoreGame(mid))
    const start=await run('performance.timeOrigin')
    await send('Page.reload')
    await wait('performance.timeOrigin!=='+start+' && !!document.querySelector(".deal-resume")')
    await click('.deal-resume')
    await waitForField(wait)
    assert.deepEqual((await saved()).tacticsReport.lantern,mid.tacticsReport.lantern)
    if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
    await button('.field-controls','继续')
    for(let i=0;i<250 && await run('!!document.querySelector(".field-controls")');i++)await pause(100)
    await click('.wave-victory .field-report>summary')
    const selector='.wave-victory [data-lantern-result]'
    await wait('!!document.querySelector("'+selector+'")')
    const text=await run('(()=>{const e=document.querySelector("'+selector+'");e.scrollIntoView({block:"center"});return e.innerText})()')
    assert.match(text,/开场 10 人中，8 人进入首击延迟.*0.8 秒/)
    const end=await saved()
    assert.equal(end.phase,'shop')
    assert.equal(end.rng,g.rng)
    assert.deepEqual(end.lastCombatReport,g.lastCombatReport)
    await shot('02-lantern-report')
    assert.deepEqual(errors,[])
    const result={width,height,text,seed:g.seed,wave:g.wave,crystalsSpent:source.crystals-mid.crystals,
      lantern:end.lastCombatReport.tacticsReport.lantern,totals:end.lastCombatReport.totals,rng:end.rng,errors}
    console.log(width,height,text,result.rng)
    await writeFile(new URL('checks.json',folder),JSON.stringify(result,null,2)+'\n')
  })
}
