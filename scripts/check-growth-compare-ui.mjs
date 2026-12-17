// Play a free promotion and a first partner from two reached wave-three hands.
// Keep each hand and receiver identical across the paid/free placement fork.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {withBrowser} from './ui-browser.mjs'
import {verifyInspection,verifySelection,waitForField} from './verify-ready-selection.mjs'
import {handRoutes,growthOption} from '../src/handRoutes.js'
import {growthCompare} from '../src/growthCompare.js'
import {restedSoldier} from '../src/standingArmy.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const trials=[
  {seed:2,faces:['♣J','♥J'],score:60,role:'healer',unit:'ally-67',kind:'promote',cost:0},
  {seed:3,faces:['♠K','♥K'],score:60,role:'knight',unit:'ally-54',kind:'profession',cost:5},
]
for(const trial of trials){
  playMuster(trial.seed,'standard','specialists',(g,n,done)=>{
    if(g.wave!==3 || n!==0 || done)return
    trial.checkpoint=E.snapshotGame(g)
    return false
  },true,{captain:'unlocked'})
  assert.equal(trial.checkpoint.allies.length,E.FIELD_LIMIT)
}
const toggle='[data-compare-hands]',grow='[data-route=grow]',preview='[data-growth-preview]'
const actions=['[data-quick-fusion]','[data-quick-train]','[data-adjust-talents]']
const summary=g=>({phase:g.phase,hands:g.handsLeft,energy:g.energy,gold:g.gold,rng:g.rng,
  score:g.lastDeploy?.score,placement:g.lastDeploy?.disposition,order:g.combatLedger.orders.at(-1)?.target,
  roster:g.allies.map(u=>[u.id,u.level,u.trainingXp,u.atk,u.maxHp,u.heal,u.fusionJobs??[],u.talents])})
const contains=(str,parts)=>{for(const part of parts)assert(str.includes(part),str+' missing '+part)}

async function review(width,height){
  const dir=new URL('../output/growth-compare/'+width+'x'+height+'/',import.meta.url)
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
    for(const {checkpoint,seed,faces,score,role,unit,kind,cost} of trials)for(const action of ['quick-fusion','training']){
      const train=action==='training',tag=seed+'-w3-'+kind
      const g=E.restoreGame(checkpoint)
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await waitForField(wait)
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      await visible(toggle)
      const before=await saved()
      const row=handRoutes(g).find(r=>r.id==='grow'),option=growthOption(g,row.plan)
      assert.deepEqual([option.kind,option.unitId,option.price],[kind,unit,cost])
      await click(toggle)
      await visible(grow,toggle,'[data-route=score]')
      const offer=await text(grow)
      contains(offer,[row.title,option.name,option.result,score+' 分'])
      if(!train)await shot(tag+'-routes')
      verifyInspection(before,await saved())
      await click(grow)
      await visible(preview,'.score-total','.deploy-button')
      const pick=await saved()
      verifySelection(before,pick,role,tag)
      assert.deepEqual(pick.selected.map(id=>g.hand.find(c=>c.id===id)).map(c=>c.suit+c.rank),faces)
      for(const id of pick.selected)assert(E.selectCard(g,id))
      assert(E.setOrderTarget(g,role))
      assert.equal(E.previewHand(g).score.total,score)
      assert.equal(await text('.score-total b'),String(score))
      const advice=await text(preview)
      const example=await text('[data-score-outcome]')
      contains(advice,[option.name,option.material,option.result,cost?'融合 '+cost+' 金':'免费'])
      if(!train)await shot(tag+'-preview')
      assert(E.deploy(g))
      await click('.deploy-button')
      await wait('!!document.querySelector(".new-recruit")')
      if(await run('!!document.querySelector("[data-change-leader]")'))await click('[data-change-leader]')
      const recipient='[data-recipient="'+unit+'"]'
      await visible(recipient)
      await click(recipient)
      await visible('.lead-transfer','.outcome-deltas','[data-fusion-growth]','[data-training-growth]',...actions)
      const view=growthCompare(g,unit)
      contains(example,[option.name,view.training.xp+' 经验'])
      assert.deepEqual([view.merge.kind,view.merge.cost],[kind,cost])
      contains(await text('.lead-transfer'),[option.material,cost?'首副职':'免费升星'])
      const lines={}
      for(const key of ['fusion','training']){
        const {xp,atk,hp,heal}=view[key]
        lines[key]=await text('[data-'+key+'-growth]')
        contains(lines[key],[key==='training'?'同一主兵集训':cost?cost+' 金':'免费',
          '经验 +'+xp,'攻击 +'+atk,'生命 +'+hp,'治疗 +'+heal])
      }
      if(!train)await shot(tag+'-compare')
      const leader=state=>restedSoldier(state.allies.find(u=>u.id===unit))
      const old=leader(g),funds=g.gold
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,action,unit))
      await click(actions[Number(train)])
      await wait('!document.querySelector(".new-recruit")')
      await visible('.field-advance')
      const actual=await saved()
      assert.deepEqual(summary(actual),summary(g))
      assert.equal(actual.gold,funds-(train?0:cost))
      const next=leader(actual)
      assert.deepEqual({xp:next.trainingXp-old.trainingXp,atk:next.atk-old.atk,
        hp:next.maxHp-old.maxHp,heal:next.heal-old.heal},train?view.training:view.fusion)
      const page=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+page+' && !!document.querySelector(".joker-table")')
      await resume()
      await visible('.field-advance')
      const restored=await saved()
      assert(!restored.pendingRecruit)
      assert.deepEqual(summary(restored),summary(actual))
      await shot(tag+'-'+action+'-reload')
      results.push({seed,kind,action,faces,unit,offer,advice,lines,actual:summary(actual)})
      console.log(width,tag,action,next.level,next.atk,next.maxHp,next.heal,actual.gold,actual.rng)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
