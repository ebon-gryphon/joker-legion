// Rewind to the same earned, unclaimed wave-11 reward. All actions after
// resume run through the game UI. Never insert a joker or a future hand.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {playMuster} from './measure-muster.mjs'
import {waitForField,verifySelection} from './verify-ready-selection.mjs'
import {withBrowser} from './ui-browser.mjs'
import * as E from '../src/engine.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const faces=['♥10','♦J','♥9','♦7','♠8']
let checkpoint
playMuster(39,'veteran','specialists',undefined,false,{onWave(g){
  if(g.wave===11)checkpoint=E.snapshotGame(g)
}})
assert.equal(checkpoint.phase,'shop')
assert.deepEqual(checkpoint.shop,['diamond-bank','field-pay','red-thread'])
assert.equal(checkpoint.rewardChosen,false)
assert.deepEqual(checkpoint.lastCombatReport.orders.map(o=>o.scoreTrace.scoringCards
  .filter(c=>c.suit==='♥' || c.suit==='♦').length),[2,3,2])

const wallet=g=>[g.gold,g.crystals,g.rng,g.rewardChosen,g.soldShop,g.jokers.map(j=>[j.id,j.quantity??1])]
const opening=g=>[g.hand.map(c=>c.suit+c.rank),g.wave,g.energy,g.rng,g.gold]
const committed=g=>[g.lastDeploy.score,g.lastDeploy.target,g.energy,g.rng,g.allies.map(u=>[u.id,u.trainingXp,u.shield])]
function outcome(g){
  const {totals,orders,tacticsReport,lifeEvents}=g.lastCombatReport
  return {phase:g.phase,life:g.baseHp,seconds:g.waveTime,gold:g.gold,crystals:g.crystals,rng:g.rng,
    totals,bonuses:orders.map(o=>o.scoreTrace.chipBonuses),tacticsReport,lifeEvents}
}

