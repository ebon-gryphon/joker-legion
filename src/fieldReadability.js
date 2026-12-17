import {hash} from './pixelDrawing.js'
import {ENEMY_CATALOG} from './enemyCatalog.js'
import {isBoss} from './bossRules.js'

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))

// Sprite dimensions before animation, shared by drawing, separation and picking.
export function unitPaintSize(unit) {
  const hostile=ENEMY_CATALOG[unit.type]
  if(hostile)return {width:hostile.width,height:hostile.height}
  const mounted=['cavalry','outrider'].includes(unit.jobId) && !unit.fusion
  if(mounted || unit.fusion)return {width:mounted?78:64,height:65}
  return {width:54,height:49+Math.min(2,(unit.level || 1)-1)*3+(unit.grade>=4?3:0)}
}

export function unitPaintX(unit,x,time,reduced) {
  const age=time-unit.impactAt
  if(reduced || !(age>=0 && age<.18))return x
  const distance=isBoss(unit.type) || unit.type==='brute'?3:6
  return x+(unit.side==='enemy'?1:-1)*Math.sin(Math.PI*age/.18)*(1-age/.18)*distance
}

function stableAngle(id) {
  // Mix the high and low bits as consecutive spawn IDs often share a prefix.
  const bits=hash(id)*0x100000000
  return (Math.imul(bits^(bits>>>16),0x9e3779b1)>>>0)/0x100000000*Math.PI*2
}

function limits(origin,cap,near,far) {
  // Don't drag a unit outside the camera crop into view or stack it on the edge.
  return [clamp(near-origin,-cap,cap),clamp(far-origin,-cap,cap)]
}

// Work in interpolated, projected world pixels, after lane depth and boss clearance.
// The plain-unit form is also used by the existing enemy-only rendering checks.
export function battlePaintOffsets(samples, viewport, obstacles=[]) {
  const points=[]
  for(const sample of samples) {
    const unit=sample.unit || sample
    if(!(unit.hp>0) || unit.dead || !Number.isFinite(sample.x) || !Number.isFinite(sample.y))continue
    const {width,height}=sample.size || unitPaintSize(unit)
    const baseWidth=sample.compactBattle?unitPaintSize(unit).width:width
    const zoom=sample.compactBattle?width/baseWidth:1
    const boss=isBoss(unit.type), heavy=baseWidth>=70 || !!unit.fusion || (unit.fusionJobs?.length>1 && unit.grade>=5)
    const capX=boss?0:(heavy?32:46)*zoom,capY=boss?0:(heavy?23:34)*zoom
    const angle=stableAngle(unit.id)
    const bar=unit.type==='bellkeeper' || unit.hp<unit.maxHp
    let head=height+(unit.side==='ally'?30:bar?10:3)
    if(unit.type==='bat')head=height+(bar?18:10)
    if(unit.chanting)head=Math.max(86,head)
    if(boss)head=height+30
    if(unit.command || unit.crowned || unit.standard)head=height+44
    const [minX,maxX]=viewport?limits(sample.x,capX,viewport.left+width/2,viewport.right-width/2):[-capX,capX]
    const [minY,maxY]=viewport?limits(sample.y,capY,viewport.top+head,viewport.bottom-7):[-capY,capY]
    points.push({id:unit.id,side:unit.side,x:sample.x,y:sample.y,width,height,head,capX,capY,minX,maxX,minY,maxY,
      mobility:boss?0:heavy ? .6 : 1,biasX:Math.cos(angle),biasY:Math.sin(angle),dx:0,dy:0})
  }
  points.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  function place(p,dx,dy) {
    const length=p.mobility?Math.max(1,Math.hypot(dx/p.capX,dy/p.capY)):1
    p.dx=clamp(dx/length,p.minX,p.maxX);p.dy=clamp(dy/length,p.minY,p.maxY)
  }
  for(const p of points) {
    place(p,0,0)
    if(obstacles.length && p.mobility)avoidHud(p,obstacles,viewport)
    p.startX=p.x+p.dx
    p.startY=p.y+p.dy
  }
  // Fix each contact direction from the original samples. Recalculating a
  // normal from earlier corrections can flip an entire pack across one pixel.
  // Nearly coincident anchors share angular slots; distant births/deaths have
  // zero weight. The weights fade continuously as a unit walks out of a knot.
  for(const [index,p] of points.entries()){
    let count=0,prior=0
    for(const [j,q] of points.entries()){
      if(index===j)continue
      const d=Math.hypot((p.startX-q.startX)/20,(p.startY-q.startY)/16)
      if(d>=1)continue
      const weight=(1-d*d)**2
      count+=weight
      if(j<index)prior+=weight
    }
    const blend=Math.min(1,count),angle=2*Math.PI*(prior+.5)/(1+count)
    p.crowding=clamp((count-1)/5,0,.9)
    p.biasX+=(Math.cos(angle)-p.biasX)*blend
    p.biasY+=(Math.sin(angle)-p.biasY)*blend
  }
  const contacts=[]
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    const a=points[i],b=points[j],mass=a.mobility+b.mobility
    if(!mass)continue
    const rx=(a.width+b.width)*.43,ry=(a.height+b.height)*.36
    const x=(a.startX-b.startX)/rx,y=(a.startY-b.startY-(a.height-b.height)*.4)/ry
    const distance=Math.hypot(x,y)
    if(distance>1+2*Math.hypot((a.capX+b.capX)/rx,(a.capY+b.capY)/ry))continue
    const tie=Math.max(0,1-distance/.65)
    const vx=x+tie*(a.biasX-b.biasX+(a.side===b.side?0:a.side==='ally'?-.45:.45))
    const vy=y+tie*(a.biasY-b.biasY)
    const length=Math.max(.35,Math.hypot(vx,vy))
    contacts.push({a,b,rx,ry,nx:vx/length,ny:vy/length,x:(a.x-b.x)/rx,y:(a.y-b.y-(a.height-b.height)*.4)/ry,mass})
  }
  for(let pass=0;pass<7;pass++){
    for(const {a,b,rx,ry,nx,ny,x,y,mass} of contacts){
      const gap=(x+(a.dx-b.dx)/rx)*nx+(y+(a.dy-b.dy)/ry)*ny
      if(gap>=1)continue
      const push=(1-gap)*.60/mass
      const fx=nx*rx*push,fy=ny*ry*push
      place(a,a.dx+fx*a.mobility,a.dy+fy*a.mobility)
      place(b,b.dx-fx*b.mobility,b.dy-fy*b.mobility)
    }
  }
  for(const p of points){
    if(p.crowding)place(p,p.dx+(p.biasX*p.capX-p.dx)*p.crowding,p.dy+(p.biasY*p.capY-p.dy)*p.crowding)
    if(!obstacles.length || !p.mobility)continue
    const dx=p.dx,dy=p.dy
    avoidHud(p,obstacles,viewport)
    p.hudWeight=Math.min(1,Math.max(Math.hypot(dx-p.dx,dy-p.dy),Math.hypot(p.startX-p.x,p.startY-p.y))/8)
  }
  // A shallow corridor between a warning and the bottom HUD has less depth.
  // Give contacts displaced by its rails a second chance to separate sideways.
  if(points.some(p=>p.hudWeight>0)){
    for(let pass=0;pass<4;pass++){
      for(const {a,b,rx,ry,mass} of contacts){
        const weight=Math.max(a.hudWeight || 0,b.hudWeight || 0)
        if(!weight)continue
        const depth=(a.y+a.dy-b.y-b.dy-(a.height-b.height)*.4)/ry
        if(Math.abs(depth)>=1)continue
        const direction=clamp((a.startX-b.startX+6*(a.biasX-b.biasX))/10,-1,1)
        const gap=(a.x+a.dx-b.x-b.dx)*direction
        const shift=Math.max(0,rx*Math.sqrt(1-depth*depth)-gap)*direction*weight*.7/mass
        a.dx=clamp(a.dx+shift*a.mobility,a.minX,a.maxX)
        b.dx=clamp(b.dx-shift*b.mobility,b.minX,b.maxX)
      }
    }
    for(const p of points)if(p.mobility)avoidHud(p,obstacles,viewport)
  }
  const result=new Map()
  for(const p of points){
    result.set(p.id,{x:Math.round(p.x+p.dx)-Math.round(p.x),y:Math.round(p.y+p.dy)-Math.round(p.y)})
  }
  return result
}

