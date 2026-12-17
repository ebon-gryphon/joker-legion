import {escortTrace} from './escort.js'
import { copies } from './gameState.js'
import { HEART_ENGINE, IRON_BANNER, JOKER_BY_ID, RED_ECHO_HEAL } from './campaignRules.js'
import { lifeItemPreview } from './playerLife.js'

export const DEMO_ITEM_IDS=['score-chalk','pair-ink','third-act','iron-banner','red-echo','heart-engine']
const countSuit=(cards,suits)=>cards.filter(card=>suits.includes(card.suit)).length
const hasPair=cards=>new Set(cards.map(card=>card.rank)).size<cards.length

const DIAMOND_LIMIT=3
export const diamondGold=scoring=>Math.min(DIAMOND_LIMIT,countSuit(scoring,'♦'))

export function diamondTrace(scoring) {
  const gold=diamondGold(scoring)
  const faces=scoring.filter(c=>c.suit==='♦').map(c=>c.suit+c.rank)
  return {id:'diamond-bank',label:JOKER_BY_ID['diamond-bank'].name,phase:'afterOrder',quantity:1,
    condition:`每张计分方片给 1 金币，每手最多 ${DIAMOND_LIMIT} 金币。`,
    eligible:gold>0,applied:gold>0,potential:{gold},actual:null,
    reason:gold ? faces.join(' ')+' · 金币 +'+gold+(faces.length>gold?'（已封顶）':'')
      : '没有方片参与计分，随打的方片不给金币。'}
}

function scoreRules(scoring,key,containsPair) {
  return [
    {id:'score-chalk',units:1,perLayer:2,condition:'每手生效'},
    {id:'red-thread',units:countSuit(scoring,['♥','♦']),perLayer:1,condition:'每张计分红桃或方片'},
    {id:'black-wax',units:countSuit(scoring,['♠','♣']),perLayer:1,condition:'每张计分黑桃或梅花'},
    {id:'court-seal',units:scoring.filter(card=>['J','Q','K'].includes(card.rank)).length,perLayer:2,condition:'每张计分 J、Q、K'},
    {id:'straight-compass',units:Number(['straight','straightFlush'].includes(key)),perLayer:4,condition:'顺子或同花顺'},
    {id:'score-ticket',units:1,perLayer:10,condition:'成功出牌时自动使用一张',consumable:true},
    {id:'pair-ink',units:Number(containsPair),perLayer:3,condition:'最高牌型中含同点数组合'},
  ]
}
export const CHIP_ITEMS=scoreRules([],null,false).map(rule=>rule.id)

// This is the same list used by scoreItemChips, not a second scoring formula.
export function scoreContributionRows(game,scoring,key,containsPair=hasPair(scoring)) {
  return scoreRules(scoring,key,containsPair).filter(rule=>copies(game,rule.id)>0).map(rule=>{
    const quantity=copies(game,rule.id),usedQuantity=rule.consumable?Math.min(1,quantity):quantity
    const delta=usedQuantity*rule.units*rule.perLayer
    return {id:rule.id,label:JOKER_BY_ID[rule.id].name,quantity,usedQuantity,units:rule.units,perLayer:rule.perLayer,
      phase:'chips',consumable:!!rule.consumable,condition:rule.condition,eligible:rule.units>0,applied:delta>0,delta,
      reason:delta>0?rule.consumable?'本手只消耗一张，成功出牌后才扣除。':'符合条件，先加筹码再乘倍率。':rule.id==='pair-ink'?'本手最高牌型没有同点数组合。':rule.id==='straight-compass'?'本手不是顺子或同花顺。':'没有符合条件的计分牌；未计分的附带牌不触发。'}
  })
}

