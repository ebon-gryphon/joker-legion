// Inject only a real end-of-wave save, then play the two offers independently.
// CPU controls in escort-route use the same buys without the extra cards.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {restoreGame} from '../src/engine.js'
import {JOKER_BY_ID} from '../src/campaignRules.js'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {escortCheckpoint,routes,pair,compareEscort,readyReceipt,combatReceipt} from './escort-route.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5322'
const offline=url.startsWith('file:')
const slot='joker.legion.demo.v1'
const checkpoint=escortCheckpoint()
const controls=Object.fromEntries(routes.map(route=>[route.id,compareEscort(checkpoint,route)]))
const card=face=>'.hand-cards button[title^="'+face+' "]'
const action='.field-advance'
const report='.wave-victory [data-escort-report]'
const preview='[data-escort]'

async function check(width,height){
  const dir=new URL('../output/mvp112-core/'+(offline?'offline-escort':'escort')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,shot,wait,pause,errors})=>{
    const results={}
    await send('Page.enable')
    await send('Runtime.enable')
    if(offline){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const read=()=>run('JSON.parse(localStorage.getItem("'+slot+'"))')
    const text=s=>run('document.querySelector('+JSON.stringify(s)+')?.innerText')
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const sel of selectors){
        const rects=await run(`Array.from(document.querySelectorAll(${JSON.stringify(sel)}),e=>{
          const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          return {ok:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
            e.scrollWidth<=e.clientWidth+1&&e.contains(h),text:e.innerText,rect:r.toJSON(),hit:h?.className}
        })`)
        assert(rects.length&&rects.every(r=>r.ok),sel+' '+JSON.stringify(rects.filter(r=>!r.ok)))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(initial=false){
      const origin=await run('performance.timeOrigin')
      let init
      if(initial){
        const source='localStorage.clear();localStorage.setItem("'+slot+'",'+JSON.stringify(JSON.stringify(checkpoint))+')'
        init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
        await send('Page.navigate',{url})
      }else await send('Page.reload')
      await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector(".deal-resume")')
      if(init)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      assert(restoreGame(await read()),'真实快照应能重读')
      await click('.deal-resume')
      await waitForField(wait)
    }

    for(const {id,extras} of routes){
      await resume(true)
      const {name,price}=JOKER_BY_ID[id]
      const buy='.purchase-button[aria-label^="购买'+name+'"]'
      const {original,withExtras}=controls[id]
      await click('.wave-victory>button')
      await click('[data-reward=army-attack]')
      await visible('.purchase-button',action)
      if(id===routes[0].id)await shot('shop')
      const before=await read()
      await click(buy)
      const bought=await read()
      assert.equal(bought.crystals,before.crystals-price)
      assert.equal(bought.rng,before.rng)
      assert.equal(bought.gold,before.gold)
      assert(bought.soldShop.includes(id) && bought.jokers.some(j=>j.id===id))
      await click(action)
      await wait('!!document.querySelector(".hand-section")')
      for(const face of pair)await click(card(face))
      assert.equal(await text('.score-total b'),String(original.ready.score))
      for(const face of extras)await click(card(face))
      await visible(preview,'.deploy-button',...pair.map(card),...extras.map(card))
      assert.equal(await text('.score-total b'),String(withExtras.ready.score))
      assert.equal(await run('document.querySelectorAll(".hand-cards .selected.unscored").length'),2)
      assert.equal(await run('document.querySelectorAll(".playing-card [data-assist]").length'),2)
      const quote=await text(preview)
      assert(quote.includes(extras.join(' ')),quote)
      assert(quote.includes(name),quote)
      assert.match(quote,id==='blood-pact'?/36/:/72/)
      await shot(id+'-preview')
      await click('.deploy-button')
      await click('[data-placement=training]')
      const pending=await read()
      assert(pending.pendingRecruit)
      await click('[data-recipient="'+pending.allies[0].id+'"]')
      await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit")')
      const ready=readyReceipt(await read(),id)
      assert.deepEqual(ready,withExtras.ready)
      await resume()
      assert.deepEqual(readyReceipt(await read(),id),ready)
      await click(action)
      await wait('!!document.querySelector(".field-controls")')
      await click('button[aria-label*=当前1倍速]')
      assert.equal((await read()).phase,'battle')
      await pause(1800)
      await shot(id+'-battle')
      for(let i=0;i<600&&!await run('!!document.querySelector(".wave-victory")');i++)await pause(80)
      await wait('!!document.querySelector(".wave-victory")')
      const end=await read()
      assert.equal(end.phase,'shop')
      const combat=combatReceipt(end,id)
      assert.deepEqual(combat,withExtras.combat)
      assert.deepEqual(combatReceipt(restoreGame(end),id),combat)
      await click('.wave-victory .field-report>summary')
      await wait('!!document.querySelector('+JSON.stringify(report)+')')
      await run('document.querySelector('+JSON.stringify(report)+').scrollIntoView({block:"nearest"})')
      await visible(report)
      const actual=await text(report)
      assert(actual.includes(name),actual)
      assert.match(actual,id==='blood-pact'?/180/:/145/)
      await shot(id+'-report')
      results[id]={quote,actual,ready,combat,withoutExtras:original}
      console.log(width,id,combat.life,combat.rng,actual)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('results.json',dir),JSON.stringify({results,errors},null,2)+'\n')
  })
}
await Promise.all([check(1366,900),check(1920,1080)])
