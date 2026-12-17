import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {castView} from '../src/combatHud.js'
import {isBoss,BOSS_SKILLS} from '../src/bossRules.js'
import {displayName} from '../src/soldierIdentity.js'
import {HOSTILE} from '../src/tactics.js'
import {withBrowser} from './ui-browser.mjs'
const before=process.argv.includes('--before')
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const root=new URL('../output/combat-hud/',import.meta.url)
const folder=new URL(before?'before/':'after/',root)
await mkdir(folder,{recursive:true})
const fixtures=new URL('../output/endless/',import.meta.url)
const sizes=[[1710,824],[1366,900],[1920,1080],[390,844],[360,740],[844,390],[768,1024]]
const longest=Object.values(BOSS_SKILLS).map(skill=>castView({...skill,remaining:0})).sort((a,b)=>b.hint.length-a.hint.length)[0]
const data=[]
// Measure the text ranges too: a flex item can fit while its digits escape its box.
function inspectLayout(hud){
  const header=hud.querySelector('.field-head'),bounds=el=>el.getBoundingClientRect()
  const inside=(a,b)=>a.left>=b.left-1 && a.top>=b.top-1 && a.right<=b.right+1 && a.bottom<=b.bottom+1
  const problems=[],win={left:0,top:0,right:innerWidth,bottom:innerHeight}
  const cells=[...hud.querySelectorAll('.field-title,.hud-relics,.resource-strip>div,.field-controls button,.scene-menu-key,.boss-warning,.battle-topline')]
  const visible=cells.filter(c=>bounds(c).width)
  for(const [i,el] of visible.entries()){
    const a=bounds(el),outer=el.closest('header')?bounds(header):win
    if(!inside(a,win)||!inside(a,outer))problems.push(['outside',el.className])
    for(const prev of visible.slice(0,i)){
      const b=bounds(prev)
      if(a.left<b.right-.5 && a.right>b.left+.5 && a.top<b.bottom-.5 && a.bottom>b.top+.5)problems.push(['overlap',el.className,prev.className])
    }
    if(el.classList.contains('hud-relics'))continue
    const tree=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    while(tree.nextNode()){
      const node=tree.currentNode
      if(!node.textContent.trim())continue
      const range=document.createRange();range.selectNodeContents(node)
      for(const rect of range.getClientRects())if(rect.width && !inside(rect,a))problems.push(['text',node.textContent,el.className])
    }
  }
  const warning=bounds(hud.querySelector('.boss-warning'))
  for(const button of hud.querySelectorAll('.scene-tools button,.scene-action button')){
    const b=bounds(button)
    if(b.width && b.left<warning.right && b.right>warning.left && b.top<warning.bottom && b.bottom>warning.top)problems.push(['warning covers action',button.innerText])
  }
  if(document.documentElement.scrollWidth>innerWidth)problems.push(['page overflow'])
  return problems
}
async function canvasText(){
  const canvas=document.querySelector('.battle-canvas'),ctx=canvas.getContext('2d'),original=ctx.fillText,words=[]
  try{
    ctx.fillText=function(word,...args){words.push(word);return original.call(this,word,...args)}
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  }finally{delete ctx.fillText}
  return words
}
function bodyPoint(side){
  const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState
  const g=vm.renderer.deploymentGeometry(),c=document.querySelector('.battle-canvas'),b=c.getBoundingClientRect()
  for(const u of g.units.filter(u=>u.side===side)){
    for(const fraction of [.5,.7,.3]){
      const x=b.x+g.left+(u.left+(u.right-u.left)*fraction)*g.scale,y=b.y+g.top+(u.top+(u.bottom-u.top)*.55)*g.scale
      if(document.elementFromPoint(x,y)===c && vm.renderer.pickUnit(x,y)===u.id)return {id:u.id,x,y}
    }
  }
}

