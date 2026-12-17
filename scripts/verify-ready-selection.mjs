import assert from 'node:assert/strict'
import {STEP,tick,snapshotGame,selectCard,setOrderTarget} from '../src/engine.js'

// The ready screen keeps its clock running between writing the checkpoint
// and clicking a choice. Replay all elapsed simulation steps, including the
// chain timer, then require the same state as manual selection.
function advanceReady(before,after){
  const g=structuredClone(before)
  assert.equal(g.phase,'ready')
  const frames=Math.round((after.time-g.time)/STEP)
  assert(Number.isSafeInteger(frames) && frames>=0 && frames<3600)
  assert(after.accumulator>=0 && after.accumulator<STEP)
  for(let n=0;n<frames;n++)tick(g,STEP)
  g.accumulator=after.accumulator
  return g
}

export function verifyInspection(before,after){
  const idle=advanceReady(before,after)
  assert.deepEqual(after,snapshotGame(idle),'review must only advance the ready clock')
}

export function verifySelection(before,after,target,label){
  const g=advanceReady(before,after)
  for(const id of [...g.selected,...after.selected])assert(selectCard(g,id))
  assert(setOrderTarget(g,target))
  assert.deepEqual(after,snapshotGame(g),label+' selection only')
}

// Avoid taking a cold-start screenshot of the placeholder while the local
// battlefield texture is decoding. Sample the sky, away from the soldiers.
export async function waitForField(wait){
  await wait(`(()=>{
    const c=document.querySelector('.battle-canvas')
    if(!c?.width || !c.height)return false
    const row=c.getContext('2d').getImageData(0,Math.floor(c.height*.22),c.width,1)
    return new Set(new Uint32Array(row.data.buffer)).size>=8
  })()`)
}
