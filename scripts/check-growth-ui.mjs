// Start from a real playMuster checkpoint. Every selection, transaction and
// battle in the browser then uses the same controls as the player.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { withBrowser } from './ui-browser.mjs'
import { compareGrowth, growthCases } from './measure-growth.mjs'
import { tacticsCheckpoint } from './measure-tactics.mjs'
import { preferLead } from '../src/musterLead.js'
import * as E from '../src/engine.js'

const url = process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const scenarios = growthCases.map(c => ({
  ...compareGrowth(c),
  save:tacticsCheckpoint(c.seed,c.difficulty,c.policy,c.wave,c.handIndex),
}))
const step = 'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))'
async function review(width,height) {
  const dir = new URL('../output/growth/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,wait,shot,pause,errors})=>{
    const results = []
    // Production builds omit Vue component internals. Check the same on-disk
    // state after each action in Vite and in the bundled offline game.
    const state=expr=>run('((g)=>'+expr+')(JSON.parse(localStorage.getItem("joker.legion.demo.v1")))')
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    async function visible(...selectors) {
      await run(step)
      for (const selector of selectors) {
        const boxes=await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(e=>{
          const r=e.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && r.bottom<=innerHeight &&
            r.right<=innerWidth && e.scrollWidth<=e.clientWidth+1 &&
            e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })`)
        assert(boxes.length && boxes.every(Boolean),selector+' '+JSON.stringify(boxes))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume() {
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await wait(`(()=>{
        const c=document.querySelector('.battle-canvas')
        if(!c?.width || !c.height)return false
        const strip=c.getContext('2d').getImageData(0,Math.floor(c.height*.1),c.width,1)
        return new Set(new Uint32Array(strip.data.buffer)).size>8
      })()`)
    }
    for (const s of scenarios) {
      const rows=s.seed===3 ? [...s.trials,{...s.trials[0],train:true}] : s.trials
      for(const t of rows){
        const tag=s.seed+'-'+t.target+'-'+(t.train?'train':t.aligned?'matched':'other')
        const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(s.save))+')'
        const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
        await send('Page.navigate',{url})
        await resume()
        await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
        const g=E.restoreGame(s.save)
        for(const id of E.recommendHand(g)){
          assert(E.selectCard(g,id))
          const card=g.hand.find(c=>c.id===id)
          const selector='.hand-section .playing-card[title^="'+card.suit+card.rank+' "]'
          assert.equal(await run('document.querySelectorAll('+JSON.stringify(selector)+').length'),1)
          await click(selector)
        }
        const pre=E.previewHand(g)
        await visible('[data-lead]','.deploy-button','.lead-choice')
        const card=pre.scoreTrace.scoringCards.find(c=>c.suit+c.rank===t.cardSlot)
        g.selected=preferLead(g.selected,pre.scoreTrace.scoringCards,card.id)
        await click('[data-lead="'+t.cardSlot+'"]')
        const ready='[g.selected,g.gold,g.energy,g.rng,g.handsLeft]'
        assert.deepEqual(await state(ready),[g.selected,g.gold,g.energy,g.rng,g.handsLeft])
        if(s.seed===3 && t.aligned){
          await send('Page.reload')
          await resume()
          assert.deepEqual(await state(ready),[g.selected,g.gold,g.energy,g.rng,g.handsLeft])
        }
        assert.equal(await run('document.querySelector("[data-lead][aria-pressed=true]").dataset.lead'),t.cardSlot)
        await visible('[data-lead]','.deploy-button','.field-advance','.hand-score-panel')
        await shot(tag+'-lead')
        assert(E.deploy(g))
        await click('.deploy-button')
        await wait('!!document.querySelector(".new-recruit")')
        const facts='[g.pendingRecruit.unit.cardSlot,g.pendingRecruit.preview.score.total,g.energy,g.gold,g.rng]'
        const expected=[t.cardSlot,s.score,g.energy,g.gold,g.rng]
        assert.deepEqual(await state(facts),expected)
        if(s.seed===3 && !t.aligned && !t.train){
          await send('Page.reload')
          await resume()
          assert.deepEqual(await state(facts),expected)
        }
        if(await run('!!document.querySelector("[data-change-leader]")'))await click('[data-change-leader]')
        const recipient='[data-recipient="'+t.leaderBefore.id+'"]'
        await visible('[data-recipient]',recipient)
        assert.equal(await run('document.querySelector('+JSON.stringify(recipient)+').querySelector("[data-fit]").dataset.fit'),String(t.aligned))
        if(s.seed===16 && t.target===2)await shot(tag+'-roster')
        await click(recipient)
        await visible('[data-quick-train]','[data-quick-fusion]','[data-adjust-talents]','.lead-transfer','.outcome-deltas','[data-placement]')
        assert.equal(await run('document.querySelector(".lead-transfer").dataset.fit'),String(t.aligned))
        await shot(tag+'-compare')
        const action=t.train?'training':'quick-fusion'
        const hero=g.allies[t.target]
        assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,action,hero.id))
        await click(t.train?'[data-quick-train]':'[data-quick-fusion]')
        await wait('!document.querySelector(".new-recruit")')
        const after='[g.lastDeploy.disposition,g.lastDeploy.score,g.energy,g.gold,g.rng,g.allies.map(u=>[u.id,u.atk,u.heal,u.maxHp,u.trainingXp,u.fusionJobs??null,u.talents])]'
        const settled=[g.lastDeploy.disposition,s.score,g.energy,g.gold,g.rng,g.allies.map(u=>[u.id,u.atk,u.heal,u.maxHp,u.trainingXp,u.fusionJobs??null,u.talents])]
        assert.deepEqual(await state(after),settled)
        if(t.train){
          await send('Page.reload')
          await resume()
          assert.deepEqual(await state(after),settled)
        }
        const settledLeader={atk:hero.atk,hp:hero.maxHp,xp:hero.trainingXp}
        assert(E.beginBattle(g))
        await click('.field-advance')
        await wait('!!document.querySelector(".field-controls")')
        if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
        while(g.phase==='battle')E.tick(g,.25)
        for(let i=0;i<900 && !await run('!!document.querySelector(".wave-victory,.result-modal")');i++)await pause(100)
        assert.deepEqual(await state('[g.phase,g.baseHp,g.rng,g.lastCombatReport.totals,g.waveTime]'),
          [g.phase,g.baseHp,g.rng,g.lastCombatReport.totals,g.waveTime])
        if(!t.train)assert.deepEqual([g.phase,g.rng],[t.phase,t.rngAfterBattle])
        if(s.seed===3){
          await wait('!!document.querySelector(".wave-victory,.result-modal")')
          await run(step)
          await shot(tag+'-battle-result')
        }
        results.push({tag,phase:g.phase,seconds:g.waveTime,life:g.baseHp,deaths:g.lastCombatReport.totals.deaths,
          rng:g.rng,settled:settledLeader})
        console.log(width,tag,g.phase,g.baseHp,g.waveTime.toFixed(2))
      }
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
