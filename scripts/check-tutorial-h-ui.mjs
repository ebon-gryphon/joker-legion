import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const folder=new URL('../output/mvp11/',import.meta.url)
await mkdir(folder,{recursive:true})

for(const [width,height] of [[1366,900],[1920,1080]]) {
  await withBrowser(folder,async({send,run,state,wait,click,button,shot,errors,pause})=>{
    const keyH=async()=>{
      for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,code:'KeyH',key:'h',windowsVirtualKeyCode:72})
    }
    const faces=()=>state('g.hand.filter(c=>g.selected.includes(c.id)).map(c=>c.suit+c.rank)')
    const screenshot=async name=>{
      await pause(300)
      assert.equal(await run('document.documentElement.scrollWidth>innerWidth'),false)
      for (const selector of ['.suggest-button','.deploy-button','.field-advance']) {
        assert.ok(await run(`(()=>{const e=document.querySelector('${selector}'),r=e.getBoundingClientRect()
          return r.top>=0 && r.bottom<=innerHeight && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`),selector+' covered')
      }
      await shot('tutorial-'+name+'-'+width+'x'+height)
    }
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    async function start(seed){
      await send('Page.navigate',{url})
      await click('.cover-start');await click('[data-actor=ghost]');await click('.deal-seed input')
      await send('Input.insertText',{text:seed});await click('.intro-start')
      await wait('document.querySelector(".tutorial-coach")?.dataset.step==="w1-front"')
      assert.deepEqual(await state('[g.seed,g.doctrine,g.difficulty,g.mode]'),[seed,'iron','standard','standard'])
    }
    await start('4')
    await click('.suggest-button');assert.deepEqual(await faces(),['♠K'])
    await click('.deploy-button')
    await wait('document.querySelector(".tutorial-coach")?.dataset.step==="w1-healer"')
    const before=await state('[g.rng,g.deck,g.handsLeft,g.energy,g.gold,g.allies]')
    await keyH()
    assert.deepEqual(await faces(),['♦Q','♥Q'])
    assert.match(await run('document.querySelector(".hand-preview").innerText'),/列盾.*铁卫/)
    assert.match(await run('document.querySelector(".deploy-button").innerText'),/打出对子/)
    await screenshot('pair')
    await send('Page.reload')
    await click('.deal-resume')
    await wait('document.querySelector(".tutorial-coach")?.dataset.step==="w1-healer"')
    assert.deepEqual(await faces(),['♦Q','♥Q'])
    await click('.playing-card.selected');await click('.playing-card.selected')
    assert.deepEqual(await faces(),[])
    await click('.suggest-button')
    assert.deepEqual(await faces(),['♦Q','♥Q'])
    assert.deepEqual(await state('[g.rng,g.deck,g.handsLeft,g.energy,g.gold,g.allies]'),before)
    await click('.deploy-button')
    await wait('document.querySelector(".tutorial-coach")?.dataset.step==="cards"')
    assert.deepEqual(await state('g.onboarding.done'),['w1-front','w1-healer','w1-shield'])
    await button('.tutorial-coach','明白了')
    assert.deepEqual(await state('[g.lastDeploy.key,g.lastDeploy.score,g.lastDeploy.target,g.allies[0].shield,g.allies[1].jobId]'),['pair',60,'knight',28,'priest'])
    await keyH();await click('.deploy-button')
    await wait('document.querySelector(".hand-preview").innerText.includes("次数已用完")')
    assert.equal(await state('g.handsLeft'),0)
    assert.doesNotMatch(await run('document.querySelector(".hand-preview").innerText'),/可继续组牌/)
    await wait('document.querySelector(".desk-body").innerText.includes("已兑现")')
    await screenshot('spent')
    // This is the temporary browser profile created by withBrowser.
    const clear=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear()'})
    await start('9')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:clear.identifier})
    await keyH();await click('.deploy-button')
    await wait('document.querySelector(".tutorial-hint")?.innerText.includes("没有对子")')
    await click('.playing-card')
    const selected=await faces();assert.equal(selected.length,1)
    await keyH();await click('.suggest-button')
    assert.deepEqual(await faces(),selected)
    assert.match(await run('document.querySelector(".toast-note").innerText'),/没有对子.*换牌/)
    await click('.discard-button');assert.equal(await state('g.stats.discards'),1)
    assert.deepEqual(errors,[])
    console.log({width,height,front:'♠K',pair:'♦Q ♥Q',priest:true,shield:28,noPairSeed:9,errors})
  })
}
