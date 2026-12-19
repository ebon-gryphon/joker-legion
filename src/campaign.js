import {emptyBranches} from './orderBranches.js'
import {applyInheritance,newRunId,openingLines} from './legacyRun.js'
import {waveInfo,finalWave} from './endless.js'
import { DOCTRINES, PRINTS_PER_WAVE, HANDS_PER_WAVE, JOKER_BY_ID, WAVES, FIELD_LIMIT } from './campaignRules.js'
import { DIFFICULTIES, SILENT_BOUNTY, commitFormation } from './tactics.js'
import { checkFinale, commitFinale, settleElite } from './finale.js'
import { prepareValor } from './captainOrders.js'
import { bellPlan, deployWings } from './wingRaid.js'
import { ORDER_BOOK, REGIMENTS } from './orders.js'
import { seedNumber, emptyTacticsReport, emptyWaveReport, log, effect, gainGold, copies, restoreBase, trigger, slotOf, faceOf } from './gameState.js'
import { replenish, waveDiscards } from './deck.js'
import { makeSchedule, spawnEnemies } from './waveSchedule.js'
import { performerOf } from './performers.js'
import { scoutRead, FEINT, settleConvoy } from './battlePlans.js'
import { restedSoldier } from './standingArmy.js'
import { grantExperience, advanceChampion } from './training.js'
import { refreshShop } from './fieldShop.js'
import { arrangeCamp, deliverEnlistments } from './campArmy.js'
import { applyOpeningItems } from './itemEffects.js'
import { initializeCombatStats, beginCombatStats, finishCombatStats } from './combatStats.js'
import {expireRescue} from './bookRescue.js'
import {ECONOMY_VERSION,ECONOMY_CONFIG,gainCrystals,waveCrystalIncome} from './economy.js'
import {createRewardShelf} from './waveRewards.js'
import {emptyWaveBonuses,advanceRewardBonuses} from './rewardModifiers.js'
import {LIFE_RULES,initialLifeMax,recordLifeEvent} from './playerLife.js'
import {createBuildState,resetBuildWave} from './buildPassives.js'

export function createPlayerRun(options,levels){
  return createGame({...options,runId:newRunId(),legacyLevels:levels})
}

export function createGame({ seed = 'JOKER-LEGION', doctrine = 'iron', difficulty = 'standard', mode: expeditionMode = 'standard', runId, legacyLevels } = {}) {
  const selected = DOCTRINES.find(item => item.id === doctrine) || DOCTRINES[0]
  const mode = Object.hasOwn(DIFFICULTIES, difficulty) ? difficulty : 'standard'
  const castle = initialLifeMax(mode)
  const game = {
    mode:expeditionMode==='endless'?'endless':'standard', lifeVersion:LIFE_RULES.version,lifeFailed:false,lifeEvents:[],lifeItemState:{redEchoUsed:false,flushCrownUsed:false},
    buildPassives:createBuildState(1),legacyLifeHistory:null,
    economyVersion:ECONOMY_VERSION,crystals:0,crystalIncomeWave:0,lastSettlement:null,finalWaveCleared:false,
    rewardState:{wave:0,claimedId:null},waveBonuses:{next:emptyWaveBonuses(),active:emptyWaveBonuses()},printsBudget:PRINTS_PER_WAVE,
    version: 1, campaignLength:WAVES.length, reserves: [], casualties: [], victorySeen: false, lastField: [], squadRules: 1, champion: null, royalMarch: false, orderRules: 3, discoveredHands: [], cardEdits: {}, printsLeft: PRINTS_PER_WAVE, orderTarget: null, trainedHere: false,
    handBranches:emptyBranches(), handLevels: Object.fromEntries(Object.keys(ORDER_BOOK).map(key => [key, 1])), seed: String(seed), rng: seedNumber(seed), sequence: 0, doctrine: selected.id,
    difficulty: mode, formation: 'guard', tacticsReport: emptyTacticsReport(), waveReport: emptyWaveReport(),
    talentVersion:1, pendingRecruit:null, phase: 'ready', preparedScore:0, bellReady:false, handsLeft: HANDS_PER_WAVE, handsBought: 0, paidHandsLeft: 0, legacyFieldSize: 0, trickUsed:false, palmedCard:null, keptCardId:null, convoyTaken: null, feint: null, wave: 1, waveTime: 0, time: 0, accumulator: 0,
    baseHp: castle, maxBaseHp: castle, gold: 8, energy: 16, maxEnergy: 16,
    energyRegen: 0, reserveUsed: false, promotions: 0, fusions: 0, fusionUses: {}, selected: [], hand: [], deck: [], allies: [], enemies: [],
    jokers: [{ ...JOKER_BY_ID[selected.joker], triggers: 0, flash: 0 }],
    shop: [], soldShop: [], rewards: [], rewardChosen: false, deployCooldown: 0, discardCooldown: 0,
    discards: 3, maxDiscards: 3, waveKills: 0, waveSpawned: 0, waveTimeout: null, spawnIndex: 0, schedule: [],
    logs: [], effects: [], chain: 0, chainTimer: 0, lastTrigger: null, lastDeploy: null,
    bossTelegraph: null, bossTimer: 0, healedCharge: 0, battleId: 1,
    upgrades: { power: 0, regeneration: 0 },
    stats: { deploys: 0, summoned: 0, kills: 0, lost: 0, healed: 0, damage: 0, goldEarned: 0, jokerTriggers: 0, maxChain: 0, bestHand: '高牌', bestPower: 0, wavesCleared: 0, discards: 0 },
  }
  game.stats.crystalsEarned=0
  replenish(game)
  makeSchedule(game)
  if(runId)applyInheritance(game,runId,legacyLevels)
  initializeCombatStats(game,{runId})
  const grants=openingLines(game.inheritance)
  log(game, `${performerOf(selected.id).name}已就位 · 起始搭档 ${game.jokers[0].name}`+(grants.length?' · '+grants.join(' ／ '):''), 'good')
  return game
}

