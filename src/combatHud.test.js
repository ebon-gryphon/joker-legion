import test from 'node:test'
import assert from 'node:assert/strict'
import {castView,hudMarks,hudPath} from './combatHud.js'
import {BOSS_SKILLS} from './bossRules.js'
import {WAVES} from './campaignRules.js'
import {ENEMY_CATALOG} from './enemyCatalog.js'
import {telegraph,drawEffect} from './battlefieldEffects.js'
function canvas(){
  const calls=[]
  return {calls,ctx:new Proxy({},{get:(target,k)=>target[k] ?? ((...args)=>calls.push([k,...args]))})}
}
test('all four royal marks have a short warning and read the actual clamped windup',()=>{
  assert.equal(castView(null),null)
  for(const skill of Object.values(BOSS_SKILLS)){
    const input=Object.freeze({...skill,remaining:skill.duration/2}),cast=castView(input)
    assert.equal(cast.name,skill.name);assert.equal(cast.progress,50)
    assert.ok(cast.hint.length<=12);assert.doesNotMatch(cast.hint,/秒/)
    assert.equal(castView({...input,remaining:-1}).progress,100)
    assert.equal(castView({...input,remaining:10}).progress,0)
  }
})
test('boss warnings explain live danger and interrupt conditions without asking for locked camp actions',()=>{
  const live={scarlet:/前排.*轰击/,rupture:/后排.*延迟行动/,sever:/标记区.*重击/,court:/首领.*8%.*打断/}
  for(const [id,skill] of Object.entries(BOSS_SKILLS)){
    const warning=castView({...skill,remaining:skill.duration}).hint
    assert.match(warning,live[id])
    assert.doesNotMatch(warning,/列盾|集火|出牌|战令|布阵|调整站位/)
    if(skill.counter.includes('列盾'))assert.match(skill.counter,/战前.*列盾/)
  }
  for(const wave of WAVES.filter(w=>w.boss)) {
    assert.match(wave.description,/战前.*列盾/)
    assert.match(ENEMY_CATALOG[wave.bossType].counter,/出战前.*列盾/)
  }
})
test('reduced-motion danger uses static geometry and leaves all names and warnings to the HUD',()=>{
  for(const skill of Object.values(BOSS_SKILLS)){
    const mark=Object.freeze({...skill,x:400,y:230}),a=canvas(),b=canvas()
    telegraph(a.ctx,mark,0,y=>y,true);telegraph(b.ctx,mark,1,y=>y,true)
    assert.deepEqual(a.calls,b.calls)
    assert.ok(!a.calls.some(([op])=>['fillText','strokeText','measureText'].includes(op)))
  }
})
test('numeric feedback uses equal size, rise and time window for real hits and healing',()=>{
  for(const [type,maxLife,text] of [['damage',.65,'8'],['heal',.9,'+8.2']]){
    const event=Object.freeze({type,x:42,y:90,amount:type==='damage'?8:undefined,text,maxLife,life:maxLife-.2})
    const labels=[]
    drawEffect(canvas().ctx,event,0,y=>y,false,0,labels)
    assert.equal(labels[0].size,13);assert.equal(labels[0].y,66)
    assert.equal(labels[0].text,type==='heal'?'+8':'8')
    const done=[]
    drawEffect(canvas().ctx,{...event,life:maxLife-.7},0,y=>y,false,0,done)
    assert.deepEqual(done,[])
  }
})
test('currency and combat marks have distinct pixel silhouettes',()=>{
  const shapes=Object.values(hudMarks).map(hudPath)
  assert.equal(shapes.length,new Set(shapes).size)
  assert.ok(shapes.every(path=>path.includes('h1v1h-1z')))
})