async function review(width,height){
  const dir=new URL('../output/market-builds/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,shot,wait,button:press,pause,errors})=>{
    const results=[]
    await send('Page.enable')
    await send('Runtime.enable')
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const sel of selectors){
        const rects=await run(`Array.from(document.querySelectorAll(${JSON.stringify(sel)}),el=>{
          const r=el.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.left>=0 && r.top>=0 && r.right<=innerWidth+1 &&
            r.bottom<=innerHeight+1 && el.scrollWidth<=el.clientWidth+1 &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })`)
        assert(rects.length && rects.every(Boolean),width+' hidden or overflowing '+sel+' '+JSON.stringify(rects))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function reload(terminal=false){
      const time=await run('performance.timeOrigin')
      await send('Page.reload')
      const entry=terminal?'.result-modal':'.deal-resume'
      await wait('performance.timeOrigin!=='+time+' && !!document.querySelector('+JSON.stringify(entry)+')')
      if(!terminal)await click('.deal-resume')
    }
    const report='.result-modal .field-report'
    const attribution=report+' [data-chip-impact="red-thread"]'
    async function readReport(buy){
      await click(report+'>summary')
      const line=report+' [data-bell-result="'+(buy?'score':'flank')+'"]'
      await visible(line)
      const bell=await text(line)
      assert(bell.includes(buy?'正面来援 3 · 击退 3 · 突破 0 · 损失 0 生命':
        '侧翼来援 3 · 击退 0 · 突破 3 · 损失 3 生命'),bell)
      if(!buy){
        assert.equal(await run('document.querySelector('+JSON.stringify(attribution)+')'),null)
        return {bell}
      }
      const detail=report+' details.chip-recap:not([open])'
      if(await run('!!document.querySelector('+JSON.stringify(detail)+')'))await click(detail+'>summary')
      await wait('!!document.querySelector('+JSON.stringify(attribution)+')')
      await run('document.querySelector('+JSON.stringify(attribution)+').scrollIntoView({block:"nearest"})')
      await visible(attribution)
      const impact=await text(attribution)
      for(const key of ['红线线轴','+4 筹码','304','320'])assert(impact.includes(key),impact)
      return {bell,impact}
    }
    for(const buy of [false,true]){
      const tag=buy?'39-red-thread':'39-control'
      const g=E.restoreGame(checkpoint)
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await click('.deal-resume')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      await waitForField(wait)
      await click('.wave-victory>button')
      await visible('[data-reward=spade-law]')
      if(buy)await shot(tag+'-reward')
      await click('[data-reward=spade-law]')
      assert(E.chooseReward(g,'spade-law'))
      const fit='[data-market-fit="red-thread"]'
      const button='.purchase-button[aria-label^="购买红线线轴"]'
      await wait('!!document.querySelector(".field-market")')
      await visible(fit,button,'.field-advance')
      const offer=await text(fit)
      assert.match(await text('[data-market-fit="field-pay"]'),/终幕无军饷.*0/)
      assert(await run('document.querySelector(".purchase-button[aria-label^=购买分红筹码]").disabled'))
      await visible('#market-reason-field-pay')
      assert.match(offer,/试牌.*葫芦.*412.*427/)
      assert.deepEqual(wallet(await saved()),wallet(g))
      assert.deepEqual([g.gold,g.crystals],[242,65])
      await shot(tag+'-shop')
      if(buy){
        const rng=g.rng
        await click(button)
        assert(E.buyJoker(g,'red-thread'))
        assert.deepEqual([g.gold,g.crystals,g.rng],[242,61,rng])
        assert.deepEqual(wallet(await saved()),wallet(g))
        await reload()
        await wait('!!document.querySelector(".field-market")')
        await visible('.purchase-button[aria-label^="红线线轴 已售出"]:disabled','.field-advance')
        assert.deepEqual(wallet(await saved()),wallet(g))
        await shot(tag+'-sold')
      }
      assert(E.nextWave(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".hand-section .playing-card")')
      const before=await saved()
      assert.deepEqual(opening(before),opening(g))
      if(buy)assert.deepEqual(opening(before),results[0].opening)
      for(const face of faces){
        assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
        await click('.hand-section .playing-card[title^="'+face+' "]')
      }
      assert(E.setOrderTarget(g,'knight'))
      await click('[data-regiment=knight]')
      const picked=await saved()
      assert.deepEqual(picked.selected,g.selected)
      verifySelection(before,picked,g.orderTarget,tag)
      const p=E.previewHand(g)
      const score=buy?320:304
      assert.deepEqual([p.key,p.score.chips,p.score.mult,p.score.total,p.cost,p.grade],['straight',buy?80:76,4,score,5,buy?3:2])
      await visible('[data-bell-plan="'+(buy?'score':'flank')+'"]','.score-total','.deploy-button','.field-advance')
      assert.equal(await text('.score-total b'),String(score))
      await shot(tag+'-preview')
      await click('.score-detail-toggle')
      const row='[data-score-item="red-thread"]'
      await wait('!!document.querySelector(".score-details")')
      assert.match(await text('[data-score-item="court-seal"]'),/＋2 筹码/)
      if(buy){
        assert.match(await text(row),/＋4 筹码/)
        await run('document.querySelector(\'[data-score-item="red-thread"]\').scrollIntoView({block:"center"})')
        await visible(row)
        await shot(tag+'-detail')
      }
      await click('.score-detail-toggle')
      await click('.deploy-button')
      assert(E.deploy(g))
      const trainee=g.allies[0].id
      assert.equal(trainee,'ally-54')
      await click('[data-placement=training]')
      await click('[data-recipient="'+trainee+'"]')
      await click('.new-recruit .key-command')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainee))
      await wait('!document.querySelector(".new-recruit")')
      await visible('.field-advance')
      assert.deepEqual(committed(await saved()),committed(g))
      assert(E.beginBattle(g))
      while(g.phase==='battle')E.tick(g,.25)
      const expected=outcome(g)
      const {bellFlank}=expected.tacticsReport
      assert.deepEqual([expected.phase,expected.life,bellFlank.route,bellFlank.score,bellFlank.ids.length],
        ['won',buy?8:5,buy?'score':'flank',score,3])
      const losses=expected.lifeEvents.filter(e=>e.kind==='loss')
      assert.deepEqual(losses.map(e=>[e.unitId,e.source,e.amount]),buy?[]:bellFlank.ids.map(id=>[id,'breach',1]))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      const until=E.WAVES[g.wave-1].duration-14
      for(let i=0;i<400 && Number(await text('.battle-timer b'))>until;i++)await pause(60)
      await press('.field-controls','暂停')
      const mid=await saved()
      assert(mid.waveTime>=14-1e-8 && E.restoreGame(mid))
      assert.deepEqual(mid.tacticsReport.bellFlank,bellFlank)
      await shot(tag+'-battle')
      await press('.field-controls','继续')
      for(let i=0;i<900 && await run('!!document.querySelector(".field-controls")');i++)await pause(100)
      await wait('!!document.querySelector(".result-modal")')
      const actual=outcome(await saved())
      assert.deepEqual(actual,expected)
      const recap=await readReport(buy)
      await shot(tag+'-report')
      await reload(true)
      await wait('!!document.querySelector(".result-modal")')
      assert.deepEqual(outcome(await saved()),actual)
      assert.deepEqual(await readReport(buy),recap)
      results.push({tag,offer,opening:opening(before),faces,score,recap,actual})
      console.log(width,tag,score,actual.phase,actual.life,actual.seconds.toFixed(2),actual.rng,recap)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