export function itemTrace(game,plan,{scoring=[],cards=scoring,mode='preview'}={}) {
  const chipRows=scoreContributionRows(game,scoring,plan.key,plan.containsPair)
  const ordinal=(game.stats?.deploys || 0)+1
  const hearts=countSuit(scoring,['♥']),army=(game.allies || []).filter(unit=>unit.hp>0)
  const life=lifeItemPreview(game,{scoring,containsFlush:plan.containsFlush})
  // Explain misses in preview. Only an actual payout gets a gold receipt.
  const bank=copies(game,'diamond-bank') && (mode==='preview' || diamondGold(scoring))
  return DEMO_ITEM_IDS.map(id=>{
    const quantity=copies(game,id),label=JOKER_BY_ID[id].name
    let row={id,label,quantity,phase:'afterOrder',eligible:false,applied:false,reason:'尚未持有这件道具。',condition:'',potential:{}}
    if (id==='score-chalk' || id==='pair-ink') {
      const chip=chipRows.find(item=>item.id===id)
      row={...row,phase:'chips',condition:id==='score-chalk'?'每手生效':'最高牌型含同点数组合',potential:{chips:chip?.delta || 0},...(chip || {})}
    } else if (id==='third-act') {
      const eligible=ordinal%3===0,star=plan.recruits?.[0]?.level || plan.reserve?.[0]?.level || 1
      const withoutEcho=Math.max(1,plan.returning?game.champion?.level || 1:1,plan.royalOrder?3:1)
      row={...row,phase:'muster',condition:'全局每第三次成功出牌',counter:{ordinal,period:3,until:eligible?0:3-ordinal%3},eligible,
        potential:{starGain:eligible?Math.max(0,star-withoutEcho):0},
        reason:!eligible?'这是本局第 '+ordinal+' 手，还未到第三手触发位。':star<=withoutEcho?'已有返场星级或皇家密令，本手不额外升星。':!plan.actualUnits?'本手新兵升星，融合时按升星后的材料结算，集训时计入经验。'+(plan.waiting?'进入候补也保留星级。':''):'本手领队升星，最高三星。'}
    } else if (id==='iron-banner') {
      const eligible=!!plan.containsPair
      const front=[...army,...(plan.recruits || [])].filter(unit=>unit.type==='knight' && unit.echoUntil==null && !unit.dead)
      const injured=front.filter(unit=>unit.hp<unit.maxHp)
      const remaining=front.length-injured.length
      row={...row,condition:`牌型含对子时，领队或集训者获 ${IRON_BANNER.shield} 护盾，铁卫各恢复 ${IRON_BANNER.heal} 生命。`,
        eligible,potential:{shield:eligible&&(plan.actualUnits>0 || plan.trainingXp>0)?IRON_BANNER.shield:0,healed:eligible?injured.length*IRON_BANNER.heal:0},
        reason:!eligible?'本手没有同点数组合，旗手不触发。':
          (!plan.actualUnits?'融合或候补不授盾，按安置后的在阵铁卫结算。':'')+
          (!front.length?'当前无在阵铁卫。':'')+
          (injured.length?`${injured.length} 名伤兵各恢复 ${IRON_BANNER.heal} 生命。`:'')+
          (remaining?plan.bannerCardId?`改点牌参与计分，${remaining} 名满血铁卫本波受伤存活后各恢复 ${IRON_BANNER.heal} 生命，限一次。`:
            '满血铁卫即时有效治疗为 0。鬼手改点牌参与计分时可留到本波交战。':'')}
    } else if (id==='red-echo') {
      row={...row,condition:`每张计分红心治疗友军 ${RED_ECHO_HEAL} 点，满血留到本波交战。每波首次至少两张计分红心恢复 1 点玩家生命。`,eligible:hearts>0,
        potential:{healed:hearts*RED_ECHO_HEAL,lifeHealed:life.redEchoLife.restored},life:life.redEchoLife,
        reason:!hearts?'没有红心参与计分；附带但未计分的红心不触发。':
          (army.every(unit=>unit.hp>=unit.maxHp)?`全员满血，当前有效治疗为 0。本波可留 ${hearts} 次，友军受伤存活后每次用一次。`:'优先治疗最虚弱友军，满血后剩余次数留到本波交战。')+' '+life.redEchoLife.reason}
    } else if (id==='heart-engine') {
      const charge=game.healedCharge || 0
      const {threshold,damage}=HEART_ENGINE
      row={...row,phase:'combat',condition:JOKER_BY_ID[id].description,eligible:false,
        counter:{charge,threshold,remaining:Math.max(0,threshold-charge)},potential:{damagePerTarget:damage},
        reason:`当前有效治疗蓄能 ${Number(charge.toFixed(1))}/${threshold}。满血治疗不积累，目标由受疗者位置决定。`}
    }
    if (!quantity) return {...row,eligible:false,applied:false,reason:'尚未持有这件道具。',actual:null}
    return {...row,applied:row.phase==='chips'?row.applied:row.eligible,actual:null}
  }).concat(bank ? [diamondTrace(scoring)] : [],escortTrace(game,plan,cards))
}
