// Replay earned checkpoints using the UI and compare actual payments and outcomes.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {faceOf} from '../src/gameState.js'
import {storageKey,saveExpedition} from '../src/expeditionStorage.js'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import * as routes from './measure-gold-play.mjs'
import {sleeveCheckpoint} from './sleeve-route.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5335'
const offline=url.startsWith('file:')
const read='JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+'))'
const q=s=>'document.querySelector('+JSON.stringify(s)+')'
const id=key=>'[data-card-id="'+key+'"]'
const card=face=>'.hand-cards button[title^="'+face+' "]'
const budget=g=>[g.wave,g.phase,g.gold,g.crystals,g.energy,g.handsLeft,g.paidHandsLeft,g.handsBought,g.rng,
  g.allies.map(u=>[u.id,u.type,u.hp,u.atk,u.shield]),g.hand.map(c=>[c.id,faceOf(c)])]
const end=g=>({wave:g.wave,phase:g.phase,gold:g.gold,rng:g.rng,life:g.baseHp,
  seconds:g.waveTime,deaths:g.lastCombatReport.totals.deaths,kills:g.lastCombatReport.totals.kills})
const field='.field-advance',confirm='[data-buy-line=hint]'
for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL('../output/'+(process.env.LEGION_GOLD_OUTPUT || 'mvp115-core')+'/'+(offline?'offline':'desktop')+'/'+width+'x'+height+'/',import.meta.url)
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
    const text=s=>run(q(s)+'.innerText')
    const results={}
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const s of selectors){
        const rows=await run('Array.from(document.querySelectorAll('+JSON.stringify(s)+'),e=>{const b=e.getBoundingClientRect();return {text:e.innerText,ok:b.top>=0 && b.bottom<=innerHeight+1 && b.left>=0 && b.right<=innerWidth+1 && b.width>0 && e.scrollWidth<=e.clientWidth+1 && e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),rect:b.toJSON()}})')
        assert(rows.length && rows.every(r=>r.ok),s+' '+JSON.stringify(rows.filter(r=>!r.ok)))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(snap){
      // Finish the preceding route's pagehide autosave before installing another
      // checkpoint. Ordinary in-run reloads never inject or clear storage.
      if(snap){
        await send('Page.navigate',{url:'about:blank'})
        await wait("location.href==='about:blank' && document.readyState==='complete'")
      }
      const last=await run('performance.timeOrigin')
      const expected=snap || await saved()
      let setup
      if(snap){
        assert(E.restoreGame(snap))
        let text
        saveExpedition({setItem:(k,v)=>{assert.equal(k,storageKey);text=v}},snap)
        setup=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("'+storageKey+'",'+JSON.stringify(text)+')'})
        await send('Page.navigate',{url})
      }else await send('Page.reload')
      await wait('performance.timeOrigin!=='+last+' && !!'+q('.deal-resume'))
      if(setup)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:setup.identifier})
      assert.deepEqual(budget(await saved()),budget(expected),'checkpoint on title screen')
      await click('.deal-resume')
      await waitForField(wait)
      const g=E.restoreGame(await saved())
      assert(g)
      assert.deepEqual(budget(g),budget(expected),'continued expedition')
      return g
    }
    async function fight(tag){
      const g=E.restoreGame(await saved())
      assert(E.beginBattle(g))
      await click(field)
      await wait('!!'+q('.field-controls'))
      if(await run('!!'+q('button[aria-label*=当前1倍速]')))await click('button[aria-label*=当前1倍速]')
      while(g.phase==='battle')E.tick(g,.25)
      const finish=g.phase==='lost'?'.result-modal':'.wave-victory'
      for(let i=0;i<900 && !await run('!!'+q(finish));i++)await pause(80)
      await visible(finish)
      const s=await saved()
      assert.deepEqual(end(s),end(g))
      assert(E.restoreGame(s))
      results[tag]=end(s)
      await shot(tag)
      console.log(width,tag,s.phase,s.waveTime,s.gold,s.baseHp,s.rng)
    }
    try{
      await send('Page.navigate',{url})
      await wait('!!'+q('.cover-start'))
      const print=E.createGame({seed:41,doctrine:'sleeve',difficulty:'veteran'})
      await resume(E.snapshotGame(print))
      await click('[data-tool=press]')
      const slot=n=>'.press-hand button:nth-child('+n+')'
      await click(slot(1));await click(slot(2))
      await visible('[data-print-trial]','[data-print-before]','[data-print-after]','[data-print-budget]','.press-pay button')
      assert.match(await text('[data-print-before]'),/对子.*48.*镀金 \+1/s)
      assert.match(await text('[data-print-after]'),/三条.*153.*镀金 \+2/s)
      await shot('01-print')
      for(const n of [3,4,5])await click(slot(n))
      assert(await run(q('.press-pay button')+'.disabled'))
      assert.match(await text('[data-print-budget]'),/还差 6 金/)
      await visible('[data-print-trial]','.press-pay button')
      await shot('02-short')
      assert.deepEqual(budget(await saved()),budget(print))
      for(const n of [5,4,3])await click(slot(n))
      await click('.press-pay button')
      assert(E.printCards(print,print.hand[0].id,[print.hand[1].id]))
      assert.deepEqual(budget(await resume()),budget(print))
      if(!await run('!!'+q('.hand-section')))await click('[data-tool=orders]')
      for(const c of print.hand.filter(c=>c.rank==='7')){
        await click(id(c.id))
        assert(E.selectCard(print,c.id))
      }
      assert.equal(await text('.score-total b'),'153')
      await click('.deploy-button')
      assert(E.deploy(print))
      assert.deepEqual(budget(await saved()),budget(print))
      results.print=budget(print)
      console.log(width,'print',print.gold)
      await resume(sleeveCheckpoint())
      await click('.wave-victory>button')
      await click('[data-reward=army-attack]')
      await click('.trick-toggle')
      await click(card('♥7'))
      await click('[data-sleeve-keep]')
      await click('.purchase-button[aria-label^=购买孪生墨水]')
      const held=await saved()
      await click('[data-market-study]')
      await wait('!!'+q('[data-kept-study]'))
      await click('[data-book-branch=rescue]')
      await visible('[data-kept-study]','[data-confirm-study]','[data-book-branch]')
      assert.match(await text('[data-kept-study]'),/♥7.*54 → 126/s)
      await shot('03-study')
      assert.deepEqual(budget(await saved()),budget(held))
      await click('[data-confirm-study]')
      const purchase=await saved()
      assert.deepEqual([purchase.gold,purchase.crystals,purchase.handBranches.pair],[43,5,'rescue'])
      const trained=await resume()
      assert.deepEqual([trained.rng,trained.gold,trained.crystals,trained.handBranches.pair],[held.rng,43,5,'rescue'])
      await click(field)
      for(const f of ['♥7','♦7'])await click(card(f))
      assert.equal(await text('.score-total b'),'126')
      await shot('04-next-wave')
      results.study=budget(await saved())
      console.log(width,'study',trained.gold)
      const opening=n=>routes.goldCheckpoint(39,n)
      await resume(opening(0))
      for(let i=1;i<=3;i++){
        await click('[data-play-line=role]')
        await click('.deploy-button')
        assert.deepEqual(budget(await saved()),budget(opening(i)))
      }
      await visible(confirm,'[data-buy-line=score]',field,'.buy-hand')
      assert.match(await text('[data-extra-hand]'),/本波镀金已得 4 金.*余 8 金.*56 分.*84 分/s)
      await shot('05-options')
      for(let i=4;i<=5;i++){
        if(i===5){
          await visible(confirm,field)
          assert.match(await text('[data-extra-hand]'),/余 0 金.*108 分.*出牌结算 \+1 金/s)
          await shot('06-last-eight')
        }
        await click(confirm)
        const selection=await saved()
        assert.deepEqual([selection.gold,selection.paidHandsLeft,selection.handsLeft],[i===4?8:0,1,1])
        const back=await resume()
        assert.deepEqual(budget(back),budget(selection))
        assert.deepEqual(back.selected,selection.selected)
        assert.equal(E.previewHand(back).score.total,i===4?56:108)
        await visible('.deploy-button','.score-total')
        await click('.deploy-button')
        assert.deepEqual(budget(await saved()),budget(opening(i)))
      }
      assert.match(await text('[data-extra-hand]'),/还差 11 金/)
      await shot('07-five')
      await fight('08-five-result')
      await click('.wave-victory>button')
      await click('[data-reward=army-experience-greater]')
      await click(field)
      await click(card('♦A'))
      await click('.deploy-button')
      await click('[data-recipient=ally-54]')
      await visible('[data-fusion-budget]','[data-quick-fusion]','[data-quick-train]')
      assert.match(await text('[data-fusion-budget]'),/付后余 13 金.*镀金 \+1/s)
      await shot('09-partner')
      const before=await saved()
      await click('[data-quick-fusion]')
      const partner=await resume()
      assert.deepEqual([before.gold,partner.gold,partner.pendingRecruit],[18,14,null])
      results.partner=budget(partner)
      console.log(width,'partner',partner.gold)
      for(const arm of ['save','partner']){
        const {ready}=routes.goldFork42(arm)
        await resume(ready)
        await fight('10-'+arm)
      }
      assert.deepEqual(errors,[])
      await writeFile(new URL('results.json',dir),JSON.stringify({results,errors},null,2)+'\n')
    }catch(e){
      await shot('failure')
      console.error(errors,await run('document.body.innerText.slice(0,400)'))
      throw e
    }
  })
}
