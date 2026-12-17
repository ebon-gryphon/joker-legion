import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {measureBranches,measureVolleyHits} from './mvp-branches.mjs'
import {assignRouteRecruit} from './assign-route-recruit.mjs'
import {lifeUiFixtures} from './life-ui-fixtures.mjs'
import {runBuildStrategy,BUILD_ROUTES} from './verify-builds.mjs'
import {reportBranch} from '../src/orderBranches.js'
import {createGame} from '../src/engine.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const root=new URL('../output/mvp/',import.meta.url)
const samples=new Map()
function remember(sample){samples.set(sample.event.id+sample.event.level,sample)}
measureBranches({onHand:remember})
measureVolleyHits({onHand:remember})
const zero=lifeUiFixtures()['zero-safe'].snapshot
const won=runBuildStrategy({...BUILD_ROUTES[0],runId:'mvp-victory-check'},{fixtures:false}).finalSnapshot
const results=[]
for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL(width+'x'+height+'/',root)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,state,lens,wait,click,button,shot,pause,errors})=>{
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    async function boot(snapshot){
      const inject=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();sessionStorage.clear();'+
        (snapshot?'localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(snapshot))+')':'')})
      await send('Page.navigate',{url});await wait('!!document.querySelector(".cover-start")')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:inject.identifier})
      if(snapshot)await click('.deal-resume')
    }
    async function visible(selector){
      await wait('document.querySelector('+JSON.stringify(selector)+')?.getClientRects().length')
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      const bad=await run('Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).filter(e=>{const r=e.getBoundingClientRect();return !(r.width>0 && r.top>=0 && r.bottom<=innerHeight+1 && r.left>=0 && r.right<=innerWidth+1 && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) }).map(e=>[e.className,e.textContent.trim(),e.getBoundingClientRect().y])')
      assert.deepEqual(bad,[],'visible '+selector+' '+JSON.stringify(bad))
    }
    async function finish(){
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      for(let i=0;i<900 && await state('g.phase')==='battle';i++)await pause(90)
      assert.notEqual(await state('g.phase'),'battle')
    }
    async function verifyFresh(previous){
      await wait(lens('g.phase==="ready" && g.wave===1'))
      const current=await state('g')
      const baseline=createGame({seed:current.seed,difficulty:current.difficulty,doctrine:current.doctrine})
      for(const k of ['gold','crystals','baseHp','handBranches','allies','reserves','energy','waveTime','lastCombatReport']){
        assert.deepEqual(current[k],baseline[k],k)
      }
      assert.ok(current.runId && current.runId!==previous.runId)
      assert.equal(current.seed,previous.seed)
    }

    await boot(null);await click('.cover-start');await click('.intro-start')
    await visible('.tutorial-coach nav button,.playing-card,.deploy-button')
    await shot('01-first-hand');await button('.tutorial-coach','结束引导')
    await click('.scene-close');await click('.scene-menu-key');await button('.scene-menu','玩法指南')
    await click('[data-guide-replay]')
    for(let page=0;page<6;page++)await button('[aria-label="重新查看新手引导"]','下一条')
    await shot('02-review-guide')
    await click('[aria-label="关闭玩法指南"]');await click('.scene-close');await click('[data-tool=orders]')
    await wait('document.querySelector(".tutorial-coach")?.dataset.step==="cards"')
    await button('.tutorial-coach','明白了')
    await send('Page.reload');await click('.deal-resume')
    assert.deepEqual(await state('g.onboarding.lessons'),{off:false,seen:['cards']})

    async function replayFromMenu(){
      await click('.scene-menu-key');await button('.scene-menu','玩法指南')
      await click('[data-guide-replay]');await click('[aria-label="关闭玩法指南"]')
      await click('.scene-close')
    }
    async function checkLesson(id,controls){
      await wait('document.querySelector(".tutorial-coach")?.dataset.step==="'+id+'"')
      await visible('.tutorial-coach nav button');await visible(controls)
      await shot('lesson-'+id);await button('.tutorial-coach','明白了')
    }
    await boot(samples.get('hold2').before);await click('.scene-close');await replayFromMenu()
    await checkLesson('soldier','.field-advance');await checkLesson('life','.field-advance')
    await click('[data-tool=forge]');await checkLesson('forge','.forge-modes button')

    const branches=[]
    for(const id of ['assault','bulwark','volley','snipe']){
      const level=width===1366?2:3
      const {before,event,ids}=samples.get(id+level)
      await boot(before)
      const hand=await run('document.querySelector(".scene-shell").__vueParentComponent.setupState.sortedHand.map(c=>c.id)')
      for(const card of ids){
        assert.ok(hand.includes(card))
        await click('.playing-card:nth-child('+(hand.indexOf(card)+1)+')')
      }
      assert.deepEqual(await state('g.selected'),ids)
      await click('.score-detail-toggle')
      await visible('[data-score-branch]');await shot('preview-'+id)
      await click('.score-detail-toggle');await click('.deploy-button');await assignRouteRecruit(run,click)
      await click('.scene-close');await click('.field-advance')
      await finish();assert.equal(await state('g.phase'),'shop')
      const row=await state('g.lastCombatReport.bookEvents.find(r=>r.id==="'+id+'")')
      assert.equal(row.level,level);assert.equal(row.value,event.value)
      assert.ok(row.targets.length>0)
      assert.ok(row[{assault:'attack',bulwark:'shield',volley:'damage',snipe:'damage'}[id]]>0)
      await click('.wave-victory .field-report>summary');await click('.wave-victory .report-book>summary')
      const text=reportBranch(row)
      assert.ok((await run('document.querySelector(".report-book").innerText')).includes(text))
      await shot('report-'+id);branches.push({id,level,wave:before.wave,seed:before.seed,text})
    }
    await replayFromMenu();await click('.wave-victory>button')
    await checkLesson('supply','.reward-card')
    await click('.reward-card:enabled:not([data-reward="order-notes"])')
    await checkLesson('market','[data-market-study]');await click('[data-market-study]')
    await checkLesson('research','.war-college select')
    await boot(zero);assert.deepEqual(await state('[g.phase,g.baseHp,g.lifeFailed]'),['battle',0,false])
    await button('.field-controls','继续');await finish()
    assert.deepEqual(await state('[g.phase,g.baseHp,g.lifeFailed]'),['lost',0,true])
    await visible('.result-modal .modal-button-row button');await shot('03-zero-loss')
    await click('.result-modal .modal-button-row button');await verifyFresh(zero)
    await click('.scene-close');await click('.scene-menu-key');await button('.scene-menu','返回封面')
    await wait('!!document.querySelector(".cover-start")')
    await boot(won);await visible('.result-modal .modal-button-row button')
    await click('.result-modal .modal-button-row button');await verifyFresh(won)
    await boot(won);await click('.result-modal .modal-button-row .gold-button')
    await wait('!!document.querySelector(".cover-start")');assert.deepEqual(errors,[])
    results.push({width,height,branches,zeroLifeLossAndRetry:true,winAndRetry:true,returnToCover:true,guideReload:true,errors})
    await writeFile(new URL('desktop.json',root),JSON.stringify(results,null,2)+'\n')
    console.log(width,height,JSON.stringify(branches))
  })
}
