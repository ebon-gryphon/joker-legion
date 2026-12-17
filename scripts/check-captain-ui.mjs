// The checkpoint is earned through the public engine. In Chrome only the
// initial save is supplied, then every order and deployment is a real click.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const checkpoint=tacticsCheckpoint(2,'standard','focus',6,0)
const cases=[
  {key:'unscored',faces:['♥K','♥3','♠3'],target:'ranger',hint:/K 未计分/,score:32},
  {key:'elsewhere',faces:['♥K'],target:'knight',hint:/未受令/,score:15},
  {key:'march',faces:['♥K'],target:'ranger',hint:/♥K 亲征/,score:15},
]

async function review(width,height){
  const dir=new URL('../output/captain/'+width+'x'+height+'/',import.meta.url)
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
    async function reload(phase){
      const previous=await saved()
      assert.equal(previous.phase,phase)
      assert(E.restoreGame(previous))
      const page=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+page+' && !!document.querySelector(".joker-table")')
      await resume()
      const next=await saved()
      for(const k of ['runId','phase','wave','waveTime','gold','energy','rng','royalMarch','champion','tacticsReport','lastCombatReport'])
        assert.deepEqual(next[k],previous[k],phase+' reload '+k)
      return next
    }
    for(const {key,faces,target,hint,score} of cases){
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      const g=E.restoreGame(checkpoint)
      const hero=g.allies[0], active=key==='march'
      assert.deepEqual([hero.type,hero.trainingXp],['ranger',52])
      await click('.table-muster .muster-roll button:first-child')
      await click('.soldier-sheet [data-champion]')
      assert(E.designateChampion(g,hero.id))
      assert.deepEqual((await saved()).champion,g.champion)
      if(key==='unscored')await shot('01-appointed')
      await click('[data-tool=orders]')
      for(const face of faces){
        assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
        await click('.hand-section .playing-card[title^="'+face+' "]')
      }
      const cue='[data-captain-preview]'
      async function order(role){
        assert(E.setOrderTarget(g,role))
        await click('[data-regiment="'+role+'"]')
        await visible(cue,'.deploy-button','[data-regiment="'+role+'"][aria-pressed=true]')
        return text(cue)
      }
      if(active)assert.match(await order('knight'),/未受令/)
      const advice=await order(target)
      assert.match(advice,hint)
      const plan=E.previewHand(g)
      assert.deepEqual([plan.score.total,plan.march,plan.target],[score,active,target])
      const before=await saved()
      assert.deepEqual([before.gold,before.energy,before.rng,before.royalMarch],[g.gold,g.energy,g.rng,false])
      await shot(key+'-hand')
      assert(E.deploy(g))
      await click('.deploy-button')
      await click('[data-placement=training]')
      await click('[data-recipient="'+hero.id+'"]')
      await visible('[data-placement-captain]','.new-recruit .key-command')
      const placement=await text('[data-placement-captain]')
      assert.match(placement,hint)
      if(target==='ranger')assert.match(placement,/将威 0 → 1 次/)
      assert.equal((await saved()).royalMarch,false)
      if(active)await shot('march-placement')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',hero.id))
      await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit")')
      const settled=await saved()
      const army=run=>run.allies.map(u=>[u.id,u.trainingXp,u.atk,u.heal,u.shield,u.commandHands || 0])
      assert.deepEqual(army(settled),army(g))
      assert.deepEqual([settled.royalMarch,settled.rng,settled.energy,settled.gold,settled.tacticsReport],
        [active,g.rng,g.energy,g.gold,g.tacticsReport])
      assert.equal(!!settled.tacticsReport.march,active)
      if(active){
        const {march}=settled.tacticsReport
        assert.equal(march.unitId,hero.id)
        assert.equal(march.suit,'♥')
        assert.equal(march.recipients,g.allies.length)
        assert(march.shield>0 && march.attack>0)
      }
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      if(active){
        // Pause after the first real strike so a reload cannot silently
        // restore a spent charge and still pass a before-combat check.
        await wait('JSON.parse(localStorage.getItem("joker.legion.demo.v1")).tacticsReport.valor?.uses>0')
        await click('.field-controls button:last-child')
        await shot('march-battle')
        const resumed=await reload('battle')
        assert.equal(resumed.tacticsReport.valor.uses,1)
        await click('.field-controls button:last-child')
      }
      while(g.phase==='battle')E.tick(g,.25)
      assert.equal(g.phase,'shop')
      for(let i=0;i<1000 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      const actual=await saved()
      const summary=run=>[run.phase,run.rng,run.waveTime,run.baseHp,run.lastCombatReport.totals,run.lastCombatReport.tacticsReport]
      assert.deepEqual(summary(actual),summary(g))
      const {march,valor}=actual.lastCombatReport.tacticsReport
      assert.deepEqual(march,settled.tacticsReport.march)
      assert.deepEqual([valor.unitId,valor.orders,valor.uses],[hero.id,target==='ranger'?1:0,target==='ranger'?1:0])
      assert.equal(valor.damage>0,target==='ranger')
      await click('.wave-victory .field-report>summary')
      const label='.wave-victory [data-march]', detail='.wave-victory [data-valor]'
      await visible(detail)
      const valorText=await text(detail)
      assert(valorText.includes('将威 '+valor.uses+'/'+valor.orders+' 次'))
      if(valor.orders)assert(valorText.includes('实伤 '+Number(valor.damage.toFixed(1))+' · 实际自疗 '+Number(valor.healed.toFixed(1))))
      else assert.match(valorText,/本波主将没有受令/)
      if(active){
        await visible(label)
        const marchText=await text(label)
        assert(marchText.includes(march.suit+'K 御驾亲征'))
        assert(marchText.includes('主将攻击 +'+march.attack))
        assert(marchText.includes(march.recipients+' 人各获 '+march.shield+' 护盾'))
      }else assert.equal(await run('document.querySelectorAll("'+label+'").length'),0)
      await shot(key+'-report')
      results.push({key,faces,target,advice,placement,score,actual:summary(actual)})
      if(active)await reload('shop')
      console.log(width,key,g.phase,g.baseHp,g.waveTime.toFixed(2),JSON.stringify({march,valor}))
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
