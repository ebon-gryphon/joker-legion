import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {runBuildStrategy,replayBuild,BUILD_ROUTES} from './verify-builds.mjs'
import {snapshotGame,restoreGame,tick} from '../src/engine.js'
import {displayName} from '../src/soldierIdentity.js'
import {HOSTILE} from '../src/tactics.js'
import {isBoss} from '../src/bossRules.js'
import {withBrowser} from './ui-browser.mjs'

const baseline=process.argv.includes('--before')
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
// The historical screenshots use the pre-talent armies. Keep those intact and
// store these current-rule replays and any corresponding before shots together.
const root=new URL('../output/battle-density/desktop-table/',import.meta.url)
const folder=new URL(baseline?'before/':'after/',root)
await mkdir(folder,{recursive:true})
// Keep the pre-change wave endings and limits here so a clean checkout can
// detect a regression even without the optional before/ screenshot directory.
const cases=[
  {name:'crowd',build:2,seed:3,wave:28,time:9,crowdingLimit:2.72,
    ending:'ecec17468ebbfc4ae0c0be9b9fd15ff0bd3efb520c8599ef4a5f137ef17a442b'},
  {name:'melee',build:0,seed:4,wave:36,time:6,crowdingLimit:2.49,
    ending:'f49a76f4ffabbba46c300fb2a9ac01ef2664f1515a38d5080ecf364047ab784a'},
  {name:'mounted-boss',build:0,seed:6,wave:6,time:5.233333,crowdingLimit:2.09,
    ending:'f262c4e6ba24bb4ea452077f01a7702a62e6c406800298b7f68fb21306c65629'},
]
// Measure proximity between feet on the actual canvas using reference
// distances (50 × 38 scene pixels) independent of the separation solver.
function crowding(feet){
  let total=0
  for(let i=0;i<feet.length;i++)for(let j=0;j<i;j++){
    const [x,y]=feet[i],[otherX,otherY]=feet[j]
    total+=Math.max(0,1-Math.hypot((x-otherX)/50,(y-otherY)/38))
  }
  return total
}
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const records={frames:[],endings:[],errors:[]}
for(const entry of cases){
  const route=runBuildStrategy({...BUILD_ROUTES[entry.build],seed:entry.seed,mode:'endless',stopWave:entry.wave,runId:'density-'+entry.seed},{fixtures:false})
  replayBuild(route,{onTick:g=>{
    if(g.wave===entry.wave && g.phase==='battle' && Math.abs(g.waveTime-entry.time)<.001)entry.save=snapshotGame(g)
  }})
  assert.ok(entry.save,entry.name+' reachable checkpoint')
  entry.hash=digest(entry.save)
  const untouched=restoreGame(entry.save)
  while(untouched.phase==='battle')tick(untouched,.25)
  assert.equal(digest(snapshotGame(untouched)),entry.ending,entry.name+' engine-only ending')
}
assert.ok(cases[0].save.enemies.length>=12)
assert.ok(cases[1].save.allies.filter(u=>u.type==='knight').length>=3)
assert.ok(cases[2].save.bossTelegraph && cases[2].save.allies.some(u=>u.jobId==='cavalry'))

// Observe a complete animation frame from the live canvases; keep the game paused on the earned tick.
async function paintedFrame(){
  const display=document.querySelector('.battle-canvas')
  const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState
  const proto=CanvasRenderingContext2D.prototype,rect=proto.fillRect,text=proto.fillText
  const feet=[],bars=[],names=[],critical=[]
  let allyMarks=0,enemyMarks=0
  await new Promise(resolve=>requestAnimationFrame(()=>{
    proto.fillRect=function(x,y,w,h){
      if(this.canvas!==display && !this.canvas.isConnected){
        if(this.fillStyle==='#12131f')feet.push([x+w/2,y+1])
        if(this.fillStyle==='#3f293b')bars.push([x+w/2,y,w])
        if(this.fillStyle==='#fff0c2')critical.push([x,y])
        if(this.fillStyle==='#9ddae3')allyMarks++
        if(this.fillStyle==='#e1a49a')enemyMarks++
      }
      return rect.apply(this,arguments)
    }
    proto.fillText=function(label,x,y){
      if(this.canvas===display)names.push({label,x,y,half:this.measureText(label).width/2,height:parseFloat(this.font.match(/[\d.]+px/)[0])})
      return text.apply(this,arguments)
    }
    requestAnimationFrame(()=>{proto.fillRect=rect;proto.fillText=text;resolve()})
  }))
  const geom=vm.renderer.deploymentGeometry()
  const hud=[...document.querySelectorAll('.field-head,.boss-warning,.bell-alert')].map(el=>el.getBoundingClientRect().toJSON())
  return {feet,bars,names,critical,allyMarks,enemyMarks,hud,scale:geom.scale,left:geom.left,top:geom.top}
}

