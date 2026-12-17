// Public-action checkpoints. All selections, purchases, and battles in the
// page go through its own controls, including when opened as an offline file.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const promoted=tacticsCheckpoint(4,'standard','spreadTraining',6,0)
const matched=tacticsCheckpoint(16,'standard','partners',3,1)
const missing=tacticsCheckpoint(3,'standard','rotate',6,1)

async function review(width,height){
  const dir=new URL('../output/lead-preview/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,shot,errors,pause})=>{
    const battles=[]
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const saved=expr=>run('((g)=>'+expr+')(JSON.parse(localStorage.getItem("joker.legion.demo.v1")))')
    const text=selector=>run('document.querySelector('+JSON.stringify(selector)+').innerText')
    async function visible(...selectors) {
      await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
      for (const selector of selectors) {
        const checks=await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(e=>{
          const r=e.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && r.bottom<=innerHeight &&
            r.right<=innerWidth && e.scrollWidth<=e.clientWidth+1 &&
            e.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5))
        })`)
        assert(checks.length && checks.every(Boolean),selector+' '+JSON.stringify(checks))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function open(checkpoint){
      const source='localStorage.clear(); localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      const g=E.restoreGame(checkpoint)
      for(const id of E.recommendHand(g)){
        const card=g.hand.find(c=>c.id===id)
        assert(E.selectCard(g,id))
        await click('.hand-section .playing-card[title^="'+card.suit+card.rank+' "]')
      }
      return g
    }
    const guidance='[data-lead-guidance]'
    await open(missing)
    await visible('[data-lead]',guidance,'.deploy-button')
    assert.match(await text(guidance),/没有游侠.*换 ♠2.*铁卫.*材料属性 0%，经验照常/)
    await shot('01-switch')
    await click('[data-lead="♠2"]')
    assert.match(await text(guidance),/5 人.*并入材料属性/)
    await open(matched)
    await visible(guidance,'.deploy-button')
    assert.match(await text(guidance),/可并入材料属性/)
    await click('.deploy-button')
    await visible('[data-promotion-hint]','[data-change-leader]')
    assert.match(await text('[data-promotion-hint]'),/2 人可免费升星/)
    await click('[data-change-leader]')
    await visible('[data-recipient]','.roster-lead')
    assert.equal(await run('document.querySelectorAll("[data-promotion]").length'),2)
    await shot('02-choices')
    await click('[data-recipient="ally-281"]')
    await visible('.lead-transfer','[data-quick-train]','[data-quick-fusion]','[data-adjust-talents]')
    assert.match(await text('.lead-transfer'),/材料属性 0%/)
    assert.match(await text('[data-merge-xp]'),/经验 \+[1-9]/)
    await shot('03-mismatch')

    for(const action of ['quick-fusion','training']){
      const g=await open(promoted)
      assert(E.deploy(g))
      const id='ally-213', row='[data-recipient="'+id+'"]'
      const predicted=E.pendingMerge(g,id)
      assert.equal(predicted.kind,'promote')
      await click('.deploy-button')
      await visible('[data-recipient]',row+' [data-promotion]')
      assert.match(await text(row),/专职 免费升星/)
      if(action==='quick-fusion')await shot('04-specialists')
      await click(row)
      await visible('.lead-transfer','.outcome-deltas','[data-quick-train]','[data-quick-fusion]','[data-adjust-talents]')
      assert.match(await text('.lead-transfer'),/专职免费升星.*不限花色/)
      assert.match(await text('[data-training-benefit]'),/不升星/)
      if(action==='quick-fusion')await shot('05-compare')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,action,id))
      await click(action==='quick-fusion'?'[data-quick-fusion]':'[data-quick-train]')
      await wait('!document.querySelector(".new-recruit")')
      const hero=g.allies.find(u=>u.id===id)
      const settled=[g.gold,g.energy,g.rng,hero.level,hero.atk,hero.maxHp,hero.heal,hero.trainingXp]
      assert.deepEqual(await saved('((u)=>[g.gold,g.energy,g.rng,u.level,u.atk,u.maxHp,u.heal,u.trainingXp])(g.allies.find(u=>u.id==="ally-213"))'),settled)
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      while(g.phase==='battle')E.tick(g,.25)
      for(let i=0;i<1000 && !await run('!!document.querySelector(".wave-victory,.result-modal")');i++)await pause(100)
      assert.deepEqual(await saved('[g.phase,g.baseHp,g.rng,g.lastCombatReport.totals,g.waveTime]'),
        [g.phase,g.baseHp,g.rng,g.lastCombatReport.totals,g.waveTime])
      await shot('06-'+action)
      battles.push({action,id,settled,phase:g.phase,life:g.baseHp,deaths:g.lastCombatReport.totals.deaths,
        seconds:g.waveTime,rng:g.rng})
      console.log(width,action,g.phase,g.baseHp,g.waveTime.toFixed(2))
    }
    assert.deepEqual(battles.map(t=>t.phase),['shop','lost'])
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,battles,errors},null,2)+'\n')
  })
}

await Promise.all([review(1366,900),review(1920,1080)])
