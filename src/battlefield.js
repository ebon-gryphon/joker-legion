import {battlePaintOffsets,unitPaintSize,unitPaintX,readableLabels} from './fieldReadability.js'
import {paintHostileSignals,paintRites} from './hostileSignals.js'
import { W, H, rect, hash, line, diamond } from './pixelDrawing.js'
import { backgroundFrame } from './battlefieldScenery.js'
import { loadFactionAtlases, pixelAssetUrl } from './spriteAtlas.js'
import { isBoss } from './bossRules.js'
import { HOSTILE } from './tactics.js'
import { enemyPixels } from './enemyArt.js'
import { getCardDesign } from './cardCatalog.js'
import { DETACHMENTS } from './recruitment.js'
import { CAMP_AREA, campSlots, fitFormation, inCampArea } from './formation.js'
import { STEP } from './campaignRules.js'
import { activeWagon, wagonPosition } from './convoy.js'
import { drawEffect, drawWagon, telegraph, drawLure } from './battlefieldEffects.js'
import { filterPresentationEffects, sampleUnitPresentation } from './battlefieldPresentation.js'
import { drawUnit } from './battlefieldUnits.js'
import {tableCamera,tableUnitSize} from './tableCamera.js'

// Only painted HUD controls reserve space. Empty parts of a toolbar stay usable as battlefield.
function battleHudRects(canvas) {
  const stage=canvas.closest?.('.field-stage')
  if(!stage)return []
  const origin=canvas.getBoundingClientRect()
  const rects=[]
  for(const el of stage.querySelectorAll('.field-head,.battle-topline>*,.boss-warning,.bell-alert,.scene-tools button,.trick-bar,.convoy-call,.scene-action button')){
    const r=el.getBoundingClientRect()
    if(r.width && r.height)rects.push({left:r.left-origin.left-2,right:r.right-origin.left+2,top:r.top-origin.top-2,bottom:r.bottom-origin.top+2})
  }
  return rects
}

