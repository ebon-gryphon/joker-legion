// LEGION_TEST_URL can point to the independent, offline production file.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {waitForField,verifyInspection} from './verify-ready-selection.mjs'
import {roleCheckpoint,ghostBranch44} from './measure-role-play.mjs'
import {PERFORMERS} from '../src/performers.js'
import {storageKey,saveExpedition} from '../src/expeditionStorage.js'
import {playLines} from '../src/roleLines.js'
import * as E from '../src/engine.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5334'
const offline=url.startsWith('file:')
const read='JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+'))'
const page=selector=>'document.querySelector('+JSON.stringify(selector)+')'
const select=id=>'[data-play-line="'+id+'"]'
const receipt=g=>({phase:g.phase,rng:g.rng,life:g.baseHp,gold:g.gold,energy:g.energy,
  troops:g.allies.map(u=>[u.id,u.type,u.level,u.hp,u.heal,u.atk,u.shield]),
  orders:g.combatLedger.orders.map(o=>[o.key,o.score,o.target,o.secondary??null]),trick:g.trickUsed})
const battle=g=>({...receipt(g),seconds:g.waveTime,deaths:g.lastCombatReport.totals.deaths,
  kills:g.lastCombatReport.totals.kills,healed:g.lastCombatReport.totals.healed})
