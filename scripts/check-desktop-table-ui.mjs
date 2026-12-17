import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {BUILD_ROUTES,runBuildStrategy,replayBuild} from './verify-builds.mjs'
import {withBrowser} from './ui-browser.mjs'
import {assignRouteRecruit} from './assign-route-recruit.mjs'

const folder=new URL('../output/desktop-table/',import.meta.url)
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
let ready,boss,battle
const route=runBuildStrategy(BUILD_ROUTES[0],{fixtures:false,onBattleStart(g){
  if(g.wave===5)battle=E.snapshotGame(g)
  if(g.wave!==12)return
  const sim=E.restoreGame(E.snapshotGame(g))
  while(sim.phase==='battle' && !sim.bossTelegraph)E.tick(sim,.1)
  assert.ok(sim.bossTelegraph);boss=E.snapshotGame(sim)
}})
replayBuild(route,{onAction({after,action}){
  if(action.type==='next-wave' && after.wave===5)ready=E.snapshotGame(after)
}})
assert.equal(ready.allies.length,5)

// All measurements are CSS pixels. Check both containment and the actual recipient
// of a pointer, without scrolling a supposedly fixed control into view first.
function tableBounds(){
  const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON()
  const panel=rect('.scene-panel'),field=rect('.battle-canvas'),wing=rect('.table-wing'),top=rect('.field-head')
  const failures=[]
  const controls=document.querySelectorAll('.field-head button,.scene-tools button,.field-advance,.hand-cards button,.deploy-button,.discard-button')
  for(const el of controls){
    if(!el.getClientRects().length)continue
    const r=el.getBoundingClientRect()
    if(r.left<0 || r.right>innerWidth+1 || r.top<0 || r.bottom>innerHeight+1 ||
      !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))failures.push(el.innerText || el.ariaLabel)
  }
  const balances=[...document.querySelectorAll('.field-head [data-resource]')].map(el=>el.getBoundingClientRect())
  for(const [i,r] of balances.entries()){
    if(r.left<top.left-1 || r.right>top.right+1 || r.top<top.top-1 || r.bottom>top.bottom+1 ||
      balances.slice(i+1).some(q=>r.left<q.right && q.left<r.right && r.top<q.bottom && q.top<r.bottom))failures.push('HUD resource '+i)
  }
  return {panel,field,wing,top,failures,overflow:document.documentElement.scrollWidth>innerWidth}
}
function projectedArmy(){
  const renderer=document.querySelector('.scene-shell').__vueParentComponent.setupState.renderer
  const canvas=document.querySelector('.battle-canvas'),c=canvas.getBoundingClientRect(),v=renderer.deploymentGeometry()
  return v.units.map(u=>{
    const left=c.x+v.left+u.left*v.scale,right=c.x+v.left+u.right*v.scale
    const top=c.y+v.top+u.top*v.scale,bottom=c.y+v.top+u.bottom*v.scale
    const x=(left+right)/2,y=(top+bottom)/2
    return {id:u.id,x,y,width:right-left,height:bottom-top,side:u.side,
      within:left>=c.left-1 && right<=c.right+1 && top>=c.top-1 && bottom<=c.bottom+1,
      hit:document.elementFromPoint(x,y)===canvas && renderer.pickUnit(x,y,u.side)===u.id}
  })
}
const results=[]
for(const [width,height] of [[1366,900],[1920,1080]]){
  const out=new URL(width+'x'+height+'/',folder);await mkdir(out,{recursive:true})
  await withBrowser(out,async({send,run,state,click,wait,shot,errors})=>{
    const result={width,height}
    const measure=fn=>run('('+fn.toString()+')()')
    async function layout(){
      const m=await measure(tableBounds)
      assert.deepEqual(m.failures,[]);assert.equal(m.overflow,false)
      assert.ok(m.panel.right<m.wing.left && m.top.bottom<m.wing.top)
      assert.ok(m.panel.width/width>=.59 && m.panel.width/width<=.70)
      assert.ok(m.wing.width/width>=.25 && m.wing.width/width<=.35)
      return m
    }
    async function resume(save,recordCover=false){
      const script=await send('Page.addScriptToEvaluateOnNewDocument',{source:
        'localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(save))+')'})
      await send('Page.navigate',{url})
      await wait('document.activeElement?.matches(".deal-resume.ui-primary")')
      if(recordCover)await shot('02-cover-saved')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.identifier})
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    }
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    await send('Page.navigate',{url})
    await wait('document.activeElement?.matches(".cover-start") && document.querySelector(".dealer-original")?.naturalWidth>0')
    await run('document.querySelector(".dealer-original").decode().then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
    const cover=await run(`(()=>{
      const img=document.querySelector('.dealer-original').getBoundingClientRect(),bar=document.querySelector('.cover-menu').getBoundingClientRect()
      const buttons=[...document.querySelectorAll('.cover-menu button')].filter(b=>b.offsetWidth)
      return {artBottom:img.bottom,controlsTop:bar.top,controlsBottom:bar.bottom,secondaryModes:!!document.querySelector('.cover-menu [data-mode]'),
        allClickable:buttons.every(b=>{const r=b.getBoundingClientRect();return r.top>=bar.top && r.bottom<=bar.bottom && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})}
    })()`)
    assert.ok(cover.allClickable && !cover.secondaryModes && cover.artBottom<=cover.controlsTop+1 && cover.controlsBottom<=height+1)
    result.cover=cover;await shot('01-cover-new');await click('.cover-start')
    await click('[data-mode=endless]');await wait('document.querySelector("[data-mode=endless]").ariaPressed==="true"')
    await click('[data-mode=standard]');await wait('!!document.querySelector(".daily-deal")')
    await resume(ready,true)
    result.table=await layout()
    await wait('!document.querySelector(".toast-note")')
    const quiet=await layout()
    assert.deepEqual(quiet.field,result.table.field,'a short-lived notification must not move the drag floor')
    await click('[data-tool=brief]')
    const oldFormation=await state('g.formation')
    await click('.formation-list button:not(.active)');await layout()
    assert.notEqual(await state('g.formation'),oldFormation)
    // Changing formation rearranges the army immediately, but picking uses
    // the canvas painted on the next frame. Do not drag from stale bounds.
    await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    const [source]=await measure(projectedArmy)
    assert.ok(source.hit && source.within)
    const dest=await run(`(()=>{const c=document.querySelector('.battle-canvas').getBoundingClientRect(),v=document.querySelector('.scene-shell').__vueParentComponent.setupState.renderer.deploymentGeometry();return {x:c.left+v.left+449*v.scale,y:c.top+v.top+(v.laneStart+(321-192)*v.laneScale)*v.scale}})()`)
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:source.x,y:source.y,button:'left',buttons:1,clickCount:1})
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',...dest,buttons:1})
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...dest,button:'left',clickCount:1})
    const moved=await state('g.allies.find(u=>u.id==='+JSON.stringify(source.id)+').campSpot')
    assert.ok(moved,'拖动后应保存 '+source.id+' 的新站位')
    assert.ok(Math.abs(moved.x-449)<2 && Math.abs(moved.y-321)<2,JSON.stringify(moved))
    result.drop={unit:source.id,world:moved}
    await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    const target=(await measure(projectedArmy)).find(u=>u.id===source.id)
    for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:target.x,y:target.y,button:'left',clickCount:1})
    await wait('!!document.querySelector(".soldier-sheet")')
    assert.equal(await run('document.querySelector(".scene-shell").__vueParentComponent.setupState.inspectedSoldier.id'),source.id)
    await shot('03-inspect-after-drag');await click('[data-tool=forge]');await layout()
    await click('.table-rack .playing-card')
    assert.equal(await state('g.selected.length'),1);assert.equal(await run('document.querySelector(".scene-shell").dataset.desk'),'orders')
    const discards=await state('g.discards')
    await click('.discard-button');assert.equal(await state('g.discards'),discards-1)
    await click('.hand-section .playing-card');await layout()
    // Opening the ledger may scroll its own content. The active hand and its
    // actions remain at their original screen positions throughout.
    const positions=()=>run(`['.poker-rail','.deploy-button','.field-advance'].map(s=>document.querySelector(s).getBoundingClientRect().y)`)
    const pinned=await positions()
    await click('.score-detail-toggle')
    await run("const body=document.querySelector('.poker-body');body.scrollTop=body.scrollHeight")
    await layout();assert.deepEqual(await positions(),pinned)
    await run("document.querySelector('.poker-body').scrollTop=0")
    await click('.score-detail-toggle')
    await shot('04-hand-preview')
    const include=await state('g.selected')
    await send('Page.reload');await click('.deal-resume')
    assert.deepEqual(await state('g.selected'),include)
    assert.deepEqual(await state('g.allies.find(u=>u.id==='+JSON.stringify(source.id)+').campSpot'),moved)
    await click('.deploy-button');await assignRouteRecruit(run,click)
    result.hand=await state('[g.lastDeploy.name,g.lastDeploy.score,g.handsLeft]')
    for(const [name,checkpoint] of [['05-ordinary-battle',battle],['06-boss-warning',boss]]){
      await resume(checkpoint);await layout()
      const bodies=await measure(projectedArmy)
      assert.equal(bodies.length,checkpoint.allies.length+checkpoint.enemies.length)
      assert.ok(bodies.every(u=>u.within),JSON.stringify(bodies))
      if(checkpoint.bossTelegraph){
        const warning=await run('document.querySelector(".boss-warning").getBoundingClientRect().toJSON()')
        const canvas=await run('document.querySelector(".battle-canvas").getBoundingClientRect().toJSON()')
        assert.ok(warning.bottom<=canvas.top && warning.right<=width && warning.top>=0)
      }
      result[name]={units:bodies.length,minHeight:Math.round(Math.min(...bodies.map(u=>u.height))),wave:checkpoint.wave}
      if(checkpoint.bossTelegraph)await shot(name+'-paused')
      await click('.scene-action .field-advance')
      await wait('document.querySelector(".scene-shell").__vueParentComponent.setupState.game.waveTime>'+checkpoint.waveTime)
      await shot(name)
    }
    assert.deepEqual(errors,[]);result.errors=errors;results.push(result)
    console.log(width,height,'validated cover, hand, camera, drag, reload, ordinary and boss battle')
  })
}
await writeFile(new URL('measurements.json',folder),JSON.stringify(results,null,2)+'\n')
