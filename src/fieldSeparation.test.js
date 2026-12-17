import test from 'node:test'
import assert from 'node:assert/strict'
import {battlePaintOffsets,unitPaintSize,unitPaintX} from './fieldReadability.js'

const pack=(count)=>Array.from({length:count},(_,i)=>({
  id:'soldier-'+i,type:i%2?'raider':'knight',side:i%2?'enemy':'ally',hp:3,x:500,y:250,
}))
const dead=Object.freeze({id:'dead',type:'raider',side:'enemy',hp:12,dead:true,x:500,y:250})

test('empty, lone, dead and unpositioned bodies take no separation slots',()=>{
  const [one]=pack(1)
  assert.deepEqual([...battlePaintOffsets([])],[])
  const offsets=battlePaintOffsets([one,dead,{...one,hp:0,id:'fallen'},{...one,id:'invalid',x:Infinity},{...one,id:'bad',y:NaN}])
  assert.deepEqual([...offsets],[[one.id,{x:0,y:0}]])
})

test('coincident allies and enemies form distinct bounded layers, independent of input order',()=>{
  for(const count of [2,6,16,32]){
    const units=Object.freeze(pack(count).map(u=>Object.freeze(u)))
    const before=structuredClone(units),offsets=battlePaintOffsets(units)
    assert.deepEqual([...offsets],[...battlePaintOffsets([...units].reverse())])
    assert.deepEqual([...offsets],[...battlePaintOffsets(units)])
    assert.deepEqual(units,before)
    const positions=[...offsets.values()]
    assert.equal(new Set(positions.map(p=>p.x+','+p.y)).size,count)
    for(const p of positions)assert.ok(Math.hypot(p.x/46,p.y/34)<=1.025)
  }
})

test('a slow crossing does not reverse an entire cluster between adjacent painted frames',()=>{
  const units=pack(12),base=battlePaintOffsets(units)
  for(const step of [-.25,-.01,.01,.25]){
    const offsets=battlePaintOffsets(units.map((u,i)=>i===3?{...u,x:u.x+step,y:u.y-step}:u))
    for(const [id,p] of offsets)assert.ok(Math.hypot(p.x-base.get(id).x,p.y-base.get(id).y)<=2)
  }
  assert.deepEqual([...battlePaintOffsets([...units,{...units[0],id:'distant',x:900}])].filter(([k])=>k!=='distant'),[...base])
})

test('cavalry, fusion, brood and royal bodies use their drawn dimensions; bosses hold their ground',()=>{
  const kinds=[{type:'knight'},{type:'knight',jobId:'cavalry'},{type:'healer',fusion:'paladin'},{type:'brood'},{type:'finalBoss'}]
  const units=pack(kinds.length).map((u,i)=>({...u,...kinds[i]}))
  assert.deepEqual(units.map(unitPaintSize),[{width:54,height:49},{width:78,height:65},{width:64,height:65},{width:34,height:25},{width:108,height:98}])
  const map=battlePaintOffsets(units)
  assert.deepEqual(map.get(units.at(-1).id),{x:0,y:0})
  for(const i of [1,2]){const p=map.get(units[i].id);assert.ok(Math.hypot(p.x/32,p.y/23)<1.04)}
  const [a,b]=pack(2).map((u,i)=>({...u,x:500+i*48}))
  const small=battlePaintOffsets([{...a,type:'brood'},{...b,type:'brood'}])
  const large=battlePaintOffsets([{...a,jobId:'cavalry'},{...b,type:'brute'}])
  assert.deepEqual(small.get(a.id),{x:0,y:0});assert.ok(large.get(a.id).x<0)
})

test('the camera crop, HUD and input coordinates are independent of the render projection',()=>{
  const bounds={left:100,right:700,top:80,bottom:330}
  const samples=pack(3).map(unit=>({unit,x:132,y:180,size:unitPaintSize(unit)}))
  const snapshot=structuredClone(samples)
  const shifts=battlePaintOffsets(samples,bounds,[{left:95,right:190,top:80,bottom:114}])
  for(const s of samples){
    const shift=shifts.get(s.unit.id),x=s.x+shift.x,y=s.y+shift.y
    assert.ok(x-s.size.width/2>=bounds.left && y-s.size.height-14>=114)
  }
  assert.deepEqual(samples,snapshot)
  const unit={...pack(1)[0],impactAt:1}
  assert.equal(unitPaintX(unit,250,1.09,true),250)
  assert.ok(unitPaintX(unit,250,1.09,false)<250)
})

test('moving along a warning panel edge changes clearance continuously',()=>{
  const viewport={left:0,right:1000,top:0,bottom:360}
  const hud=[{left:430,right:575,top:165,bottom:194,upper:true}]
  const [unit]=pack(1)
  let last
  for(let x=360;x<640;x+=.5){
    const p=battlePaintOffsets([{...unit,x,y:197}],viewport,hud).get(unit.id)
    if(last)assert.ok(Math.hypot(p.x-last.x,p.y-last.y)<=2)
    last=p
  }
})
