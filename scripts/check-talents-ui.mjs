import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'

const folder=new URL('../output/talent-review/',import.meta.url)
await mkdir(folder,{recursive:true})
await withBrowser(folder,async({send,run,wait,click,button,state,shot,errors,pause})=>{
  await send('Runtime.enable');await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false})
  await send('Page.navigate',{url:process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'})
  await click('.cover-start');await click('.deal-seed input');await send('Input.insertText',{text:'4'});await click('.intro-start')
  const visible=s=>run('!!document.querySelector('+JSON.stringify(s)+')?.offsetWidth')
  const panel=async name=>{
    if(await run('document.querySelector(".scene-shell").dataset.desk')===name)return
    if(await visible('.scene-close'))await click('.scene-close')
    await click('[data-tool='+name+']')
  }
  await wait('!!document.querySelector(".scene-shell") && !document.querySelector(".joker-table")')
  if(await visible('.tutorial-coach'))await button('.tutorial-coach','结束引导')
  await panel('orders')
  const record={seed:await state('g.seed'),waves:[],errors}
  assert.equal(String(record.seed),'4')
  let leadId
  for(let wave=1;wave<=3;wave++){
    await panel('orders')
    if(wave===2){
      await panel('forge');await button('.forge-modes','军团名册');await click('.forge-members button')
      await shot('02-talent-sheet')
      const before=await state('g.allies[0]')
      await click('.soldier-sheet [data-forget]');assert.deepEqual(await state('g.allies[0]'),before)
      await click('.soldier-sheet [data-confirm-forget]');assert.equal(await state('g.allies[0].talents.length'),before.talents.length-1)
      leadId=before.id;record.forgot=before.talents[0]
      await panel('orders')
    }
    for(let hand=0;hand<3;hand++){
      await click('.playing-card:not(:disabled)');await click('.deploy-button')
      if(wave===1 && hand===0){
        await wait('!!document.querySelector(".hand-section .talent-list .talent")')
        record.first=await state('g.lastDeploy.talents');await shot('01-first-recruit')
      }
      if(await state('!!g.pendingRecruit')){
        if(!record.fusion){
          const pending=await state('g.pendingRecruit.unit')
          await shot('03-pending')
          await send('Page.reload');await click('.deal-resume');await panel('orders')
          assert.deepEqual(await state('g.pendingRecruit.unit'),pending)
          await click('[data-placement=fusion]');await click('[data-recipient="'+leadId+'"]');await click('[data-adjust-talents]')
          const before=await state('g.allies.find(u=>u.id==='+JSON.stringify(leadId)+')')
          const id=await run('document.querySelector(".new-recruit [data-inherit]:enabled")?.dataset.inherit')
          assert.ok(id);await click('[data-inherit="'+id+'"]')
          await shot('04-fusion-preview');await click('.new-recruit .key-command')
          const after=await state('g.allies.find(u=>u.id==='+JSON.stringify(leadId)+')')
          assert.ok(after.trainingXp>before.trainingXp && after.maxHp>before.maxHp && after.atk>before.atk)
          assert.ok(after.talents.some(t=>t.id===id));assert.equal(await state('g.allies.length'),5)
          record.fusion={id,from:[before.trainingXp,before.atk,before.maxHp],to:[after.trainingXp,after.atk,after.maxHp]}
        }else{
          await click('[data-placement=training]');await click('[data-recipient][data-recommended=true]');await click('.new-recruit .key-command')
        }
      }
    }
    if(await visible('.scene-close'))await click('.scene-close')
    await click('.field-advance');await pause(300)
    assert.equal(await state('g.phase'),'battle')
    if(wave===1 && await visible('button[aria-label*="倍速，点击切换"]'))await click('button[aria-label*="倍速，点击切换"]')
    for(let i=0;i<400 && await state('g.phase')==='battle';i++){
      assert.equal(await visible('.new-recruit'),false);await pause(100)
    }
    assert.equal(await state('g.phase'),'shop')
    record.waves.push(await state('({wave:g.wave,duration:g.waveTime,life:g.baseHp,kills:g.waveKills,talents:g.lastCombatReport.talentEvents || []})'))
    if(wave===3){await shot('05-third-report');break}
    await click('.wave-victory>button');await click('.reward-card:not(:disabled)');await click('.field-advance')
  }
  assert.ok(record.waves[0].talents.length);assert.deepEqual(errors,[])
  await writeFile(new URL('acceptance.json',folder),JSON.stringify(record,null,2))
  console.log(JSON.stringify(record))
})