export function beginBattle(game, request=null) {
  if (game.phase !== 'ready' || game.pendingRecruit || !game.allies.length) return false
  const tactic=request==null?null:checkFinale(game,request)
  if(request!=null && !tactic)return false
  if (game.feint) {
    const { fielded, target } = scoutRead(game)
    if (game.gold >= FEINT.stake && fielded.length >= 2 && fielded.includes(game.feint.flag)) {
      game.gold -= FEINT.stake
      Object.assign(game.feint, { target, result: 'active' })
      log(game, `敌将盯上${REGIMENTS[target].name} · 亮旗花费 ${FEINT.stake} 金币`, 'danger')
    } else {
      game.feint = null
      log(game, '兵力或金币不足，军团已收起假旗', 'normal')
    }
  }
  game.selected = []
  const bell=bellPlan(game)
  if (bell) game.tacticsReport.bellFlank={...bell,ids:[]}
  game.phase = 'battle'
  beginCombatStats(game)
  commitFormation(game)
  prepareValor(game)
  if(tactic)commitFinale(game,tactic)
  const shield = 3 * copies(game,'ward-pin')
  if (shield) {
    for (const ally of game.allies) ally.shield += shield
    trigger(game,'ward-pin','全军护盾 +'+shield)
  }
  spawnEnemies(game)
  deployWings(game)
  applyOpeningItems(game)
  log(game, `${waveInfo(game).name} · 全军入场 · 军团自动交战`, 'danger')
  return true
}

export function endWave(game) {
  if (game.phase !== 'battle') return
  // A forced settlement can retain the outgoing field until the next battle.
  for (const enemy of game.enemies) delete enemy.lanternPending
  settleConvoy(game, { cleared:true })
  const captain = game.allies.find(unit => unit.id === game.champion?.unitId && unit.hp > 0)
  if (captain) advanceChampion(game,captain)

  game.allies = game.allies.filter(unit => unit.echoUntil == null)
  const repair = copies(game,'gate-rivet')
  if (repair) { const healed=restoreBase(game,repair,{source:'gate-rivet',sourceId:'gate-rivet'});trigger(game,'gate-rivet','实际恢复 '+healed+' 生命') }
  game.stats.wavesCleared = game.wave
  recordLifeEvent(game,{kind:'end',source:'wave-clear',sourceId:'wave-'+game.wave})
  settleElite(game)
  finishCombatStats(game,'cleared')
  game.finalWaveCleared=finalWave(game)
  if(game.finalWaveCleared){
    regroupArmy(game);game.phase='won';game.selected=[];game.bossTelegraph=null
    game.rewards=[];game.shop=[];game.soldShop=[];game.rewardChosen=false;game.rewardState={wave:game.wave,claimedId:null};game.lastSettlement=null
    log(game,'终幕落定。军团凯旋，剩余生命 '+game.baseHp+'。','epic');effect(game,'burst',500,180,'军团凯旋','#e5c995');return
  }
  game.phase = 'shop'
  game.selected = []
  game.bossTelegraph = null
  const reward = game.finalWaveCleared?0:8 + game.wave * 2
  if (!game.finalWaveCleared && game.schedule.some(spawn => spawn.type === 'bellkeeper') && game.tacticsReport.tolls === 0) {
    game.tacticsReport.bounty = SILENT_BOUNTY
    log(game, `止钟赏金 +${SILENT_BOUNTY} · 鸣钟援军未出现`, 'epic')
  }
  const wages = game.finalWaveCleared?0:copies(game,'field-pay')
  gainGold(game, reward + game.tacticsReport.bounty + wages)
  const crystalTotal=game.crystalIncomeWave===game.wave?0:gainCrystals(game,waveCrystalIncome(game.wave))
  game.crystalIncomeWave=game.wave
  game.lastSettlement={wave:game.wave,gold:{base:reward,bounty:game.tacticsReport.bounty,wages,total:reward+game.tacticsReport.bounty+wages,balance:game.gold},
    crystals:{base:Math.min(crystalTotal,ECONOMY_CONFIG.crystalsPerWave),bonus:Math.max(0,crystalTotal-ECONOMY_CONFIG.crystalsPerWave),total:crystalTotal,balance:game.crystals}}
  if(game.lastCombatReport)game.lastCombatReport.economy=JSON.parse(JSON.stringify(game.lastSettlement))
  if (wages) trigger(game,'field-pay','分红 +'+wages+' 金币')
  // Keep the battlefield backdrop separate from the restored camp roster.
  game.lastField = game.allies.slice(0,FIELD_LIMIT).map(u => ({
    id:u.id, appearanceId:u.appearanceId, pattern:u.pattern || null, variantRank:u.variantRank || null, grade:u.grade ?? 0, x:u.x, y:u.y, level:u.level,
    fusion:u.fusion || null, standard:!!u.standard,
  }))
  regroupArmy(game)
  game.victorySeen = false
  game.trainedHere = false
  game.rewards=createRewardShelf(game)
  game.rewardState={wave:game.wave,claimedId:null}
  game.rewardChosen = false
  game.bonusDiscard = 0
  refreshShop(game)
  log(game, `第 ${game.wave} 波守住了 · 金币 +${reward} · 蓝水晶 +${crystalTotal}${game.lastSettlement.crystals.bonus?'（含大波次额外 '+game.lastSettlement.crystals.bonus+'）':''} · 免费三选一`, 'good')
}

