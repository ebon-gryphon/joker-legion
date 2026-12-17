import assert from 'node:assert/strict'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {BUILD_ROUTES, replayBuild, runBuildStrategy} from './verify-builds.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const root=new URL('../output/ui-review/',import.meta.url)
const fixture=name=>readFile(new URL('../output/endless/'+name+'.json',import.meta.url),'utf8').then(JSON.parse)
const route=runBuildStrategy({...BUILD_ROUTES[0],runId:'interface-review-seed4'},{fixtures:false})
const checkpoints={}
replayBuild(route,{onAction({before,action}) {
  const key=action.params.kind || action.type
  if(!checkpoints[key])checkpoints[key]={before,action}
  if(action.type==='deploy' && action.params.expectedKey==='flushFive')checkpoints.score ??= {before,action}
}})
const endings = [
  route.finalSnapshot,
  ...[60, 5].map(stopWave => runBuildStrategy({
    ...BUILD_ROUTES[2], mode:'endless', stopWave, runId:'interface-ending-'+stopWave,
  }, {fixtures:false}).finalSnapshot),
]
assert.deepEqual(endings.map(save => save.phase), ['won','lost','retired'])
const rows=[]
const layoutChecks=[]
for(const [width,height] of [[1366,900],[1920,1080],[390,844],[360,740],[844,390],[768,1024]]) {
  const desktop = width >= 1000
  const size=width+'x'+height
  const folder=new URL(size+'/',root)
  await mkdir(folder,{recursive:true})
  await withBrowser(folder,async ({send,run,wait,click,button,state,shot,errors,pause})=>{
    await send('Runtime.enable');await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    async function boot(save) {
      const key='joker.legion.demo.v1'+(save?.mode==='endless'?'.endless':'')
      const source='localStorage.clear();sessionStorage.clear();'+(save?'localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify({...save,handSelection:"manual"}))+')':'')
      const install=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url});await wait('!!document.querySelector(".cover-start")')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:install.identifier})
      if(save){await click('.deal-resume');await wait('!document.querySelector(".joker-table")')}
    }
    async function capture(id,label,scope) {
      await wait('!!document.querySelector('+JSON.stringify(scope)+')?.getClientRects().length')
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      await pause(160)
      const audit=await run('('+inspectLayout.toString()+')('+JSON.stringify(scope)+')')
      assert.equal(audit.pageOverflow,false,id+' horizontal page overflow')
      assert.equal(audit.overflows.length,0,id+' overflowing text '+JSON.stringify(audit.overflows))
      assert.equal(audit.covered.length,0,id+' covered controls '+JSON.stringify(audit.covered))
      assert.equal(audit.undersized.length,0,id+' small type '+JSON.stringify(audit.undersized))
      await shot(id);rows.push({size,id,label,...audit});console.log(size,id,label)
    }
    async function checkMarket(afterPurchase = false) {
      const market = await run('('+measureMarket.toString()+')()')
      assert.ok(!market.overflow, size+' market overflows')
      assert.ok(market.buttons.some(b => b.status==='暂不可购'), size+' needs an unaffordable offer')
      assert.ok(market.buttons.some(b => b.status===(afterPurchase?'已售出':'购买')))
      if(desktop) {
        assert.equal(market.columns,3)
        const [first]=market.buttons
        assert.ok(market.buttons.every(b=>Math.abs(b.top-first.top)<1 && Math.abs(b.width-first.width)<1), 'unaligned shop buttons')
      } else if(width<=390) assert.equal(market.columns,1)
      for (const b of market.buttons) {
        assert.equal(b.disabled, b.status!=='购买', b.status)
        assert.ok(b.ariaLabel && (!b.disabled || b.reason), 'missing purchase label or disabled reason')
        assert.ok(b.fits && b.lines.every(count => count===1), 'broken purchase text '+JSON.stringify(b))
        assert.ok(b.status==='已售出' ? b.lines.length===1 : b.lines.length===2 && b.priceBelow, b.status)
      }
      layoutChecks.push({size,market:afterPurchase?'after purchase':'first shelf',...market})
    }

    async function checkEnding(save) {
      await boot(save)
      await wait('!!document.querySelector(".legacy-result strong")')
      assert.equal(await state('g.phase'),save.phase)
      await run('document.fonts.ready')
      const measure=()=>run('('+measureResult.toString()+')()')
      // Measure before even focusing an action. Generic audit skips clipped scrollport children.
      const first=await measure()
      assert.equal(first.scrollTop,0,size+' result must open at the top')
      function checkActions(view) {
        assert.equal(view.buttons.length,2)
        for (const b of view.buttons) {
          assert.ok(b.height>0 && b.top>=0 && b.bottom<=view.viewportHeight && b.hit, size+' '+save.phase+' '+JSON.stringify(b))
        }
        assert.ok(view.separate && !view.overflow, size+' result content and footer must fit without overlap')
      }
      checkActions(first)
      if(desktop) {
        assert.ok(first.summaryVisible,size+' result summary must fit before scrolling')
        const id={won:'22-result',lost:'22b-loss',retired:'22c-retired'}[save.phase]
        await capture(id,{won:'胜利、军团成果与红水晶',lost:'失守结算',retired:'无尽归营结算'}[save.phase],'.result-modal')
      }
      await click('.result-content .field-report>summary')
      await wait('document.querySelector(".result-content .field-report").open')
      checkActions(await measure())
      // Scroll the report itself to both ends using the keyboard. The footer stays outside it.
      for(const key of ['End','Home']){
        await run('document.querySelector(".result-content").focus({preventScroll:true})')
        // Wait for Chrome to finish this keyboard scroll before reversing direction.
        const stopped=run(`new Promise(resolve=>{
          const p=document.querySelector('.result-content')
          const finish=ok=>{clearTimeout(timer);p.removeEventListener('scrollend',end);resolve(ok)}
          const timer=setTimeout(()=>finish(false),4000)
          function end(){
            const target=${key==='End'?'p.scrollHeight-p.clientHeight':'0'}
            if(Math.abs(p.scrollTop-target)<=1) finish(true)
          }
          p.addEventListener('scrollend',end)
          end()
        })`)
        for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:key==='End'?35:36})
        assert.ok(await stopped,size+' '+save.phase+' '+key+' must scroll the report')
        const view=await measure()
        assert.ok(Math.abs(view.scrollTop-(key==='End'?view.scrollLimit:0))<=1,
          size+' '+save.phase+' '+key+' scroll offset '+view.scrollTop+' / '+view.scrollLimit)
        checkActions(view)
      }
      assert.equal(await state('g.rng'),save.rng)
      layoutChecks.push({size,phase:save.phase,first,expandedReportScrollable:true})
    }

    if (!desktop) {
      await boot(checkpoints.reward.before)
      await click('.wave-victory>button');await click('.reward-card:not(:disabled)')
      await checkMarket();await click('.purchase-button:enabled');await checkMarket(true)
      for(const save of endings) await checkEnding(save)
      assert.deepEqual(errors,[])
      console.log(size,'market and all three endings passed')
      return
    }
    const escape=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape'})}
    const tool=async id=>{await click('.scene-close');await click('[data-tool='+id+']')}
    await boot()
    await capture('01-cover','封面','.cover-menu')
    await click('.cover-score')
    const volume='.settings-volume input'
    await click(volume);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowLeft',code:'ArrowLeft'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowLeft',code:'ArrowLeft'})
    assert.ok(await run('Number(document.querySelector(".settings-volume input").value)<100'))
    await capture('02-settings','演出与声音','.settings-modal');await escape()
    await click('.legacy-open');await capture('03-inheritance','军团传承','.legacy-grid');await escape()
    await click('.cover-start');await click('[data-actor=mirror]');await click('[data-mode=endless]')
    await capture('04-casting','军略、难度与每日入口','.casting-stage')
    await click('.daily-record summary');await capture('04b-daily-record','每日成绩与空状态','.daily-record')
    await click('.daily-deal');await wait('!document.querySelector(".joker-table")')
    assert.ok((await state('g.seed')).startsWith('daily-'))
    await capture('05-daily','每日同局开营','.field-head')
    await boot(checkpoints.print.before)
    await tool('press')
    const printing=checkpoints.print.action.params
    const cards=checkpoints.print.before.hand
    const index=id=>cards.findIndex(c=>c.id===id)+1
    await click('.press-hand button:nth-child('+index(printing.source.id)+')')
    for(const card of printing.targets)await click('.press-hand button:nth-child('+index(card.id)+')')
    await capture('06-print','牌匠改印预览','.inline-press')
    const gold=await state('g.gold');await click('.press-pay button')
    assert.equal(await state('g.gold'),checkpoints.print.action.after.gold);assert.ok(await state('g.gold')<gold)
    await boot((checkpoints.score || checkpoints.deploy).before)
    await capture('07-hand','出牌征兵与计分','.hand-section')
    await click('.score-detail-toggle');await capture('08-score','逐项计分明细','.score-details')
    await click('.score-detail-toggle');await click('.deploy-button')
    assert.equal(await state('g.lastDeploy.score'),(checkpoints.score || checkpoints.deploy).action.params.expectedScore)
    await boot(checkpoints.profession.before);await tool('forge')
    await button('.forge-modes','双兵融合');await click('.forge-tile.ready')
    await capture('09-fusion','双兵融合与材料流向','.forge-bench')
    const units=await state('g.allies.length');if(await run('!!document.querySelector("[data-inherit-skip]")'))await click('[data-inherit-skip]');await click('.forge-commit .key-command')
    assert.equal(await state('g.allies.length'),units-1)
    await boot(checkpoints.promote.before);await tool('forge');await button('.forge-modes','同兵升星');await click('.forge-tile.ready')
    await capture('10-promote','同兵升星与继承预览','.forge-bench')
    await boot(await fixture('scout'));await click('.scene-close')
    await capture('11-deployment','战前部署','.scene-tools')
    await click('[data-tool=brief]');await click('.formation-list button:nth-child(2)')
    await capture('12-intel','军情与阵型','.brief-body')
    await click('.brief-guide-link');await capture('13-enemies','敌军图鉴','#brief-title')
    await click('.scene-menu-key');await button('.menu-actions','玩法指南')
    await capture('14-manual','玩法手册','.help-modal');await escape()
    await button('.menu-actions','军团图鉴');await capture('15-codex','军团图鉴','.codex-modal');await escape()
    await button('.menu-actions','玩法指南');await button('.help-modal','十二种牌型')
    await capture('16-book','牌型图鉴','.poker-modal')
    await boot(await fixture('guard'));await button('.field-controls','继续')
    await wait('document.querySelector(".scene-shell").__vueParentComponent.setupState.game.waveTime>0.25')
    await capture('17-battle','普通交战','.field-head')
    await boot(await fixture('boss-cast'));await capture('18-boss','首领技能预警','.field-head')
    await boot(checkpoints.reward.before)
    await capture('19-report','守波战报','.wave-victory');await click('.wave-victory .field-report>summary');await click('.soldier-contributions>summary');await capture('19b-ledger','逐名贡献','.personal-report')
    await click('.wave-victory>button');await capture('20-reward','免费三选一','.reward-grid')
    await click('.reward-card:not(:disabled)');await checkMarket();await capture('21-market','蓝晶货架','.field-market')
    const balance=await state('g.crystals')
    await click('.purchase-button:enabled')
    assert.ok(await state('g.crystals')<balance);assert.ok((await state('g.soldShop')).length)
    await checkMarket(true);await capture('21a-sold','购买后库存与售罄状态','.field-market')
    const spent=await state('g.crystals')
    if(await run('!document.querySelector(".market-reroll button").disabled')){
      await click('.market-reroll button');assert.ok(await state('g.crystals')<spent)
    }
    await click('.scene-menu-key');await button('.menu-actions','战报与本地历史');await capture('21b-history','本地战报与历史选择','.battle-history-tools')
    await checkEnding(endings[0])
    await button('.result-modal','再开一局');await click('.legacy-open')
    await click('[data-legacy-node=treasury]');await wait('document.querySelector("[data-legacy-node=treasury]").dataset.level==="1"')
    await capture('23-upgrade','购买后的传承节点','.legacy-grid')
    for(const save of endings.slice(1)) await checkEnding(save)
    assert.deepEqual(errors,[])
  })
}
await writeFile(new URL('layout-regression.json',root),JSON.stringify(layoutChecks,null,2))
await writeFile(new URL('inspection.json',root),JSON.stringify(rows,null,2))
await writeFile(new URL('index.html',root),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>小丑军团 · 界面验收</title><style>body{background:#211b20;color:#eee1d2;font:16px system-ui;margin:4vw}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}a{color:inherit;text-decoration:none}img{display:block;width:100%;margin-bottom:4px}h2{border-bottom:1px solid #78545e;padding-bottom:12px}</style><h1>小丑军团 · 界面验收</h1>'+['1366x900','1920x1080'].map(size=>'<h2>'+size+'</h2><main>'+rows.filter(r=>r.size===size).map(r=>'<a href="'+size+'/'+r.id+'.png"><img loading="lazy" src="'+size+'/'+r.id+'.png" alt="'+r.label+'">'+r.label+'</a>').join('')+'</main>').join('')+'</html>')

function inspectLayout(scope) {
  const box=document.querySelector(scope)
  const leaves=[...box.querySelectorAll('b,strong,span,small,button,p,summary')].filter(e=>e.getClientRects().length&&!e.children.length&&e.textContent.trim())
  const overflows=leaves.filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2 && getComputedStyle(e).overflowX==='hidden').map(e=>e.textContent.slice(0,40))
  const sizes=leaves.map(e=>parseFloat(getComputedStyle(e).fontSize))
  const undersized=leaves.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(e=>[e.closest('[class]')?.className,e.tagName,e.textContent.slice(0,22)])
  const covered=[]
  let checked=0
  for(const e of box.querySelectorAll('button,select,input,summary')){
    if(!e.checkVisibility() || e.closest('[inert]') || e.disabled)continue
    const rect=e.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2
    if(!rect.width || !rect.height || x<0 || x>=innerWidth || y<0 || y>=innerHeight)continue
    // Offscreen content in a scrollport remains accessible by scrolling that port.
    let clipped=false
    for(let parent=e.parentElement;parent;parent=parent.parentElement){
      const css=getComputedStyle(parent),r=parent.getBoundingClientRect()
      if((css.overflowX!=='visible' && (x<r.left || x>=r.right)) || (css.overflowY!=='visible' && (y<r.top || y>=r.bottom))){clipped=true;break}
    }
    if(clipped)continue
    checked++
    if(!e.contains(document.elementFromPoint(x,y)))covered.push(e.getAttribute('aria-label') || e.textContent.trim().slice(0,32))
  }
  return {undersized,checked,covered,pageOverflow:document.documentElement.scrollWidth>innerWidth+1,overflows,smallestText:sizes.length?Math.min(...sizes):null}
}

function measureResult() {
  const modal=document.querySelector('.result-modal')
  const content=modal.querySelector('.result-content'), body=content.getBoundingClientRect()
  const footer=modal.querySelector('.result-actions').getBoundingClientRect()
  const buttons=[...modal.querySelectorAll('.modal-button-row button')].map(b=>{
    const {top,bottom,left,width,height}=b.getBoundingClientRect()
    return {label:b.innerText,top,bottom,height,hit:b.contains(document.elementFromPoint(left+width/2,top+height/2))}
  })
  const summaryVisible=['#result-title','.result-resources','.result-ledger>summary','.legacy-result'].every(selector=>{
    const r=modal.querySelector(selector).getBoundingClientRect()
    return r.top>=body.top && r.bottom<=body.bottom
  })
  return {buttons,viewportHeight:window.innerHeight,scrollTop:content.scrollTop,scrollLimit:content.scrollHeight-content.clientHeight,summaryVisible,separate:body.bottom<=footer.top && footer.bottom<=innerHeight,
    overflow:content.scrollWidth>content.clientWidth+1 || modal.scrollWidth>modal.clientWidth+1 || document.documentElement.scrollWidth>innerWidth+1}
}

function measureMarket() {
  const market=document.querySelector('.field-market')
  const buttons=[...market.querySelectorAll('.purchase-button')].map(b=>{
    const [status,price]=b.children
    const bounds=b.getBoundingClientRect(), card=b.closest('.stall-item').getBoundingClientRect()
    // Text ranges give the actual rendered lines, including CJK glyphs broken inside a word.
    const fragments=[...b.children].map(label=>{
      const range=document.createRange()
      range.selectNodeContents(label)
      return [...range.getClientRects()]
    })
    return {status:status.textContent.trim(),price:price?.textContent.trim(),disabled:b.disabled,top:bounds.top,width:bounds.width,
      ariaLabel:b.getAttribute('aria-label'),reason:document.getElementById(b.getAttribute('aria-describedby'))?.textContent,
      lines:fragments.map(rects=>rects.length),priceBelow:!!price && fragments[1][0].top>=fragments[0][0].bottom,
      fits:bounds.left>=card.left && bounds.right<=card.right && fragments.flat().every(r=>r.left>=bounds.left && r.right<=bounds.right)}
  })
  const columns=getComputedStyle(market.querySelector('.stall-grid')).gridTemplateColumns.split(' ').length
  return {buttons,columns,overflow:market.scrollWidth>market.clientWidth+1 || document.documentElement.scrollWidth>innerWidth+1}
}
