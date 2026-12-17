import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {trainingPreview} from '../src/training.js'
import {arrangeCamp} from '../src/campArmy.js'
import {recruitLook} from '../src/recruitment.js'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const root=new URL('../output/fusion-review/',import.meta.url)
const records=[]
// A reproducible pair from the actual seeded recruit pools, with no assigned talents.
const game=E.createGame({seed:2})
const add=(type,pattern,grade)=>E.addUnit(game,type,'ally',1,{identity:{...recruitLook(pattern).design,pattern,grade}})
const leader=add('knight','high',0), donor=add('healer','pair',3)
arrangeCamp(game)
const base=E.snapshotGame(game), same=leader.talents[0].id
const incoming=donor.talents.find(t=>t.id.startsWith('all-') && t.id!==same).id
const foreign=donor.talents.find(t=>!t.id.startsWith('all-')).id
assert.ok(donor.talents.some(t=>t.id===same))
const fixtureUrl=new URL('../output/build-fixtures/a-a-before-legendary-reserve.json',import.meta.url)
// Both soldiers carry five rolled talents. Upgrade one through a legal promotion
// before testing the veteran-material confirmation in the profession workshop.
const crowded=E.createGame({seed:2})
const enlist=(type,pattern,grade)=>E.addUnit(crowded,type,'ally',1,{identity:{...recruitLook(pattern).design,pattern,grade}})
const veteran=enlist('knight','high',6), trainer=enlist('knight','high',0), priest=enlist('healer','pair',5)
const veteranSkill=trainer.talents[0].id
assert.ok(E.forgeUnit(crowded,veteran.id,trainer.id,'promote',{id:veteranSkill}))
assert.equal(veteran.talents.find(t=>t.id===veteranSkill).level,2)
assert.equal(veteran.talents.length,5)
assert.equal(priest.talents.length,5)
arrangeCamp(crowded)
const route=JSON.parse(await readFile(fixtureUrl))
const roster=E.restoreGame(route.snapshot)
assert.ok(E.deploy(roster) && roster.pendingRecruit?.unit.grade===4)
const full=E.snapshotGame(roster)
const empty=E.restoreGame(base)
for(const t of [...empty.allies[1].talents])assert.ok(E.forgetTalent(empty,donor.id,t.id,t.level))
const legends=E.createGame({seed:4})
for(const reserve of [false,true])E.addUnit(legends,'knight','ally',1,{reserve,identity:{...recruitLook('high').design,pattern:'high',grade:4}})
const ascension=E.snapshotGame(legends)
function core(g){
  const soldier=u=>[u.id,u.grade,u.level,u.talents,u.trainingXp,u.atk,u.heal,u.maxHp,u.locked,u.fusionJobs]
  return JSON.parse(JSON.stringify([g.gold,g.rng,g.allies.map(soldier),g.reserves.map(soldier),g.pendingRecruit?.unit.id ?? null,g.promotions]))
}

