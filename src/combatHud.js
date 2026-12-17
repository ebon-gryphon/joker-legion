// The same pixel silhouettes are used in the HUD, accessible details and the world canvas.
export const hudMarks = {
  coin: ['001111100','011000110','110111011','110101011','110101011','110111011','011000110','001111100'],
  crystal: ['000110000','001111000','011011100','111011110','011011100','001111000','000110000','000010000'],
  life: ['011001100','111111110','111111110','011111100','001111000','000110000'],
  order: ['011111110','011111100','011111000','011111100','011111110','010000000','010000000','010000000'],
  danger: ['000010000','000111000','001101100','001101100','011101110','111111111','111101111'],
  guard: ['111111100','110001100','110001100','110001100','011011000','001110000','000100000'],
  heal: ['000110000','000110000','011111100','011111100','000110000','000110000'],
  lock: ['110000011','100010001','000010000','001111100','000010000','100010001','110000011'],
}
// Orders and formation are locked during combat. Tell the player what the cast will do.
const castHints={blast:'前排标记区将受轰击',rupture:'后排受击将延迟行动',sever:'标记区将受重击',pulse:'首领失血达上限8%即打断'}
export function castView(mark){
  if(!mark)return null
  const progress=mark.duration>0?Math.min(1,Math.max(0,1-mark.remaining/mark.duration)):0
  return {name:mark.name,hint:castHints[mark.mode] || '留意危险范围',progress:Math.round(progress*100)}
}
export function hudPath(rows){
  return rows.flatMap((row,y)=>[...row].map((v,x)=>v==='1'?'M'+x+' '+y+'h1v1h-1z':'')).join('')
}
export function paintHudMark(c,name,x,y,ink,pixel=1){
  c.fillStyle=ink
  hudMarks[name].forEach((row,j)=>{for(let i=0;i<row.length;i++)if(row[i]==='1')c.fillRect(x+i*pixel,y+j*pixel,pixel,pixel)})
}
