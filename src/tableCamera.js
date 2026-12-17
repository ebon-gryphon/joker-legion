import {CAMP_AREA} from './formation.js'
import {unitPaintSize} from './fieldReadability.js'

export function tableUnitSize(unit,camp,count){
  const base=unitPaintSize(unit)
  const zoom=camp?1.7:1.65-Math.min(1,Math.max(0,(count-8)/12))*.2
  return {width:Math.round(base.width*zoom),height:Math.round(base.height*zoom)}
}

// Feet stay in world coordinates. Only the presentation stretches lane depth.
export function tableCamera(width,height,camp,units){
  const living=units.filter(u=>u.hp>0 && !u.dead)
  let lo=CAMP_AREA.left-76,hi=CAMP_AREA.right+76
  if(!camp){
    const feet=living.map(u=>({x:u.x,size:tableUnitSize(u,false,living.length)}))
    lo=Math.min(230,...feet.map(f=>f.x-f.size.width/2-20))
    hi=Math.max(770,...feet.map(f=>f.x+f.size.width/2+20))
  }
  const scale=Math.max(.01,Math.min(width/(hi-lo),height/300))
  const left=Math.round(width/2-(hi+lo)/2*scale)
  // Use the occupied lanes with a minimum depth so a lone survivor never
  // causes the camera to jump or magnifies a one-pixel move across the field.
  const low=camp?CAMP_AREA.top:Math.min(190,...living.map(u=>u.y))
  const high=camp?CAMP_AREA.bottom:Math.max(318,...living.map(u=>u.y))
  const headroom=Math.max(132,...living.map(u=>tableUnitSize(u,camp,living.length).height+45))
  const topFeet=Math.max(headroom,height/scale*.36)
  const bottomFeet=Math.max(topFeet+1,height/scale*.91)
  const depth=(bottomFeet-topFeet)/(high-low)
  return {scale,left,top:0,depth,start:topFeet+(192-low)*depth,
    viewport:{left:0,top:0,right:width,bottom:height}}
}