for(const [width,height] of [[1366,900],[1920,1080]]){
  const size=width+'x'+height,folder=new URL(size+'/',root)
  await mkdir(folder,{recursive:true})
  await withBrowser(folder,async({send,run,click,button,wait,state,shot,errors})=>{
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    async function resume(){
      await click('.deal-resume')
      await wait('!!document.querySelector(".scene-shell") && !document.querySelector(".joker-table")')
    }
    async function boot(save){
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(save))+')'})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    }
    async function reload(){await send('Page.reload');await resume()}
    async function panel(id){
      if(await run('document.querySelector(".scene-shell").dataset.desk')===id)return
      if(await run('!!document.querySelector(".scene-close")?.offsetWidth'))await click('.scene-close')
      await click('[data-tool='+id+']')
    }
    const actual=()=>state('('+core.toString()+')(g)')
    const selected=selector=>run('document.querySelector('+JSON.stringify(selector)+').getAttribute("aria-pressed")')
    const disabled=selector=>run('document.querySelector('+JSON.stringify(selector)+').disabled')
    async function workshop(){
      await panel('forge');await button('.forge-modes','双兵融合')
      await button('.forge-grid','刀兵')
      await wait('!!document.querySelector("[data-fusion-confirm]")')
    }
    async function capture(name){
      await wait('!document.querySelector(".toast-note")')
      const issues=await run(`(()=>{const root=document.querySelector('.new-recruit,.forge-bench,.soldier-sheet,.quick-promotion-confirm');
        const overflow=[...root.querySelectorAll('button')].filter(b=>b.offsetWidth && (b.scrollWidth>b.clientWidth+2 || b.scrollHeight>b.clientHeight+3)).map(b=>b.innerText);
        return {overflow,page:document.documentElement.scrollWidth>innerWidth}})()`)
      assert.deepEqual(issues,{overflow:[],page:false},size+' '+name+' '+JSON.stringify(issues))
      await shot(name)
    }
    // No scrollIntoView here. A complete first row and the separate dock must
    // coexist in the actual, ancestor-clipped viewport before any card is selected.
    async function firstScreen(){
      await wait('!document.querySelector(".toast-note")')
      const result=await run(`(()=>{
        const bench=document.querySelector('.forge-bench')
        const rect=el=>el.getBoundingClientRect()
        const visible=el=>{
          const r=rect(el)
          if(!r.height || r.top<0 || r.bottom>innerHeight || r.left<0 || r.right>innerWidth)return false
          for(let p=el.parentElement;p;p=p.parentElement){
            const style=getComputedStyle(p), b=rect(p)
            if(style.overflowY!=='visible' && (r.top<b.top+p.clientTop-1 || r.bottom>b.top+p.clientTop+p.clientHeight+1))return false
            if(style.overflowX!=='visible' && (r.left<b.left+p.clientLeft-1 || r.right>b.left+p.clientLeft+p.clientWidth+1))return false
          }
          return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }
        const cards=[...bench.querySelectorAll('[data-inherit]')]
        const choices=[...bench.querySelector('[data-inherit]').parentElement.children]
        const firstRow=choices.filter(el=>Math.abs(rect(el).top-rect(choices[0]).top)<1)
        const viewport=bench.querySelector('.forge-talent-viewport')
        const controls=[...bench.querySelectorAll('.forge-source,.forge-outcome,.outcome-deltas>div,.talent-choice>header>*,.forge-action-dock button,.forge-action-dock small')]
        return {
          visibleTalents:cards.filter(visible).length,totalTalents:cards.length,
          firstRow:firstRow.length,rowVisible:firstRow.every(visible),legalVisible:cards.some(el=>!el.disabled && visible(el)),
          hiddenControls:controls.filter(el=>!visible(el)).map(el=>el.innerText),
          scroll:[viewport.scrollTop,bench.querySelector('.forge-bench-scroll').scrollTop],
          dockTop:rect(bench.querySelector('.forge-action-dock')).top
        }
      })()`)
      assert.deepEqual(result.scroll,[0,0],size+' first screen already scrolled')
      assert.ok(result.firstRow>0 && result.rowVisible && result.legalVisible,JSON.stringify(result))
      assert.deepEqual(result.hiddenControls,[],JSON.stringify(result))
      return result
    }
    const report={size,workshop:[],placement:[],inspection:[],errors}
    await boot(base);await workshop()
    report.initial=await firstScreen()
    assert.equal(report.initial.visibleTalents,donor.talents.length)
    await shot('04-first-screen')
    // The first row's legal upgrade and its enabled confirm must both be hittable
    // without scrolling either pane after selecting the upgrade.
    await click('[data-inherit="'+same+'"]')
    assert.equal(await disabled('[data-fusion-confirm]'),false)
    await firstScreen()

    const highSave=E.snapshotGame(crowded)
    await boot(highSave);await workshop()
    report.fiveEach=await firstScreen()
    assert.equal(report.fiveEach.visibleTalents,5)
    await shot('05-five-talents')
    const common=priest.talents.find(t=>veteran.talents.some(u=>u.id===t.id)).id
    const fresh=priest.talents.find(t=>t.id.startsWith('all-') && !veteran.talents.some(u=>u.id===t.id)).id
    const illegal=priest.talents.find(t=>t.id.startsWith('priest-')).id
    assert.equal(await disabled('[data-inherit="'+illegal+'"]'),true)
    await click('[data-inherit="'+common+'"]')
    assert.equal(await disabled('[data-fusion-confirm]'),false)
    if(width===1366){
      // Exercise text reflow using the real selected talent's description.
      // Only narrow its text column, without scaling the viewport or changing copy.
      const wrapped=await run(`(()=>{
        const text=document.querySelector('.fusion-intent span')
        text.style.maxInlineSize='16em'
        const range=document.createRange();range.selectNodeContents(text)
        return new Set([...range.getClientRects()].map(r=>r.top)).size
      })()`)
      assert.ok(wrapped>=2,'expected a multiline talent description')
      await wait('document.querySelector(".forge-talent-cue")?.offsetHeight>0')
      await run("(()=>{const viewport=document.querySelector('.forge-talent-viewport');viewport.scrollTop=viewport.scrollHeight})()")
      await wait('document.querySelector(".forge-talent-cue.at-end")')
      const reflow=await run(`(()=>{
        const text=document.querySelector('.fusion-intent span'),r=text.getBoundingClientRect()
        const v=document.querySelector('.forge-talent-viewport').getBoundingClientRect()
        return {top:r.top,bottom:r.bottom,viewTop:v.top,viewBottom:v.bottom,
          hit:text.contains(document.elementFromPoint(r.left+5,r.bottom-4))}
      })()`)
      assert.ok(reflow.top>=reflow.viewTop && reflow.bottom<=reflow.viewBottom && reflow.hit,JSON.stringify(reflow))
      await run("document.querySelector('.fusion-intent span').style.removeProperty('max-inline-size')")
    }
    await click('[data-inherit="'+fresh+'"]')
    if(width===1366){
      const vp='.forge-talent-viewport'
      await wait('document.querySelector(".forge-talent-cue:not(.at-end)")?.offsetHeight>0')
      await shot('06-more-talents')
      const center=await run(`(()=>{const r=document.querySelector('${vp}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',...center,deltaX:0,deltaY:600})
      await wait('document.querySelector(".forge-talent-cue.at-end") && document.querySelector(".forge-talent-viewport").scrollTop>0')
      assert.equal(await run('document.querySelector(".forge-bench-scroll").scrollTop'),0)
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',...center,deltaX:0,deltaY:-600})
      await wait('document.querySelector(".forge-talent-cue:not(.at-end)") && document.querySelector(".forge-talent-viewport").scrollTop===0')
    }
    await click('[data-replace="'+veteranSkill+'"]')
    assert.ok(await disabled('[data-fusion-confirm]'))
    await run("document.querySelector('[data-approve-replace]').scrollIntoView({block:'nearest'})")
    await capture('07-veteran-confirmation')
    await click('[data-approve-replace]')
    assert.deepEqual(await actual(),core(highSave))
    const veteranExpected=E.restoreGame(highSave)
    assert.ok(E.forgeUnit(veteranExpected,veteran.id,priest.id,'profession',{id:fresh,replace:veteranSkill,confirmLevel:2}))
    await click('[data-fusion-confirm]');assert.deepEqual(await actual(),core(veteranExpected))
    for(const branch of ['replace','upgrade','skip','empty']){
      const snapshot=branch==='empty'?E.snapshotGame(empty):base
      await boot(snapshot);await workshop()
      assert.deepEqual(await actual(),core(snapshot))
      let choice={}
      if(branch==='empty'){
        assert.equal(await run('!!document.querySelector(".talent-choice")'),false)
      }else{
        assert.ok(await disabled('[data-fusion-confirm]'))
        assert.ok(await disabled('[data-inherit="'+foreign+'"]'))
        assert.ok(await run('document.querySelector(\'[data-inherit="'+foreign+'"]\').innerText.includes("职业体系不符")'))
        if(branch==='replace'){
          await click('[data-inherit="'+incoming+'"]');assert.ok(await disabled('[data-fusion-confirm]'))
          assert.equal(await selected('[data-replace="'+same+'"]'),'false')
          await click('[data-replace="'+same+'"]');assert.ok(await disabled('[data-fusion-confirm]'))
          await click('[data-approve-replace]');await capture('01-replace')
          assert.deepEqual(await actual(),core(snapshot))
          await click('.fusion-actions .secondary-button')
          assert.deepEqual(await actual(),core(snapshot))
          await workshop();assert.ok(await disabled('[data-fusion-confirm]'))
          await click('[data-inherit="'+incoming+'"]');await click('[data-replace="'+same+'"]');await click('[data-approve-replace]')
          choice={id:incoming,replace:same,confirmLevel:1}
        }else if(branch==='upgrade'){
          await click('[data-inherit="'+same+'"]');assert.equal(await run('!!document.querySelector("[data-replace]")'),false)
          choice={id:same}
        }else await click('[data-inherit-skip]')
      }
      assert.deepEqual(await actual(),core(snapshot))
      const expected=E.restoreGame(snapshot)
      assert.ok(E.forgeUnit(expected,leader.id,donor.id,'profession',choice))
      await click('[data-fusion-confirm]');await wait('!!document.querySelector(".forge-receipt")')
      assert.deepEqual(await actual(),core(expected))
      await reload();assert.deepEqual(await actual(),core(expected))
      report.workshop.push(branch)
    }

    await boot(base);await panel('orders');await click('.hand-options')
    const points=await run(`[${JSON.stringify(donor.id)},${JSON.stringify(leader.id)}].map(id=>{
      const b=document.querySelector('[data-soldier="'+id+'"]');b.scrollIntoView({block:'nearest'});
      const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}
    })`)
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...points[0],button:'left',clickCount:1})
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',...points[1],buttons:1})
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...points[1],button:'left',clickCount:1})
    assert.deepEqual(errors,[])
    await wait('!!document.querySelector(".quick-promotion-confirm [data-inherit-skip]")')
    assert.ok(await disabled('[data-fusion-confirm]'))
    await click('[data-inherit="'+same+'"]')
    assert.deepEqual(await actual(),core(base))
    await click('[data-fusion-confirm]')
    const drilled=E.restoreGame(base);assert.ok(E.drill(drilled,donor.id,leader.id,{id:same}))
    assert.deepEqual(await actual(),core(drilled));report.inspection.push('drag-and-upgrade')
    await boot(base);await panel('orders');await click('.hand-options');await click('[data-soldier="'+leader.id+'"]')
    await wait('!!document.querySelector(".squad-line .soldier-sheet [data-forget]")')
    await click('.squad-line [data-forget]');await button('.forget-prompt','取消')
    assert.deepEqual(await actual(),core(base));report.inspection.push('bench')
    await click('.scene-close')
    // Map observed hit areas back to viewport coordinates, then dispatch a physical pointer click.
    const point=await run(`(()=>{const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState,c=document.querySelector('.battle-canvas'),r=c.getBoundingClientRect(),v=vm.renderer.deploymentGeometry();
      const a=v.units.find(u=>u.id===${JSON.stringify(leader.id)});const x=r.left+v.left+(a.left+a.right)/2*v.scale,y=r.top+v.top+(a.top+a.bottom)/2*v.scale;
      return {x,y,hit:vm.renderer.pickUnit(x,y,'ally')===a.id && document.elementFromPoint(x,y)===c}})()`)
    assert.ok(point.hit)
    for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:point.x,y:point.y,button:'left',clickCount:1})
    await click('.soldier-sheet [data-forget]');await capture('02-field-forget')
    assert.deepEqual(await actual(),core(base))
    await click('.soldier-sheet [data-confirm-forget]')
    const forgotten=E.restoreGame(base);assert.ok(E.forgetTalent(forgotten,leader.id,same,1))
    assert.deepEqual(await actual(),core(forgotten))
    await reload();await panel('forge');await button('.forge-modes','军团名册')
    assert.ok(await run('document.querySelector(".soldier-sheet .talent-list").innerText.includes("0/1")'))
    await workshop();await click('[data-inherit="'+incoming+'"]')
    assert.equal(await disabled('[data-fusion-confirm]'),false)
    assert.equal(await run('!!document.querySelector("[data-replace]")'),false)
    report.inspection.push('field-confirm','roster-reload','workshop-empty-slot')

    await boot(ascension);await panel('forge');await button('.forge-modes','品质融合')
    const captain=legends.allies[0],material=legends.reserves[0]
    await click('[data-ascend-leader="'+captain.id+'"]');await click('[data-ascend-donor="'+material.id+'"]')
    const available=material.talents.find(t=>!captain.talents.some(old=>old.id===t.id))
    assert.ok(available)
    await click('[data-inherit="'+available.id+'"]')
    assert.equal(await run('!!document.querySelector("[data-replace]")'),false)
    const ascended=E.restoreGame(ascension);assert.ok(E.forgeUnit(ascended,captain.id,material.id,'ascend',{id:available.id}))
    await click('[data-fusion-confirm]');assert.deepEqual(await actual(),core(ascended))
    report.workshop.push('ascend-reserve-to-fifth-slot')

    for(const branch of ['skip','upgrade','replace-skill','reserve','replace','training']){
      const placement=['skip','upgrade','replace-skill'].includes(branch)?'fusion':branch
      const expected=E.restoreGame(full),unit=expected.pendingRecruit.unit
      const target=expected.allies.find(u=>placement==='replace'?!(u.locked||u.standard||u.command):placement==='fusion'?E.pendingMerge(expected,u.id):true)
      await boot(full);await panel('orders')
      await click('[data-placement='+placement+']')
      if(placement!=='reserve')await click('[data-recipient="'+target.id+'"]')
      let choice={skip:true}
      if(placement==='training'){
        const info=await run('document.querySelector(".placement-main").innerText')
        const reference=E.restoreGame(full)
        assert.ok(E.resolveRecruit(reference,unit.id,'training',target.id))
        const xp=reference.allies.find(u=>u.id===target.id).trainingXp-target.trainingXp
        const gain=trainingPreview(expected,target,xp)
        assert.ok(info.includes('经验 +'+xp+' · 攻击 +'+gain.atk+' · 生命 +'+gain.hp),info)
        await capture('training-growth')
      }
      if(placement==='fusion'){
        await click('[data-adjust-talents]')
        assert.ok(await disabled('[data-fusion-confirm]'))
        if(branch==='skip'){
          await click('[data-inherit-skip]')
          await click('.new-recruit .secondary-button');assert.deepEqual(await actual(),core(full))
          await click('[data-placement=fusion]');await click('[data-recipient="'+target.id+'"]');await click('[data-adjust-talents]');await click('[data-inherit-skip]')
        }else if(branch==='upgrade'){
          const same=unit.talents.find(t=>target.talents.some(old=>old.id===t.id))
          await click('[data-inherit="'+same.id+'"]');choice={id:same.id}
        }else{
          const fresh=unit.talents.find(t=>t.id.startsWith('all-') && !target.talents.some(old=>old.id===t.id))
          const old=target.talents[0]
          await click('[data-inherit="'+fresh.id+'"]');await click('[data-replace="'+old.id+'"]');await click('[data-approve-replace]')
          choice={id:fresh.id,replace:old.id,confirmLevel:old.level}
          await capture('03-full-company')
        }
      }
      assert.deepEqual(await actual(),core(full))
      assert.ok(E.resolveRecruit(expected,unit.id,placement,target?.id,choice))
      if(branch==='replace-skill' || branch==='reserve'){
        // Re-enter the same DOM handler before Vue's next render.
        await run('(()=>{const b=document.querySelector(".new-recruit .key-command");b.click();b.click()})()')
      }else await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit")')
      assert.deepEqual(await actual(),core(expected));await reload();assert.deepEqual(await actual(),core(expected))
      report.placement.push(branch)
    }
    assert.deepEqual(errors,[]);records.push(report);console.log(JSON.stringify(report))
  })
}
await writeFile(new URL('acceptance.json',root),JSON.stringify(records,null,2))