await withBrowser(folder,async ({send,run,wait,click,button,state,shot,errors,pause})=>{
  await send('Runtime.enable');await send('Page.enable')
  async function open(entry){
    const data=JSON.stringify({...entry.save,handSelection:'manual'})
    const script=await send('Page.addScriptToEvaluateOnNewDocument',{
      source:'localStorage.clear();sessionStorage.clear();localStorage.setItem("joker.legion.demo.v1.endless",'+JSON.stringify(data)+')',
    })
    await send('Page.navigate',{url});await wait('!!document.querySelector(".deal-resume")')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.identifier})
    await click('.deal-resume');await wait('document.querySelector(".scene-shell")?.dataset.phase==="battle"')
    assert.equal(await state('g.rng'),entry.save.rng)
  }
  for(const [width,height] of [[1366,900],[390,844],[844,390]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    for(const entry of cases){
      await open(entry);await run('document.fonts.ready');await pause(450)
      const frame=await run('('+paintedFrame.toString()+')()')
      const live=[...entry.save.allies,...entry.save.enemies].filter(u=>u.hp>0 && !u.dead)
      assert.equal(frame.feet.length,live.length,'all living bodies painted once')
      assert.ok(frame.bars.length>=entry.save.allies.filter(u=>u.hp>0).length)
      if(entry.save.bossTelegraph)assert.ok(await run('!!document.querySelector(".boss-warning")?.offsetWidth'))
      const allies=live.filter(u=>u.side==='ally')
      if(!baseline)assert.ok(frame.names.every(n=>!allies.some(u=>displayName(u)===n.label)),'no permanent soldier labels')
      if(!baseline){
        assert.ok(crowding(frame.feet)<entry.crowdingLimit,entry.name+' rendered crowding')
        assert.ok(frame.allyMarks && frame.enemyMarks,'both allegiance marks painted')
        assert.ok(frame.feet.every((p,i)=>i===0 || p[1]>=frame.feet[i-1][1]),'painted in foot depth order')
        for(const cap of frame.critical)assert.ok(frame.bars.some(([x,y,w])=>Math.abs(x-w/2-3-cap[0])<=2 && Math.abs(y-2-cap[1])<=2))
        const marked=live.filter(u=>u.hp/u.maxHp<=.25).length
        if(marked)assert.ok(frame.critical.length,'low HP distinguished')
        const boss=live.find(u=>isBoss(u.type))
        if(boss){
          assert.equal(await run("document.querySelector('.wave-heading h1').textContent"),HOSTILE[boss.type].name)
          assert.equal(await run("document.querySelector('.boss-health').value"),boss.hp)
          assert.ok(!frame.names.some(n=>n.label===HOSTILE[boss.type].name),'no duplicate boss label')

        }
      }
      const size=width+'x'+height
      await shot(entry.name+'-'+size)
      records.frames.push({name:entry.name,size,seed:entry.seed,wave:entry.wave,time:entry.save.waveTime,snapshot:entry.hash,...frame})
      // Exercise each actual targeting pass, without advancing the battle or changing the army.
      const picks=await run(`(()=>{
        const vm=document.querySelector('.scene-shell').__vueParentComponent.setupState
        const c=document.querySelector('.battle-canvas').getBoundingClientRect(),r=vm.renderer
        return ['ally','enemy'].map(side=>{
          r.render(vm.game,{compactTable:vm.desktopTable,targetSide:side,time:1,paused:true,reducedMotion:true})
          const g=r.deploymentGeometry()
          return g.units.map(b=>{
            const x=(b.left+b.right)/2,y=(b.top+b.bottom)/2
            const expected=g.units.findLast(v=>x>=v.left && x<=v.right && y>=v.top && y<=v.bottom)
            const hit=r.pickUnit(c.left+g.left+x*g.scale,c.top+g.top+y*g.scale,side)
            return {bounds:b,hit,expected:expected.id}
          })
        })
      })()`)
      assert.deepEqual(picks.map(side=>side.length),[allies.length,live.length-allies.length],'every living target has a picking area')
      assert.ok(picks.flat().every(p=>p.hit===p.expected),'picks use the topmost painted target')
      records.frames.at(-1).targeting=digest(picks)
      console.log(size,entry.name,frame.feet.length,'units',frame.bars.length,'bars')
    }
  }
  // Run the same real battle clock and player controls at both speeds.
  for(const entry of cases)for(const fast of [false,true]){
    await open(entry)
    if(fast){
      await click('.scene-menu-key');await click('.presentation-switch');await click('.scene-close')
      await click('.field-controls [aria-label*="倍速"]')
    }
    await button('.field-controls','继续')
    for(let i=0;i<150 && await state('g.phase')==='battle';i++)await pause(500)
    assert.notEqual(await state('g.phase'),'battle')
    const snapshot=await run(`(async()=>{const {snapshotGame}=await import('/src/engine.js');return snapshotGame(document.querySelector('.scene-shell').__vueParentComponent.setupState.game)})()`)
    records.endings.push({name:entry.name,fast,phase:snapshot.phase,rng:snapshot.rng,life:snapshot.baseHp,snapshot:digest(snapshot)})
  }
  for(const entry of cases){
    const [normal,fast]=records.endings.filter(e=>e.name===entry.name)
    assert.equal(normal.snapshot,fast.snapshot,entry.name+' playback modes')
    assert.equal(normal.snapshot,entry.ending,entry.name+' pre-change wave ending')
  }
  assert.deepEqual(errors,[])
})
if(!baseline){
  let before
  try {before=JSON.parse(await readFile(new URL('before/report.json',root),'utf8'))} catch(e){if(e.code!=='ENOENT')throw e}
  if(before){
    assert.deepEqual(records.endings,before.endings,'full final snapshots including RNG')
    assert.deepEqual(records.frames.map(f=>[f.snapshot,f.targeting]),before.frames.map(f=>[f.snapshot,f.targeting]))
    for(const frame of records.frames){
      const old=before.frames.find(f=>f.name===frame.name && f.size===frame.size)
      frame.crowding={before:crowding(old.feet),after:crowding(frame.feet)}
    }
    for(const frame of records.frames){
      assert.ok(frame.crowding.after<frame.crowding.before,frame.name+' '+frame.size+' painted crowding')
    }
  }
}
await writeFile(new URL('report.json',folder),JSON.stringify(records,null,2))
if(!baseline && records.frames.every(f=>f.crowding)){
  const titles={crowd:'普通敌军集群',melee:'友军近战', 'mounted-boss':'骑兵与首领'}
  const sections=cases.map(entry=>{
    const pairs=records.frames.filter(f=>f.name===entry.name).map(f=>{
      const views=['before','after'].map((phase,i)=>{
        const path=phase+'/'+f.name+'-'+f.size+'.png'
        return '<figure><figcaption>'+['修改前','修改后'][i]+'</figcaption><a href="'+path+'"><img loading="lazy" src="'+path+'" alt="'+titles[f.name]+' '+f.size+' '+['修改前','修改后'][i]+'"></a></figure>'
      }).join('')
      return '<h3>'+f.size+'</h3><div>'+views+'</div>'
    }).join('')
    return '<section><h2>'+titles[entry.name]+' · 种子 '+entry.seed+' · 第 '+entry.wave+' 波 · '+entry.save.waveTime.toFixed(2)+' 秒</h2>'+pairs+'</section>'
  }).join('')
  await writeFile(new URL('index.html',root),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小丑军团 · 实战对照</title><style>*{box-sizing:border-box}body{margin:24px;background:#211b20;color:#eee1d2;font:16px system-ui}h1,h2{font-family:serif}section{border-top:1px solid #75555b}section>div{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}figcaption{margin:4px 0}img{max-width:100%;max-height:72vh;display:block}@media(max-width:640px){section>div{grid-template-columns:1fr}}</style><h1>高密度交战实机对照</h1><p>左右两张来自同一交战时刻。点图查看原始尺寸。</p>'+sections+'</html>')
}
