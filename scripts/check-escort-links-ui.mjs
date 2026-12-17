// Replay actual purchase histories up to a selected second hand. Finish
// both orders with real clicks. Compare to a fresh, independent engine run.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import * as current from '../src/engine.js'
import {faceOf} from '../src/gameState.js'
import {storageKey,saveExpedition} from '../src/expeditionStorage.js'
import {escortSummary as currentSummary} from '../src/reportTelemetry.js'
import {linkCheckpoint} from './measure-escort-links.mjs'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5324'
const offline=url.startsWith('file:')
const previous=process.argv.includes('--previous')
const hunt=process.argv.includes('--hunt')
const final=previous || hunt || process.argv.includes('--final')
const E=previous ? await import(pathToFileURL(process.env.LEGION_112_ROOT+'/src/engine.js')) : current
const escortSummary=previous?(await import(pathToFileURL(process.env.LEGION_112_ROOT+'/src/reportTelemetry.js'))).escortSummary:currentSummary
const cases=hunt?[{
  seed:64,doctrine:'iron',wave:12,strategy:'first',id:'last-laugh',tag:previous?'old':'new',name:'奇袭',
  extra:['♣J'],last:['♥2','♠2'],target:'ranger',receiver:'ally-54',
  expected:previous?/实伤 108/:/奇袭猎巫刺客。实伤 289/,
}]:final?[{
  seed:66,doctrine:'iron',wave:12,strategy:'matched',id:'blood-pact',tag:previous?'old':'new',name:'回援',
  extra:['♦7','♥5'],last:['♥10','♣10'],target:'knight',receiver:'ally-60',
  expected:previous?/180 盾/:/回援 5\/5 人 · 有效治疗 1669/,
}]:[
  {seed:66,doctrine:'scarlet',wave:11,strategy:'matched',id:'blood-pact',tag:'rally',name:'回援',
    extra:['♦4','♦5'],last:['♠K','♣K'],target:'knight',expected:/回援 2\/5 人 · 有效治疗 628/},
  {seed:67,doctrine:'iron',wave:10,strategy:'first',id:'last-laugh',tag:'ambush',name:'奇袭',
    extra:['♣5','♣10'],last:['♦6','♥6'],target:'mage',expected:/奇袭护旗手。实伤 425/},
]
const receipt=g=>({rng:g.rng,energy:g.energy,phase:g.phase,life:g.baseHp,
  orders:g.combatLedger.orders.map(o=>[o.target,o.score,o.cost,o.recruitment.xpGain]),
  links:g.combatLedger.itemEvents.filter(e=>e.linkedOrderId)})
const result=g=>({rng:g.rng,phase:g.phase,life:g.baseHp,seconds:g.waveTime,
  totals:g.lastCombatReport.totals,summary:escortSummary(g.lastCombatReport),
  events:g.lastCombatReport.itemEvents.filter(e=>e.id==='last-laugh'||e.id==='blood-pact')})

function control(test){
  const snap=linkCheckpoint(test)
  const g=E.restoreGame(snap)
  const receiver=test.receiver || g.allies[0].id
  function play(cards,target){
    for(const face of cards)assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===face).id))
    assert(E.setOrderTarget(g,target))
    assert(E.deploy(g))
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',receiver))
    return receipt(g)
  }
  const first=play(test.extra,'knight')
  if(hunt){
    assert(E.setFormation(g,'hunt'))
    assert(E.setHuntPriority(g,'hunter'))
  }
  const second=play(test.last,test.target)
  assert.equal(second.links.length,Number(!previous))
  assert(E.beginBattle(g))
  const battle={rng:g.rng,energy:g.energy,life:g.baseHp,gold:g.gold,crystals:g.crystals,formation:g.formation,
    units:g.allies.map(u=>[u.id,u.hp,u.maxHp,u.shield,u.atk,u.heal,u.period,u.trainingXp])}
  while(g.phase==='battle')E.tick(g,.25)
  const end=result(g)
  if(hunt){
    assert.equal(battle.rng,442428234)
    assert.deepEqual([end.phase,end.life,end.totals.deaths,end.rng],previous?['lost',0,5,2714006126]:['won',8,4,2714006126])
  }else if(final){
    assert.equal(battle.rng,1642158379)
    assert.deepEqual([end.phase,end.life,end.totals.deaths,end.rng],previous?['lost',0,5,3913736271]:['won',6,3,3913736271])
  }else assert.equal(end.phase,'shop')
  assert.match(end.summary.at(-1).text,test.expected)
  return {...test,snap,receiver,first,second,battle,end}
}
const trials=cases.map(control)

