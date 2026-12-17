// Use an actual post-wave save. Play the puppet's order through the desktop controls.
import * as E from '../src/engine.js'
import {withBrowser} from './ui-browser.mjs'
import assert from 'node:assert/strict'
import {mkdirSync, writeFileSync} from 'node:fs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5317'
for (const [width,height] of [[1366,900],[1920,1080]]) {
  const out=new URL('../output/role-orders/'+width+'x'+height+'/',import.meta.url)
  mkdirSync(out,{recursive:true})
  const result={voice:{}}
  await withBrowser(out,async({send,run,wait,click,shot,errors,pause})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    for(const [hand,branch,faces] of [['three','volley',['♠5','♦5','♣5']],['high','hold',['♠5']]]){
      const game=E.createGame({seed:4,doctrine:'voice'})
      for(let i=0;i<3;i++){
        for(const id of E.recommendHand(game))assert(E.selectCard(game,id))
        assert(E.deploy(game))
      }
      E.beginBattle(game)
      while(game.phase==='battle')E.tick(game,.25)
      assert(E.chooseReward(game,game.rewards[0].id))
      assert(E.trainOrder(game,hand,branch))
      assert(E.nextWave(game))
      assert(E.setOrderTarget(game,'knight'))
      await send('Page.navigate',{url:'about:blank'})
      await wait('location.href==="about:blank"')
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(E.snapshotGame(game)))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await click('.deal-resume')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      for(const face of faces){
        await click('.hand-cards button[title^="'+face+' "]')
        assert(E.selectCard(game,game.hand.find(c=>c.suit+c.rank===face).id))
      }
      await click('.trick-toggle')
      await wait('document.querySelector("select[aria-label=复令的副队] option[value=ranger]")!==null')
      await run('(()=>{const s=document.querySelector("select[aria-label=复令的副队]");s.value="ranger";s.dispatchEvent(new Event("change",{bubbles:true}))})()')
      await click('.score-detail-toggle')
      await wait('!!document.querySelector("[data-score-branch]")')
      await run('document.querySelector("[data-score-branch]").scrollIntoView({block:"center"})')
      await pause(220)
      const text=await run('document.querySelector("[data-score-branch]").innerText')
      const correct=E.previewHand(game,game.selected,{secondary:'ranger'}).branch.description
      assert(text.includes(correct),text+" should include "+correct)
      await shot('voice-'+branch)
      await click('.trick-controls button')
      await wait('JSON.parse(localStorage.getItem("joker.legion.demo.v1")).trickUsed')
      const saved=await run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
      const event=saved.combatLedger.bookEvents[0]
      assert.equal(saved.combatLedger.orders[0].secondary,'ranger')
      assert.equal(saved.combatLedger.orders[0].target,'knight')
      assert(E.useTrick(game,'ranger'))
      assert.deepEqual(event,game.combatLedger.bookEvents[0])
      if(branch==='volley')assert.equal(event.armed.length,2)
      else assert.equal(event.shield,40)
      const resumed=E.restoreGame(saved)
      assert(E.beginBattle(resumed))
      while(resumed.phase==='battle')E.tick(resumed,.25)
      result.voice[branch]={text,correct,event,combat:resumed.lastCombatReport.bookEvents[0]}
      const combat=result.voice[branch].combat
      if(branch==='volley')assert.deepEqual([combat.shots,combat.hits,combat.damage],[2,0,0])
      else assert.equal(combat.shield,40)
      console.log(width,branch,text,event.armed.length,event.shield,combat.shots)
    }
    assert.deepEqual(errors,[])
    result.errors=errors
  })
  writeFileSync(new URL('cases.json',out),JSON.stringify(result,null,2)+'\n')
}
