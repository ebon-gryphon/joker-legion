import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {BUILD_ROUTES,runBuildStrategy,replayBuild} from './verify-builds.mjs'
import {talentContributions,contributionNumber,contributionKinds} from '../src/talentContributions.js'
import {inheritancePlan} from '../src/talents.js'
import {withBrowser} from './ui-browser.mjs'

const root=new URL('../output/corps-review/',import.meta.url)
const strategy=runBuildStrategy({...BUILD_ROUTES[0],runId:'corps-review-seed-4'},{fixtures:false})
let checkpoint
replayBuild(strategy,{onAction({after,action}){
  if(action.type==='next-wave' && after.wave===5)checkpoint=E.snapshotGame(after)
}})
assert.equal(checkpoint.allies.length,5)
// Action/effect IDs vary with real hits. Locate the actual veteran of this route.
const blade=checkpoint.allies.find(u=>u.jobId==='blade' && u.grade===5)
assert.ok(blade && blade.talents.some(t=>t.id==='blade-leech'))
const leaderId=blade.id
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const results=[]
for(const [width,height] of [[1366,900],[1920,1080]]){
  const folder=new URL(width+'x'+height+'/',root)
  await mkdir(folder,{recursive:true})
  await withBrowser(folder,async({send,run,wait,click,button,state,shot,errors,pause})=>{
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'})
    await send('Page.navigate',{url})
    async function resume(){await click('.deal-resume');await wait('!!document.querySelector(".scene-shell") && !document.querySelector(".joker-table")')}
    await resume();await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    async function desk(id){
      if(await run('document.querySelector(".scene-shell").dataset.desk')===id)return
      if(await run('!!document.querySelector(".scene-close")?.offsetWidth'))await click('.scene-close')
      await click('[data-tool='+id+']')
    }
    async function audit(selector){
      const metrics=await run(`(()=>{const p=document.querySelector(${JSON.stringify(selector)}),box=p.getBoundingClientRect();
        const issues=[],walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let node;
        while(node=walker.nextNode()){if(!node.textContent.trim())continue;const el=node.parentElement;if(!el.getClientRects().length)continue;
          if(parseFloat(getComputedStyle(el).fontSize)<14)issues.push([node.textContent.slice(0,20),getComputedStyle(el).fontSize]);}
        for(const b of p.querySelectorAll('button')){
          if(!b.getClientRects().length)continue;
          if(b.scrollWidth>b.clientWidth+2 || b.scrollHeight>b.clientHeight+3)issues.push(['overflow',b.innerText]);
          if(b.matches('[data-quick-fusion],[data-fusion-confirm],[data-adjust-talents],[data-change-leader]')){
            const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            if(r.left<box.left-1 || r.right>box.right+1 || r.top<0 || r.bottom>innerHeight || !b.contains(hit))issues.push(['covered',b.innerText])
          }
        }
        return {width:box.width,issues,page:document.documentElement.scrollWidth>innerWidth}
      })()`)
      assert.equal(metrics.page,false);assert.deepEqual(metrics.issues,[],selector+' '+JSON.stringify(metrics.issues))
      return metrics.width
    }
    const data={width,height,seed:checkpoint.seed,wave:checkpoint.wave,leaderId,hands:[],sizes:{},errors}
    await desk('forge');await button('.forge-modes','双兵融合');await click('.forge-tile.ready')
    await wait('!document.querySelector(".toast-note")')
    data.sizes.workshop=await audit('.forge-modal')
    await shot('01-workshop')
    await button('.forge-modes','军团名册');await click('.forge-members button')
    data.sizes.soldier=await audit('.soldier-sheet');await shot('05-soldier')
    await desk('orders')
    const ref=E.restoreGame(checkpoint)
    let remembered
    for(let i=0;i<3;i++){
      const card=ref.hand[0]
      const index=await run('document.querySelector(".hand-cards").__vueParentComponent.props.cards.findIndex(c=>c.id==='+JSON.stringify(card.id)+')')
      assert.ok(index>=0);await click('.playing-card:nth-child('+(index+1)+')');await click('.deploy-button')
      ref.selected=[card.id];assert.ok(E.deploy(ref))
      const material=ref.pendingRecruit.unit,lead=ref.allies.find(u=>u.id===leaderId)
      const previous=structuredClone(lead.talents)
      assert.equal(await state('g.pendingRecruit.unit.id'),material.id)
      if(!i)await click('[data-recipient="'+leaderId+'"]')
      else{
        assert.equal(await run('!!document.querySelector("[data-recipient]")'),false)
        assert.equal(await state('g.lastRecruitFusionLeaderId'),leaderId)
      }
      let choice={skip:true}
      if(i<2){
        if(i===1){
          data.sizes.placement=await audit('.new-recruit')
          assert.match(await run('document.querySelector("[data-training-benefit]").innerText'),/同一主兵集训.*攻击.*生命/)
          await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
          const geometry=await run(`(()=>{const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState;
            const v=vm.renderer.deploymentGeometry(),c=document.querySelector('.battle-canvas').getBoundingClientRect(),p=document.querySelector('.scene-panel').getBoundingClientRect();
            return {scale:v.scale,points:v.units.map(u=>{
              const left=c.left+v.left+u.left*v.scale,right=c.left+v.left+u.right*v.scale,top=c.top+v.top+u.top*v.scale,bottom=c.top+v.top+u.bottom*v.scale;
              const x=(left+right)/2,y=(top+bottom)/2;
              return {id:u.id,x,y,outside:right<=p.left || left>=p.right || bottom<=p.top || top>=p.bottom,
                hit:left>=c.left && right<=c.right && top>=c.top && bottom<=c.bottom && document.elementFromPoint(x,y)===document.querySelector('.battle-canvas') && vm.renderer.pickUnit(x,y,'ally')===u.id}})}})()`)
          assert.equal(geometry.points.length,5);assert.ok(geometry.points.every(p=>p.outside && p.hit),JSON.stringify(geometry))
          const bars=await run(`new Promise(resolve=>{
            const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState,draw=CanvasRenderingContext2D.prototype.fillRect,seen=new Set();
            CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
              if(!this.canvas.isConnected && this.fillStyle==='#0e0e19' && w===30 && h===8)seen.add([x,y].join('/'));
              return draw.call(this,x,y,w,h)
            };
            requestAnimationFrame(()=>requestAnimationFrame(()=>{
              CanvasRenderingContext2D.prototype.fillRect=draw;
              const snap=n=>Math.round(n/2)*2;
              resolve(vm.renderer.deploymentGeometry().units.map(u=>seen.has([snap((u.left+u.right)/2-15),snap(Math.max(6,u.top-14)-2)].join('/'))))
            }))
          })`)
          assert.deepEqual(bars,Array(5).fill(true),'one health bar above each painted body')
          data.camp=geometry;data.anchoredBars=bars.length;await shot('02-quick-placement')
        }
        await click('[data-quick-fusion]')
        assert.ok(E.resolveRecruit(ref,material.id,'fusion',leaderId,choice))
        assert.deepEqual(lead.talents,previous)
      }else{
        await click('[data-adjust-talents]')
        const merge=E.pendingMerge(ref,leaderId)
        const skill=material.talents.find(t=>inheritancePlan(lead,material,{id:t.id},merge.result.grade ?? lead.grade).ok)
        assert.ok(skill);choice={id:skill.id}
        await click('[data-inherit="'+skill.id+'"]')
        await audit('.new-recruit');await shot('03-adjust');await click('[data-fusion-confirm]')
        assert.ok(E.resolveRecruit(ref,material.id,'fusion',leaderId,choice))
        assert.notDeepEqual(lead.talents,previous)
      }
      const actual=await state('g.allies.find(u=>u.id==='+JSON.stringify(leaderId)+')')
      for(const key of ['talents','atk','maxHp','heal','grade','level','trainingXp'])assert.deepEqual(actual[key],lead[key])
      assert.equal(await state('g.gold'),ref.gold);assert.equal(await state('g.rng'),ref.rng)
      data.hands.push({card:card.id,donor:material.id,choice,xp:lead.trainingXp,talents:structuredClone(lead.talents)})
      if(i===0){remembered=E.snapshotGame(ref);await send('Page.reload');await resume();await desk('orders')}
    }
    await click('.scene-close');await click('.field-advance')
    await wait('!!document.querySelector(\'button[aria-label*="倍速，点击切换"]\')')
    if(await run('!!document.querySelector(\'button[aria-label*="当前1倍速"]\')'))await click('button[aria-label*="当前1倍速"]')
    for(let i=0;i<650 && await state('g.phase')==='battle';i++)await pause(100)
    assert.equal(await state('g.phase'),'shop')
    const report=await state('g.lastCombatReport')
    assert.ok(report.talentEvents.length)
    assert.ok(E.beginBattle(ref));while(ref.phase==='battle')E.tick(ref,.25)
    assert.deepEqual(report.talentEvents,ref.lastCombatReport.talentEvents);assert.equal(await state('g.rng'),ref.rng)
    async function openReport(){
      await click('.wave-victory .field-report>summary');await click('.wave-victory .talent-report>summary')
    }
    await openReport()
    for(const g of talentContributions(report.talentEvents)){
      const key='[data-talent-report="'+g.id+'"]'
      await click(key+'>summary')
      const rows=await run('Array.from(document.querySelectorAll('+JSON.stringify(key+' li')+'),li=>[li.dataset.contributor,li.querySelector("strong").title,li.innerText])')
      assert.equal(rows.length,g.members.length)
      for(const [i,m] of g.members.entries()){
        assert.equal(rows[i][0],m.unitId);assert.equal(Number(rows[i][1]),m.amount)
        assert.ok(rows[i][2].includes('Lv.'+m.level) && rows[i][2].includes('触发 '+m.count+' 次'))
      }
      const title=await run('document.querySelector('+JSON.stringify(key+'>summary strong')+').innerText')
      assert.ok(title.includes(contributionNumber(g.amount)+' '+contributionKinds[g.kind].unit))
      await click(key+'>summary')
    }
    const shared=talentContributions(report.talentEvents).find(g=>g.members.length>1)
    assert.ok(shared)
    await click('[data-talent-report="'+shared.id+'"]>summary')
    data.sizes.report=await audit('.wave-victory .field-report')
    await shot('04-wave-report')
    await send('Page.reload');await resume();assert.deepEqual(await state('g.lastCombatReport.talentEvents'),report.talentEvents)
    async function openSaved(save){
      const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(save))+');sessionStorage.clear()'})
      await send('Page.navigate',{url});await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier})
    }
    const locked=E.restoreGame(remembered)
    assert.ok(E.toggleSoldierLock(locked,leaderId))
    locked.selected=[locked.hand[0].id];assert.ok(E.deploy(locked))
    await openSaved(E.snapshotGame(locked));await desk('orders')
    assert.equal(await run('!!document.querySelector("[data-quick-fusion]")'),false)
    assert.equal(await run("!!document.querySelector('[data-recipient][aria-pressed=true]')"),false)
    assert.ok(await run('document.querySelector(".new-recruit").innerText.includes("主兵已锁定")'))
    // A seeded Lv.2 replacement fixture built with the normal promotion and recruitment rules.
    const veteran=E.createGame({seed:22})
    const enlist=()=>E.addUnit(veteran,'knight','ally',1,{identity:{pattern:'high',suit:'♠',rank:'3',grade:0}})
    const main=enlist(),trainer=enlist(),old=main.talents[0].id
    assert.ok(E.forgeUnit(veteran,main.id,trainer.id,'promote',{id:old}))
    assert.equal(main.talents[0].level,2)
    for(let i=0;i<4;i++)enlist()
    veteran.selected=[veteran.hand[0].id];assert.ok(E.deploy(veteran))
    const material=veteran.pendingRecruit.unit,skill=material.talents[0].id
    await openSaved(E.snapshotGame(veteran));await desk('orders')
    await click('[data-recipient="'+main.id+'"]');await click('[data-adjust-talents]')
    await click('[data-inherit="'+skill+'"]');await click('[data-replace="'+old+'"]')
    assert.ok(await run('document.querySelector("[data-fusion-confirm]").disabled'))
    await click('[data-approve-replace]')
    assert.deepEqual(await state('g.allies[0].talents'),main.talents)
    await click('[data-fusion-confirm]')
    assert.ok(E.resolveRecruit(veteran,material.id,'fusion',main.id,{id:skill,replace:old,confirmLevel:2}))
    assert.deepEqual(await state('g.allies[0].talents'),main.talents)
    data.highLevelReplacement={seed:22,old,skill}
    const final=strategy.finalSnapshot
    await openSaved(final)
    await click('.result-modal .field-report>summary');await click('.result-modal .talent-report>summary')
    const rows=talentContributions(final.lastCombatReport.talentEvents)
    assert.ok(rows.length)
    assert.equal(await run('document.querySelectorAll(".result-modal [data-talent-report]").length'),rows.length)
    assert.deepEqual(await state('g.lastCombatReport.talentEvents'),final.lastCombatReport.talentEvents)
    data.terminalWave=final.wave;data.lockedFallback=true
    data.events=report.talentEvents
    assert.deepEqual(errors,[]);results.push(data);console.log(width,height,'three hands, actual battle and saved ledger verified')
  })
}
await writeFile(new URL('acceptance.json',root),JSON.stringify(results,null,2))
