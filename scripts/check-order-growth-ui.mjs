// Same two eights and fielded priest, with and without changing the order.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {growthCompare} from '../src/growthCompare.js'
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5317'
const checkpoint=tacticsCheckpoint(4,'veteran','spreadTraining',4,0)
const unit='ally-213'
const summary=g=>({phase:g.phase,hands:g.handsLeft,energy:g.energy,gold:g.gold,rng:g.rng,
  score:g.lastDeploy?.score,placement:g.lastDeploy?.disposition,order:g.combatLedger.orders.at(-1)?.target,
  roster:g.allies.map(u=>[u.id,u.level,u.trainingXp,u.atk,u.maxHp,u.heal,u.fusionJobs??[],u.talents])})
const contains=(str,parts)=>{for(const part of parts)assert(str.includes(part),str+' missing '+part)}

async function review(width,height){
  const dir=new URL('../output/order-growth/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({run,send,wait,shot,click,errors})=>{
    const results=[]
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const saved=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
    const text=s=>run('document.querySelector('+JSON.stringify(s)+').innerText')
    async function resume(){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
    }
    async function visible(...selectors){
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      for(const selector of selectors){
        const checks=await run('[...document.querySelectorAll('+JSON.stringify(selector)+')].map(el=>{'+
          'const r=el.getBoundingClientRect();return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && '+
          'r.bottom<=innerHeight+1 && r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1 && '+
          'el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})')
        assert(checks.length && checks.every(Boolean),selector+' '+JSON.stringify(checks))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }

    for(const direct of [false,true]){
      const g=E.restoreGame(checkpoint)
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await waitForField(wait)
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      for(const face of ['♥8','♠8']){
        await click('.hand-cards button[title^="'+face+' "]')
        assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
      }
      await click('.direct-orders [data-regiment=knight]')
      assert(E.setOrderTarget(g,'knight'))
      const preview='[data-growth-preview]'
      const selected=await saved()
      await visible('[data-train-order]',preview,'.deploy-button')
      contains(await text(preview),['烛火侍者','材料属性 40%'])
      if(direct){
        await click('[data-train-order]')
        assert(E.setOrderTarget(g,'healer'))
        const updated=await saved()
        assert.equal(updated.orderTarget,'healer')
        for(const key of ['gold','energy','handsLeft','rng','allies','selected'])assert.deepEqual(selected[key],updated[key])
      }
      const tag=direct?'healer':'knight'
      await visible('[data-score-outcome]',preview,'.deploy-button')
      const description=await text('[data-score-outcome]')
      // This seed reveals rare after a fine floor. Never leak the future roll.
      contains(description,['按保底品质','3 经验',direct?'受令属性 ×2':'未受令属性 ×1',direct?'生命 +102':'生命 +51'])
      await shot(tag+'-hand')
      await click('.deploy-button')
      assert(E.deploy(g))
      await wait('!!document.querySelector(".new-recruit")')
      await send('Page.reload')
      await resume()
      if(await run('!!document.querySelector("[data-change-leader]")'))await click('[data-change-leader]')
      await click('[data-recipient="'+unit+'"]')
      await visible('.lead-transfer','[data-training-growth]','[data-fusion-growth]','[data-quick-fusion]','[data-quick-train]')
      const view=growthCompare(g,unit)
      assert.equal(view.training.xp,4)
      assert.equal(view.training.hp,direct?118:59)
      contains(await text('.lead-transfer'),[direct?'材料属性 80%':'材料属性 40%'])
      for(const key of ['training','fusion']){
        const {xp,hp,atk,heal}=view[key]
        contains(await text('[data-'+key+'-growth]'),['经验 +'+xp,'攻击 +'+atk,'生命 +'+hp,'治疗 +'+heal])
      }
      await shot(tag+'-compare')
      const action=direct?'quick-fusion':'training'
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,action,unit))
      await click(direct?'[data-quick-fusion]':'[data-quick-train]')
      await wait('!document.querySelector(".new-recruit")')
      assert.deepEqual(summary(await saved()),summary(g))
      await send('Page.reload')
      await resume()
      assert.deepEqual(summary(await saved()),summary(g))
      results.push({tag,description,action,training:view.training,fusion:view.fusion,final:summary(g)})
      console.log(width,tag,view.training,view.fusion)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('accepted.json',dir),JSON.stringify({results,errors},null,2)+'\n')
  })
}
for(const [w,h] of [[1366,900],[1920,1080]])await review(w,h)
