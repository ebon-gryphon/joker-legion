import test from 'node:test'
import assert from 'node:assert/strict'
import {CAMP_AREA} from './formation.js'
import {unitPaintSize} from './fieldReadability.js'
import {tableCamera,tableUnitSize} from './tableCamera.js'
import {createGame,selectCard,deploy,beginBattle,tick,snapshotGame} from './engine.js'

test('the desktop projection preserves the drag floor and enlarged camp silhouettes',()=>{
  const {left,right,top,bottom}=CAMP_AREA
  const units=[{x:left,y:top,type:'knight',jobId:'cavalry',hp:40},
    {x:right,y:bottom,type:'archer',hp:10}]
  for(const [width,height] of [[446,430],[628,712]]){
    const frame=tableCamera(width,height,true,units)
    for(const unit of units){
      const size=tableUnitSize(unit,true,units.length)
      assert.equal(size.width,Math.round(unitPaintSize(unit).width*1.7))
      const x=frame.left+frame.scale*unit.x
      const y=(frame.start+(unit.y-192)*frame.depth)*frame.scale
      assert.ok(x-size.width/2*frame.scale>=0 && x+size.width/2*frame.scale<=width)
      assert.ok(y-(size.height+30)*frame.scale>=0 && y<=height)
      assert.ok(Math.abs((x-frame.left)/frame.scale-unit.x)<1e-6)
      assert.ok(Math.abs((y/frame.scale-frame.start)/frame.depth+192-unit.y)<1e-6)
    }
  }
})

test('a breach, rear enemy and boss all fit in the same desktop battle frame',()=>{
  const units=[{x:1,y:170,type:'bandit',hp:2},{x:1050,y:339,type:'finalBoss',hp:20},
    {x:177,y:300,type:'knight',hp:3}]
  const before=structuredClone(units)
  for(const [width,height] of [[446,400],[628,755]]){
    const frame=tableCamera(width,height,false,units)
    for(const unit of units){
      const extent=tableUnitSize(unit,false,units.length)
      const x=frame.left+unit.x*frame.scale,y=(frame.start+(unit.y-192)*frame.depth)*frame.scale
      assert.ok(x-extent.width/2*frame.scale>=0 && x+extent.width/2*frame.scale<=width)
      assert.ok(y-(extent.height+26)*frame.scale>=0 && y<height)
    }
    assert.deepEqual(tableCamera(width,height,false,[...units,{x:2500,y:5,hp:0}]),frame)
    assert.deepEqual(tableCamera(width,height,false,units.toReversed()),frame)
  }
  assert.deepEqual(units,before)
})

test('running both desktop cameras every tick leaves a real seeded battle snapshot and RNG identical',()=>{
  const control=createGame({seed:4})
  assert.ok(selectCard(control,control.hand[0].id))
  assert.ok(deploy(control));assert.ok(beginBattle(control))
  const displayed=structuredClone(control)
  for(let step=0;control.phase==='battle' && step<1500;step++){
    const army=[...displayed.allies,...displayed.enemies]
    tableCamera(446,510,false,army);tableCamera(628,716,false,army)
    tick(control,.1);tick(displayed,.1)
  }
  assert.equal(control.phase,'shop')
  assert.deepEqual(snapshotGame(displayed),snapshotGame(control))
})