await withBrowser(folder,async ({send,run,wait,click,state,shot,errors,pause})=>{
  await send('Runtime.enable');await send('Page.enable')
  async function boot(name){
    const g=JSON.parse(await readFile(new URL(name+'.json',fixtures),'utf8'))
    const key='joker.legion.demo.v1'+(g.mode==='endless'?'.endless':'')
    const script=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();sessionStorage.clear();localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify(g))+')'})
    await send('Page.navigate',{url});await wait('!!document.querySelector(".deal-resume")')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.identifier})
    await click('.deal-resume');await wait('document.querySelector(".scene-shell")?.dataset.phase==='+JSON.stringify(g.phase)+' && !document.querySelector(".joker-table")')
    await run('document.fonts.ready');await pause(280)
    return g
  }
  for(const [width,height] of sizes){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const g=await boot('boss-cast')
    await shot('queen-'+width+'x'+height)
    if(!before){
      // The field header and the battle window now occupy separate regions of the same stage.
      const locate='document.querySelector(".field-stage")'
      const boss=g.enemies.find(e=>isBoss(e.type))
      const visible=await run('document.body.innerText')
      assert.equal(visible.split(HOSTILE[boss.type].name).length-1,1,'single visible boss name')
      assert.equal(await run("document.querySelector('.boss-health').value"),boss.hp)
      const prohibited=g.allies.map(displayName).concat(g.enemies.map(e=>HOSTILE[e.type]?.name))
      const getWords=()=>run('('+canvasText.toString()+')()')
      const words=await getWords()
      assert.ok(words.every(w=>!prohibited.includes(w)),'canvas has no character names')
      const checkLayout='('+inspectLayout.toString()+')'
      assert.deepEqual(await run(checkLayout+'('+locate+')'),[],width+' real layout')
      for(const [key,value,label] of [['gold',g.gold,'金币'],['crystals',g.crystals,'蓝水晶']]){
        const info=await run("(()=>{const el=document.querySelector('[data-currency="+key+"]');return [el.innerText.trim(),el.getAttribute('aria-label'),el.title,!!el.querySelector('svg')]})()")
        assert.deepEqual(info,[String(value),label+'余额 '+value,info[2],true]);assert.ok(info[2].includes(label))
      }
      // Only the node clone carries the extreme values. Storage, currency and the earned mark stay untouched.
      await run("(()=>{const a="+locate+",clone=a.cloneNode(true);a.style.visibility='hidden';a.parentNode.append(clone);const art=a.querySelectorAll('canvas');clone.querySelectorAll('canvas').forEach((c,i)=>c.getContext('2d').drawImage(art[i],0,0));clone.dataset.stress='';for(const [i,n] of [...clone.querySelectorAll('.currency-resource strong')].entries())n.textContent=i?'765432':'987654';clone.querySelector('.boss-warning strong').textContent='王庭震荡';clone.querySelector('.boss-warning span').textContent="+JSON.stringify(longest.hint)+"})()")
      const stress=await run(checkLayout+'(document.querySelector("[data-stress]"))')
      assert.deepEqual(stress,[],width+' six-digit balances and longest hint')
      if(width===1710 || width===360)await shot('layout-stress-'+width+'x'+height)
      await run('document.querySelector("[data-stress]").remove();document.querySelector(".field-stage").style.visibility=""')
      if([1710,390].includes(width)){
        for(const side of ['ally','enemy']){
          const target=await run('('+bodyPoint.toString()+')('+JSON.stringify(side)+')')
          assert.ok(target,'visible and selectable '+side)
          await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:target.x,y:target.y})
          assert.ok((await getWords()).every(w=>!prohibited.includes(w)),'hover')
          if(width===390){
            await send('Emulation.setTouchEmulationEnabled',{enabled:true})
            await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x,y:target.y}]})
            await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
          }else for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:target.x,y:target.y,button:'left',clickCount:1})
          await wait('!!document.querySelector(".soldier-sheet h3")')
          const sheetName=await run("document.querySelector('.soldier-sheet h3').textContent")
          const unit=[...g.allies,...g.enemies].find(u=>u.id===target.id)
          assert.equal(sheetName,side==='ally'?displayName(unit):isBoss(unit.type)?'首领详情':HOSTILE[unit.type].name)
          assert.ok((await getWords()).every(w=>!prohibited.includes(w)),'selection')
          assert.equal(await run("!!document.querySelector('.soldier-sheet footer')"),false)
          if(side==='ally')await shot('inspect-'+width+'x'+height)
          await click('.scene-close')
        }
      }
    }
    data.push({width,height,seed:g.seed,time:g.waveTime,rng:await state('g.rng')})
  }
  if(!before){
    await send('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false})
    const camp=await boot('scout')
    await click('.scene-close')
    const campPoint=await run('('+bodyPoint.toString()+')("ally")')
    assert.ok(campPoint)
    const campWords=()=>run('('+canvasText.toString()+')()')
    const names=camp.allies.map(displayName)
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:campPoint.x,y:campPoint.y})
    assert.ok((await campWords()).every(w=>!names.includes(w)),'deployment hover')
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:campPoint.x,y:campPoint.y,button:'left',buttons:1,clickCount:1})
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:campPoint.x+14,y:campPoint.y+10,buttons:1})
    await wait('!!document.querySelector(".dragged-soldier")')
    assert.ok((await campWords()).every(w=>!names.includes(w)),'dragged corps has no name label')
    await shot('deployment-drag')
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:campPoint.x+14,y:campPoint.y+10,button:'left',clickCount:1})
    const hunt=await boot('hunt')
    assert.equal(hunt.trickUsed,false)
    await click('.trick-toggle');await wait('!!document.querySelector(".unit-picker")')
    const pick=await run('('+bodyPoint.toString()+')("ally")')
    assert.ok(pick)
    for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:pick.x,y:pick.y,button:'left',clickCount:1})
    assert.equal(await state('g.trickUsed'),true,'a real command was accepted')
    assert.equal(await run('!!document.querySelector(".soldier-sheet")'),false,'targeting wins over inspection')
    data.push({kind:'input',drag:campPoint.id,commandTarget:pick.id,doctrine:hunt.doctrine})
    for(const kind of ['guard','heal','damage']){
      const g=await boot(kind==='damage'?'late-field':kind)
      const count=g.combatLedger.enemyEvents.length
      const observation=await run(`(async()=>{
        const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState
        const control=document.querySelector('.field-controls button:last-child')
        control.click()
        const until=performance.now()+15000
        while(performance.now()<until && vm.game.phase==='battle'){
          await new Promise(requestAnimationFrame)
          const g=vm.game
          const event=g.combatLedger.enemyEvents.slice(${count}).find(e=>e.kind===${JSON.stringify(kind)} && e.amount>0 && g.waveTime-e.at>.14 && g.waveTime-e.at<.55)
          const hits=g.effects.filter(e=>e.type==='damage' && e.amount>0 && e.life>0 && e.life<e.maxLife-.08)
          const low=[...g.enemies,...g.allies].filter(u=>u.hp>0 && u.hp/u.maxHp<=.25)
          if(event || (${JSON.stringify(kind)}==='damage' && hits.length && low.length)){
            control.click()
            return {seed:g.seed,wave:g.wave,time:g.waveTime,event:event?{...event}:null,hits:hits.map(e=>e.amount),low:low.map(u=>u.id)}
          }
        }
      })()`)
      assert.ok(observation,'live '+kind)
      await pause(120)
      const painted=await run('('+canvasText.toString()+')()')
      if(kind==='damage')assert.ok(painted.some(t=>/^\d+$/.test(t)) && observation.low.length,'damage and critical HP coexist')
      if(kind==='heal')assert.ok(painted.some(t=>/^\+\d+$/.test(t)),'actual healing number '+JSON.stringify({observation,painted}))
      await shot('actual-'+kind)
      data.push({kind,...observation,painted})
    }
  }
  assert.deepEqual(errors,[])
})
await writeFile(new URL('audit.json',folder),JSON.stringify(data,null,2))
