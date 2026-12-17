// Enter the same legal last hand, issue it to two different companies and
// compare actual stakes and receipts before any end-of-wave income arrives.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const checkpoint=tacticsCheckpoint(2,'standard','focus',7,2)
const faces=['♦K','♥10','♦J','♣A','♣Q']
const flag='[data-flag=knight]'
async function review(width,height){
  const dir=new URL('../output/feint/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  const results=[],errors=[]
  // Keep the two outcomes in separate storage profiles, including the
  // reload. Never let an outgoing shop write over the next checkpoint.
  for(const role of ['ranger','knight']){
    await withBrowser(dir,async({send,run,wait,click,errors:issues,shot,pause})=>{
      await send('Page.enable')
      await send('Runtime.enable')
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
      if(url.startsWith('file:')){
        await send('Network.enable')
        await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
      }
      const read=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
      const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
      async function visible(selector){
        await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
        const checks=await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(el=>{
          const r=el.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.left>=0 && r.right<=innerWidth+1 && r.top>=0 &&
            r.bottom<=innerHeight+1 && el.scrollWidth<=el.clientWidth+1 &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })`)
        assert(checks.length && checks.every(Boolean),selector+' '+JSON.stringify(checks))
        assert(await run('document.documentElement.scrollWidth<=innerWidth'))
      }
      async function resume(){
        await click('.deal-resume')
        await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      }
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      const g=E.restoreGame(checkpoint)
      const fooled=role==='ranger'
      await click('[data-tool=feint]')
      await visible('.feint-flags button')
      assert.equal(await run('document.querySelectorAll("[data-flag]").length'),4)
      assert(await run('document.querySelector("[data-flag=mage]").disabled'))
      assert.match(await text('.feint-reading'),/下一手改派/)
      assert.match(await text('[data-flag=ranger]'),/盯住铁卫.*必落空/s)
      assert.match(await text(flag),/必落空.*−2 金/s)
      await click(flag)
      await visible('.feint-reading button')
      await click('.feint-reading button')
      assert.equal((await read()).feint,null)
      await click(flag)
      assert(E.setFeintFlag(g,'knight'))
      assert.deepEqual((await read()).feint,g.feint)
      if(fooled)await shot('01-before-last-hand')
      await click('[data-tool=orders]')
      for(const face of faces){
        assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
        await click('.hand-section .playing-card[title^="'+face+' "]')
      }
      assert(E.setOrderTarget(g,role))
      await click('[data-regiment="'+role+'"]')
      assert(E.deploy(g))
      await click('.deploy-button')
      await visible('[data-quick-fusion]')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'quick-fusion',g.allies[0].id))
      await click('[data-quick-fusion]')
      await wait('!document.querySelector(".new-recruit")')
      await click('[data-tool=feint]')
      for(const sel of ['.feint-flags button','.feint-reading button','.feint-terms','.field-advance'])await visible(sel)
      assert.match(await text('[data-last-order]'),fooled?/游侠/:/铁卫/)
      assert(await run('document.querySelector("[data-flag=knight]").ariaPressed==="true"'))
      const preview=await text(flag)
      assert.match(preview,fooled?/盯住铁卫.*可误导.*揭晓净额 \+3 金/s:/盯住铁卫.*必落空.*揭晓净额 −2 金/s)
      assert.match(await text('.feint-terms'),/揭晓前战斗结束也算落空，损失 2 金/)
      const before=await read()
      assert.deepEqual([before.lastDeploy.target,before.feint,before.gold,before.rng],[role,g.feint,g.gold,g.rng])
      await shot(role+'-preview')
      const page=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+page+' && !!document.querySelector(".joker-table")')
      const reloaded=await read()
      assert(E.restoreGame(reloaded))
      for(const key of ['phase','rng','gold','runId','energy','feint','lastDeploy'])assert.deepEqual(reloaded[key],before[key])
      await resume()
      await click('[data-tool=feint]')
      assert.equal(await text(flag),preview)
      assert.deepEqual((await read()).feint,g.feint)
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      const active=await read()
      assert.deepEqual([active.feint,active.gold],[{flag:'knight',target:'knight',result:'active'},before.gold-2])
      await wait('document.querySelector(".feint-call") && [...document.querySelectorAll(".feint-call")].some(e=>/敌军中计|诈阵落空/.test(e.innerText))')
      await click('.field-controls button:last-child')
      const paid=await read()
      assert.equal(paid.phase,'battle')
      assert(paid.waveTime>=E.FEINT.reveal)
      assert.equal(paid.gold-before.gold,fooled?3:-2)
      assert.equal(paid.feint.result,fooled?'fooled':'missed')
      await shot(role+'-reveal')
      await click('.field-controls button:last-child')
      while(g.phase==='battle')E.tick(g,.25)
      assert.equal(g.phase,'shop')
      for(let i=0;i<500 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      const result=await read()
      const summary=x=>[x.phase,x.feint,x.waveTime,x.rng,x.gold,x.baseHp,x.lastCombatReport.totals]
      assert.deepEqual(summary(result),summary(g))
      const row={role,faces,preview,before:before.gold,active:active.gold,revealed:paid.gold,actual:summary(result)}
      results.push(row)
      console.log(width,role,paid.feint.result,row.before,row.active,row.revealed,result.phase)
      errors.push(...issues)
      assert.deepEqual(issues,[])
    })
  }
  await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
}
await Promise.all([review(1366,900),review(1920,1080)])
