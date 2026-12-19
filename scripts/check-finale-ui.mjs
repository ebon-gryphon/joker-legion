// Replay one earned position in Chromium. Only the initial save is injected.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {storageKey,saveExpedition} from '../src/expeditionStorage.js'
import {finaleChoices,finaleResult} from '../src/finale.js'
import * as E from '../src/engine.js'
import {withBrowser} from './ui-browser.mjs'
import {campaign} from './measure-build-diversity.mjs'
import {waitForField} from './verify-ready-selection.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5336'
const offline=url.startsWith('file:')
const q=s=>'document.querySelector('+JSON.stringify(s)+')'
const read='JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+'))'
const tab='[data-tool=finale]',go='[data-finale-go]',preview='[data-finale-preview]'
const snapshot=E.snapshotGame(campaign('ghost',38,'study',{stopAt:4}))
const result=g=>({wave:g.wave,phase:g.phase,gold:g.gold,rng:g.rng,life:g.baseHp,
  seconds:g.waveTime,totals:g.lastCombatReport.totals,record:g.lastCombatReport.tacticsReport.finale})
for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL('../output/mvp117-elite/'+(offline?'offline':'desktop')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,wait,pause,shot,errors})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    if(offline){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run(read)
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const s of selectors){
        const rows=await run('Array.from(document.querySelectorAll('+JSON.stringify(s)+'),e=>{const b=e.getBoundingClientRect();return {text:e.innerText,ok:b.top>=0 && b.bottom<=innerHeight+1 && b.left>=0 && b.right<=innerWidth+1 && b.width>0 && e.scrollWidth<=e.clientWidth+1 && e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),rect:b.toJSON()}})')
        assert(rows.length && rows.every(r=>r.ok),s+' '+JSON.stringify(rows.filter(r=>!r.ok)))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(checkpoint){
      let setup
      if(checkpoint){
        await send('Page.navigate',{url:'about:blank'})
        await wait("location.href==='about:blank' && document.readyState==='complete'")
        let text
        saveExpedition({setItem:(k,v)=>{assert.equal(k,storageKey);text=v}},checkpoint)
        setup=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("'+storageKey+'",'+JSON.stringify(text)+')'})
      }
      const origin=await run('performance.timeOrigin')
      if(checkpoint)await send('Page.navigate',{url})
      else await send('Page.reload')
      await wait('performance.timeOrigin!=='+origin+' && !!'+q('.deal-resume'))
      if(setup)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:setup.identifier})
      const g=E.restoreGame(await saved())
      assert(g)
      await click('.deal-resume')
      await waitForField(wait)
      return g
    }
    const results={}
    try{
      await resume(snapshot)
      await visible('[data-buy-line=hint]','[data-reprise-warning]')
      await shot('extra-hand')
      await click('[data-buy-line=hint]')
      await click('.score-detail-toggle')
      const hint='[data-finale-hint]'
      await wait('!!'+q(hint))
      const hintText=await run(q(hint)+'.innerText')
      assert.match(hintText,/快攻每人最多补击 2 次/)
      assert(!hintText.includes('重奏'))
      await run(q(hint)+'.scrollIntoView({block:"center"})')
      await visible(hint)
      await shot('last-hand')
      await click(tab)
      assert(await run(q('[data-finale=reprise]')+'.disabled'))
      assert.match(await run(q('[data-finale=reprise]')+'.innerText'),/已加购/)
      for(const choice of finaleChoices(snapshot)){
        const id=choice.id
        const g=await resume(snapshot)
        await visible(tab,'.field-advance')
        await click(tab)
        const card='[data-finale='+id+']'
        await click(card)
        if(id==='elite'){
          assert(await run(q(go)+'.disabled'))
          await click('[data-finale-unit]')
          await click('[data-finale-cancel]')
          assert.equal((await saved()).gold,snapshot.gold)
          await click(tab)
          assert(await run(q(go)+'.disabled'))
          await click(card)
          await click('[data-finale-unit]')
          await visible('[data-elite-xp]')
          assert.equal(await run(q('[data-elite-xp]')+'.innerText'),'达标额外经验 +2')
          // A dev-server SPA fallback may return 200 with HTML instead of a
          // missing PNG. Decode the actual computed CSS URLs, even offline.
          await run(`Promise.all([
            getComputedStyle(document.querySelector(".finale .key-mark")).backgroundImage,
            getComputedStyle(document.querySelector("[data-finale=elite]")).borderImageSource,
            getComputedStyle(document.querySelector("[data-finale=reprise]")).borderImageSource
          ].map(async url=>{
            if(!url.startsWith('url("'))throw Error('Missing control artwork')
            const img=new Image()
            img.src=url.slice(5,-2)
            await img.decode()
          }))`)
        }
        assert(!await run(q(go)+'.disabled'))
        await visible('[data-finale]',preview,go,'[data-finale-cancel]','[data-finale-partners] button',...(id==='elite'?['[data-finale-unit]']:[]))
        assert.equal((await saved()).gold,snapshot.gold)
        await shot(id)
        assert(E.beginBattle(g,{quote:choice,unitId:choice.targets[0]?.id ?? null}))
        await click(go)
        await wait('!!'+q('.field-controls'))
        const paid=await saved()
        assert.equal(paid.gold,g.gold)
        assert.equal(paid.tacticsReport.finale.id,id)
        if(id==='rush'){
          // Wait for a real autosave containing at least one spent strike.
          await wait(read+'.tacticsReport.finale.members.some(m=>m.used>0)')
          const restored=await resume()
          assert.equal(restored.phase,'battle')
          assert.equal(restored.tacticsReport.finale.id,id)
          assert.equal(restored.gold,g.gold)
          assert(restored.waveTime>0 && restored.tacticsReport.finale.members.some(m=>m.used>0))
          await shot('rush-resume')
          await click('.field-advance')
          console.log(width,'resume',restored.waveTime,restored.tacticsReport.finale.members.map(m=>m.used))
        }
        if(await run('!!'+q('button[aria-label*=当前1倍速]')))await click('button[aria-label*=当前1倍速]')
        while(g.phase==='battle')E.tick(g,.25)
        for(let i=0;i<450 && !await run('!!'+q('.wave-victory'));i++)await pause(80)
        await visible('.wave-victory')
        const done=E.restoreGame(await saved())
        assert(done)
        assert.deepEqual(result(done),result(g))
        if(id==='elite'){
          const selected=choice.targets[0].id
          const xp=state=>state.allies.find(u=>u.id===selected).trainingXp
          assert.equal(xp(paid),xp(snapshot))
          assert.equal(done.tacticsReport.finale.eliteXp,2)
          assert.equal(xp(done),xp(snapshot)+1+2)
        }
        await click('.wave-victory .field-report>summary')
        const report='[data-finale-report]'
        await click(report+'>summary')
        await run(q(report)+'.scrollIntoView({block:"center"})')
        await visible(report+'>summary')
        assert((await run(q(report)+'.innerText')).includes(finaleResult(g.tacticsReport.finale)))
        await shot(id+'-report')
        results[id]=result(done)
        console.log(width,id,done.phase,done.waveTime,finaleResult(done.tacticsReport.finale))
      }
      assert.deepEqual(errors,[])
      await writeFile(new URL('results.json',dir),JSON.stringify({width,height,results,errors},null,2))
    }catch(e){await shot('error');console.error(errors);throw e}
  })
}