// Interpolates simulation snapshots and paints the 1000 × 360 battlefield.
export function createBattlefield(canvas) {
  const display = canvas.getContext('2d', { alpha: false })
  if (!display) return { render() {}, resize() {}, destroy() {} }
  const labels = []
  let savedField, closingArmy = []
  const scene=document.createElement('canvas')
  scene.width=W;scene.height=H
  const c=scene.getContext('2d')
  const atlasSubscription = loadFactionAtlases(), enemyArt = new Map(), previous = new Map()
  let cameraX = W / 2, cameraPhase, viewScale = 1, viewLeft = 0, viewTop = 0
  let laneStart=192, laneScale=1, formationKey='', formationView=null
  let currentViewport
  const campAreas = []
  let sampledGame, sampledAt = -1, sampledWave = 0, previousEffects = []
  function captureStep(game) {
    if (game.phase !== 'battle') return
    sampledGame = game
    sampledWave = game.wave
    sampledAt = game.time
    previousEffects = game.effects.slice()
    previous.clear()
    for (const team of [game.allies, game.enemies]) {
      for (const unit of team) previous.set(unit.id, { x: unit.x, y: unit.y })
    }
  }
  function campPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect()
    return {x:(clientX-rect.left-viewLeft)/viewScale, y:192+((clientY-rect.top-viewTop)/viewScale-laneStart)/laneScale}
  }
  function dragGrip(id,clientX,clientY) {
    const area=campAreas.find(a=>a.id===id)
    if (!area) return {width:60,height:64,x:.5,y:.55}
    const rect=canvas.getBoundingClientRect()
    const w=(area.right-area.left)*viewScale, h=(area.bottom-area.top)*viewScale
    const limit=n=>Math.max(.05,Math.min(.95,n))
    return {width:w*1.08,height:h*1.08,
      x:limit((clientX-rect.left-viewLeft-area.left*viewScale)/w),
      y:limit((clientY-rect.top-viewTop-area.top*viewScale)/h)}
  }
  function pickUnit(clientX, clientY, side, excludeId) {
    const rect = canvas.getBoundingClientRect()
    const x=(clientX-rect.left-viewLeft)/viewScale, y=(clientY-rect.top-viewTop)/viewScale
    // Later-painted soldiers stand in front of overlapping silhouettes.
    return campAreas.findLast(area=>(!side || area.side===side) && area.id!==excludeId && x>=area.left && x<=area.right && y>=area.top && y<=area.bottom)?.id
  }
  const backdropImage = new Image()
  const wagonArt = new Image()
  wagonArt.src = pixelAssetUrl('convoy')
  for (const type of Object.keys(HOSTILE)) {
    const image = enemyPixels(type); enemyArt.set(type, image)
    const flash = document.createElement('canvas'); flash.width = image.width; flash.height = image.height
    const fc = flash.getContext('2d'); fc.drawImage(image, 0, 0); fc.globalCompositeOperation = 'source-in'; fc.fillStyle = '#fff1d2'; fc.fillRect(0, 0, flash.width, flash.height); enemyArt.set(`${type}-flash`, flash)
  }
  let width = W, height = H, dpr = 1, disposed = false, lastTime = 0, artTime = 0
  backdropImage.src = pixelAssetUrl('battlefield')
  // Browser zoom changes DPR; touch zoom changes the visual viewport independently.
  function displayDensity() {
    return Math.min(4,(window.devicePixelRatio || 1) * (window.visualViewport?.scale || 1))
  }
  function resize() {
    if (disposed) return
    const bounds = canvas.getBoundingClientRect(); width = Math.max(1, bounds.width || W); height = Math.max(1, bounds.height || H); dpr = displayDensity()
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); display.imageSmoothingEnabled = false
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
  observer?.observe(canvas); resize()
  function render(game, options = {}) {
    if (disposed || !game) return
    if (Math.abs(dpr-displayDensity()) > .01) resize()
    labels.length = 0
    if (game.lastField !== savedField) {
      savedField = game.lastField
      closingArmy = (savedField || []).map(u=>{
        const design = getCardDesign(u.appearanceId)
        return {...u, side:'ally', type:design.type, color:design.color, jobId:DETACHMENTS[u.pattern]?.job || design.jobId, rank:design.rank, suit:design.suit, hp:1, maxHp:1}
      })
    }
    const compact=!!options.compactTable
    const shopDisplay=game.phase==='shop' && (compact || width>=1000)
    const shopSlots=shopDisplay?campSlots(game.formation):null
    const allies = compact && shopDisplay ? game.allies : shopDisplay ? closingArmy.map((unit,i)=>{
      const returned=game.allies.find(u=>u.id===unit.id)
      return {...unit,...shopSlots[i],hp:returned?.hp ?? unit.hp,maxHp:returned?.maxHp ?? unit.maxHp}
    }) : game.phase === 'shop' ? closingArmy : game.allies
    const now = options.time ?? performance.now() / 1000, dt = Math.min(.1, Math.max(0, now - lastTime)); lastTime = now
    const paused = !!options.paused, reduced = !!options.reducedMotion; if (!paused && !reduced) artTime += dt
    const compactCamp=game.phase==='ready' || shopDisplay
    const table=compact?tableCamera(width,height,compactCamp,[...allies,...game.enemies]):null
    const layoutKey=!compact && compactCamp?JSON.stringify([width,height,options.panelBounds?.left,options.panelBounds?.top,(options.reservedRects || []).map(r=>[r.left,r.top,r.right ?? r.left+r.width,r.bottom ?? r.top+r.height])]):''
    if(layoutKey && layoutKey!==formationKey){formationView=fitFormation(width,height,options.panelBounds,options.reservedRects || []);formationKey=layoutKey}
    if(compact)formationKey=''
    const framing=compactCamp?table || formationView:null
    currentViewport=(table || framing)?.viewport
    const t = artTime, cropSky = !framing && width / height > W / H
    const allyFront = allies.length ? Math.max(...allies.map(u => u.x)) : 140
    const enemyFront = game.enemies.length ? Math.min(...game.enemies.map(u => u.x)) : allyFront + 160
    const landscapeBattle = game.phase === 'battle' && width >= height
    const feet = landscapeBattle ? [...allies, ...game.enemies].filter(u=>u.hp>0).map(u=>u.x) : []
    const leftEdge = Math.max(0, Math.min(allyFront, ...feet) - 64)
    const rightEdge = Math.min(W, Math.max(enemyFront, ...feet) + 64)
    const span = landscapeBattle ? Math.max(410, rightEdge-leftEdge)
      : game.phase === 'battle' ? Math.max(410, Math.abs(enemyFront-allyFront)+230) : 410
    const scale = table?.scale ?? framing?.scale ?? Math.max(width / W, Math.min(height / H, width / span))
    const offsetY = table?.top ?? framing?.top ?? (cropSky ? height - H * scale : (height - H * scale) / 2), cameraTop = cropSky ? Math.max(0, -offsetY / scale) : 0
    // A shallow viewport compresses lane depth so soldiers' heads stay visible.
    const yScale = table?.depth ?? framing?.depth ?? (cropSky ? Math.min(1, Math.max(.25, (326 - Math.max(192,cameraTop+60))/134)) : 1)
    const yStart = table?.start ?? (framing ? CAMP_AREA.top+(192-CAMP_AREA.top)*yScale : cropSky ? Math.max(192,cameraTop+60) : 192)
    const yMap = value => yStart + (value - 192) * yScale
    const sceneHeight = compact ? Math.ceil(height/scale)+2 : framing ? Math.max(H, Math.ceil(yMap(CAMP_AREA.bottom)+12)) : H
    const pad=compact?Math.max(90,Math.ceil(table.left/scale)):0
    const sceneWidth=compact?pad+Math.max(W,Math.ceil((width-table.left)/scale))+2:W
    // Zoom follows moving troops. Reuse the backing store while the visible
    // source rectangle changes, so movement does not reallocate a canvas per frame.
    if(compact){
      if(scene.width<sceneWidth)scene.width=Math.ceil(sceneWidth/64)*64
      if(scene.height<sceneHeight)scene.height=Math.ceil(sceneHeight/64)*64
    }else{
      if(scene.width!==sceneWidth)scene.width=sceneWidth
      if(scene.height!==sceneHeight)scene.height=sceneHeight
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false
    c.clearRect(0,0,sceneWidth,sceneHeight)
    c.save()
    c.translate(pad,0)
    const presentation=options.presentation?{...options.presentation,reducedMotion:reduced || options.presentation.reducedMotion}:null
    const units = [...allies, ...(game.enemies || [])].filter(unit => unit.hp > 0 && !unit.dead)
    const hasStep = game.phase==='battle' && sampledGame===game && sampledWave===game.wave && Math.abs(game.time-sampledAt-STEP)<1e-6
    const lag = hasStep ? Math.max(0, STEP-game.accumulator) : 0
    const alpha = 1-lag/STEP
    const visualTime = game.time-lag
    let stageEffects = game.phase === 'shop' ? [] : game.effects || []
    if (lag && previousEffects.length) {
      const tails = previousEffects.filter(fx => fx.life <= 0 && fx.life + lag > 0)
      if (tails.length) stageEffects = stageEffects.concat(tails)
    }
    stageEffects=filterPresentationEffects(stageEffects,[...units,...(game.reserves || [])],presentation)
    const pendingDamage = new Map()
    for (const fx of stageEffects) {
      if (fx.target && fx.amount && fx.life + lag > fx.maxLife) {
        pendingDamage.set(fx.target,(pendingDamage.get(fx.target) || 0) + fx.amount)
      }
    }
    const wagon = activeWagon(game)
    const wagonPoint = wagon && wagonPosition(wagon, game.waveTime-lag)
    const halfView = width/(2*scale)
    if (table || framing) cameraX=(width*.5-(table || framing).left)/scale
    else if (halfView < W/2) {
      const focus=landscapeBattle ? (leftEdge+rightEdge)/2 : game.phase==='battle' ? (allyFront+enemyFront)/2 : allyFront
      const target=Math.max(halfView,Math.min(W-halfView,focus + (game.phase==='shop' && width>=1000 ? halfView*.55 : 0)))
      if(cameraPhase!==game.phase || reduced || game.phase!=='battle') cameraX=target
      else if(!paused) cameraX+=(target-cameraX)*(1-Math.exp(-5*dt))
      cameraX=Math.max(halfView,Math.min(W-halfView,cameraX))
      if(landscapeBattle && rightEdge-leftEdge<=2*halfView){
        cameraX=Math.max(rightEdge-halfView,Math.min(leftEdge+halfView,cameraX))
      }
    } else cameraX=W/2
    cameraPhase=game.phase
    laneStart=yStart; laneScale=yScale
    campAreas.length=0
    if (framing && !shopDisplay) {
      const {left,right}=CAMP_AREA, top=yMap(CAMP_AREA.top), bottom=yMap(CAMP_AREA.bottom)
      c.save()
      c.fillStyle=options.dragPoint ? '#b1965328' : '#b196530b'
      c.fillRect(left,top,right-left,bottom-top)
      c.strokeStyle=options.dragPoint ? '#f2ce85' : '#a38a6d'
      c.setLineDash([6,6]); c.strokeRect(left+.5,top+.5,right-left-1,bottom-top-1)
      c.restore()
      if (options.dragPoint && inCampArea(options.dragPoint.x,options.dragPoint.y)) {
        diamond(c,options.dragPoint.x,yMap(options.dragPoint.y),13,4,'#ffe2a0')
      }
      for (const [x,title] of [[left+32,'后排'],[right-32,'前排']]) labels.push({text:title,x,y:bottom-5,size:12,color:'#e1c49a'})
    }
    for (const effect of stageEffects) if (['summon', 'burst', 'telegraph', 'death'].includes(effect.type)) drawEffect(c, effect, t, yMap, reduced, lag, labels)
    if (wagon) drawWagon(c, wagonArt, wagon, game.waveTime-lag, wagonPoint, yMap, reduced)
    const separate=game.phase==='battle' && !options.targetSide
    const left=Math.round(width/2-cameraX*scale),top=Math.round(offsetY)
    const safe={left:Math.max(-pad,-left/scale),right:Math.min(sceneWidth-pad,(width-left)/scale),
      top:Math.max(0,-top/scale),bottom:Math.min(compact?sceneHeight:H,(height-top)/scale)}
    const hud=separate && !compact?battleHudRects(canvas):[]
    const obstacles=hud.map(r=>({left:(r.left-left)/scale,right:(r.right-left)/scale,
      top:(r.top-top)/scale,bottom:(r.bottom-top)/scale,upper:r.top+r.bottom<height}))
    const statusLayer=separate?[]:null
    const samples=units.map(unit=>{
      const old=hasStep && previous.get(unit.id)
      const x=old?old.x+(unit.x-old.x)*alpha:unit.x,y=old?old.y+(unit.y-old.y)*alpha:unit.y
      const size=compact?tableUnitSize(unit,compactCamp,units.length):unitPaintSize(unit)
      return {unit,x:unitPaintX(unit,x,visualTime,reduced),
        y:isBoss(unit.type)?Math.max(yMap(y),cameraTop+size.height+26):yMap(y),size,compactBattle:compact && !compactCamp,
        walking:old && Math.abs(old.x-unit.x)+Math.abs(old.y-unit.y)>.3,
        inspectable:separate,
        scouted:unit.side==='ally' && game.feint?.result==='active' && unit.type===game.feint.target,
        pendingDamage:pendingDamage.get(unit.id) || 0,statusLayer}
    })
    const offsets=separate?battlePaintOffsets(samples,safe,obstacles):new Map()
    const signalOffsets=new Map()
    for(const s of samples){
      const shift=offsets.get(s.unit.id)
      s.paintX=Math.round(s.x)+(shift?.x || 0)
      s.paintY=Math.round(s.y)+(shift?.y || 0)
      signalOffsets.set(s.unit.id,{x:s.paintX-s.unit.x,y:s.paintY-yMap(s.unit.y),
        extraHeight:compact?s.size.height-unitPaintSize(s.unit).height:0})
    }
    paintHostileSignals(c,game,yMap,signalOffsets)
    telegraph(c,game.bossTelegraph,t,yMap,reduced)
    if(separate)samples.sort((a,b)=>a.paintY-b.paintY || (a.unit.id<b.unit.id?-1:1))
    else samples.sort((a,b)=>a.unit.y-b.unit.y || a.unit.x-b.unit.x)
    for(const s of samples){
      const unit=s.unit
      if(framing && unit.id===options.liftedUnit)continue
      const bounds=drawUnit(c,unit,s,t,lag,yMap,enemyArt,cameraTop,game.phase==='ready',options.orderTarget,visualTime,reduced,game.bossTelegraph,options.selectedUnit,options.targetSide,sampleUnitPresentation(unit,presentation))
      if(unit.lure)drawLure(c,unit.lure,visualTime,yMap,reduced)
      if(bounds)campAreas.push(bounds)
    }
    if(statusLayer)for(const item of statusLayer.sort((a,b)=>a.priority-b.priority))item.paint()
    for(const effect of stageEffects){
      if(['summon','burst','telegraph','death'].includes(effect.type))continue
      const shift=separate && effect.type==='damage' && signalOffsets.get(effect.target)
      if(shift)drawEffect(c,{...effect,x:effect.x+shift.x},t,y=>yMap(y)+shift.y,reduced,lag,labels)
      else drawEffect(c,effect,t,yMap,reduced,lag,labels)
    }
    if (!reduced) for (let i = 0; i < 16; i++) if (Math.floor(t * 2 + i) % 4 === 0) rect(c, (hash(`dust-x-${i}`) * W + t * (i % 2 ? 2 : -2) + W) % W, 140 + hash(`dust-y-${i}`) * 190, 2, 2, i % 3 ? '#796579' : '#b89b70')
    if (!framing) for (const [x, sign] of [[12, 1], [988, -1]]) {
      const y=compact?yMap(344):344
      line(c,x,y,x+sign*30,y,'#b2946a');line(c,x,y,x,y-18,'#b2946a');diamond(c,x+sign*6,y-6,3,3,'#b2946a')
    }
    paintRites(c,game,yMap,signalOffsets)
    c.restore(); display.setTransform(dpr, 0, 0, dpr, 0, 0); display.imageSmoothingEnabled = false; display.fillStyle = '#151321'; display.fillRect(0, 0, width, height)
    viewLeft=Math.round(width/2-cameraX*scale); viewTop=Math.round(offsetY); viewScale=scale
    const drawWidth = Math.round(sceneWidth * scale)
    if(backdropImage.complete && backdropImage.naturalWidth){
      const sw=backdropImage.naturalWidth,sh=backdropImage.naturalHeight
      const cropTop=compact?Math.round(sh*.12):0
      const frame=backgroundFrame(width,height,sw,sh-cropTop)
      if(compact)frame.x=Math.round((width-frame.w)*.46)
      display.drawImage(backdropImage,0,cropTop,sw,sh-cropTop,frame.x,frame.y,frame.w,frame.h)
      if(compact){display.fillStyle='rgba(26,24,30,.15)';display.fillRect(0,0,width,height)}
    }
    if(compact)display.drawImage(scene,0,0,sceneWidth,sceneHeight,viewLeft-pad*scale,viewTop,sceneWidth*scale,sceneHeight*scale)
    else display.drawImage(scene,viewLeft,viewTop,drawWidth,Math.round(sceneHeight*scale))
    // Keep sprite pixels on the world canvas and rasterize text at the actual display resolution.
    display.save()
    display.textAlign='center'; display.lineJoin='round'; display.strokeStyle='#191420'
    const shown=game.phase==='battle'?readableLabels(labels):labels
    for(const label of shown){
      const size=Math.max(label.size,Math.min(label.size*1.55,label.size*scale))
      display.font='600 '+size+'px system-ui, "PingFang SC", sans-serif'
      display.lineWidth=2;display.globalAlpha=label.alpha ?? 1
      const x=viewLeft+label.x*scale,y=viewTop+label.y*scale
      display.strokeText(label.text,x,y);display.fillStyle=label.color;display.fillText(label.text,x,y)
    }
    display.restore()
  }
  return { render, resize, deploymentGeometry:()=>({scale:viewScale,left:viewLeft,top:viewTop,laneStart,laneScale,viewport:currentViewport,units:campAreas.map(r=>({...r}))}), campPoint, pickUnit, dragGrip, captureStep, destroy() { disposed = true; observer?.disconnect(); atlasSubscription.dispose(); backdropImage.onload = null; backdropImage.onerror = null; previous.clear() } }
}
