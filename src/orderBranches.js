import {rescueDescription,describeRescue} from './bookRescue.js'
// Branch magnitudes are percentages unless the effect explicitly grants HP or shield.
export const BOOK_BRANCHES = {
  high: [
    {id:'assault',name:'强攻',values:[20,55],previousValues:{3:[35]},describe:n=>'本手整备的攻疗战令 +'+n+'%。'},
    {id:'hold',name:'坚守',values:[10,18],describe:n=>'每位实际受令成员额外获得 '+n+' 护盾。'},
  ],
  pair: [
    {id:'bulwark',name:'铁壁',values:[25,40],describe:n=>'本手列盾的护盾数值 +'+n+'%。'},
    {id:'rescue',name:'救护',values:[18,30],describe:rescueDescription},
  ],
  three: [
    {id:'volley',name:'齐射',values:[40,65],describe:n=>'受令游侠下次普攻追加一箭，造成自身攻击 '+n+'% 的伤害，每人最多储存一箭。'},
    {id:'snipe',name:'狙杀',values:[25,40],describe:n=>'受令游侠本波对行为型敌军和首领的伤害 +'+n+'%，重复受令取最高值。'},
  ],
}
export function emptyBranches(){return {high:null,pair:null,three:null}}
export function branchFor(key,id){return Object.hasOwn(BOOK_BRANCHES,key) && BOOK_BRANCHES[key].find(b=>b.id===id)}
// Issued orders retain their paid value across a balance change.
export function validIssuedValue(key,id,level,value){
  const branch=branchFor(key,id)
  return !!branch && [2,3].includes(level) &&
    (branch.values[level-2]===value || branch.previousValues?.[level]?.includes(value)===true)
}
export function activeBranch(game,key){
  const level=game.handLevels[key],b=branchFor(key,game.handBranches?.[key])
  if(!b || ![2,3].includes(level))return null
  const value=b.values[level-2]
  return {id:b.id,name:b.name,level,value,description:b.describe(value)}
}
export function advanceBook(game,key,id,{completeMissing=false}={}){
  const level=game.handLevels[key]
  if(![1,2].includes(level))return false
  if(Object.hasOwn(BOOK_BRANCHES,key)){
    const chosen=level===1?id:(game.handBranches[key] ?? (completeMissing?id:null))
    if(!branchFor(key,chosen) || (id!=null && id!==chosen))return false
    game.handBranches[key]=chosen
  }else if(id!=null)return false
  game.handLevels[key]++
  return true
}
export function completeLegacyBook(game,key,id){
  if(!['ready','shop'].includes(game.phase) || !branchFor(key,id) || ![2,3].includes(game.handLevels[key]) || game.handBranches[key])return false
  game.handBranches[key]=id
  return true
}
export function migrateBranches(game,saved){
  game.handBranches=emptyBranches()
  for(const key of Object.keys(game.handBranches)){
    if(game.handLevels[key]>=2 && branchFor(key,saved?.[key]))game.handBranches[key]=saved[key]
  }
}
export function reportBranch(row){
  const n=v=>Number((v || 0).toFixed(2))
  if(row.reason)return row.reason
  switch(row.id){
    case 'assault':return '额外攻击 +'+row.attack+' · 治疗力 +'+row.healPower
    case 'hold':case 'bulwark':return '实际额外赋盾 '+row.shield
    case 'rescue':return describeRescue(row)
    case 'volley':return '备箭 '+row.armed.length+' · 发射 '+row.shots+' · 生命伤害 '+n(row.damage)+' · 破盾 '+n(row.blocked)+(row.shots>row.hits?' · 尚未命中或落点已无存活目标':row.shots?'':' · 尚无可结算的基础攻击')
    case 'snipe':return '命中 '+row.hits+' · 额外生命伤害 '+n(row.damage)+' · 额外破盾 '+n(row.blocked)+(row.hits?'':' · 未命中符合条件的目标')
  }
}