export function retireEndless(game) {
  if(game.mode!=='endless' || game.phase!=='shop') return false
  game.phase='retired'
  game.bossTelegraph=null
  game.lastCombatReport={...game.lastCombatReport,runOutcome:{status:'retired',wave:game.wave,clearedWaves:game.stats.wavesCleared,terminal:true,finalWave:game.wave}}
  return true
}

export function regroupArmy(game) {
  expireRescue(game.combatLedger)
  game.allies = [...game.allies.filter(u => u.echoUntil == null).map(restedSoldier), ...game.casualties]
  game.casualties = []
  for (const unit of game.allies) grantExperience(game,unit,1)
  if (game.champion && !game.allies.some(unit => unit.id === game.champion.unitId)) game.champion.unitId = null
  arrangeCamp(game)
}

export function nextWave(game) {
  if (game.phase !== 'shop' || !game.rewardChosen || finalWave(game)) return false
  advanceRewardBonuses(game)
  game.reserveUsed = false
  game.preparedScore = 0
  game.bellReady = false
  game.handsLeft = HANDS_PER_WAVE+game.waveBonuses.active.hands
  game.handsBought = 0
  game.paidHandsLeft = 0
  game.legacyFieldSize = game.allies.length > FIELD_LIMIT ? game.allies.length : 0
  game.wave++
  makeSchedule(game)
  game.lifeEvents=[];game.lifeItemState={redEchoUsed:false,flushCrownUsed:false};resetBuildWave(game)
  game.royalMarch = false
  game.lastField = []
  game.victorySeen = false
  game.trickUsed = false
  game.palmedCard = null
  game.convoyTaken = null
  game.feint = null
  game.phase = 'ready'
  game.waveTime = 0
  game.waveTimeout = null
  game.fusionUses = {}
  game.waveReport = emptyWaveReport()
  game.tacticsReport = emptyTacticsReport()
  game.waveKills = 0
  game.waveSpawned = 0
  game.battleId++
  game.discards = waveDiscards(game,game.waveBonuses.active)
  game.bonusDiscard=0
  game.energy = game.maxEnergy
  game.deployCooldown = 0
  game.discardCooldown = 0
  game.selected = []
  game.effects = []
  game.chain = 0
  game.chainTimer = 0
  game.bossTelegraph = null
  game.lastDeploy = null
  game.rewards = []
  game.shop = []
  game.soldShop = []
  const kept = game.hand.find(card => card.id === game.keptCardId)
  game.hand = kept ? [kept] : []
  if(kept)game.returnedCardId=kept.id
  else delete game.returnedCardId
  game.keptCardId = null
  game.deck = []
  replenish(game)
  if (game.champion && !game.champion.unitId && !game.hand.some(c => slotOf(c) === game.champion.slot)) {
    const index = game.deck.findIndex(c => slotOf(c) === game.champion.slot)
    if (index >= 0) [game.hand[7],game.deck[index]] = [game.deck[index],game.hand[7]]
  }
  deliverEnlistments(game)
  game.rewardChosen = false
  game.orderTarget = null
  game.trainedHere = false
  game.printsLeft = game.printsBudget = PRINTS_PER_WAVE+game.waveBonuses.active.prints
  initializeCombatStats(game)
  log(game, `${waveInfo(game).name}即将来袭 · 可整编驻军或继续征兵`, 'danger')
  if (kept) log(game,'夹层从袖底取回 ' + faceOf(kept),'good')
  return true
}
