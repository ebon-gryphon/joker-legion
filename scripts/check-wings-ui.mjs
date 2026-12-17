// Reach W7 via ordinary play. Only the initial ready save is supplied.
// Browser battles (including a real mid-wave reload) face an uninterrupted replay.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
let checkpoint
playMuster(6,'standard','specialists',(g,n,complete)=>{
  if(g.wave!==7 || !complete)return
  checkpoint=E.snapshotGame(g)
  return false
},true,{captain:'unlocked'})
assert.equal(checkpoint.formation,'guard')
assert.equal(checkpoint.schedule.filter(e=>e.type==='bat').length,3)
const formations={guard:'护卫阵',hunt:'猎手阵',spread:'散兵阵'}

function summary(g){
  const {totals,lifeEvents,tacticsReport,formation}=g.lastCombatReport
  assert.deepEqual(lifeEvents,g.lifeEvents)
  return {phase:g.phase,rng:g.rng,seconds:g.waveTime,life:g.baseHp,formation,totals,tacticsReport,lifeEvents}
}

async function review(width,height){
  const dir=new URL('../output/wings/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,shot,errors,pause})=>{
    const results=[]
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const saved=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
    async function visible(...selectors){
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      for(const sel of selectors){
        const visible=await run(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(el=>{
          const r=el.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && r.bottom<=innerHeight+1 &&
            r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1 &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })`)
        assert(visible.length && visible.every(Boolean),sel+' '+JSON.stringify(visible))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
    }
    const toggle='.field-controls button:last-child'
    async function reloadBattle(formation){
      await click(toggle)
      const before=await saved()
      assert.equal(before.phase,'battle')
      assert(before.waveTime>0 && E.restoreGame(before))
      // A screenshot on a busy GPU can take longer than a live 2x battle.
      // Capture the paused battlefield at the exact instant tested on reload.
      await shot(formation+'-battle')
      const page=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+page+' && !!document.querySelector(".joker-table")')
      await resume()
      await visible(toggle+'[aria-pressed=true]')
      const after=await saved()
      for(const k of ['runId','wave','phase','waveTime','formation','baseHp','lifeEvents','rng','tacticsReport','enemies'])
        assert.deepEqual(after[k],before[k],'resume '+k)
      await click(toggle)
      return {seconds:after.waveTime,rng:after.rng,life:after.baseHp,wings:after.tacticsReport.wings}
    }
    for(const [formation,name] of Object.entries(formations)){
      const g=E.restoreGame(checkpoint),guard=formation==='guard'
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      const cue='[data-threat=bat]', plan='[data-wing-plan]'
      await wait('!!document.querySelector("[data-threat=bat]")')
      await visible(cue,'.formation-shortcut.guard-gap','.field-advance')
      const advice=await text(cue)
      assert.match(advice,/两翼各一只.*猎手阵.*散兵阵/)
      if(guard)await shot('01-warning')
      await click('.formation-shortcut')
      await visible(plan,'.field-advance')
      assert.match(await text(plan),/护卫阵两侧各有一只直飞.*末手对子/)
      const button='.formation-list button:has(.formation-glyph.'+formation+')'
      if(!guard){
        assert(E.setFormation(g,formation))
        await click(button)
        assert((await text(plan)).includes(name+'已展开，夜翼从正面接战'))
      }
      await visible(plan,button+'[aria-pressed=true]','.field-advance')
      const brief=await text(plan)
      const ready=await saved()
      assert.deepEqual([ready.formation,ready.baseHp,ready.rng,ready.tacticsReport],
        [formation,g.baseHp,g.rng,g.tacticsReport])
      assert(!ready.tacticsReport.focus)
      await shot(formation+'-plan')
      assert(E.beginBattle(g))
      const bats=g.enemies.filter(e=>e.type==='bat')
      if(guard){
        assert.deepEqual(g.tacticsReport.wings,bats.slice(0,2).map(e=>e.id))
        assert.deepEqual(bats.slice(0,2).map(e=>[e.x,e.y]),[[840,152],[840,348]])
      }else assert.equal(g.tacticsReport.wings,undefined)
      while(g.phase==='battle')E.tick(g,.25)
      assert.equal(g.phase,'shop')
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      const doubleSpeed=async()=>{
        if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      }
      await pause(1300)
      const resumed=await reloadBattle(formation)
      assert.deepEqual(resumed.wings,g.tacticsReport.wings)
      await doubleSpeed()
      for(let i=0;i<600 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      const actual=summary(await saved())
      assert.deepEqual(actual,summary(g))
      const losses=actual.lifeEvents.filter(e=>e.kind==='loss')
      if(guard){
        assert.equal(losses.length,1)
        const [hit]=losses
        assert.deepEqual([hit.source,hit.unitType,hit.unitId,hit.amount],['breach','bat',bats[1].id,1])
        assert(hit.at>resumed.seconds)
        assert.equal(actual.life,checkpoint.baseHp-1)
      }else{
        assert.equal(losses.length,0)
        assert.equal(actual.life,checkpoint.baseHp)
      }
      await click('.wave-victory .field-report>summary')
      const line='.wave-victory [data-wing-result]'
      await visible('.wave-victory [data-formation='+formation+']')
      if(guard){
        await visible(line)
        assert.match(await text(line),/下翼突破 · 损失 1 生命/)
      }else assert.equal(await run('document.querySelectorAll("'+line+'").length'),0)
      await shot(formation+'-report')
      results.push({formation,advice,brief,resumed,result:guard ? await text(line) : null,actual})
      console.log(width,formation,actual.phase,actual.life,actual.seconds.toFixed(2),actual.rng)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,seed:6,wave:7,life:checkpoint.baseHp,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