// HUD rails have a fixed inward direction. Ease the clearance in over the
// approach to a rail edge, rather than switching between two equally near exits.
function avoidHud(p,rects,viewport) {
  const half=p.width/2,midY=viewport?(viewport.top+viewport.bottom)/2:180
  for(const r of rects){
    const x=p.x+p.dx
    const fromLeft=x+half-r.left,fromRight=r.right-x+half
    const edge=clamp(1+Math.min(fromLeft,fromRight)/p.capX,0,1)
    if(!edge)continue
    const topRail=r.upper ?? (r.top+r.bottom<2*midY)
    const above=r.top-5-p.y,below=r.bottom+p.head+1-p.y
    if(p.dy<=above || p.dy>=below)continue
    // A floating notice has two exits. Soldiers already on its far side need
    // not cross the entire notice to join the nearest interior lane.
    const balance=p.y-p.head/2-(r.top+r.bottom)/2
    const blend=clamp(.5+balance/32+(topRail ? .14 : -.14),0,1)
    const upperExit=clamp(above,p.minY,p.maxY),lowerExit=clamp(below,p.minY,p.maxY)
    p.dy+=edge*(upperExit+(lowerExit-upperExit)*blend-p.dy)
    const remaining=Math.min(p.dy-above,below-p.dy)
    if(remaining<=0)continue
    // At the corners of tall panels, use lateral room within the same budget.
    const corner=distance=>Math.max(0,distance)*clamp(2-distance/p.capX,0,1)
    const slide=(corner(fromRight)-corner(fromLeft))*clamp(remaining/16,0,1)
    p.dx=clamp(p.dx+slide,p.minX,p.maxX)
  }
}

export {battlePaintOffsets as enemyPaintOffsets}

export function readableLabels(labels) {
  // Combine only overlapping landed damage on the same soldier. Unattributed
  // numbers and healing keep their own labels and the existing collision budget.
  const grouped=[], hits=new Map()
  for (const label of labels) {
    if (!label.damageTarget || !Number.isFinite(label.amount)) {grouped.push(label);continue}
    const old=hits.get(label.damageTarget)
    if (old && Math.abs(old.y-label.y)<18) {
      old.amount+=label.amount
      old.text=String(Math.round(old.amount))
      old.alpha=Math.max(old.alpha,label.alpha)
    } else {
      const copy={...label}
      hits.set(label.damageTarget,copy);grouped.push(copy)
    }
  }
  const important=grouped.filter(l=>l.priority==='warning')
  const selected=[...important]
  for(const label of grouped.filter(l=>!important.includes(l)).reverse()){
    if(selected.length-important.length>=5)break
    const half=Math.max(14,label.text.length*label.size/2)
    if(!selected.some(l=>Math.abs(l.x-label.x)<half+Math.max(14,l.text.length*l.size/2) && Math.abs(l.y-label.y)<18))selected.push(label)
  }
  return selected.reverse()
}