const show=process.argv.includes('--short')
for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL('../output/mvp114-core/'+(offline?'offline':'desktop')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,wait,pause,shot,errors})=>{
    const results={}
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
        const report=await run('Array.from(document.querySelectorAll('+JSON.stringify(s)+'),e=>{const b=e.getBoundingClientRect();return {text:e.innerText,ok:b.top>=0 && b.bottom<=innerHeight && b.left>=0 && b.right<=innerWidth+1 && b.width>0 && b.height>0 && e.scrollWidth<=e.clientWidth+1 && e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),rect:b.toJSON()}})')
        assert(report.length && report.every(r=>r.ok),s+' '+JSON.stringify(report.filter(r=>!r.ok)))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(snap){
      const last=await run('performance.timeOrigin')
      let setup
      if(snap){
        let text
        saveExpedition({setItem:(k,v)=>{assert.equal(k,storageKey);text=v}},snap)
        setup=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("'+storageKey+'",'+JSON.stringify(text)+')'})
        await send('Page.navigate',{url})
      }else await send('Page.reload')
      await wait('performance.timeOrigin!=='+last+' && !!'+page('.deal-resume'))
      if(setup)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:setup.identifier})
      await click('.deal-resume')
      await waitForField(wait)
      return E.restoreGame(await saved())
    }
    async function finish(tag,g){
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!'+page('.field-controls'))
      if(await run('!!'+page('button[aria-label*=当前1倍速]')))await click('button[aria-label*=当前1倍速]')
      while(g.phase==='battle')E.tick(g,.25)
      for(let n=0;n<500 && !await run('!!'+page('.wave-victory'));n++)await pause(70)
      const end=await saved()
      assert.equal(end.phase,'shop')
      assert.deepEqual(battle(end),battle(g))
      assert(E.restoreGame(end))
      results[tag]=battle(end)
      if(tag==='diamonds'){
        const root='.wave-victory .field-report'
        await click(root+'>summary')
        await click(root+' .report-item-events>summary')
        const bank=root+' [data-item-history="diamond-bank"]'
        await run(page(bank)+'.scrollIntoView({block:"center"})')
        await visible(bank)
        assert.match(await run(page(bank)+'.innerText'),/实得金币 3/)
      }
      await shot(tag+'-report')
      console.log(width,tag,end.waveTime,end.baseHp,end.rng)
    }
    try{
      await send('Page.navigate',{url})
      await click('.cover-start')
      for(const a of PERFORMERS){
        await click('[data-actor='+a.id+']')
        await wait(page('.casting-opening')+'.innerText.includes('+JSON.stringify(a.partner)+')')
        await visible('.casting-opening','.intro-start','.build-link')
      }
      await pause(280)
      await shot('actors')
      for(const step of [-1,1]){
        const tag=step<0?'four':'pair'
        const {save,actions,shift}=ghostBranch44(step)
        const g=await resume(save)
        await visible(select('role'),select('medic'),'.deploy-button','.hand-cards button')
        await shot('ghost')
        const line=select(step<0?'role':'medic')
        const before=await saved()
        await click(line)
        await visible('[data-confirm-shift]','[data-cancel-shift]')
        await click('[data-cancel-shift]')
        verifyInspection(before,await saved())
        await click(line)
        if(step>0)await shot('ghost-confirm')
        await click('[data-confirm-shift]')
        assert(E.useTrick(g,shift.id,step))
        for(const [i,a] of actions.entries()){
          for(const id of a.ids){
            if(i)await click('[data-card-id="'+id+'"]')
            assert(E.selectCard(g,id))
          }
          const fresh=await saved()
          assert.deepEqual(fresh.selected,a.ids)
          assert.equal(fresh.rng,g.rng)
          assert.equal(E.previewHand(E.restoreGame(fresh)).score.total,a.score)
          if(!i){
            await visible('.deploy-button','.hand-score-panel .score-heading','.hand-cards .selected')
            await shot(tag+'-preview')
            assert.deepEqual((await resume()).selected,a.ids)
          }
          await click('.deploy-button')
          assert(E.deploy(g))
          if(a.placement){
            const {unit,choice,target}=a.placement
            await click('[data-placement='+choice+']')
            await click('[data-recipient="'+target+'"]')
            await click('.new-recruit .key-command')
            assert(E.resolveRecruit(g,unit,choice,target))
          }
          assert.deepEqual(receipt(await saved()),receipt(g))
        }
        await finish(tag,g)
        if(show)break
      }
      for(const actor of ['mirror','bell','sleeve','voice','escape']){
        const g=await resume(roleCheckpoint(actor,41,actor==='bell'?1:2,'base'))
        const [line]=playLines(g)
        assert.equal(line.id,'role')
        await visible('.play-line','.hand-cards button','.deploy-button')
        await shot(actor)
        await click(select('role'))
        for(const id of line.ids)assert(E.selectCard(g,id))
        assert(E.setOrderTarget(g,line.target))
        assert.equal((await saved()).trickUsed,false)
        assert.deepEqual((await saved()).selected,line.ids)
        assert.equal(E.previewHand(g).score.total,line.score)
        if(line.secondary){
          await visible('.trick-controls button')
          await shot('echo')
          assert.equal(await run(page('.trick-controls select')+'.value'),line.secondary)
          await click('.trick-controls button')
          assert(E.useTrick(g,line.secondary))
        }else{
          await visible('.deploy-button','.score-heading')
          if(actor==='sleeve'){
            const bank='[data-score-item="diamond-bank"]'
            await click('.score-detail-toggle')
            assert.match(await run(page(bank)+'.innerText'),/金币 \+3/)
            await run(page(bank)+'.scrollIntoView({block:"center"})')
            await visible(bank,'.deploy-button')
            await shot('gold')
            await click('.score-detail-toggle')
          }
          await click('.deploy-button')
          assert(E.deploy(g))
        }
        const active=await saved()
        assert.deepEqual(receipt(active),receipt(g))
        assert.deepEqual(receipt(await resume()),receipt(g))
        results[actor]=receipt(active)
        console.log(width,actor,line.why)
        if(actor==='sleeve' && !show)await finish('diamonds',g)
      }
      assert.deepEqual(errors,[])
      if(!show)await writeFile(new URL('results.json',dir),JSON.stringify({results,errors},null,2)+'\n')
    } catch(error){
      console.error(errors,await run('document.body.innerText.slice(0,470)'))
      await shot('failure')
      throw error
    }
  })
}
