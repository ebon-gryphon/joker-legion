// LEGION_TEST_URL may point at an offline file. Each route loads the same
// naturally selected third hand of wave 12, before any change of regiment.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {saveExpedition,storageKey as slot} from '../src/expeditionStorage.js'
import {REGIMENTS} from '../src/orders.js'
import {lastOrderCheckpoint} from './measure-last-order.mjs'
import {withBrowser} from './ui-browser.mjs'
import {waitForField,verifySelection} from './verify-ready-selection.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5323'
const offline=url.startsWith('file:')
const {snapshot,assign,base,alternatives,hand}=lastOrderCheckpoint(64,'iron','first')
// Use the same serializer as the game for its manual-selection marker.
let serialized
saveExpedition({setItem(key,raw){assert.equal(key,slot);serialized=raw}},snapshot)
const routes=[base,...alternatives]
assert.deepEqual(routes.map(r=>[r.target,r.phase,r.life]),[['knight','lost',0],['ranger','won',8]])
assert.deepEqual([hand.key,hand.score,hand.cost,hand.recruitment.xpGain],['pair',36,3,3])
assert.equal(assign.length,1)
const [trainee]=assign
assert.equal(trainee.action,'training')
const regiment=type=>'.direct-orders [data-regiment="'+type+'"]'
const projected=g=>[g.selected,g.orderTarget,g.energy,g.gold,g.crystals,g.hand,g.rng]
function committed(g){
  const {key,target,score,cost,recruitment}=g.combatLedger.orders.at(-1)
  return {key,target,score,cost,recruitment,energy:g.energy,gold:g.gold,crystals:g.crystals,rng:g.rng,
    units:g.allies.map(u=>[u.id,u.type,u.hp,u.shield,u.trainingXp])}
}
function result(g){
  const {totals,majorOrders,lifeEvents}=g.lastCombatReport
  return {phase:g.phase,rng:g.rng,seconds:g.waveTime,life:g.baseHp,totals,majorOrders,lifeEvents}
}

async function check(width,height){
  const dir=new URL('../output/mvp113-core/'+(offline?'offline-last-order':'last-order')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,shot,wait,pause,errors})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    if(offline){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("'+slot+'"))')
    const text=s=>run('document.querySelector('+JSON.stringify(s)+')?.innerText')
    const results=[]
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const sel of selectors){
        const rows=await run(`Array.from(document.querySelectorAll(${JSON.stringify(sel)}),e=>{
          const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          return {ok:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
            e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1&&e.contains(hit),
            text:e.innerText,rect:r.toJSON(),hit:hit?.className}
        })`)
        assert(rows.length && rows.every(r=>r.ok),width+' '+sel+' '+JSON.stringify(rows.filter(r=>!r.ok)))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(step){
      const origin=await run('performance.timeOrigin')
      let init
      if(step==='start'){
        const source='localStorage.clear();localStorage.setItem("'+slot+'",'+JSON.stringify(serialized)+')'
        init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
        await send('Page.navigate',{url})
      }else await send('Page.reload')
      const selector=step==='terminal'?'.result-modal':'.deal-resume'
      await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector('+JSON.stringify(selector)+')')
      if(init)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      if(step!=='terminal'){
        await click('.deal-resume')
        await waitForField(wait)
      }
      const save=await saved()
      assert(E.restoreGame(save),'checkpoint failed validation at '+step)
      return save
    }
    for(const route of routes){
      const {target}=route
      const before=await resume('start')
      assert.deepEqual(projected(before),projected(snapshot))
      const g=E.restoreGame(snapshot)
      const quotes={}
      await visible(...routes.map(r=>regiment(r.target)),'.direct-orders [data-order-gain]','.deploy-button','.field-advance')
      for(const r of routes){
        const quote=regiment(r.target)+' [data-order-gain="'+r.target+'"]'
        const preview=E.restoreGame(snapshot)
        assert(E.setOrderTarget(preview,r.target))
        const {bonus,targetCount}=E.previewHand(preview)
        assert.equal(targetCount,r.recipients.length)
        const value=await text(quote)
        assert(value.includes('+'+bonus.shield*targetCount+' 盾'),value)
        assert((await text(quote+' .order-reason')).trim())
        quotes[r.target]=value
      }
      assert.notEqual(quotes.knight,quotes.ranger)
      await click(regiment(target))
      const picked=await saved()
      verifySelection(before,picked,target,'only the main regiment may change')
      assert(E.setOrderTarget(g,target))
      assert.deepEqual(projected(picked),projected(g))
      assert.deepEqual(projected(await resume('selection')),projected(g))
      await visible(regiment(target)+'[aria-pressed=true]','.score-total','.deploy-button')
      assert.equal(await text('.score-total b'),String(hand.score))
      await shot(target+'-preview')
      await click('.deploy-button')
      assert(E.deploy(g))
      await click('[data-placement=training]')
      assert.equal((await saved()).pendingRecruit.unit.id,trainee.id)
      const recipient='[data-recipient="'+trainee.target+'"]'
      await click(recipient)
      await visible(recipient,'.new-recruit .key-command')
      await shot(target+'-training')
      await click('.new-recruit .key-command')
      assert(E.resolveRecruit(g,trainee.id,trainee.action,trainee.target))
      await wait('!document.querySelector(".new-recruit")')
      const ready=committed(g)
      assert.deepEqual(ready.recruitment,hand.recruitment)
      assert.deepEqual(committed(await saved()),ready)
      assert.deepEqual(committed(await resume('ready')),ready)
      await visible('.field-advance')
      assert(E.beginBattle(g))
      assert.equal(g.rng,hand.battleRng)
      while(g.phase==='battle')E.tick(g,.25)
      const expected=result(g)
      for(const key of ['phase','seconds','life','rng'])assert.equal(expected[key],route[key])
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      const speed='button[aria-label*=当前1倍速]'
      if(await run('!!document.querySelector('+JSON.stringify(speed)+')'))await click(speed)
      await wait('!!document.querySelector("button[aria-label*=当前2倍速]")')
      assert.equal((await saved()).phase,'battle')
      await pause(1800)
      await shot(target+'-battle')
      for(let i=0;i<900&&!await run('!!document.querySelector(".result-modal")');i++)await pause(100)
      await wait('!!document.querySelector(".result-modal")')
      const actual=result(await saved())
      assert.deepEqual(actual,expected)
      await visible('.result-modal .modal-button-row button','[data-result-life]')
      await shot(target+'-'+route.phase)
      assert.deepEqual(result(await resume('terminal')),actual)
      const report='.result-modal .field-report'
      await click(report+'>summary')
      const orders=report+' .order-report'
      await run('document.querySelector('+JSON.stringify(orders)+').scrollIntoView({block:"center"})')
      await visible(orders)
      const ledger=await text(orders)
      const pair=actual.majorOrders.find(o=>o.key==='pair' && o.target===target)
      assert(ledger.includes('对子 → '+REGIMENTS[target].name),ledger)
      assert(ledger.includes('×'+pair.count+' · 消耗 '+pair.cost+' 军令'),ledger)
      await shot(target+'-report')
      results.push({target,quotes,ready,actual,ledger})
      console.log(width,target,actual.phase,actual.seconds.toFixed(2),actual.life,actual.rng)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('results.json',dir),JSON.stringify({width,height,seed:64,results,errors},null,2)+'\n')
  })
}
await Promise.all([check(1366,900),check(1920,1080)])