async function check(width,height){
  const dir=new URL('../output/mvp113-core/'+(offline?'offline-':'')+(final?(hunt?'hunt':'final')+(previous?'-before':'-after'):'links')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,shot,wait,pause,errors,state})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    if(offline){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const select=s=>'document.querySelector('+JSON.stringify(s)+')'
    const text=s=>run(select(s)+'?.innerText')
    const read=()=>run('JSON.parse(localStorage.getItem("'+storageKey+'"))')
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const s of selectors){
        const boxes=await run('Array.from(document.querySelectorAll('+JSON.stringify(s)+'),e=>{'+
          'const b=e.getBoundingClientRect();return [e.innerText,b.width>0&&b.height>0&&b.left>=0&&b.right<=innerWidth+1&&b.top>=0&&b.bottom<=innerHeight+1&&'+
          'e.scrollWidth<=e.clientWidth+1&&e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)),b.toJSON()]})')
        assert(boxes.length && boxes.every(b=>b[1]),s+' '+JSON.stringify(boxes))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(snap,terminal=false){
      const origin=await run('performance.timeOrigin')
      let init
      if(snap){
        let serialized
        saveExpedition({setItem(key,v){assert.equal(key,storageKey);serialized=v}},snap)
        init=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("'+storageKey+'",'+JSON.stringify(serialized)+')'})
        await send('Page.navigate',{url})
      }else await send('Page.reload')
      await wait('performance.timeOrigin!=='+origin+' && !!'+select(terminal?'.result-modal':'.deal-resume'))
      if(init)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      if(!terminal){
        await click('.deal-resume')
        await waitForField(wait)
      }
      const g=E.restoreGame(await read())
      assert(g)
      return g
    }
    // Production has no Vue development handles. Observe the actual
    // periodic game save, without injecting a combat callback.
    const observe=offline?expr=>run('((g)=>'+expr+')(JSON.parse(localStorage.getItem("'+storageKey+'")))'):state
    const output=[]
    for(const {tag,id,snap,receiver,extra,last,target,name,first,second,battle,end} of trials){
      const quote='[data-escort="'+id+'"]'
      const preview='.deploy-button',advance='.field-advance'
      const container=final?'.result-modal':'.wave-victory'
      const report=container+' [data-escort-report="'+id+'"]'
      const initial=await resume(snap)
      assert.deepEqual(initial.selected,snap.selected)
      for(const face of extra)await click('.hand-cards button[title^="'+face+' "]')
      if(await run('!!'+select('.direct-orders')))await click('.direct-orders [data-regiment=knight]')
      await visible(preview,quote)
      assert((await text(quote)).includes(extra.join(' ')))
      await shot(tag+'-1')
      async function train(expected){
        await click(preview)
        await click('[data-placement=training]')
        await click('[data-recipient="'+receiver+'"]')
        await click('.new-recruit .key-command')
        await wait('!document.querySelector(".new-recruit")')
        assert.deepEqual(receipt(await read()),expected)
        assert.deepEqual(receipt(await resume()),expected)
      }
      await train(first)
      const hint=await text('.poker-command-slot .hand-preview')
      assert.equal(hint.includes(name),!previous,hint)
      if(hunt){
        await click('.formation-shortcut')
        await click('.formation-list .hunt')
        await click('[data-priority=hunter]')
        await visible('[data-priority=hunter][aria-pressed=true]')
        if(!previous){
          await visible('[data-ambush-aim]')
          assert.match(await text('[data-ambush-aim]'),/优先猎巫刺客/)
        }
        await shot(tag+'-2')
        await click('.formation-shortcut')
      }
      if(final){
        for(const face of last)await click('.hand-cards button[title^="'+face+' "]')
        if(hunt)await click('.direct-orders [data-regiment=ranger]')
      }else{
        await click('[data-compare-hands]')
        const route='[data-route='+(tag==='rally'?'score':'ambush')+']'
        await visible(route)
        assert((await text(route)).includes(name),await text(route))
        await shot(tag+'-2')
        await click(route)
      }
      await visible(quote,preview,advance,'.hand-cards .selected')
      if(target==='mage')await visible('.direct-orders button:enabled')
      const promise=await text(quote)
      assert.equal(promise.includes(name),!previous,promise)
      assert.equal((await read()).orderTarget,target)
      await shot(tag+'-3')
      await train(second)
      await click(advance)
      await wait('!!document.querySelector(".field-controls")')
      await click('button[aria-label*=当前1倍速]')
      const start=await read()
      assert.deepEqual({rng:start.rng,energy:start.energy,life:start.baseHp,gold:start.gold,crystals:start.crystals,formation:start.formation,
        units:start.allies.map(u=>[u.id,u.hp,u.maxHp,u.shield,u.atk,u.heal,u.period,u.trainingXp])},battle)
      const link=second.links[0]
      const condition=previous?'g.waveTime>=6':'g.combatLedger.itemEvents.some(e=>e.phase==="battle" && e.orderId==='+JSON.stringify(link.orderId)+' && e.id==="'+id+'")'
      for(let n=0;n<300 && !await observe(condition);n++)await pause(50)
      assert.equal(await observe('g.phase'),'battle')
      assert(await observe(condition))
      await shot(tag+'-4')
      for(let n=0;n<1200 && !await run('!!'+select(container));n++)await pause(80)
      await wait('!!'+select(container))
      if(final)await shot(tag+'-'+end.phase)
      const actual=result(await read())
      assert.deepEqual(actual,end)
      assert.deepEqual(result(await resume(null,final)),end)
      await click(container+' .field-report>summary')
      await wait('!!'+select(report))
      await run(select(report)+'.scrollIntoView({block:"center"})')
      await visible(report)
      const lines=await run('Array.from(document.querySelectorAll('+JSON.stringify(report)+'),e=>e.innerText)')
      for(const [i,row] of end.summary.entries())assert(lines[i].includes(row.text),JSON.stringify(lines))
      await shot(tag+'-5')
      console.log(width,tag,actual.seconds.toFixed(2),actual.rng,lines)
      output.push({tag,hint,promise,first,second,battle,actual,lines})
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('results.json',dir),JSON.stringify({output,errors},null,2)+'\n')
  })
}
await Promise.all([check(1366,900),check(1920,1080)])
