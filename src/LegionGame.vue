<script setup>
import {waveInfo as getWaveInfo} from './endless.js'
import {spawnPosition} from './waveSchedule.js'
import {quarry} from './enemyBehavior.js'
import KeyMark from './KeyMark.vue'
import { previewLead, preferLead } from './musterLead.js'
import {formationMatch, orderCue, bellStatus, bellCue, captainCue} from './tacticalBrief.js'
import {coversWings,wingThreat} from './wingRaid.js'
import OrderTargets from './OrderTargets.vue'
import TableMuster from './TableMuster.vue'
import ArmyRecap from './ArmyRecap.vue'
import HandRoutes from './HandRoutes.vue'
import {SIGNATURES,signatureHint,signatureOf,signatureStatus,signatureText} from './signature.js'
import PlayLines from './PlayLines.vue'
import ExtraHandOffer from './ExtraHandOffer.vue'
import {extraHandOffer,buyAndSelect} from './extraHandOffer.js'
import {playLines,pickLine,echoPreview} from './roleLines.js'
import {growthOption,escortRoutes,handRoutes,heldPair,pickHandRoute} from './handRoutes.js'
import HudMark from './HudMark.vue'
import {castView} from './combatHud.js'
import {isBoss} from './bossRules.js'
import {ENEMY_CATALOG} from './enemyCatalog.js'
import { provide, ref, computed, onMounted, onBeforeUnmount, watch, nextTick, toRaw } from 'vue'
import {orderChoices} from './orderChoices.js'
import {escortRule,escortHint,ambushBrief} from './escort.js'
import * as rules from './engine.js'
import { createBattlefield } from './battlefield.js'
import { createAudio } from './audio.js'
import PixelSprite from './PixelSprite.vue'
import DraggedSoldier from './DraggedSoldier.vue'
import RelicArt from './RelicArt.vue'
import JokerTable from './JokerTable.vue'
import TableSettings from './TableSettings.vue'
import ScoreBreakdown from './ScoreBreakdown.vue'
import ScoreSequence from './ScoreSequence.vue'
import RecruitReveal from './RecruitReveal.vue'
import HighTierReveal from './HighTierReveal.vue'
import BattlePayoffs from './BattlePayoffs.vue'
import {createPresentationController} from './presentationEvents.js'
import {createPresentationScene} from './presentationScene.js'
import './presentation.css'
import PerformerGuide from './PerformerGuide.vue'
import { performerOf } from './performers.js'
import { recallTarget } from './lure.js'
import { sleevePlan } from './sleevePlan.js'
import { getSpriteFrame, pixelAssetUrl } from './spriteAtlas.js'
import ArmyCodex from './ArmyCodex.vue'
import SuitMark from './SuitMark.vue'
import BookBranchCards from './BookBranchCards.vue'
import {BOOK_BRANCHES,completeLegacyBook} from './orderBranches.js'
import { ORDER_BOOK } from './orders.js'
import { GRADES, QUALITIES } from './quality.js'
import SquadBench from './SquadBench.vue'
import TalentList from './TalentList.vue'
import TalentChoice from './TalentChoice.vue'
import RecruitDecision from './RecruitDecision.vue'
import SoldierSheet from './SoldierSheet.vue'
import { inCampArea } from './formation.js'
import HandCards from './HandCards.vue'
import FieldManual from './FieldManual.vue'
import { loadExpedition, saveExpedition, storageKey } from './expeditionStorage.js'
import { championProgress,trainingPreview,orderGrowth } from './training.js'
import { MUSTER_GROWTH } from './campaignRules.js'
import CampRoster from './CampRoster.vue'
import BattlePlan from './BattlePlan.vue'
import OfferCard from './OfferCard.vue'
import FieldMarket from './FieldMarket.vue'
import {shopActionAvailability} from './fieldShop.js'
import WarCollege from './WarCollege.vue'
import HandBook from './HandBook.vue'
import CardPress from './CardPress.vue'
import { PAY_WAGONS, plannedWagon, activeWagon } from './convoy.js'
import { REGIMENTS } from './orders.js'
import EnemyPortrait from './EnemyPortrait.vue'
import { HOSTILE, DIFFICULTIES, FORMATION_BY_ID, nextChime, scoutWave, canFocus, dedicatedGuard } from './tactics.js'
import { FUSION_BY_ID, fusionCost, fusionTierLabel, workshopPairs, mergeWarning,mergePreview,mergeKind } from './forge.js'
import { fusionProfessionNames } from './professionFusion.js'
import MergeWarning from './MergeWarning.vue'
import {reportLeaders} from './reportView.js'
import WaveReport from './WaveReport.vue'
import EconomySummary from './EconomySummary.vue'
import BuildPassives from './BuildPassives.vue'
import {playerLifeView} from './playerLife.js'
import FeintTable from './FeintTable.vue'
import FinaleChoice from './FinaleChoice.vue'
import { FINALE, finaleHint } from './finale.js'
import { dailySeed, dailyRecordKey, betterDailyRun, validDailyRecord } from './daily.js'
import { CARD_CATALOG, getCardDesign } from './cardCatalog.js'
import TutorialCoach from './TutorialCoach.vue'
import { initOnboarding, updateOnboarding, skipOnboarding, featureVisible, onboardingView, fieldLesson, learnLesson, replayLessons, FIELD_LESSONS, handRestHint } from './onboarding.js'
import LegionInheritance from './LegionInheritance.vue'
import {energyLimit,enrollOldRun} from './legacyRun.js'
import {PAYOUT,terminalPhase,outcomeOf,purchaseLevel,settleProfile} from './legacyRules.js'
import {updateProfile} from './legacyStorage.js'
import { combatSummary } from './combatStats.js'
import { loadCombatHistory, saveCombatHistory, exportCombatHistory } from './combatHistory.js'
import { displayName, secondaryIdentity } from './soldierIdentity.js'
import './experience.css'
import './economy-ui.css'

const { createGame, previewHand, selectCard, discard, deploy, tick, buyJoker, sellJoker, rerollShop, nextWave, chooseReward } = rules
const doctrines = rules.DOCTRINES
const jokerDefinitions = rules.JOKERS
const waves = rules.WAVES
const suitOrder = ['♠', '♥', '♣', '♦']
const typeNames = { knight: '铁卫', tank: '铁卫', ranger: '游侠', healer: '牧师', mage: '术士', arcanist: '术士' }
const relicOrder = ['iron-banner', 'red-echo', 'third-act', 'blood-pact', 'crossfire', 'diamond-bank', 'heart-engine', 'last-laugh', 'royal-command', 'flush-crown']
const relicFrame = joker => Math.max(0, relicOrder.indexOf(joker?.id))
const cardDesign = card => getCardDesign(card) || CARD_CATALOG[0]
const codex = ref(false), codexSuit = ref('♠'), codexMember = ref(CARD_CATALOG[0])
function openCodex(card) {
  if (card) { codexMember.value = cardDesign(card); codexSuit.value = codexMember.value.suit }
  codex.value = true; audio.unlock()
}
function jokerInfo(item) { return typeof item === 'object' ? { ...jokerDefinitions.find(j => j.id === item.id), ...item } : jokerDefinitions.find(j => j.id === item) || { id: item, name: item, description: '' } }
const newSeed = () => Math.floor(Math.random() * 900000) + 100000
const game = ref(createGame({ seed: newSeed(), doctrine: doctrines[0].id }))
const onboarding = computed(()=>onboardingView(game.value))
const feature = key => featureVisible(game.value,key)
const combatHistory = ref([]), historySelection = ref(''), historyAvailable = ref(true)
let historySavedReport
try { combatHistory.value=loadCombatHistory(localStorage) } catch { historyAvailable.value=false }
const currentCombat = computed(()=>combatSummary(game.value))
const life=computed(()=>playerLifeView(game.value))
const selectedCombat = computed(()=>historySelection.value ? combatHistory.value.find(record=>record.waveId===historySelection.value) : currentCombat.value)
function recordCombatHistory() {
  const summary=game.value.lastCombatReport
  if (!summary?.ended || summary===historySavedReport) return
  try { combatHistory.value=saveCombatHistory(localStorage,summary);historyAvailable.value=true;historySavedReport=summary }
  catch { historyAvailable.value=false }
}
function downloadCombatHistory() {
  recordCombatHistory()
  const records=[...combatHistory.value]
  const current=game.value.lastCombatReport
  if (current?.ended && !records.some(record=>record.waveId===current.waveId)) records.push(current)
  const blob=new Blob([exportCombatHistory(records)],{type:'application/json;charset=utf-8'})
  const url=URL.createObjectURL(blob), link=document.createElement('a')
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
  link.href=url;link.download='joker-legion-battles-'+date+'.json'
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const tutorialPreference='joker.legion.guide.finished'
function guidePreference(value){
  try{
    if(value!==undefined)localStorage.setItem(tutorialPreference,String(value))
    return localStorage.getItem(tutorialPreference)==='true'
  }catch{return false}
}
function skipTutorial(scope) {
  if(skipOnboarding(game.value,scope)){
    if(scope==='all')guidePreference(true)
    save()
  }
}
function acknowledgeLesson(id){
  if(learnLesson(game.value,id))save()
}
function revisitGuide(){
  guidePreference(false)
  if(!intro.value){replayLessons(game.value);save()}
}
function openTutorialTarget(target) {
  if (target==='trick') { if(trickBlock.value) openGuide('performer'); else if(!trickArmed.value) armTrick();return }
  setDesk(target)
  if (target==='orders' && onboarding.value?.stepId==='w1-shield') orderDetails.value=true
}
const briefing = ref(false), pokerPanel = ref(null)
const desk = ref('field'), deskBody = ref(null), scenePanel = ref(null), fieldMember = ref(null)
const lesson=computed(()=>{
  if(desk.value==='orders' && onboarding.value?.stepId)return null
  if(desk.value==='soldier' && inspectedSoldier.value?.side!=='ally')return null
  return fieldLesson(game.value,desk.value)
})
const inspectedSoldier = computed(()=>game.value.allies.find(unit=>unit.id===fieldMember.value) || game.value.enemies.find(unit=>unit.id===fieldMember.value))
let soldierReturnDesk = 'field'
let panelTrigger
const controlArt = Object.fromEntries(['stamps','ink','ticket','banner','tab'].map(material => [
  '--control-' + material, 'url("' + new URL(pixelAssetUrl('control-' + material), document.baseURI).href + '")',
]))
const orderDetails = ref(false)
const comparing=ref(false),pairMark=ref(null)
const rarityReceipt=ref(null)
// Visual receipts are deliberately outside the saved game. Reloading never replays a settlement.
const scoreReceipt=ref(null)
const deployReceipt=ref(null),fusionReceipt=ref(null),scoreSequenceRef=ref(null)
const presentationEnabled=ref(true),presentationPaused=ref(false),presentationSpeed=ref(1),presentationConsumedIds=ref([]),presentationEvents=ref([])
const lastCombatCue=computed(()=>presentationEvents.value.filter(event=>event.actual).at(-1))
const performanceFeed=createPresentationController(),presentationScene=createPresentationScene()
const sceneWave=()=>String(game.value.seed)+'/'+game.value.battleId+'/'+game.value.wave
let fusionPresentationId=null
let battlefieldCues=[]
let presentationSuppressedUnits=[]
let presentationSuppressedEffects=[]
function suppressQualityEffects(before) {
  const old=new Set((before.effects || []).map(effect=>effect.id))
  const ids=game.value.effects.filter(effect=>!old.has(effect.id) && effect.type==='burst' && /传说|神话|棱彩|精良|稀有|卓越/.test(String(effect.text || ''))).map(effect=>effect.id)
  presentationSuppressedEffects=[...new Set([...presentationSuppressedEffects,...ids])]
}
const presentationSounds=new Set()
function resetPresentation({fresh=false}={}) {
  scoreReceipt.value=null;deployReceipt.value=null;fusionReceipt.value=null;fusionPresentationId=null
  presentationPaused.value=false;presentationConsumedIds.value=[];presentationEvents.value=[]
  if(fresh)presentationScene.reset();else presentationScene.skip()
  performanceFeed.reset(toRaw(game.value))
  battlefieldCues=[]
  presentationSuppressedUnits=[]
  presentationSuppressedEffects=[]
  presentationSounds.clear()
  const boundary=game.value.logs.findIndex(row=>row.text===getWaveInfo(game.value)?.name+'即将来袭 · 可整编驻军或继续征兵')
  const recent=boundary>=0?game.value.logs.slice(0,boundary):game.value.logs
  const past=(game.value.combatLedger?.orders || []).some(order=>(order.recruitment?.grade || 0)>4) || recent.some(row=>/融合为(神话|棱彩)/.test(row.text))
  presentationScene.prime(sceneWave(),past)
}
function acceptPresentation(before) {
  const facts=performanceFeed.onDeploy(before,toRaw(game.value))
  scoreReceipt.value=game.value.lastDeploy?.scoreTrace || null
  suppressQualityEffects(before)
  const unit=facts && [...game.value.allies,...game.value.reserves].find(member=>member.id===facts.recruitment.unitId)
  deployReceipt.value=facts?{...facts,talents:game.value.lastDeploy.talents,actualUnit:unit?JSON.parse(JSON.stringify(toRaw(unit))):null,changedCardIds:before.hand.filter(card=>card.baseFace && before.selected.includes(card.id)).map(card=>card.id)}:null
  if(facts?.recruitment.status==='fielded')presentationSuppressedUnits=[...new Set([...presentationSuppressedUnits,facts.recruitment.unitId])]
  if(facts)presentationScene.accept({...facts,id:scoreReceipt.value.id},{waveKey:sceneWave(),army:liveAllies.value.map(unit=>unit.id)})
  presentationPaused.value=false;fusionReceipt.value=null;fusionPresentationId=null
  presentationEvents.value=performanceFeed.getEvents()
}
function presentationStep({id,step,done}) {
  if(done || id!==scoreReceipt.value?.id || !presentationEnabled.value || reducedMotion.value)return
  const key=id+'/'+step.id
  if(presentationSounds.has(key))return
  presentationSounds.add(key)
  presentationScene.stage(id,step.id)
  if(step.id==='quality' && game.value.lastDeploy.captainGrade>=4)audio.presentationCue?.('reveal',{grade:game.value.lastDeploy.captainGrade})
  if(step.id==='muster' && game.value.lastDeploy.captainGrade>4)audio.presentationCue?.('cheer',{grade:game.value.lastDeploy.captainGrade,full:presentationScene.get().cheer?.full})
  if(step.id==='order')audio.presentationCue?.('order')
}
function presentationComplete({id,reason}) {
  if(!presentationConsumedIds.value.includes(id))presentationConsumedIds.value=[...presentationConsumedIds.value,id].slice(-100)
  presentationScene.complete(id,reason)
  if(reason!=='finished')audio.quietPresentation?.()
}
function skipPresentation() {scoreSequenceRef.value?.finish('skipped');presentationScene.skip();battlefieldCues=[];fusionReceipt.value=null;fusionPresentationId=null;audio.quietPresentation?.()}
function togglePresentation() {
  presentationEnabled.value=!presentationEnabled.value
  performanceFeed.setEnabled(presentationEnabled.value);presentationScene.setEnabled(presentationEnabled.value)
  if(!presentationEnabled.value){skipPresentation();battlefieldCues=[];presentationEvents.value=[]}
}
let receiptTimer
const campTabs = [['orders','出牌征兵'],['feint','亮假旗'],['forge','升星融合'],['brief','阵型军议'],['press','牌匠改印'],['finale','压轴战术']]
const shopTabs = [['brief','下波军情'],['report','本波战报']]
const trickArmed = ref(false), palmId = ref(null)
const hero = computed(() => performerOf(game.value.doctrine))
const palmTarget = computed(() => game.value.hand.find(card => card.id === palmId.value))
const fieldSide = computed(() => ({ mirror:'ally', escape:'ally', bell:'enemy' })[hero.value.id])
const trickTargets = computed(() => fieldSide.value === 'enemy' ? liveEnemies.value : liveAllies.value)
const secondaryTypes = computed(() => Object.keys(REGIMENTS).filter(type => roleCounts.value[type] && type !== (preview.value.target || game.value.orderTarget)))
const echoDescription = computed(() => echoPreview(preview.value))
const trickBlock = computed(() => {
  const g = game.value, id = hero.value.id
  if (g.trickUsed) {
    const kept = g.hand.find(card => card.id === g.keptCardId)
    return kept ? '袖中 ' + kept.suit + kept.rank + ' · 下波起手取回' : '本波已用'
  }
  if (id === 'sleeve') return g.phase === 'shop' ? '' : g.mode!=='endless' && g.wave === waves.length ? '终幕无下波留牌' : '战后商店可藏一张手牌'
  if (id === 'ghost' || id === 'voice') {
    if (!rules.inCamp(g)) return '战前可用'
    if (!ordersOpen.value) return '出牌次数已用完'
    if (id === 'voice' && !g.paidHandsLeft && g.energy < 2) return '军令不足'
    return ''
  }
  if (g.phase !== 'battle') return '交战后可用'
  if (!liveAllies.value.length) return '等待友军'
  return trickTargets.value.length ? '' : '等待敌军入场'
})
function cancelTrick() { trickArmed.value = false; palmId.value = null }
function armTrick() {
  if (trickArmed.value) { cancelTrick(); return }
  if (trickBlock.value) return
  if (['ghost','voice'].includes(hero.value.id)) setDesk('orders')
  else setDesk('field')
  trickArmed.value = true
  if (hero.value.id === 'ghost') palmId.value = game.value.selected.at(-1) || null
}
function playTrick(id, step) {
  const before=hero.value.id==='voice'?rules.snapshotGame(toRaw(game.value)):null
  if (!trickArmed.value || !rules.useTrick(game.value,id,step)) return
  updateOnboarding(game.value,'trick')
  cancelTrick()
  if (game.value.pendingRecruit){skipPresentation();setDesk('orders')}
  else if (hero.value.id === 'voice') { acceptPresentation(before); showRarity() }
  audio.play(hero.value.id)
  if (hero.value.id!=='voice' || !scoreReceipt.value) note(game.value.logs[0].text)
  save()
}
function openGuide(id) {
  if (id === 'allies') openCodex()
  else if (id === 'book' || id === 'performer') pokerPanel.value = id
  else briefing.value = 'guide'
}
const postBattleDesk = computed(() => game.value.rewardChosen ? 'market' : game.value.victorySeen ? 'supply' : 'victory')
function openSupplies() {
  if (game.value.phase !== 'shop' || game.value.rewardChosen) return
  game.value.victorySeen = true
  setDesk('supply')
  save()
}
const deskStamps = { orders:'cards', feint:'trick', forge:'forge', brief:'enemies', press:'press', finale:'order', watch:'time', supply:'order', market:'coin', college:'book', report:'order' }
const battleTabs = [['watch','战况']]
const deskTabs = computed(()=>(game.value.phase==='ready' ? campTabs : game.value.phase==='shop' ? shopTabs : battleTabs)
  .filter(([id])=>feature(id) && (id!=='finale' || finaleAvailable.value)))
const deskName = computed(() => [...campTabs, ...shopTabs, ...battleTabs, ['soldier','士兵详情'],['supply','选择补给'],['victory','守城战报'],['market','小丑商店']].find(([id]) => id === desk.value)?.[1] || '随军手册')
function setDesk(id, trigger) {
  comparing.value=false
  if(game.value.pendingRecruit && !['orders','forge','menu','soldier'].includes(id))id='orders'
  if (!feature(id)) { note('该功能会在后续引导开放，也可随时结束引导开放全部。');return }
  if (game.value.phase === 'shop' && (id === 'field' || ['victory','supply','market'].includes(id))) id = postBattleDesk.value
  if (id === 'orders' && !rules.inCamp(game.value)) return
  if(desk.value==='forge' && id!=='forge' && fusionReceipt.value)skipPresentation()
  cancelTrick()
  cancelFieldDrag()
  if (id!=='soldier') fieldMember.value=null
  if (desk.value === 'field' && id !== 'field') panelTrigger = trigger || document.activeElement
  desk.value=id
  nextTick(() => {
    if (desk.value !== id) return
    if (id === 'field') {
      if (panelTrigger?.isConnected && panelTrigger.getClientRects().length) panelTrigger.focus({preventScroll:true})
      panelTrigger = null
    } else {
      if (deskBody.value) deskBody.value.scrollTop=0
      scenePanel.value?.focus({preventScroll:true})
    }
  })
}
async function toggleOrderDetails() {
  comparing.value=false
  orderDetails.value = !orderDetails.value
  if (orderDetails.value) {
    await nextTick()
    deskBody.value?.querySelector('#order-details')?.scrollIntoView({block:'nearest'})
  }
}
function enterPhase() {
  orderDetails.value=false
  setDesk(game.value.phase === 'ready' ? 'orders' : game.value.phase === 'shop' ? postBattleDesk.value : 'field')
}
const intro = ref(true), help = ref(false), confirmRestart = ref(false), inspectedJoker = ref(null)
const promotionPending = ref(null)
const quickMembers=computed(()=>{const p=promotionPending.value
  if(!p)return null
  const members=[...game.value.allies,...game.value.reserves]
  const leader=members.find(u=>u.id===p.leaderId),donor=members.find(u=>u.id===p.donorId)
  if(!leader||!donor)return null
  const result=p.kind==='drill'?rules.drillPreview(game.value,donor.id,leader.id)?.result:mergePreview(game.value,leader.id,donor.id,p.kind || 'promote')
  return result ? {leader,donor,result} : null
})
const quickPromotionWarning = computed(()=>{const p=promotionPending.value
  return p && (p.viaDrill?rules.drillMaterialWarning(game.value,p.donorId,p.leaderId):mergeWarning(game.value,p.leaderId,p.donorId,'promote'))})
const pickedMode=ref('standard')
const pickedDifficulty = ref('standard')
const pickedSeed = ref('')
const pickedDoctrine = ref(doctrines[0].id), manualPaused = ref(false), hidden = ref(document.hidden)
const guideHero = computed(() => intro.value ? performerOf(pickedDoctrine.value) : hero.value)
const guidePartner = computed(() => {
  const doctrine = doctrines.find(choice => choice.id === guideHero.value.doctrine)
  return jokerDefinitions.find(joker => joker.id === doctrine.joker)
})
const sound = ref(true), speed = ref(1), sortMode = ref('suit'), toast = ref(null)
const musicEnabled = ref(true), interacted = ref(false)
const musicActive = computed(() => musicEnabled.value && interacted.value)
const savedGame = ref(null), storageAvailable = ref(true), reducedMotion = ref(matchMedia('(prefers-reduced-motion: reduce)').matches)
const savedRunOptions={includeResult:true,onSaveError:()=>{storageAvailable.value=false}}
const tableQuery=matchMedia('(min-width:1024px) and (orientation:landscape)')
const desktopTable=ref(tableQuery.matches)
const finaleAvailable=computed(()=>desktopTable.value && game.value.phase==='ready' && game.value.wave>=FINALE.fromWave && !game.value.pendingRecruit)
watch(finaleAvailable,available=>{
  if(!available && desk.value==='finale' && game.value.phase==='ready')setDesk('orders')
})
const signalSlot=ref(null),noteSlot=ref(null),trickSlot=ref(null),coachSlot=ref(null),dealSlot=ref(null),commandSlot=ref(null)
function resizeTable(){desktopTable.value=tableQuery.matches}
const handDesk=computed(()=>desk.value==='orders' || (desktopTable.value && desk.value==='field' && game.value.phase==='ready'))
const sleeveOpen=computed(()=>desktopTable.value && hero.value.id==='sleeve' &&
  game.value.phase==='shop' && desk.value==='market' && feature('trick'))
const sleevePicking=computed(()=>sleeveOpen.value && trickArmed.value && !game.value.trickUsed)
const sleeve=computed(()=>sleeveOpen.value ? sleevePlan(game.value,
  sleevePicking.value ? palmId.value : game.value.keptCardId) : null)
const crossed=computed(()=>desktopTable.value ? recallTarget(game.value) : null)
function selectFromRack(id){
  if(sleevePicking.value){palmId.value=id;return}
  if(game.value.phase!=='ready' || game.value.pendingRecruit)return
  setDesk('orders')
  chooseCard(id)
}
const canvas = ref(null), modalEl = ref(null), introEl = ref(null)
let frame, renderer, lastTime = 0, toastTimer, saveClock = 0, lastFocus
const audio = createAudio()
const volume=ref(100)
function setVolume(percent) {volume.value=percent;audio.setVolume(percent/100)}
provide('legionAudio',{audio,sound,toggleSound,reducedMotion,musicActive,toggleMusic,volume,setVolume})
const dealDay = ref(dailySeed()), requestedSeed = ref(null), dailyRecords = ref({})
const lifeDailyKey=(seed,doctrine,difficulty,mode)=>{const key=dailyRecordKey(seed,doctrine,difficulty,mode);return key?key+'/life-v1':null}
const selectedDailyBest = computed(() => dailyRecords.value[lifeDailyKey(dealDay.value,pickedDoctrine.value,pickedDifficulty.value,pickedMode.value)] || dailyRecords.value[dailyRecordKey(dealDay.value,pickedDoctrine.value,pickedDifficulty.value,pickedMode.value)])
const runRecordKey = computed(() => lifeDailyKey(game.value.seed,game.value.doctrine,game.value.difficulty,game.value.mode))
const runBest = computed(() => dailyRecords.value[runRecordKey.value] || dailyRecords.value[dailyRecordKey(game.value.seed,game.value.doctrine,game.value.difficulty,game.value.mode)])
try {
  const entries = JSON.parse(localStorage.getItem(storageKey + '.daily') || '{}')
  dailyRecords.value = Object.fromEntries(Object.entries(entries).filter(([key,v]) => validDailyRecord(v,key.split('/').includes('endless')?'endless':'standard')))
} catch { /* A damaged scorecard does not affect the expedition save. */ }
function recordDaily() {

  const g = game.value
  const score = { mode:g.mode, reached:g.wave, waves:g.stats.wavesCleared, gate:Math.ceil(g.baseHp), kills:g.stats.kills,lifeVersion:g.lifeVersion }
  const bestKey=['best',g.doctrine,g.difficulty,g.mode].join('/')
  const previous=dailyRecords.value[bestKey]
  if(betterDailyRun(score,previous)){
    dailyRecords.value[bestKey]=score
    try {localStorage.setItem(storageKey+'.daily',JSON.stringify(dailyRecords.value))} catch {storageAvailable.value=false}
  }
  if (!runRecordKey.value || !betterDailyRun(score,dailyRecords.value[runRecordKey.value])) return
  dailyRecords.value[runRecordKey.value] = score
  try { localStorage.setItem(storageKey + '.daily',JSON.stringify(dailyRecords.value)) } catch { storageAvailable.value=false }
}
try {
  sound.value = localStorage.getItem(`${storageKey}.sound`) !== 'off'
  const preference = localStorage.getItem(`${storageKey}.music`)
  musicEnabled.value = preference === null ? sound.value : preference !== 'off'
  savedGame.value = loadExpedition(localStorage,'standard',savedRunOptions)
  if (!savedGame.value || terminalPhase(savedGame.value.phase)) {
    const endless = loadExpedition(localStorage,'endless',savedRunOptions)
    if (endless && (!savedGame.value || !terminalPhase(endless.phase))) { savedGame.value=endless; pickedMode.value='endless' }
  }
} catch { storageAvailable.value = false }
audio.setEnabled(sound.value)
const inPlay = computed(() => ['ready', 'battle'].includes(game.value.phase))
const hasModal = computed(() => intro.value || pokerPanel.value || briefing.value || codex.value || help.value || confirmRestart.value || !!promotionPending.value || !!inspectedJoker.value || ['won', 'lost','retired'].includes(game.value.phase))
const paused = computed(() => manualPaused.value || (desk.value !== 'field' && desk.value !== 'watch') || trickArmed.value || hidden.value || hasModal.value || game.value.phase !== 'battle')
const chosenDoctrine = computed(() => doctrines.find(d => d.id === game.value.doctrine) || doctrines.find(d => d.id === game.value.doctrine?.id) || doctrines[0])
const waveInfo = computed(() => getWaveInfo(game.value) || {})
const secondsLeft = computed(() => Math.max(0, Math.ceil(waveInfo.value.duration - game.value.waveTime - 1e-8)))
const timeoutMessage = computed(() => game.value.waveTimeout ? rules.describeWaveTimeout(game.value.waveTimeout) : '')
const feintHint = computed(() => {
  const g = game.value, plan = g.feint
  if (!plan?.target) return ''
  if (plan.result === 'fooled') return '敌军中计 · 收回 ' + rules.FEINT.payout + ' 金币'
  if (plan.result === 'missed') return '诈阵落空 · 诱饵金 −' + rules.FEINT.stake
  if (g.waveTime < rules.FEINT.opens) return '敌将盯上' + REGIMENTS[plan.target].name + ' · ' + Math.ceil(rules.FEINT.opens-g.waveTime) + ' 秒后开始追击'
  return '敌军追击' + REGIMENTS[plan.target].name + ' · ' + Math.max(0,Math.ceil(rules.FEINT.reveal - g.waveTime)) + ' 秒后揭晓诈阵'
})
function chooseFlag(type) {
  if (rules.setFeintFlag(game.value, type)) { audio.play('select'); save() }
}
const scoutSchedule = computed(() => game.value.phase === 'shop' ? rules.waveSchedule(game.value.seed, game.value.wave + 1, game.value.difficulty,game.value.mode) : game.value.schedule)
const hostileNotice=computed(()=>{
  const g=game.value
  if(g.phase!=='battle')return ''
  const events=g.combatLedger?.enemyEvents || []
  for(let i=events.length-1;i>=0 && events[i].at>=g.waveTime-1.4;i--){
    const e=events[i]
    if(e.kind==='bonus' && e.amount>0)return '追击 +'+Math.round(e.amount)
    if(e.kind==='split')return '幼兽 ×'+e.amount
    if(e.kind==='heal')return '+'+Math.round(e.amount)
    if(e.kind==='no-target')return '有效治疗 0'
    if(e.kind==='interrupt')return '治疗打断'
  }
  return ''
})
const scoutQuarry=computed(()=>{
  const index=scoutSchedule.value.findIndex(slot=>slot.type==='hunter')
  if(index<0)return ''
  const next=game.value.wave+Number(game.value.phase==='shop')
  return quarry(game.value.allies,spawnPosition(scoutSchedule.value,index,next))?.name
})
const scout = computed(() => scoutWave(scoutSchedule.value))
const scoutWaveInfo = computed(() => getWaveInfo(game.value,game.value.wave+(game.value.phase==='shop'?1:0)) || getWaveInfo(game.value))
const formation = computed(() => FORMATION_BY_ID[game.value.formation])
const chime = computed(() => game.value.phase === 'battle' ? nextChime(game.value) : null)
let inspectPress=null
const fieldDrag=ref(null)
let feedTimer
function cancelFieldDrag() {
  inspectPress=null
  clearTimeout(feedTimer)
  fieldDrag.value=null
}
function closeDesk() { setDesk(desk.value==='soldier' ? soldierReturnDesk : 'field') }
function showSoldier(id) {
  if (!id || !['ready','battle'].includes(game.value.phase)) return
  if (desk.value!=='soldier') soldierReturnDesk=desk.value
  fieldMember.value=id
  setDesk('soldier')
}
function chooseChampion(id) {
  if (!rules.designateChampion(game.value,id)) return
  audio.play('combo')
  note('已立为主将并锁定 · 跨波保留培养进度')
  save()
}
function lockSoldier(id) {
  if (!rules.toggleSoldierLock(game.value,id)) return
  audio.play('select');save()
}
function trainSoldier(donor,target) {
  const result=rules.drillPreview(game.value,donor,target)
  if(!result)return
  const warning=rules.drillMaterialWarning(game.value,donor,target)
  promotionPending.value={leaderId:target,donorId:donor,viaDrill:true,kind:result.kind,fingerprint:warning?.fingerprint}
}
function fieldDown(e) {
  if(!e.isPrimary || e.button!==0 || hasModal.value) return
  if(trickArmed.value)return
  if(game.value.phase==='battle'){
    const id=renderer.pickUnit(e.clientX,e.clientY)
    inspectPress=id?{id,pointer:e.pointerId,x:e.clientX,y:e.clientY}:null
    return
  }
  if(game.value.phase!=='ready')return
  const id=renderer.pickUnit(e.clientX,e.clientY,'ally')
  if(!id) { if(desk.value==='soldier') closeDesk(); return }
  fieldDrag.value={id,grip:renderer.dragGrip(id,e.clientX,e.clientY),touch:e.pointerType==='touch',pointer:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moving:false,target:null,feed:false,point:null}
  e.currentTarget.setPointerCapture(e.pointerId)
}
function fieldMove(e) {
  if(inspectPress && Math.hypot(e.clientX-inspectPress.x,e.clientY-inspectPress.y)>6)inspectPress=null

  const d=fieldDrag.value
  if(!d || d.pointer!==e.pointerId || (!d.moving && Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<6)) return
  d.moving=true;d.x=e.clientX;d.y=e.clientY
  const overField=document.elementFromPoint(d.x,d.y)===canvas.value
  d.point=overField ? renderer.campPoint(d.x,d.y) : null
  const target=overField && feature('training') && !draggedFace.value?.locked ? renderer.pickUnit(d.x,d.y,'ally',d.id) : null
  if (d.target===target) return
  clearTimeout(feedTimer);d.target=target;d.feed=false
  if (target && rules.drillPreview(game.value,d.id,target)?.kind==='ascend') { d.feed=true; return }
  if (target) feedTimer=setTimeout(()=>{ if(fieldDrag.value===d) d.feed=true },450)
}
const draggedFace=computed(()=>game.value.allies.find(u=>u.id===fieldDrag.value?.id))
const dragHint=computed(()=>{
  const d=fieldDrag.value
  if (!d) return ''
  if (d.feed) {
    const plan = rules.drillPreview(game.value,d.id,d.target)
    return plan?.kind==='ascend' ? '松手融合 · '+QUALITIES[plan.grade].name : plan ? '松手传授 · +'+plan.xp+'经验' : ''
  }
  if (d.target) return '停留可传授'
  return d.point && inCampArea(d.point.x,d.point.y) ? '' : '移入我方布阵区'
})
function fieldUp(e) {
  if (!e.isPrimary || e.button!==0) return
  const d=fieldDrag.value
  if (!d) {
    if (!hasModal.value && trickArmed.value && fieldSide.value) {
      const id=renderer?.pickUnit?.(e.clientX,e.clientY,fieldSide.value)
      if (id) playTrick(id)
    }else if(!hasModal.value && inspectPress?.pointer===e.pointerId && game.value.phase==='battle'){
      const id=renderer.pickUnit(e.clientX,e.clientY)
      if(id===inspectPress.id)showSoldier(id)
    }
    inspectPress=null
    return
  }
  if (d.pointer!==e.pointerId) return
  cancelFieldDrag()
  if (hasModal.value || game.value.phase!=='ready' || document.elementFromPoint(e.clientX,e.clientY)!==canvas.value) return
  if (!d.moving) { showSoldier(d.id); return }
  const target=renderer.pickUnit(e.clientX,e.clientY,'ally',d.id)
  if (feature('training') && target && ((d.feed && d.target===target) || rules.drillPreview(game.value,d.id,target)?.kind==='ascend')) {
    trainSoldier(d.id,target)
    if (fieldMember.value===d.id) showSoldier(target)
    return
  }
  const point=renderer.campPoint(e.clientX,e.clientY)
  if (rules.moveInCamp(game.value,d.id,point.x,point.y)) { updateOnboarding(game.value,'move',{id:d.id});save() }
}
function changeFormation(id) {
  const previous=game.value.formation
  if (rules.setFormation(game.value, id)) { updateOnboarding(game.value,'formation',{previous});audio.play('select');save() }
}
function prioritizeEnemy(type) {
  if (rules.setHuntPriority(game.value,type)) { audio.play('select'); save() }
}
const focusTarget = computed(() => game.value.tacticsReport?.focus?.type)
const shooters = computed(() => game.value.allies.filter(canFocus).length)
const guards = computed(() => game.value.allies.filter(dedicatedGuard).length)
const intercepting = computed(() => !!game.value.tacticsReport?.focus?.intercept && guards.value>0)
const voiceArmed=computed(()=>trickArmed.value && hero.value.id==='voice')
const preview = computed(() => previewHand(game.value, game.value.selected,{
  secondary:voiceArmed.value ? palmId.value : null,
}))
watch(()=>voiceArmed.value ? secondaryTypes.value : null,types=>{
  if(types && palmId.value && !types.includes(palmId.value))palmId.value=null
})
const signatureLine=computed(()=>signatureHint(game.value,preview.value))
const signature=computed(()=>SIGNATURES[game.value.doctrine])
const signatureNote=computed(()=>signatureStatus(game.value))
const wagon = computed(() => activeWagon(game.value))
const takenWagon = computed(() => PAY_WAGONS.find(item => item.id === game.value.convoyTaken))
const wagonHint = computed(() => {
  const g = game.value
  if (g.wave > 2 || !['ready','battle'].includes(g.phase)) return ''
  if (takenWagon.value) return takenWagon.value.name + '已截获 · +' + takenWagon.value.gold + ' 金'
  const plan = plannedWagon(g)
  if (g.phase === 'ready') return plan ? '已布置截' + plan.name + ' · 赏金 ' + plan.gold + ' 金' : '截车看战前单手最高分 · 40 分得 3 金，100 分得 7 金'
  if (plan && g.waveTime < plan.opens) return plan.name + '将在 ' + Math.ceil(plan.opens - g.waveTime) + ' 秒后抵达'
  return wagon.value ? wagon.value.name + '过境 · 战前牌分未达门槛' : g.waveTime >= 15 ? '饷车已驶离' : '饷车正在路上'
})
const selectedCount = computed(() => game.value.selected.length)
const ownJokers = computed(() => game.value.jokers.map(jokerInfo))
const shopJokers = computed(() => (game.value.shop || []).map(jokerInfo))
const rankValue = rank => ({ A: 14, K: 13, Q: 12, J: 11 }[rank] || Number(rank))
const sortedHand = computed(() => game.value.hand.map(card => rules.playedFace(game.value,card)).sort((a, b) => sortMode.value === 'suit' ? suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit) || rankValue(b.rank) - rankValue(a.rank) : rankValue(b.rank) - rankValue(a.rank) || suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit)))
const liveAllies = computed(() => game.value.allies.filter(u => u.hp > 0 && !u.dead))
const liveEnemies = computed(() => game.value.enemies.filter(u => u.hp > 0 && !u.dead))
const fieldBoss=computed(()=>game.value.phase==='battle' && liveEnemies.value.find(u=>isBoss(u.type)))
const musicScene = computed(() => {
  if (!musicActive.value || hidden.value) return null
  if (intro.value) return 'title'
  if (game.value.phase === 'battle') return fieldBoss.value ? 'boss' : 'battle'
  if (game.value.phase === 'ready' || game.value.phase === 'shop') return 'camp'
  return null
})
const quietMusic = computed(() => Boolean(briefing.value || pokerPanel.value || codex.value || help.value ||
  (game.value.phase === 'battle' && !intro.value && paused.value)))
watch([musicScene, quietMusic], ([scene, quiet]) => audio.setScore(scene, quiet), { immediate:true, flush:'sync' })
const bossCast=computed(()=>fieldBoss.value && castView(game.value.bossTelegraph))
const recentLogs = computed(() => game.value.logs.slice(0, 5))
const veteran = computed(() => {
  if (!['won', 'lost','retired'].includes(game.value.phase)) return null
  return rules.vanguard(game.value).find(unit => unit.fusion || unit.fusionJobs?.length > 1)
})
const report = computed(() => Object.entries(game.value.waveReport).map(([type, entry]) => ({
  type, label: typeNames[type], damage: Math.round(entry.damage), healed: Math.round(entry.healed),
})).filter(row => row.damage || row.healed).sort((a, b) => b.damage - a.damage))
function appoint(id, branch) {
  if (rules.commission(game.value, id, branch)) { audio.play('combo'); save() }
}
const ordersOpen = computed(() => rules.canSelectHand(game.value))
const captainPreview=computed(()=>desktopTable.value && ordersOpen.value && captainCue(game.value,preview.value,{
  secondary:preview.value.secondary,
}))
const tacticalDesk = computed(() => desktopTable.value && game.value.phase === 'ready' && feature('brief'))
const canScout = computed(() => tacticalDesk.value && !game.value.pendingRecruit && !trickArmed.value)
const canCompare=computed(()=>canScout.value && !intro.value && ordersOpen.value &&
  game.value.allies.length===rules.FIELD_LIMIT && game.value.wave>=3 && !onboarding.value?.suggestedIds)
const routes=computed(()=>comparing.value && canCompare.value ? handRoutes(game.value) : [])
const sideRoutes=computed(()=>routes.value.length ? escortRoutes(game.value) : [])
const linesOpen=computed(()=>desktopTable.value && !intro.value && handDesk.value && ordersOpen.value &&
  !selectedCount.value && !orderDetails.value && !comparing.value && !trickArmed.value &&
  feature('trick') && !onboarding.value?.suggestedIds && !kept.value?.ready)
const playOptions=computed(()=>linesOpen.value?playLines(game.value):[])
function tryLine(line,confirmShift){
  if(!linesOpen.value || !pickLine(game.value,line,confirmShift))return
  pairMark.value=null
  if(line.shift){
    updateOnboarding(game.value,'trick')
    audio.play('ghost')
  }else if(line.secondary){
    armTrick()
    palmId.value=line.secondary
  }
  finishSelection(true)
}
const finishHint=computed(()=>finaleAvailable.value && preview.value?.canDeploy && finaleHint(game.value,preview.value.scoreTrace))
const warnReprise=computed(()=>finaleAvailable.value && !game.value.handsBought &&
  game.value.combatLedger?.orders.at(-1)?.scoreTrace?.hand?.level>=2)
const readyHint=computed(()=>{
  if(finaleAvailable.value && !game.value.handsLeft)return '手数已尽。可用「压轴战术」强化本波，或留金出战。'
  return canCompare.value && !selectedCount.value && escortHint(game.value) || handRestHint(game.value)
})
const kept=computed(()=>canCompare.value && heldPair(game.value,pairMark.value))
const growthPreview=computed(()=>canCompare.value && !comparing.value && growthOption(game.value,preview.value))
const trainingExample=computed(()=>{
  if(!desktopTable.value || !preview.value.canDeploy || !preview.value.overflow || preview.value.waiting || comparing.value)return null
  const option=growthPreview.value
  const plan=preview.value
  const unit=liveAllies.value.find(u=>option ? u.id===option.unitId : u.type===plan.target)
  if(!unit)return null
  const growth=orderGrowth(game.value,unit,plan)
  return {name:option?.name || displayName(unit)+' #'+unit.id.split('-').pop(),type:unit.type,
    ...growth,...trainingPreview(game.value,unit,plan.trainingXp,plan)}
})
watch(canCompare,enabled=>{if(!enabled)comparing.value=false})
watch([intro,()=>game.value.wave,()=>game.value.phase],()=>{pairMark.value=null})
function showRoutes(){
  comparing.value=!comparing.value
  if(comparing.value)orderDetails.value=false
  nextTick(()=>{const area=deskBody.value?.querySelector('.poker-body');if(area)area.scrollTop=0})
}
function previewRoute(row){
  const g=game.value
  if(!canCompare.value || !comparing.value)return
  if(!pickHandRoute(g,row)){note('手牌或战团已变化，请重新选择打法。');return}
  pairMark.value=row.hold ? {cards:row.hold,first:row.ids,at:g.stats.deploys,wave:g.wave} : null
  finishSelection()
}
function selectHeld(){
  const pair=kept.value
  if(!pair?.ready || !rules.setOrderTarget(game.value,'knight'))return
  game.value.selected=pair.ids
  pairMark.value=null
  finishSelection(true)
}
function finishSelection(scrollToTop=comparing.value){
  comparing.value=false
  clearTimeout(toastTimer);toast.value=null
  audio.play('select')
  save()
  if(scrollToTop)nextTick(()=>{const area=deskBody.value?.querySelector('.poker-body');if(area)area.scrollTop=0})
}
const directOrder = computed(() => tacticalDesk.value && ordersOpen.value && selectedCount.value &&
  !orderDetails.value && Object.values(roleCounts.value).filter(Boolean).length > 1)
const regimentChoices = computed(() => directOrder.value && canCompare.value && !comparing.value
  ? Object.fromEntries(orderChoices(game.value).map(row=>[row.type,row])) : null)
const leadChoice = computed(() => desktopTable.value && ordersOpen.value && selectedCount.value
  ? previewLead(game.value, preview.value, mergeKind) : null)
function leadTitle({card, regiment, matches}) {
  const names = matches.map(u => displayName(u)+' #'+u.id.split('-').pop()).join('、')
  return card.suit+card.rank+' · '+regiment.name+' · '+(names || '无契合主兵')+
    '。最高计分牌同点时可改选领牌。仅影响多人兼修的材料属性，不改变战令。'+
    (leadChoice.value.mayAscend ? '按保底品质预览，若揭晓后升品质则不限花色。' : '')
}
function chooseLead(id) {
  if (!leadChoice.value || trickArmed.value || intro.value) return
  const g = game.value
  const ids = preferLead(g.selected, preview.value.scoreTrace.scoringCards, id)
  if (ids === g.selected) return
  g.selected = ids
  audio.play('select')
  save()
}
const orderScope = computed(() => {
  const p = preview.value
  if (p.secondary) return '复令 · '+REGIMENTS[p.secondary].name+' ×'+roleCounts.value[p.secondary]
  if (p.key === 'three' && p.branch && roleCounts.value.ranger && p.target !== 'ranger')
    return '「'+p.branch.name+'」需游侠受令'
  if (trainingExample.value?.scoped) return '受令集训 ×'+MUSTER_GROWTH.trainingFactor+' 属性'
  return p.overflow ? '满编 · 以安置后人数为准' : '人数含本手新兵'
})
const tacticalCue = computed(() => (canScout.value || (tacticalDesk.value && preview.value.secondary)) && desk.value==='orders' &&
  orderCue(game.value,preview.value,preview.value.secondary))
const reinforcements=computed(()=>(canScout.value || tacticalDesk.value && preview.value.secondary) && bellCue(game.value,desk.value==='orders'?preview.value:null))
const wingCover=computed(()=>coversWings(game.value.allies,game.value.combatLedger?.orders?.at(-1)))
const wingRisk=computed(()=>desktopTable.value && game.value.phase==='ready' && game.value.formation==='guard' &&
  wingThreat(game.value.wave,game.value.schedule,game.value.difficulty) && !wingCover.value)
const matchups = computed(() => formationMatch(game.value.allies,scoutSchedule.value,game.value.phase==='ready'?game.value.combatLedger?.orders:[]))
const guardGap = computed(() => game.value.formation==='guard' && matchups.value.guard.line==='unled')
const canDeploy = computed(() => ordersOpen.value && preview.value.canDeploy)
const extraQuote=computed(()=>desktopTable.value && handDesk.value && !intro.value &&
  feature('advanced') && !orderDetails.value && !trickArmed.value && !comparing.value &&
  !onboarding.value?.suggestedIds ? extraHandOffer(game.value) : null)
function buyLine(quote,route,event){
  if(event.detail>1 || !extraQuote.value || !buyAndSelect(game.value,quote,route))return
  pairMark.value=null
  finishSelection(true)
  note('已加购并选牌 · 可改选，出牌时免军令')
}
const handPrice = computed(() => rules.extraHandPrice(game.value))
function purchaseHand(event) {
  if (event.detail > 1 || !rules.buyExtraHand(game.value,handPrice.value)) return
  audio.play('buy')
  note('已加购一手 · 下一手免军令')
  save()
}
const redrawFee = computed(() => rules.redrawPrice(game.value))
const canDiscard = computed(() => ordersOpen.value && selectedCount.value > 0 &&
  (game.value.discards > 0 || (game.value.phase === 'ready' && game.value.gold >= redrawFee.value)))
function sendArmy(choice) {
  if(game.value.pendingRecruit){setDesk('orders');return}
  if(choice && (desk.value!=='finale' || !finaleAvailable.value))return
  cancelTrick()
  const started=choice ? rules.beginBattle(game.value,choice) : rules.beginBattle(game.value)
  if (started) { updateOnboarding(game.value,'battle');manualPaused.value = false;audio.play('deploy');save() }
  else if(choice)note('出战条件已变化，请重新选择战术。')
}
const pairs = computed(() => workshopPairs(game.value))
const availableRecipes = computed(() => pairs.value.profession.length)
const workshopHint = computed(() => {
  if(pairs.value.ascend.length)return '可升品质 · 免费融合'
  if(!availableRecipes.value)return pairs.value.promote.length ? '有士兵可升星' : '查看升星与融合配方'
  const fee=Math.min(...pairs.value.profession.map(({leader,donor})=>fusionCost(game.value,leader,donor)))
  return (game.value.gold<fee?'材料齐':availableRecipes.value+' 种职业可融合')+' · '+fee+' 金币起'
})
const dragFusionCost=computed(()=>quickMembers.value && promotionPending.value?.kind==='profession'
  ? fusionCost(game.value,quickMembers.value.leader,quickMembers.value.donor) : 0)
function forge(leader, donor, kind, choice) {
  const before=rules.snapshotGame(toRaw(game.value))
  if (!rules.forgeUnit(game.value, leader, donor, kind,choice)) return false
  const facts=performanceFeed.onAscend(before,toRaw(game.value),leader)
  if(facts) {
    clearTimeout(toastTimer);toast.value=null
    suppressQualityEffects(before)
    presentationSuppressedUnits=[...new Set([...presentationSuppressedUnits,leader])]
    fusionPresentationId='ascend/'+sceneWave()+'/'+game.value.fusions
    const unit=[...game.value.allies,...game.value.reserves].find(member=>member.id===leader)
    fusionReceipt.value={actualUnit:unit?JSON.parse(JSON.stringify(toRaw(unit))):null,recruitment:{...facts,status:facts.placement==='reserve'?'reserve':'fielded',reason:facts.placement==='reserve'?'融合升品完成，仍在候补席，未增加上阵人数。':'融合升品完成，主兵保留身份并在原兵位。'}}
    presentationScene.accept({id:fusionPresentationId,recruitment:{...fusionReceipt.value.recruitment,unitId:leader}},{waveKey:sceneWave(),army:facts.armyUnitIds,immediate:true})
    if(!presentationEnabled.value || reducedMotion.value)presentationScene.skip()
    else {audio.presentationCue?.('reveal',{grade:facts.grade});audio.presentationCue?.('cheer',{grade:facts.grade,full:presentationScene.get().cheer?.full})}
  }
  audio.play(kind === 'promote' ? 'combo' : 'fusion')
  save()
  return true
}
function target(type) {
  if (rules.setOrderTarget(game.value, type)) { comparing.value=false; audio.play('select'); save() }
}
function applyPrint(source, targets) {
  if (!rules.printCards(game.value, source, targets)) return false
  audio.play('buy')
  save()
  return true
}
function completeBook(key,id){
  if(completeLegacyBook(game.value,key,id)){save();note('牌谱分支已补选')}
}
function train(key,branch) {
  if (rules.trainOrder(game.value, key,branch)) { audio.play('combo'); note('牌谱已升至 Lv.' + game.value.handLevels[key]); save() }
}
const roleCounts = computed(() => {
  const counts = { knight: 0, healer: 0, ranger: 0, mage: 0 }
  for (const unit of [...liveAllies.value, ...preview.value.recruits]) counts[unit.type]++
  return counts
})
function receiptPortrait(deal) {
  return getSpriteFrame({appearanceId:deal.leadFace,pattern:deal.key,grade:deal.captainGrade ?? deal.grade})
}
const lastLead = computed(() => getCardDesign(game.value.lastDeploy?.leadFace))
const recruitGroups = computed(() => {
  const groups = new Map()
  for (const recruit of preview.value.recruits) {
    const key = recruit.appearanceId + '-' + recruit.level
    if (groups.has(key)) groups.get(key).count++
    else groups.set(key, { key, name:displayName(recruit), detail:secondaryIdentity(recruit), portrait:getSpriteFrame(recruit), level: recruit.level, count: 1 })
  }
  return [...groups.values()]
})
const deployLabel = computed(() => {
  if (!ordersOpen.value) return '出牌次数已用完'
  if (!selectedCount.value) return '选牌征兵'
  if (preview.value.reason) return preview.value.reason
  if (preview.value.waiting) return '打出' + preview.value.name + ' · 安置传说'
  if (!preview.value.actualUnits) return '打出' + preview.value.name + ' · 安置新兵'
  return '打出' + preview.value.name + ' · ' + preview.value.actualUnits + '人'
})
const phaseLabel = computed(() => ({ ready:'战前准备', shop:'战后商店', won:'远征胜利', retired:'无尽归营', lost:'远征失守' }[game.value.phase] || (paused.value?'战术暂停':'交战中')))
const regiments = computed(()=>Object.entries(REGIMENTS).map(([type,role])=>{
  const members=liveAllies.value.filter(unit=>unit.type===type)
  const hp=members.reduce((n,u)=>n+u.hp,0), max=members.reduce((n,u)=>n+u.maxHp,0)
  return {type,name:role.name,leader:members[0] && getSpriteFrame(members[0]),count:members.length,health:max?Math.ceil(100*hp/max):0}
}))
const waveLeaders=computed(()=>reportLeaders(currentCombat.value))
const rewardStatus = choice => rules.rewardAvailability(game.value,choice.id)
const rewardDirection={army:'部队强化',poker:'扑克改造',resource:'资源补给'}
function rewardDescription(choice) {
  const status=rewardStatus(choice)
  if (!status.available && !game.value.rewardChosen) return status.reason
  return (choice.description || choice.desc) + escortRule(choice.payload?.itemId)
}
const saleStatus=computed(()=>inspectedJoker.value?shopActionAvailability(game.value,'sell',inspectedJoker.value.id):null)
function note(text, tone = 'info') {
  toast.value = { text, tone }; clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = null }, 3000)
}
function save() {
  if (intro.value) return
  updateOnboarding(game.value,'state')
  if(game.value.onboarding?.status==='complete' && game.value.onboarding.lessons?.seen.length===Object.keys(FIELD_LESSONS).length)guidePreference(true)
  try { saveExpedition(localStorage,game.value); storageAvailable.value = true } catch { storageAvailable.value = false }
  recordCombatHistory()
}
const profile=ref(null),profileError=ref(''),purchaseBusy=ref(false)
const resultMarker=storageKey+'.view-result'
const legacyReceipt=computed(()=>profile.value?.settledRuns.find(row=>row.runId===game.value.runId))
let starting=false
async function transact(change){
  try{
    const result=await updateProfile(change)
    profile.value=result.profile;profileError.value=''
    return result
  }catch(error){profileError.value=error.message || '无法读取军团传承档案';throw error}
}
async function recoverProfile(){
  // A tab can close after saving the terminal expedition and before its profile transaction commits.
  const outcomes=[]
  try{
    for(const mode of ['standard','endless']){
      const saved=loadExpedition(localStorage,mode,savedRunOptions)
      if(saved && terminalPhase(saved.phase) && saved.runId)outcomes.push(outcomeOf(saved))
    }
  }catch(error){profileError.value='本机远征存档暂不可读，无法核对终局';throw error}
  return transact(current=>{
    for(const outcome of outcomes)current=settleProfile(current,outcome).profile
    return {profile:current}
  })
}
const inheritanceFeedback=ref('')
function openInheritance(){
  inheritanceFeedback.value=''
  if(!intro.value)return
  pokerPanel.value='inheritance'
  recoverProfile().catch(()=>{})
}
async function buyInheritance(id,level){
  if(!intro.value || pokerPanel.value!=='inheritance' || purchaseBusy.value)return
  purchaseBusy.value=true
  try {const result=await transact(current=>purchaseLevel(current,id,level));inheritanceFeedback.value=result.error || '升级成功，下次开局生效。'}
  catch { /* Inline error retains the current purchase intent. */ }
  finally {purchaseBusy.value=false}
}
function clearResultMarker(){try{sessionStorage.removeItem(resultMarker)}catch{}}
function leaveResult(){
  clearResultMarker();pickedMode.value=game.value.mode;savedGame.value=game.value;intro.value=true
}
function settleCurrent(){
  const outcome=outcomeOf(game.value)
  if(!outcome)return
  try{sessionStorage.setItem(resultMarker,JSON.stringify({mode:outcome.mode,runId:outcome.runId}))}catch{}
  transact(current=>settleProfile(current,outcome)).catch(()=>{})
}
function showRunSelection() {
  if (!intro.value) {
    cancelTrick(); save(); dealDay.value = dailySeed()
    resetPresentation()
    savedGame.value = ['won', 'lost','retired'].includes(game.value.phase) ? null : game.value
    pickedDoctrine.value = game.value.doctrine
    pickedDifficulty.value = game.value.difficulty
    intro.value = true
  }
}
function pickMode(mode){
  pickedMode.value=mode
  try { savedGame.value=loadExpedition(localStorage,mode,savedRunOptions) } catch {savedGame.value=null}
}
function requestStart(daily = false) {
  dealDay.value = dailySeed()
  requestedSeed.value = daily ? dealDay.value : pickedSeed.value.trim() || newSeed()
  if (savedGame.value && !terminalPhase(savedGame.value.phase)) confirmRestart.value = true
  else startRun()
}
async function startRun(seed = requestedSeed.value ?? newSeed(), doctrine = pickedDoctrine.value, difficulty = pickedDifficulty.value, mode=pickedMode.value) {
  if(starting)return
  starting=true
  try {
    await recoverProfile()
    game.value=rules.createPlayerRun({seed,doctrine,difficulty,mode},profile.value.levels)
  } catch {note(profileError.value || '开局未能保存，请重试');return}
  finally {starting=false}
  clearResultMarker()
  requestedSeed.value = null
  resetPresentation({fresh:true})
  initOnboarding(game.value,{enabled:!guidePreference()})
  historySelection.value=''
  enterPhase(); briefing.value = false; manualPaused.value = false; intro.value = false; confirmRestart.value = false; promotionPending.value=null
  audio.play('deploy'); save()
  nextTick(() => window.scrollTo({ top: 0, behavior: 'instant' }))
}
function resumeRun() {
  if (!savedGame.value) return
  enrollOldRun(savedGame.value)
  game.value = savedGame.value; enterPhase(); pickedDifficulty.value = game.value.difficulty; intro.value = false; manualPaused.value = game.value.phase === 'battle'; audio.unlock()
  resetPresentation()
  save()
  if(terminalPhase(game.value.phase)){settleCurrent();return}
  recordCombatHistory()
  if (!game.value.selected.length) note(game.value.phase === 'battle' ? '战斗已恢复，点击继续即可推进。' : game.value.phase === 'shop' ? '已返回战后商店。' : '已恢复本波备战进度。')
}
function chooseCard(id) {
  if (trickArmed.value && hero.value.id === 'ghost') { palmId.value = id; return }
  if (!ordersOpen.value || intro.value || !selectCard(game.value,id)) return
  pairMark.value=null
  finishSelection()
}
function showRarity() {
  const deal=game.value.lastDeploy
  clearTimeout(receiptTimer)
  rarityReceipt.value=null
  if (deal.captainGrade>deal.grade || deal.captainGrade===4) {
    if (!scoreReceipt.value) {
      audio.play('combo')
      rarityReceipt.value=deal
      receiptTimer=setTimeout(()=>{rarityReceipt.value=null},2200)
    }
  }
}
function doDeploy() {
  if (!canDeploy.value || trickArmed.value) return
  const name = preview.value.name
  const before=rules.snapshotGame(toRaw(game.value))
  if (deploy(game.value) !== false) {
    if(game.value.pendingRecruit){skipPresentation();setDesk('orders');save();return}
    acceptPresentation(before)
    updateOnboarding(game.value,'deploy')
    audio.play(['高牌', '对子'].includes(name) ? 'deploy' : 'combo')
    if (!scoreReceipt.value) note(name+' · '+game.value.lastDeploy.score+' 分 · '+game.value.lastDeploy.profession+' '+game.value.lastDeploy.count+' 人入阵')
    showRarity();save()
  }
}
function placeRecruit(...args){
  const before=rules.snapshotGame(toRaw(game.value))
  if(!rules.resolveRecruit(game.value,...args))return
  if(before.pendingRecruit.source==='enlist'){save();return}
  acceptPresentation(before);showRarity();updateOnboarding(game.value,'deploy');save()
}
function forgetSkill(...args){if(rules.forgetTalent(game.value,...args))save()}
function doDiscard() {
  if (canDiscard.value && discard(game.value)) { comparing.value=false;pairMark.value=null;audio.play('discard'); save() }
}
function suggest() {
  if (!ordersOpen.value || trickArmed.value) return
  const guided = onboarding.value?.suggestedIds
  if (guided?.length===0) { note(onboarding.value.hint); return }
  const ids = guided?.slice() ?? rules.recommendHand(toRaw(game.value))
  if (!ids) { note('当前军令不足'); return }
  game.value.selected = ids
  pairMark.value=null
  finishSelection()
}
const quickPair = computed(() => pairs.value.promote[0])
function quickPromote() {
  const pair = quickPair.value
  if (!pair) return
  const warning=mergeWarning(game.value,pair.leader.id,pair.donor.id,'promote')
  if (!warning) return
  promotionPending.value={leaderId:pair.leader.id,donorId:pair.donor.id,fingerprint:warning.fingerprint,changed:false}
}
function commitQuickPromotion(leaderId,donorId,choice) {
  const unit=game.value.allies.find(u=>u.id===leaderId)
  if (unit && forge(leaderId,donorId,'promote',choice)) {
    promotionPending.value=null
    note(displayName(unit)+'升至'+unit.level+'星 · 腾出 1 个兵位')
  }
}
function confirmQuickPromotion(leaderId,donorId,choice) {
  const pending=promotionPending.value,warning=quickPromotionWarning.value
  if (!pending || !warning || leaderId!==pending.leaderId || donorId!==pending.donorId) return
  if (pending.fingerprint!==warning.fingerprint) {
    promotionPending.value={...pending,fingerprint:warning.fingerprint,changed:true}
    return
  }
  if(pending.viaDrill){
    if(rules.drill(game.value,pending.donorId,pending.leaderId,choice)){promotionPending.value=null;audio.play('fusion');save()}
    return
  }
  commitQuickPromotion(leaderId,donorId,choice)
}
function purchase(joker) {
  const before=game.value.crystals
  if (buyJoker(game.value, joker.id) !== false) { audio.play('buy'); note(joker.name + ' 已购入 · −' + (before-game.value.crystals) + ' 蓝水晶'); save() }
}
function sell(joker) {
  const before=game.value.crystals
  if (sellJoker(game.value, joker.id) !== false) { audio.play('buy'); note('已出售' + joker.name + ' · +' + (game.value.crystals-before) + ' 蓝水晶'); inspectedJoker.value = null; save() }
}
function reroll() {const before=game.value.crystals;if (rerollShop(game.value) !== false) { audio.play('discard'); note(before===game.value.crystals?'商行契约 · 首次刷新免费':'货架已补货 · −'+(before-game.value.crystals)+' 蓝水晶'); save() } }
const rewardBook=ref(null),rewardBranch=ref(null)
function reward(choice,branch) {
  if (!rewardStatus(choice).available) { note(rewardStatus(choice).reason);return }
  const key=choice.payload?.handKey
  if(BOOK_BRANCHES[key] && !game.value.handBranches[key] && !branch){
    rewardBook.value=choice;rewardBranch.value=null;return
  }
  if (chooseReward(game.value, choice.id,branch) !== false) {
    rewardBook.value=null;rewardBranch.value=null;audio.play('buy'); save(); setDesk('market'); note('已领取' + choice.name)
  }
}
function advance() {
  if (nextWave(game.value) !== false) { updateOnboarding(game.value,'nextWave');historySelection.value='';manualPaused.value = false;audio.play('deploy');save() }
}
function togglePause() {
  if (trickArmed.value) { cancelTrick(); return }
  if (game.value.phase !== 'battle') return
  if (desk.value !== 'field') { setDesk('field'); manualPaused.value=false }
  else manualPaused.value = !manualPaused.value
  if (manualPaused.value) save()
}
function toggleSound() { sound.value = !sound.value; audio.setEnabled(sound.value); if (sound.value) audio.unlock(); try { localStorage.setItem(`${storageKey}.sound`, sound.value ? 'on' : 'off') } catch {} }
function activateAudio(event) {
  if (event.target.closest?.('[data-music-switch]')) return
  interacted.value = true
  audio.unlock()
}
function toggleMusic() {
  const turnOn = !musicActive.value
  musicEnabled.value = turnOn
  interacted.value = true
  if (turnOn) audio.unlock()
  try { localStorage.setItem(`${storageKey}.music`, turnOn ? 'on' : 'off') } catch {}
}
function showHelp() { audio.unlock(); help.value = true }
function keydown(event) {
  if (event.code === 'Escape') {
    if (fieldDrag.value) { cancelFieldDrag(); return }
    if (pokerPanel.value) pokerPanel.value = null
    else if (briefing.value) briefing.value = false
    else if (codex.value) codex.value = false
    else if (help.value) help.value = false
    else if (inspectedJoker.value) inspectedJoker.value = null
    else if (promotionPending.value) promotionPending.value = null
    else if (confirmRestart.value) confirmRestart.value = false
    else if (trickArmed.value) cancelTrick()
    else if (comparing.value) comparing.value=false
    else if (!intro.value && desk.value !== 'field') closeDesk()
    return
  }
  if (!hasModal.value && !event.ctrlKey && !event.metaKey && event.altKey && /^Digit[1-9]$/.test(event.code) && !/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)) {
    const tab=deskTabs.value[Number(event.code.slice(-1))-1]
    if (tab) { event.preventDefault(); setDesk(tab[0]) }
    return
  }
  if (hasModal.value || /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName) || event.ctrlKey || event.metaKey || event.altKey) return
  if (trickArmed.value) return
  if (event.code === 'Space' && !['BUTTON','SUMMARY'].includes(event.target?.tagName)) {
    event.preventDefault(); togglePause(); return
  }
  if (!ordersOpen.value || !['field','orders','watch'].includes(desk.value)) return
  if (desk.value !== 'orders' && (event.code==='KeyH' || /^Digit[1-8]$/.test(event.code))) setDesk('orders')
  if (desk.value !== 'orders') return
  if (event.code === 'Enter' && !['BUTTON','SUMMARY'].includes(event.target?.tagName)) { event.preventDefault(); doDeploy() }
  else if (event.code === 'KeyD') doDiscard()
  else if (event.code === 'KeyH') suggest()
  else if (/^Digit[1-8]$/.test(event.code)) { const card = sortedHand.value[Number(event.code.slice(-1)) - 1]; if (card) chooseCard(card.id) }
}
function visibility() { hidden.value = document.hidden; if (!hidden.value) dealDay.value = dailySeed(); if (hidden.value) { manualPaused.value = game.value.phase === 'battle'; save() } }
watch(() => game.value.phase, (phase, previous) => {
  if(phase==='ready' && previous!=='ready')resetPresentation()
  else if(phase!=='ready'){presentationScene.skip();fusionReceipt.value=null;fusionPresentationId=null}
  scoreReceipt.value=null
  if (phase!=='ready') promotionPending.value=null
  updateOnboarding(game.value,'phase')
  if (['shop','won','lost'].includes(phase)) {recordCombatHistory();historySelection.value=''}
  enterPhase()
  clearTimeout(receiptTimer);rarityReceipt.value=null
  clearTimeout(toastTimer); toast.value = null
  if (terminalPhase(phase)){recordDaily();save();settleCurrent()}
  if (phase === 'shop' || phase === 'won') audio.play('win')
  if (phase === 'lost') audio.play('lose')
  if (previous === 'battle') save()
})
watch(paused, value => { if (value) audio.quietBattle() })
watch(() => chime.value?.id, id => { if (id && !hidden.value && !hasModal.value) audio.play('bell') })
const modalIdentity = computed(() => pokerPanel.value || (briefing.value ? 'brief' : codex.value ? 'codex' : help.value ? 'help' : promotionPending.value ? 'promotion' : confirmRestart.value ? 'restart' : inspectedJoker.value ? `joker-${inspectedJoker.value.id}` : intro.value ? 'intro' : ['won', 'lost','retired'].includes(game.value.phase) ? game.value.phase : null))
watch(modalIdentity, async (open, previous) => {
  if (open) {
    const menuTrigger = open === 'intro' && previous === 'performer' ? introEl.value?.querySelector('.build-link') : null
    const returnToMenu = open === 'intro' && previous && (menuTrigger || introEl.value?.contains(lastFocus))
    if (!returnToMenu) lastFocus = document.activeElement
    await nextTick()
    const dialog = open === 'intro' ? introEl.value : modalEl.value
    const resultOpen=['won','lost','retired'].includes(open)
    const target = returnToMenu ? menuTrigger || lastFocus : resultOpen ? dialog : open==='promotion' ? dialog?.querySelector('.secondary-button') : dialog?.querySelector('button:not([disabled])')
    target?.focus(resultOpen || open==='promotion' ? {preventScroll:true}:undefined)
    if (resultOpen) dialog?.querySelector('.result-content')?.scrollTo(0, 0)
  }
  else lastFocus?.focus?.()
})
function trapFocus(event) {
  if (event.key !== 'Tab') return
  const items = [...event.currentTarget.querySelectorAll('button:not([disabled]), a[href], input, select, summary, [tabindex="0"]')]
    .filter(item => item.getClientRects().length)
  const first = items[0], last = items.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
function campPanelVisible(){
  return ['orders','soldier'].includes(desk.value) || canvas.value?.clientWidth>=1000 &&
    (desk.value==='forge' && !fusionReceipt.value || game.value.phase==='shop')
}
function deploymentObstacles() {
  if (!canvas.value || (game.value.phase!=='ready' && !(game.value.phase==='shop' && canvas.value.clientWidth>=1000))) return []
  const stage=canvas.value.closest('.field-stage'), origin=canvas.value.getBoundingClientRect()
  if (!stage) return []
  const selectors=['.field-head','.battle-topline','.scene-tools','.trick-bar','.scene-action','.tutorial-field-dock','.camp-notification-slot','.wagon-aside','.field-pick-hint','.convoy-call','.boss-warning','.bell-alert','.rarity-receipt']
  if (campPanelVisible() || (desk.value==='forge' && fusionReceipt.value)) selectors.push('.scene-panel')
  return [...stage.querySelectorAll(selectors.join(','))].flatMap(node=>{
    if (!node.getClientRects().length) return []
    const r=node.getBoundingClientRect()
    if (!r.width || !r.height) return []
    return [{left:r.left-origin.left,top:r.top-origin.top,right:r.right-origin.left,bottom:r.bottom-origin.top}]
  })
}
onMounted(() => {
  tableQuery.addEventListener('change',resizeTable)
  recoverProfile().catch(()=>{})
  try{
    const marker=JSON.parse(sessionStorage.getItem(resultMarker))
    if(marker){const terminal=loadExpedition(localStorage,marker.mode,savedRunOptions)
      if(terminal?.runId===marker.runId && terminalPhase(terminal.phase)){pickedMode.value=terminal.mode;savedGame.value=terminal;resumeRun()}}
  }catch { /* The cover still offers the saved result. */ }
  renderer = createBattlefield(canvas.value)
  const captureStep = () => renderer.captureStep?.(toRaw(game.value))
  function animate(now) {
    const delta = Math.min(.1, (now - (lastTime || now)) / 1000); lastTime = now
    if (!paused.value || (game.value.phase === 'ready' && !hasModal.value && !hidden.value)) {
      const events = []
      tick(game.value, delta * speed.value, event => events.push(event), captureStep)
      if (events.length && !hidden.value) audio.battleActions(events)
    }
    const fresh=performanceFeed.sample(toRaw(game.value))
    if(fresh.length){
      presentationEvents.value=performanceFeed.getEvents()
      for(const event of fresh)if(event.actual){
        for(const unitId of event.unitIds || [])battlefieldCues.push({unitId,kind:event.kind,elapsedMs:0,actual:true})
        if(presentationEnabled.value && !reducedMotion.value && !hidden.value)audio.presentationCue?.('first-action')
      }
    }
    const visualPaused=presentationPaused.value || hidden.value || intro.value || hasModal.value || (game.value.phase==='battle' && paused.value)
    presentationScene.advance(delta*1000,{speed:presentationSpeed.value,paused:visualPaused,reducedMotion:reducedMotion.value})
    if(!visualPaused)battlefieldCues=battlefieldCues.map(cue=>({...cue,elapsedMs:cue.elapsedMs+delta*1000*presentationSpeed.value})).filter(cue=>cue.elapsedMs<650).slice(-6)
    const presentation={...presentationScene.get(),suppressedUnitIds:presentationSuppressedUnits,suppressedEffectIds:presentationSuppressedEffects,cues:presentationEnabled.value && !reducedMotion.value?battlefieldCues:[]}
    if (!intro.value) renderer.render(toRaw(game.value), { compactTable:desktopTable.value,reservedRects:desktopTable.value?[]:deploymentObstacles(),panelBounds:!desktopTable.value && campPanelVisible() ? scenePanel.value?.getBoundingClientRect() : null, liftedUnit:fieldDrag.value?.moving ? fieldDrag.value.id : null, dragPoint:fieldDrag.value?.point, targetSide:trickArmed.value ? fieldSide.value : null, selectedUnit:fieldDrag.value?.target || fieldMember.value, time: now / 1000, paused: paused.value, reducedMotion: reducedMotion.value,
      presentation,orderTarget: handDesk.value && selectedCount.value && ordersOpen.value ? preview.value.target : null })
    saveClock += delta
    if (saveClock >= 3) { saveClock = 0; save() }
    frame = requestAnimationFrame(animate)
  }
  frame = requestAnimationFrame(animate)
  addEventListener('keydown', keydown); addEventListener('visibilitychange', visibility); addEventListener('pagehide', save)
})
onBeforeUnmount(() => {
  tableQuery.removeEventListener('change',resizeTable)
  cancelFieldDrag()
  clearTimeout(receiptTimer);save(); cancelAnimationFrame(frame); clearTimeout(toastTimer); renderer?.destroy(); audio.destroy()
  removeEventListener('keydown', keydown); removeEventListener('visibilitychange', visibility); removeEventListener('pagehide', save)
})
</script>

<template>
  <div class="legion-shell field-shell scene-shell" :style="controlArt" :data-phase="game.phase" :data-desk="desk" @click.capture="activateAudio">
    <main class="command-room" :inert="hasModal">
      <section class="field-stage battlefield-frame" aria-label="游戏画面">
        <aside class="table-wing" aria-label="实时战场">
          <header v-if="desktopTable" class="wing-heading">
            <h2>战场</h2>
            <span v-if="canScout && scout.bells.length" class="bell-readiness" :class="{prepared:game.bellReady}" title="全波仅打断第一次鸣钟">
              鸣钟使 ×{{ scout.bells.length }} · {{ bellStatus(game,preview) }}
            </span>
            <button v-if="canScout" class="key-link formation-shortcut" :aria-pressed="desk==='brief'"
              :class="{ 'guard-gap':guardGap || wingRisk }"
              @click="setDesk(desk==='brief'?'orders':'brief',$event.currentTarget)">{{ focusTarget && desk!=='brief' ? (shooters?'追击'+HOSTILE[focusTarget].name:'无人追击') : wingRisk?'两翼夜袭':guardGap?'护卫无减伤':formation.name }} · {{ desk==='brief'?'返回手牌':'军议' }} ↗</button>
            <span v-else-if="game.phase==='battle' && focusTarget" data-current-priority>
              {{ formation.name }} · {{ !liveEnemies.some(e=>e.type===focusTarget) ? '已转自动' : intercepting ? '铁卫截击' : !shooters ? '无人追击' : '追击'+HOSTILE[focusTarget].name }}
            </span>
            <span v-else>{{ game.phase==='battle' && game.tacticsReport.guardLine==='unled'?'护卫无减伤':formation.name }}</span>
          </header>
          <div v-if="reinforcements" :data-bell-plan="reinforcements.route" class="bell-plan">
            <strong>{{ reinforcements.label }}</strong><span>{{ reinforcements.text }}</span>
          </div>
          <div id="table-signals" ref="signalSlot" class="wing-signals"></div>
          <div class="field-aperture">
        <canvas ref="canvas" class="battle-canvas" @pointerdown="fieldDown" @pointermove="fieldMove" @pointerleave="inspectPress=null" @pointerup="fieldUp" @pointercancel="cancelFieldDrag" @lostpointercapture="cancelFieldDrag" style="touch-action:none" role="img" :aria-label="`第${game.wave}波战场，我方${liveAllies.length}名士兵，敌方${liveEnemies.length}名士兵，生命${life.current}`"></canvas>
          </div>
          <div id="table-field-note" ref="noteSlot" class="wing-notes"></div>
          <div id="table-trick" ref="trickSlot"></div>
          <div v-if="desktopTable" ref="coachSlot" class="wing-coach"></div>
        </aside>
        <Teleport :to="noteSlot || 'body'" :disabled="!desktopTable || !noteSlot">
        <aside v-if="rarityReceipt" :key="rarityReceipt.id" class="rarity-receipt" aria-live="polite" :style="{'--summon-ink':QUALITIES[rarityReceipt.captainGrade].color}">
          <PixelSprite v-if="getCardDesign(rarityReceipt.leadFace)" v-bind="receiptPortrait(rarityReceipt)"/>
          <span><small>{{ rarityReceipt.captainGrade>rarityReceipt.grade?'领队升格':'高分征召' }}</small><b>{{ QUALITIES[rarityReceipt.captainGrade].name }} · {{ rarityReceipt.profession }}</b><small>{{ rarityReceipt.count ? (rarityReceipt.captainGrade===4?'首次行动为全军披盾':'已入阵') : rarityReceipt.waiting ? '已到候补席 · 可在工坊上阵或融合' : rarityReceipt.disposition==='fusion'?'新兵用于融合':'编入集训 · +'+rarityReceipt.trainingXp+'经验' }}</small></span>
        </aside>
        </Teleport>
        <div class="field-shade" aria-hidden="true"></div>
        <DraggedSoldier v-if="fieldDrag?.moving && draggedFace" :unit="draggedFace" :drag="fieldDrag" :hint="dragHint"/>
        <div class="combat-hud">
        <header class="field-head">
          <div class="field-title"><span class="wave-index">第 <b>{{ game.wave }}</b> / {{ game.mode==='endless'?'∞':waves.length }} 波</span>
            <div class="wave-heading"><h1>{{ fieldBoss ? HOSTILE[fieldBoss.type].name : waveInfo.name }}</h1>
              <progress v-if="fieldBoss" class="boss-health" aria-label="首领生命" :value="fieldBoss.hp" :max="fieldBoss.maxHp" :aria-valuetext="Math.ceil(fieldBoss.hp)+' / '+Math.ceil(fieldBoss.maxHp)"></progress>
            </div><span class="field-phase" :class="{live:game.phase==='battle' && !paused}">{{ phaseLabel }}</span></div>
          <div class="hud-relics" role="group" aria-label="随军搭档" v-if="ownJokers.length">
            <button v-for="joker in ownJokers" :key="joker.id" type="button" class="key-chit" :title="joker.name+(joker.quantity>1?' ×'+joker.quantity:'')" :aria-label="'查看'+joker.name+(joker.quantity>1?' ×'+joker.quantity:'')" @click="inspectedJoker=joker">
              <RelicArt :item="joker" :frame="relicFrame(joker)"/><b v-if="joker.quantity>1" class="relic-count">{{ joker.quantity }}</b>
            </button>
          </div>
          <div class="resource-strip">
            <div class="base-resource player-life-resource" data-resource="life" :class="{'at-zero':life.atZero}" :title="life.warning || '普通敌人每名突破损失1生命，降到0仍可继续；0生命时不能再放入任何敌人。'"><HudMark name="life"/><div><div class="resource-label">生命 <strong>{{ life.current }}<small> / {{ life.max }}</small></strong></div><small v-if="life.atZero" class="player-life-warning">不能再放入任何敌人</small><div class="resource-track base-track"><i :style="{ width: `${life.current / Math.max(1,life.max) * 100}%` }"></i></div></div></div>
            <div v-if="game.phase !== 'shop'" class="energy-resource"><HudMark name="order"/><div><div class="resource-label"><span><span class="energy-label-full">本波</span>军令</span> <strong>{{ Math.floor(game.energy) }}<small> / {{ energyLimit(game) }}</small></strong></div><div class="resource-track energy-track"><i :style="{ width: `${game.energy / energyLimit(game) * 100}%` }"></i></div></div><span class="regen-label">每波补满</span></div>
            <div role="img" class="gold-resource currency-resource" data-currency="gold" :aria-label="'金币余额 '+game.gold" title="金币用于改印、加购出牌、研习与职业融合"><HudMark name="coin"/><strong>{{ game.gold }}</strong></div>
            <div role="img" class="crystal-resource currency-resource" data-currency="crystals" :aria-label="'蓝水晶余额 '+(game.crystals ?? 0)" title="蓝水晶用于商店购买、出售与刷新"><HudMark name="crystal"/><strong>{{ game.crystals ?? 0 }}</strong></div>
          </div>
          <div v-if="game.phase==='battle'" class="field-controls">
            <button class="key-tab" :aria-pressed="speed===2" @click="speed=speed===1?2:1" :aria-label="'当前'+speed+'倍速，点击切换'">{{ speed }}×</button>
            <button class="key-tab" :aria-pressed="paused" @click="togglePause"><KeyMark name="time"/>{{ paused?'继续':'暂停' }}</button>
          </div>
          <button class="scene-menu-key key-ink" aria-label="随军手册与设置" :aria-pressed="desk==='menu'" @click="setDesk(desk==='menu'?'field':'menu',$event.currentTarget)"><KeyMark name="book"/><span>手册</span></button>
        </header>
        <Teleport :to="signalSlot || 'body'" :disabled="!desktopTable || !signalSlot">
            <div v-if="inPlay" class="hud-detail"><div class="battle-topline">
              <span class="army-tag ally-tag"><i></i>我军 <b>{{ liveAllies.length }}/{{ rules.FIELD_LIMIT }}</b></span>
              <span v-if="game.phase==='ready'" class="army-tag hand-budget">余 <b>{{ game.handsLeft }}/{{ rules.HANDS_PER_WAVE + game.handsBought }}</b> 手</span>
              <div class="battle-timer" role="timer" :class="{ urgent: game.phase === 'battle' && secondsLeft <= 10 }">
                <small>{{ game.phase === 'ready' ? '限时' : '剩余' }}</small> <b>{{ secondsLeft }}</b> <small>秒</small>
              </div>
              <span class="army-tag enemy-tag">来敌 <b>{{ game.phase==='ready'?scout.total:liveEnemies.length }}</b><i></i></span>
              <button v-if="game.phase==='battle' && lastCombatCue && !game.bossTelegraph && !chime" class="payoff-button key-tab" :title="lastCombatCue.label+'。'+lastCombatCue.reason" @click="setDesk('watch')">{{ lastCombatCue.label }} ↗</button>
            </div>
              <section v-if="bossCast" class="boss-warning" aria-label="首领技能">
                <HudMark name="danger"/><strong>{{ bossCast.name }}</strong><span>{{ bossCast.hint }}</span>
                <progress aria-label="技能蓄力" max="100" :value="bossCast.progress"></progress>
              </section>
            </div>

        </Teleport>
        </div>
        <Teleport :to="noteSlot || 'body'" :disabled="!desktopTable || !noteSlot">
            <aside v-if="wagonHint && (desk==='field' || desk==='watch')" class="wagon-aside" aria-label="马车情报"><KeyMark name="coin"/>{{ wagonHint }}</aside>
            <div v-if="game.phase==='ready'" class="camp-notification-slot"><Transition name="toast"><div v-if="toast" class="toast-note" :class="toast.tone" role="status"><span>✦</span>{{ toast.text }}</div></Transition></div>
            <Transition v-else name="toast"><div v-if="toast" class="toast-note" :class="toast.tone" role="status"><span>✦</span>{{ toast.text }}</div></Transition>
            <div v-if="tacticalCue && !toast" class="tactical-cue" :data-threat="tacticalCue.type">
              <template v-if="tacticalCue.type==='guard'">
                <KeyMark name="allies"/><strong>护卫阵</strong>
              </template>
              <template v-else>
                <EnemyPortrait :type="tacticalCue.type"/>
                <strong>{{ isBoss(tacticalCue.type)?'首领':HOSTILE[tacticalCue.type].name }}</strong>
              </template>
              <span>{{ tacticalCue.text }}</span>
            </div>
            <small v-if="desk==='field' && game.phase==='ready' && liveAllies.length && !toast" class="field-pick-hint">点兵查看 · 拖动布阵<template v-if="feature('training')"> · 停在友军身上传授</template></small>
            <small v-if="desk==='field' && game.phase==='battle' && game.champion?.unitId" class="field-pick-hint">♛ {{ game.champion.pattern ? ORDER_BOOK[game.champion.pattern].name : game.champion.slot }} · {{ game.champion.xp }}经验 {{ game.royalMarch?'· 已亲征':'' }}</small>


        </Teleport>
        <Teleport :to="trickSlot || 'body'" :disabled="!desktopTable || !trickSlot">
        <section v-if="feature('trick') && (inPlay || (game.phase==='shop' && desk==='market' && hero.id==='sleeve'))" class="trick-bar" aria-label="专属戏法" :data-hero="hero.id">
          <button class="performer-id key-chit" :aria-label="'查看'+hero.name+'的故事与打法'" @click="openGuide('performer')"><img :src="pixelAssetUrl(hero.art,'jpg')" alt=""/><span class="trick-id"><small>{{ hero.name }} · 每波一次</small><b>{{ hero.skill }} ↗</b></span></button>
          <div v-if="trickArmed && hero.id==='ghost' && palmTarget" class="palm-steps">
            <b>{{ palmTarget.suit }}{{ palmTarget.rank }}</b>
            <button class="key-ink" v-for="step in [-1,1]" :key="step" :disabled="!rules.shiftedRank(palmTarget.rank,step)"
              @click="playTrick(palmTarget.id,step)"><KeyMark name="cards"/>{{ step>0?'＋':'−' }}1 <span v-if="rules.shiftedRank(palmTarget.rank,step)">→ {{ rules.shiftedRank(palmTarget.rank,step) }}</span></button>
          </div>
          <div v-else-if="sleevePicking" class="trick-controls sleeve-controls">
            <span v-if="!sleeve">点上方手牌试算 · 可改选</span>
            <button v-else class="key-ink" data-sleeve-keep @click="playTrick(sleeve.id)"><KeyMark name="trick"/>收入袖底 · {{ sleeve.face }}</button>
          </div>
          <div v-else-if="trickArmed && hero.id==='sleeve'" class="trick-controls">
            <select class="key-select" aria-label="要带入下一波的牌" v-model="palmId"><option :value="null" disabled>选要藏的手牌</option>
              <option v-for="card in sortedHand" :key="card.id" :value="card.id">{{ card.suit }}{{ card.rank }} · {{ cardDesign(card).name }}</option>
            </select><button class="key-ink" :disabled="!palmTarget" @click="playTrick(palmId)"><KeyMark name="trick"/>收入袖底</button>
          </div>
          <div v-else-if="trickArmed && hero.id==='voice'" class="trick-controls">
            <select class="key-select" aria-label="复令的副队" v-model="palmId" :disabled="!secondaryTypes.length"><option :value="null" disabled>{{ secondaryTypes.length?'选复令副队':'暂无副队' }}</option>
              <option v-for="type in secondaryTypes" :key="type" :value="type">{{ REGIMENTS[type].name }} ×{{ roleCounts[type] }}</option>
            </select>
            <button class="key-ink" :disabled="!canDeploy || !secondaryTypes.includes(palmId)" @click="playTrick(palmId)"><KeyMark name="trick"/>复令出牌</button>
            <small aria-live="polite">{{ canDeploy ? (secondaryTypes.length ? echoDescription : '再集结一个兵种即可复令') : preview.reason }}</small>
          </div>
          <div v-else-if="trickArmed && fieldSide" class="unit-picker">
            <button v-if="crossed" type="button" class="key-ink" :data-recall="crossed.id" @click="playTrick(crossed.id)">引回{{ crossed.name }} #{{ crossed.id.split('-').pop() }}</button>
            <span v-else>{{ hero.cue }}</span><select class="key-select" aria-label="从名册选目标" @change="playTrick($event.target.value)">
              <option value="">从名册选择…</option><option v-for="(u,i) in trickTargets" :key="u.id" :value="u.id">{{ u.suit }}{{ u.rank }} {{ displayName(u) }}{{ signatureOf(game,u)?' · '+signature.name:'' }} · {{ Math.ceil(u.hp) }} 生命 · {{ i+1 }}</option>
            </select>
          </div>
          <span v-else-if="crossed" class="trick-hint" data-recall-hint>{{ crossed.name }}越过前排 · 可引回</span>
          <span v-else-if="signatureNote && !trickArmed" class="trick-hint" data-signature-status :title="signatureText(signature)">{{ signatureNote }}</span>
          <span v-else class="trick-hint">{{ trickArmed ? '点选要改点的手牌' : trickBlock || (hero.id==='mirror' && game.allies.length>=rules.FIELD_LIMIT ? '满编 · 点友军镜附' : hero.cue) }}</span>
          <button class="trick-toggle key-tab" :aria-pressed="trickArmed" :disabled="!!trickBlock && !trickArmed" @click="armTrick"><KeyMark name="trick"/>{{ trickArmed?'取消':game.trickUsed?'已用':sleeveOpen?'选牌留袖':'用戏法' }}</button>
        </section>

        </Teleport>
        <Teleport :to="signalSlot || 'body'" :disabled="!desktopTable || !signalSlot">
        <div v-if="chime && desk==='field'" class="bell-alert"><EnemyPortrait type="bellkeeper"/><div><strong>召唤流寇 · {{ Math.ceil(chime.bellTimer) }} 秒</strong>
            <small>{{ game.bellReady ? '已备止钟令' : '优先击杀鸣钟使' }}</small></div>
          </div>
          

        </Teleport>
        <Teleport :to="coachSlot || 'body'" :disabled="!desktopTable || !coachSlot">
          <div v-if="(lesson || onboarding) && desk==='field'" class="tutorial-field-dock"><TutorialCoach :game="game" :lesson="lesson" @ack="acknowledgeLesson" @skip-step="skipTutorial('step')" @skip-all="skipTutorial('all')" @open="openTutorialTarget"/></div>
        </Teleport>
        <nav v-show="desktopTable || desk==='field'" class="scene-tools" aria-label="战场操作">
          <button v-for="([id,label],index) in deskTabs" :key="id" class="key-tab" :data-tool="id" :aria-pressed="desk===id || id==='orders' && handDesk"
            :aria-keyshortcuts="'Alt+'+(index+1)" :title="(id==='forge'?workshopHint:id==='finale'?'压轴战术 · 用金币强化本波，也可留金出战':label)+' · Alt+'+(index+1)" @click="setDesk(id,$event.currentTarget)">
            <KeyMark :name="deskStamps[id]"/><b>{{ label }}</b><kbd aria-hidden="true">{{ index+1 }}</kbd><i v-if="id==='forge' && (pairs.promote.length || pairs.ascend.length || availableRecipes)" aria-label="可整编"></i>
          </button>
        </nav>
        <div class="scene-action">
          <small v-if="game.phase==='ready' && desk==='field' && scoutQuarry" class="feint-call">刺客预计追击 · {{ scoutQuarry }}</small>
          <small v-if="hostileNotice && desk==='field' && !bossCast" class="feint-call hostile-cue" data-hostile-event><HudMark :name="hostileNotice.startsWith('追击')?'lock':hostileNotice.startsWith('幼兽')?'order':'heal'"/>{{ hostileNotice }}</small>
          <small v-if="game.phase==='battle' && desk==='field' && game.enemies.some(e=>e.quarryId)" class="feint-call hostile-cue" aria-label="刺客追击目标"><HudMark name="lock"/> {{ game.allies.find(a=>a.id===game.enemies.find(e=>e.quarryId)?.quarryId)?.name || '重新寻敌' }}</small>
          <small v-if="game.phase==='battle' && feintHint && desk==='field'" class="feint-call">{{ feintHint }}</small>
          <button v-if="game.phase==='ready' && !liveAllies.length && desk!=='orders'" class="field-advance key-command" @click="setDesk('orders',$event.currentTarget)"><KeyMark name="cards"/>打开手牌 ↗</button>
          <button v-else-if="game.phase==='ready'" class="field-advance key-command" :disabled="!liveAllies.length" @click="sendArmy()"><KeyMark name="allies"/>{{ game.pendingRecruit?"安置满编新兵":"全军出战 ↗" }}</button>
          <button v-else-if="game.phase==='shop' && desk==='market' && (game.mode==='endless'||game.wave<waves.length)" class="field-advance key-command" :disabled="!game.rewardChosen" @click="advance"><KeyMark name="allies"/>迎战第 {{ game.wave+1 }} 波 ↗</button>
          <button v-else-if="desktopTable && game.phase==='battle' && paused && !hasModal && !trickArmed" class="field-advance key-command" @click="togglePause"><KeyMark name="time"/>继续交战</button>
        </div>
        <section v-if="desktopTable || desk!=='field'" ref="scenePanel" class="scene-panel" role="region" tabindex="-1" :aria-label="deskName">
          <button v-if="desk!=='field' && (game.phase!=='shop' || desk!==postBattleDesk)" class="scene-close key-close" aria-label="收起面板" title="返回（Esc）" @click="closeDesk"><KeyMark name="close"/></button>
        <button v-if="game.phase==='shop' && game.mode==='endless'" class="retire-run key-link" @click="rules.retireEndless(game)">结束无尽挑战并结算</button>
        <section v-if="desktopTable && (!handDesk || game.pendingRecruit)" class="table-rack" aria-label="当前手牌">
          <h2>{{ sleevePicking?'选一张留牌':'当前手牌' }}</h2>
          <HandCards :cards="sortedHand" :game="game" :preview="preview" :orders-open="ordersOpen || sleevePicking"
            :sleeve-id="sleeve?.id" :sleeve-picking="sleevePicking" @choose="selectFromRack" @inspect="openCodex"/>
        </section>
        <div ref="deskBody"  class="desk-body" :key="game.wave" :data-section="desk">
          <TutorialCoach v-if="desk!=='field' && (lesson || onboarding && ['orders','brief','supply','market'].includes(desk))" :game="game" :lesson="lesson" @ack="acknowledgeLesson" @skip-step="skipTutorial('step')" @skip-all="skipTutorial('all')" @open="openTutorialTarget"/>
          <RecruitDecision :tactical="tacticalDesk" v-if="game.pendingRecruit && (handDesk || desk==='forge')" :key="game.pendingRecruit.unit.id" :game="game" @resolve="placeRecruit"/>
          <section v-else-if="desk==='victory'" class="wave-victory" role="status">
            <div class="victory-headline"><span class="victory-wave">第 {{ game.wave }} 波 · {{ waveInfo.name }}</span>
            <h2>{{ game.waveTimeout?.count || game.waveKills < game.schedule.length ? '险守本波' : '本波守住' }}</h2>
            <p>{{ timeoutMessage || ('击退 ' + game.waveKills + ' 名敌军') }} · ♥ 生命 {{ life.current }} / {{ life.max }}</p>
            <p>归营 {{ game.allies.length }} 名<template v-if="currentCombat?.orders?.length"> · 最高牌型 {{ waveLeaders.hand }}</template></p>
            <p v-if="waveLeaders.soldier">主要贡献 · {{ waveLeaders.soldier.name }} <small>{{ waveLeaders.soldier.jobLabel }}</small></p>
            <EconomySummary :settlement="game.lastSettlement" compact/></div>
            <ArmyRecap v-if="desktopTable" :combat="currentCombat"/>
            <WaveReport :combat="currentCombat" :live-events="presentationEvents" :report="report" :uses="game.fusionUses" :tactics="game.tacticsReport" :formation="formation.name"/>
            <button class="key-command" @click="openSupplies">选择补给 ↗</button>
          </section>
          <article v-else-if="desk==='soldier' && inspectedSoldier?.side==='enemy'" class="soldier-sheet enemy-sheet" aria-label="敌军详情">
            <header><EnemyPortrait :type="inspectedSoldier.type"/><div><small>{{ ENEMY_CATALOG[inspectedSoldier.type]?.role }}</small>
              <h3>{{ isBoss(inspectedSoldier.type)?'首领详情':HOSTILE[inspectedSoldier.type].name }}</h3></div></header>
            <p>生命 {{ Math.ceil(inspectedSoldier.hp) }} / {{ Math.ceil(inspectedSoldier.maxHp) }} · 攻击 {{ Math.round(inspectedSoldier.atk) }}</p>
            <p>{{ ENEMY_CATALOG[inspectedSoldier.type]?.attack }}</p><p>{{ ENEMY_CATALOG[inspectedSoldier.type]?.counter }}</p>
          </article>
          <SoldierSheet :game="game" @forget="forgetSkill" v-else-if="desk==='soldier' && inspectedSoldier" :readonly="game.phase==='battle'" :advanced="feature('champion')" :unit="inspectedSoldier" :champion="game.champion" @lock="lockSoldier" @champion="chooseChampion"/>
          <FeintTable v-else-if="desk==='feint'" :game="game" @choose="chooseFlag"/>
          <FinaleChoice v-else-if="desk==='finale' && finaleAvailable" :game="game"
            @cancel="setDesk('orders')" @forge="setDesk('forge')" @confirm="sendArmy"/>
          <section v-else-if="handDesk && !game.pendingRecruit" class="hand-section">
          <div v-if="desktopTable" ref="dealSlot" class="poker-rail"></div>
          <div v-if="desktopTable" ref="commandSlot" class="poker-command-slot"></div>
          <OrderTargets v-if="directOrder" direct :choices="regimentChoices" :counts="roleCounts" :selected="preview.target"
            :note="orderScope" :disabled="trickArmed" @choose="target"/>
          <div v-if="tacticalDesk && preview.canDeploy && preview.overflow && preview.key==='three' && preview.branch &&
            !roleCounts.ranger && liveAllies.some(u=>!u.standard && !u.locked && !u.command && u.echoUntil==null)"
            class="reroute-hint">上阵缺游侠 · 选择「替换上阵」并把集火改派给新游侠，可启用「{{ preview.branch.name }}」。</div>
          <div class="poker-body">
          <HandRoutes v-if="comparing && routes.length" :routes="routes" :side-routes="sideRoutes" :pinned="!!selectedCount" @choose="previewRoute"/>
          <ExtraHandOffer v-if="extraQuote" :quote="extraQuote" :warn-reprise="warnReprise" @buy="buyLine"/>
          <PlayLines v-else-if="linesOpen" :game="game" :actor="hero" :lines="playOptions" @choose="tryLine"/>
          <div class="order-cards">
          <Teleport :to="dealSlot || 'body'" :disabled="!desktopTable || !dealSlot">
          <div class="hand-heading"><h2>出牌征兵</h2>
            <span class="hand-budget">余 {{ game.handsLeft }} 手 · 兵位 {{ liveAllies.length }}/{{ rules.FIELD_LIMIT }}<small v-if="game.paidHandsLeft"> · {{ game.paidHandsLeft }} 手免军令</small></span>
            <button v-if="kept?.ready" type="button" data-select-held class="key-tab" @click="selectHeld"
              title="选中留下的对子并给铁卫下令，仍需手动出牌">选回对子 · 铁卫</button>
            <button v-if="canCompare" type="button" data-compare-hands class="key-tab" :aria-expanded="comparing"
              :disabled="!game.paidHandsLeft && game.energy<2" :aria-controls="comparing?'hand-routes':undefined"
              :title="!game.paidHandsLeft && game.energy<2?'军令不足':'比较当前手牌的分数、培养与战术选择'" @click="showRoutes">{{ comparing?'收起比较':'比较打法' }}</button>
            <button v-if="feature('advanced') || game.handsLeft===0" class="buy-hand key-tab" :disabled="game.gold < handPrice" :title="game.gold < handPrice ? '还差 ' + (handPrice - game.gold) + ' 金币' : warnReprise?'下一手免军令，加购后本波不能重奏':'增加本波一次出牌，下一手免军令'" @click="purchaseHand"><KeyMark name="coin"/>加一手 · {{ handPrice }} 金</button>
            <button class="hand-options key-tab" :aria-expanded="orderDetails" aria-controls="order-details" @click="toggleOrderDetails">{{ orderDetails?'收起详情':feature('forge')?'整编与战令':'战令详情' }}</button>
          </div>
          </Teleport>
          <button v-if="feature('forge') && (game.reserves.length || pairs.ascend.length)" class="key-ticket recruit-ascend" @click="setDesk('forge')"><KeyMark name="forge"/>{{ pairs.ascend.length?'可融合升品质':'传说候补' }}<span v-if="game.reserves.length"> · 候补 {{ game.reserves.length }} 名</span> ↗</button>
          <TalentList v-if="!selectedCount && !scoreReceipt && game.lastDeploy?.talents" :unit="game.lastDeploy" compact/>
          <Teleport :to="dealSlot || 'body'" :disabled="!desktopTable || !dealSlot">
          <HandCards :cards="sortedHand" :game="game" :preview="preview" :held="kept?.ids" :palm-id="palmId" :palming="trickArmed && hero.id==='ghost'"
            :orders-open="ordersOpen" @choose="chooseCard" @inspect="openCodex"/>
          </Teleport>
          <div v-if="captainPreview" class="captain-preview" data-captain-preview role="status">{{ captainPreview }}</div>
          <div v-if="leadChoice" class="lead-choice" role="group" aria-label="满编融合领牌">
            <strong>{{ leadChoice.cards.length>1 ? '同点选领牌' : '领牌固定' }}</strong>
            <template v-if="leadChoice.cards.length>1">
              <button v-for="option in leadChoice.cards" :key="option.card.id" type="button" class="key-tab" :data-lead="option.card.suit+option.card.rank"
                :disabled="trickArmed" :aria-pressed="option===leadChoice.current" :aria-label="'用'+option.card.suit+option.card.rank+'领牌 · '+option.regiment.name"
                :title="leadTitle(option)" @click="chooseLead(option.card.id)">
                <SuitMark :suit="option.card.suit"/>{{ option.card.rank }} {{ option.regiment.name }}
              </button>
            </template>
            <b v-else class="single-lead" :title="leadTitle(leadChoice.current)"><SuitMark :suit="leadChoice.lead.suit"/>{{ leadChoice.lead.rank }} {{ leadChoice.regiment.name }}</b>
            <span aria-live="polite" data-lead-guidance :class="{unmatched:leadChoice.affected.length && !leadChoice.current.matches.length}">
              <template v-if="!leadChoice.affected.length">本手融合不限花色。</template>
              <template v-else>
                <template v-if="leadChoice.mayAscend">按保底品质 · </template>
                <template v-if="leadChoice.current.matches.length">
                  <b>{{ displayName(leadChoice.current.matches[0]) }}{{ leadChoice.current.matches.length>1?'等 '+leadChoice.current.matches.length+' 人':'' }}</b>可并入材料属性。
                </template>
                <template v-else>
                  {{ leadChoice.present?'没有契合的主兵':'场上没有'+leadChoice.regiment.name }}。<b v-if="leadChoice.alternative">换 {{ leadChoice.alternative.card.suit }}{{ leadChoice.alternative.card.rank }} 可匹配{{ leadChoice.alternative.regiment.name }}。</b>
                </template>
                <template v-if="leadChoice.current.matches.length<leadChoice.affected.length">兼修不契合时材料属性 0%，经验照常。</template>
              </template>
            </span>
          </div>
          <ScoreBreakdown v-if="selectedCount && preview.scoreTrace" :trace="preview.scoreTrace" :training-example="trainingExample">
            <template #notice><p v-if="signatureLine" class="score-order-effect" data-signature-hint>{{ signatureLine }}</p></template>
            <p v-if="signatureLine">{{ signatureText(signature) }}</p>
            <p v-if="finishHint" data-finale-hint>{{ finishHint }}</p>
          </ScoreBreakdown>
          <div v-if="growthPreview" class="route-growth" data-growth-preview>
            <b>{{ growthPreview.name }} · {{ growthPreview.result }}</b>
            <span>{{ growthPreview.price ? '融合 '+growthPreview.price+' 金' : '免费' }} · {{ growthPreview.material }}</span>
            <span>按保底预览{{ growthPreview.locked?' · 已锁定，需手动融合':'' }}</span>
            <button v-if="trainingExample?.scoped && !trainingExample.receives && growthPreview.kind==='promote' && growthPreview.share && !growthPreview.locked"
              type="button" class="key-tab" data-train-order @click="target(trainingExample.type)">
              改令{{ REGIMENTS[trainingExample.type].name }} · 提高培养收益
            </button>
          </div>
          <div class="draft-result" v-if="preview.score" :style="{'--grade-ink':QUALITIES[preview.grade].color}">
            <PixelSprite class="draft-portrait" v-bind="getSpriteFrame(preview.recruits[0] || preview.reserve[0])"/>
            <div class="draft-contract"><strong>{{ displayName(preview.recruits[0] || preview.reserve[0] || preview.look.design) }} · {{ preview.profession }}</strong>
              <span v-if="preview.returning">♛ 主将归队 · {{ championProgress(game.champion) }}</span><span class="muster-strength" :title="preview.strengthDetail">{{ preview.look.name }} · {{ preview.strengthDetail }}</span></div>
          </div>
          <ScoreSequence v-if="scoreReceipt" ref="scoreSequenceRef" v-show="!selectedCount" :trace="scoreReceipt" :receipt="deployReceipt" cinematic :enabled="presentationEnabled" :presentation-paused="presentationPaused" :consumed-ids="presentationConsumedIds" :speed="presentationSpeed" :reduced-motion="reducedMotion" @speed="presentationSpeed=$event" @step="presentationStep" @complete="presentationComplete" @pause="presentationPaused=!presentationPaused"/>
          </div>
          <Teleport :to="commandSlot || 'body'" :disabled="!desktopTable || !commandSlot">
          <div class="command-bar"><div class="hand-preview"><span class="preview-sigil">{{ selectedCount ? '✧' : '♧' }}</span><div><strong>{{ selectedCount ? preview.order + ' → ' + REGIMENTS[preview.target].name : '军令 ' + game.energy + ' / ' + energyLimit(game) }}<span v-if="selectedCount" class="cost-tag">{{ preview.prepaid ? '免军令' : '✦ ' + preview.cost }}</span></strong><small>{{ selectedCount ? `受令 ${preview.targetCount} 人 · ${preview.description}` : readyHint }}</small></div></div><div class="command-actions"><button class="suggest-button key-tab" aria-label="提示手牌" @click="suggest" :disabled="!ordersOpen || trickArmed || (!game.paidHandsLeft && game.energy<2)" :title="onboarding?.suggestedIds ? onboarding.hint : '选中一手可出的牌（H）'"><KeyMark name="cards"/><span>提示</span></button><button class="discard-button key-ink" @click="doDiscard" :disabled="!canDiscard || trickArmed"><KeyMark name="cards"/>换牌<small>{{ game.discards > 0 ? `免费 ${game.discards} 次` : game.phase === 'ready' ? `${redrawFee} 金币` : '次数已尽' }}</small><kbd>D</kbd></button><button class="deploy-button key-command" @click="doDeploy" :disabled="!canDeploy || trickArmed"><KeyMark name="order" class="order-seal"/><span class="order-inscription">{{ deployLabel }}</span></button></div></div>
          </Teleport>
          <div v-if="orderDetails" id="order-details" class="order-details"><div class="hand-tools">
              <button class="text-button key-link" @click="pokerPanel = 'book'"><KeyMark name="book"/>牌型图鉴</button>
              <button v-if="game.phase === 'ready' && feature('press')" class="text-button key-link" @click="setDesk('press')"><KeyMark name="press"/>牌匠改印</button>
              <button class="text-button sort-button key-link" @click="sortMode = sortMode === 'suit' ? 'rank' : 'suit'"><KeyMark name="cards"/>⇅ 按{{ sortMode === 'suit' ? '花色' : '点数' }}</button></div>
          <div class="wave-plan">

            <template v-if="game.phase==='ready' && feature('forge')">
              <button v-if="quickPair" class="key-ink quick-promote" :title="'预览消耗'+displayName(quickPair.donor)+'，保留'+displayName(quickPair.leader)+'的品质'" @click="quickPromote"><KeyMark name="forge"/>升星预览 · {{ displayName(quickPair.leader) }} → {{ quickPair.leader.level+1 }}★</button>
              <button class="key-tab open-forge" @click="setDesk('forge',$event.currentTarget)"><KeyMark name="forge"/>兵种工坊</button>
            </template>
          </div>
          <SquadBench v-if="game.phase==='ready' && feature('roster')" :game="game" @forget="forgetSkill" @drill="trainSoldier" @champion="chooseChampion" @lock="lockSoldier"/>
          <OrderTargets :counts="roleCounts" :selected="preview.target || game.orderTarget" :disabled="!ordersOpen" @choose="target"/>
          <div class="recruit-strip" aria-live="polite">
            <template v-if="selectedCount">
              <strong>将入阵 <b>{{ preview.actualUnits }}</b> 人</strong>
              <span v-for="(group,i) in recruitGroups" :key="group.key" class="recruit-member" :title="group.name">
                <PixelSprite v-bind="group.portrait"/><span><b>{{ group.name }}</b><small>{{ group.detail }} · {{ '★'.repeat(group.level) }}<template v-if="group.count>1"> ×{{ group.count }}</template></small></span>
              </span>
              <small v-if="!preview.actualUnits">出牌后选择替换、融合或集训；传说也可候补。</small>
            </template>
            <template v-else-if="game.lastDeploy"><strong>{{ game.lastDeploy.name }}已打出</strong><span v-if="lastLead" :key="game.lastDeploy.id" class="recruit-member recruited-lead"><PixelSprite v-bind="receiptPortrait(game.lastDeploy)"/><b>{{ lastLead.name }}</b></span><span>{{ game.lastDeploy.count }} 人入阵 · 场上共 {{ liveAllies.length }} 人</span></template>
            <template v-else><strong>待集结</strong><span>选牌预览兵种、人数与领队升格机会。</span></template>
          </div>
          <div v-if="selectedCount && (preview.combo?.length || preview.overflow || (preview.reason && game.deployCooldown <= 0))" class="synergy-ribbon"><span v-for="combo in preview.combo" :key="combo">✧ {{ combo }}</span><span v-if="preview.waiting">满编传说 · 可选候补</span><span v-else-if="preview.overflow" class="overflow-warning">待安置 · 可指定集训接收者（最多 {{ preview.trainingXp }} 经验）</span><span v-else-if="preview.reason && game.deployCooldown <= 0" class="overflow-warning">{{ preview.reason }}</span></div>
            <p v-if="feature('advanced')" class="grade-guide">每手招一名，牌型决定兵种。品质决定军装，兵种决定武器和坐骑。每张计分牌的点数总和提升新兵生命、攻击和治疗，J／Q／K／A 分别按 11／12／13／14 算。总分决定新兵保底。出牌时揭晓新兵品级，概率见出牌预览。传说领队首次行动为全军披盾。两名传说可免费融合为神话，两名神话可融合为棱彩。满编时自行安置，传说也可留在候补。<span v-for="g in GRADES" :key="g.min" :style="{color:g.color}">{{ g.min }}分 {{ g.name }}（+{{ g.boost }}%）</span>。加成作用于新兵的初始攻疗与生命。</p>
          </div>
          <TableMuster v-if="desktopTable && !orderDetails" :game="game" @inspect="showSoldier"/>
          <div class="hand-footnote"><span v-if="wagonHint" class="desk-wagon"><KeyMark name="coin"/>{{ wagonHint }}</span><span v-else>出牌次数在下一波补满。换牌与升星另算。</span><span>空格 暂停<span class="dot-separator">·</span>Enter 出牌<span class="dot-separator">·</span>H 提示</span></div>
          </div>
        </section>
          <div v-else-if="desk==='forge'" class="forge-modal embedded-panel"><div v-if="fusionReceipt" class="fusion-reveal"><HighTierReveal :receipt="fusionReceipt" :actual-unit="fusionReceipt.actualUnit" kind="fusion" :controls="false" :enabled="presentationEnabled" :speed="presentationSpeed" :reduced-motion="reducedMotion"/><div class="fusion-reveal-controls"><button class="key-tab" @click="presentationSpeed=presentationSpeed===1?2:1">{{ presentationSpeed }}×</button><button class="key-link" @click="skipPresentation">收起亮相 / 跳过欢呼</button></div></div><CampRoster @forget="forgetSkill" v-if="!fusionReceipt" :game="game" :pairs="pairs" :apply-merge="forge" @champion="chooseChampion" @lock="lockSoldier" @field-reserve="id=>{if(rules.fieldReserve(game,id)){audio.play('deploy');save()}}" @commission="appoint" @close="setDesk('orders')"/></div>
          <div v-else-if="desk==='brief'" class="brief-modal embedded-panel"><BattlePlan :mode="game.mode" :difficulty="game.difficulty" :quarry-name="scoutQuarry" :matchups="desktopTable?matchups:null" embedded :wave="scoutWaveInfo" :intel="scout" :schedule="scoutSchedule" :formation="game.formation" :in-shop="game.phase==='shop'"
            :ambush="ambushBrief(game)" :priority="focusTarget" :shooters="shooters" :guards="guards" :wing-cover="wingCover" @prioritize="prioritizeEnemy" @choose="changeFormation"/></div>
          <section v-else-if="desk==='press'" class="inline-press"><CardPress :game="game" :desktop="desktopTable" :apply="applyPrint"/></section>
          <section v-else-if="desk==='supply'" class="supply-section">
            <div class="section-title"><span>{{ game.rewardChosen ? '本波补给已领取' : '先选择一项战后补给' }}</span><small>{{ game.rewards.length }} 选一 · 免费</small></div><p class="reward-flow-hint ui-muted">{{ game.rewardChosen?'补给已兑现，可以购物或继续远征。':'先免费领取一项，再进入商店。' }}</p>
            <EconomySummary :settlement="game.lastSettlement" compact/>
            <div class="reward-grid"><OfferCard v-for="choice in game.rewards" :key="choice.id" :description="rewardDescription(choice)" v-slot="{lead}"><button class="reward-card key-ticket" :data-reward="choice.id"
              :class="{chosen:game.rewardChosen===choice.id,unavailable:!rewardStatus(choice).available && !game.rewardChosen}"
              :disabled="!rewardStatus(choice).available" :aria-describedby="'reward-reason-'+choice.id" @click="reward(choice)">
              <span class="reward-symbol" aria-hidden="true">{{ choice.icon || '✦' }}</span>
              <div><strong>{{ choice.name || choice.title }}</strong><span class="reward-tags"><em v-if="rewardDirection[choice.direction]" class="reward-direction">{{ rewardDirection[choice.direction] }}</em><em v-if="choice.duration" class="reward-duration" :data-duration="choice.durationKey">{{ choice.duration }}</em></span><small :id="'reward-reason-'+choice.id">{{ lead }}</small></div>
              <span class="reward-plus">{{ game.rewardChosen===choice.id ? '✓' : !rewardStatus(choice).available ? '不可领取' : '免费领取' }}</span>
            </button></OfferCard></div>
            <template v-if="!game.rewardChosen && game.rewards.includes(rewardBook)">
              <BookBranchCards :hand="rewardBook.payload.handKey" :level="game.handLevels[rewardBook.payload.handKey]+1" :selected="rewardBranch" @select="rewardBranch=$event"/>
              <button data-confirm-reward-branch class="key-command" :disabled="!rewardBranch" @click="reward(rewardBook,rewardBranch)">确认分支并领取</button>
              <button class="key-ink" @click="rewardBook=null">取消</button>
            </template>
          </section>
          <FieldMarket :sleeve="sleeve" :research-open="feature('college')" @study="setDesk('menu')" v-else-if="desk==='market'" :game="game" :offers="shopJokers" :frame-of="relicFrame" @purchase="purchase" @reroll="reroll"/>

          <section v-else-if="desk==='report'">
            <div class="battle-history-tools">
              <label>战报记录<select class="key-select" aria-label="选择本地战报" v-model="historySelection"><option value="">当前波次</option>
                <option v-for="record in combatHistory.slice().reverse()" :key="record.waveId" :value="record.waveId">{{ record.mode==='endless'?'无尽':'标准远征' }} · 第 {{ record.wave }} 波 · {{ record.seed }} · {{ record.result==='lost'?'失守':'守住' }}{{ record.partial?' · 部分记录':'' }}</option>
              </select></label>
              <button class="key-ink" @click="downloadCombatHistory" :disabled="!combatHistory.length && !game.lastCombatReport">导出本地战报 JSON</button>
            </div>
            <p class="history-notice">已保存 {{ combatHistory.length }} 波，仅在本机浏览器保存。最多保留 1000 波且不超过 3 MiB，较早记录会自动清理；可导出留存。</p>
            <p v-if="!historyAvailable" class="history-notice" role="status">战报保存失败，当前波数据仍可查看和导出，请检查浏览器存储空间。</p>
            <WaveReport expanded :combat="selectedCombat" :live-events="historySelection?[]:presentationEvents" :report="historySelection ? [] : report" :uses="historySelection ? {} : game.fusionUses" :tactics="game.tacticsReport" :formation="formation.name"/>
          </section>
          <section v-else-if="desk==='menu'" class="scene-menu">
            <h2>随军手册</h2>
            <WarCollege :desktop="desktopTable" :research-open="feature('college')" v-if="feature('college') || Object.keys(BOOK_BRANCHES).some(k=>game.handLevels[k]>1)" :game="game" @complete="completeBook" @train="train" @book="pokerPanel='book'"/>
            <div class="menu-actions">
              <button class="key-ink" @click="openCodex()"><KeyMark name="allies"/>军团图鉴</button>
              <button class="key-ink" @click="showHelp"><KeyMark name="book"/>玩法指南</button>
              <button class="key-ink" @click="openGuide('performer')"><KeyMark name="trick"/>{{ hero.name }}的故事与打法</button>
              <button class="key-ink" @click="setDesk('report')"><KeyMark name="order"/>战报与本地历史</button>
              <button class="key-ink" @click="showRunSelection"><KeyMark name="return"/>返回封面</button>
            </div>
            <TableSettings :enabled="presentationEnabled" :speed="presentationSpeed" @presentation="togglePresentation" @speed="presentationSpeed=presentationSpeed===2?1:2" :tutorial="!!onboarding || game.onboarding?.lessons?.off===false" @skip-tutorial="skipTutorial('all')"/>
            <BuildPassives :state="game.buildPassives"/>
            <div v-if="game.phase==='shop'" class="menu-actions">
              <button v-for="[id,label] in shopTabs" :key="id" class="key-tab" @click="setDesk(id)">{{ label }}</button>
            </div>
            <small>{{ game.difficulty === 'veteran' ? '险境' : '标准' }} · {{ runRecordKey ? '每日同局 '+game.seed.slice(6) : '种子 '+game.seed }} · {{ storageAvailable?'进度自动保存':'当前无法保存进度' }}</small>
          </section>
          <TableMuster v-else-if="desktopTable && desk==='field' && game.phase==='battle'" :game="game" @inspect="showSoldier"/>
          <section v-else-if="desk==='watch'" class="watch-grid">
            <BattlePayoffs :events="presentationEvents"/>
            <BuildPassives :state="game.buildPassives" compact/>
            <div class="field-strength"><h3>在场军团 <small>{{ formation.name }}</small></h3><div class="strength-list">
              <div v-for="role in regiments" :key="role.type" :class="{absent:!role.count}">
                <PixelSprite v-if="role.leader" v-bind="role.leader"/><SuitMark v-else :suit="REGIMENTS[role.type].suit"/>
                <span><b>{{ role.name }} ×{{ role.count }}</b><i :aria-label="'剩余生命 '+role.health+'%'"><em :style="{width:role.health+'%'}"></em></i></span>
              </div></div></div>
            <div class="field-dispatch"><h3>战场记录 <small>击退 {{ game.waveKills }} / {{ game.schedule.length }}</small></h3>
              <p v-for="entry in recentLogs.slice(0,3)" :key="entry.id">{{ entry.text }}</p></div>
          </section>
        </div>
      </section>
      </section>
    </main>

    <div v-if="intro" class="modal-scrim deal-scrim" :inert="modalIdentity!=='intro'" @keydown="trapFocus">
      <section ref="introEl" class="joker-entry" role="dialog" aria-modal="true" aria-labelledby="intro-title">
        <JokerTable :balance="profile?.balance" :levels="profile?.levels" :mode="pickedMode" @mode="pickMode" :best="dailyRecords[['best',pickedDoctrine,pickedDifficulty,pickedMode].join('/')]" :doctrine="pickedDoctrine" :difficulty="pickedDifficulty" :seed="pickedSeed" :saved="savedGame" :daily-best="selectedDailyBest"
          @choose="id => { pickedDoctrine=id; audio.play('select') }" @difficulty="pickedDifficulty=$event" @seed="pickedSeed=$event"
          @settings="pokerPanel='settings'" @legacy="openInheritance" @guide="openGuide" @resume="resumeRun" @start="requestStart(false)" @daily="requestStart(true)"/>
      </section>
    </div>
    <div v-if="modalIdentity && modalIdentity!=='intro'" class="modal-scrim" @keydown="trapFocus">
      <section v-if="pokerPanel==='inheritance'" ref="modalEl" class="modal legacy-modal" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="legacy-title"><LegionInheritance :profile="profile" :busy="purchaseBusy" :feedback="inheritanceFeedback" :error="profileError" @retry="openInheritance" @close="pokerPanel=null" @purchase="buyInheritance"/></section>
      <section v-else-if="pokerPanel==='settings'" ref="modalEl" class="modal settings-modal" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header class="legacy-head"><h2 id="settings-title">演出与声音</h2><button class="key-close" aria-label="关闭设置" @click="pokerPanel=null"><KeyMark name="close"/></button></header>
        <TableSettings :enabled="presentationEnabled" :speed="presentationSpeed" @presentation="togglePresentation" @speed="presentationSpeed=presentationSpeed===2?1:2"/>
      </section>
      <section v-else-if="pokerPanel==='performer'" ref="modalEl" class="poker-modal performer-panel" role="dialog" aria-modal="true" aria-labelledby="performer-title">
        <PerformerGuide :actor="guideHero" :partner="guidePartner" :held="intro || game.jokers.some(j=>j.id===guidePartner.id)" @close="pokerPanel=null"/>
      </section>
      <section v-else-if="pokerPanel==='book'" ref="modalEl" class="poker-modal" role="dialog" aria-modal="true" aria-labelledby="handbook-title">
        <HandBook :branches="game.handBranches" :levels="game.handLevels" :discovered="game.discoveredHands" @close="pokerPanel = null"/>
      </section>
      <section v-else-if="briefing" ref="modalEl" class="brief-modal" role="dialog" aria-modal="true" aria-labelledby="brief-title"><BattlePlan :mode="game.mode" :difficulty="game.difficulty" :quarry-name="scoutQuarry" :guide-only="briefing === 'guide'" :wave="scoutWaveInfo" :intel="scout" :schedule="scoutSchedule" :formation="game.formation" :in-shop="game.phase === 'shop'" @choose="changeFormation" @close="briefing = false"/></section>
      <section v-else-if="codex" ref="modalEl" class="codex-modal" role="dialog" aria-modal="true" aria-labelledby="codex-title">
        <ArmyCodex v-model:suit="codexSuit" v-model:member="codexMember" @close="codex=false"/>
      </section>

      <section v-else-if="help" ref="modalEl" class="modal help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <FieldManual :game="game" @replay="revisitGuide" @close="help=false" @book="pokerPanel='book'"/>
      </section>

      <section v-else-if="promotionPending" ref="modalEl" class="modal confirm-modal quick-promotion-confirm" role="dialog" aria-modal="true" aria-labelledby="promotion-title">
        <h2 id="promotion-title">{{ promotionPending.viaDrill?'整编预览':'升星预览' }}</h2>
        <TalentChoice v-if="quickMembers" :leader="quickMembers.leader" :donor="quickMembers.donor" :result="quickMembers.result"
          :cost="dragFusionCost" :cost-note="fusionTierLabel(game,dragFusionCost)" :gold="game.gold" :disabled="!quickPromotionWarning"
          @cancel="promotionPending=null" @confirm="confirmQuickPromotion">
          <MergeWarning v-if="quickPromotionWarning" :warning="quickPromotionWarning"/>
          <p v-if="promotionPending.changed">材料信息已更新，请重新核对后确认。</p>
        </TalentChoice>
        <template v-else><p>材料已不可用，请返回重新选择。</p><button class="secondary-button key-ink" @click="promotionPending=null">取消</button></template>
      </section>

      <section v-else-if="confirmRestart" ref="modalEl" class="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="restart-title"><p class="eyebrow">A NEW PERFORMANCE</p><h2 id="restart-title">开启新的远征？</h2><p>当前军团和本局进度会被新的远征替换。</p><div class="modal-button-row"><button class="secondary-button key-ink" @click="confirmRestart = false"><KeyMark name="return"/>返回选择</button><button class="gold-button key-command ui-danger" @click="startRun()"><KeyMark name="allies"/>替换存档并启程 ↗</button></div></section>

      <section v-else-if="inspectedJoker" ref="modalEl" class="modal joker-modal" role="dialog" aria-modal="true" aria-labelledby="joker-title"><button class="modal-close key-close" aria-label="关闭小丑详情" @click="inspectedJoker = null"><KeyMark name="close"/></button><RelicArt :item="inspectedJoker" :frame="relicFrame(inspectedJoker)" class="relic-art"/><div><p class="eyebrow">BEHIND THE CURTAIN</p><h2 id="joker-title">{{ inspectedJoker.name }}</h2><p>{{ escortRule(inspectedJoker.id) }}{{ inspectedJoker.description || inspectedJoker.desc }}</p><small>{{ inspectedJoker.consumable?'自动使用':inspectedJoker.stackable?'同名效果逐层相加':'独有搭档' }} · 持有 {{ inspectedJoker.quantity || 1 }} 件</small><button v-if="game.phase==='shop' && game.rewardChosen" class="key-price" :disabled="!saleStatus?.available" :aria-describedby="!saleStatus?.available?'sale-unavailable':undefined" @click="sell(inspectedJoker)">出售一件 · {{ saleStatus?.price }} 蓝水晶</button><small v-if="game.phase==='shop' && game.rewardChosen && !saleStatus?.available" id="sale-unavailable">{{ saleStatus?.reason }}</small><button class="gold-button key-command" @click="inspectedJoker = null"><KeyMark name="return"/>明白了 ↗</button></div></section>




      <section v-else ref="modalEl" class="modal result-modal" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <div class="result-content" role="region" aria-label="结算详情" tabindex="0">
          <div class="result-emblem">{{ game.phase === 'won' ? '♛' : '♠' }}</div><p class="eyebrow">{{ game.phase === 'won' ? 'THE FINAL CURTAIN' : 'EVERY END IS A NEW HAND' }}</p><h2 id="result-title">{{ game.phase === 'won' ? '今夜，命运听你的。' : game.phase==='retired'?'军团凯旋归营。':'这一幕，暂且落幕。' }}</h2><p>{{ timeoutMessage || (game.phase === 'won' ? (game.campaignLength===6 ? '旧版六波远征已完成，你的胜利记录已保留。' : '十二波敌军尽数退场，无冕之王与缀命皇后已被击败。') : game.phase==='retired' ? '本波守住后，你带着军团和本局构筑主动归营。' : '本次远征已经结束。带着这局的经验，重新组合你的下一手。') }}</p><p v-if="game.mode==='endless'">无尽挑战 · 到达第 {{ game.wave }} 波 · 已守住 {{ game.stats.wavesCleared }} 波</p><p v-if="waveLeaders.soldier" class="result-leader">末波主力 · {{ waveLeaders.soldier.name }} <small>{{ waveLeaders.soldier.jobLabel }}</small></p><div class="result-resources" aria-label="本局最终资源"><strong data-result-life>♥ 生命 {{ life.current }} / {{ life.max }}</strong><span data-result-gold>金币 {{ game.gold }}</span><span data-result-crystals>蓝水晶 {{ game.crystals ?? 0 }}</span></div><details class="result-ledger"><summary class="key-disclosure">本局构筑 · {{ game.buildPassives?.ids.length || 0 }} 项</summary><BuildPassives class="result-builds" :state="game.buildPassives"/></details><div class="result-stats"><div><strong>{{ game.stats.wavesCleared }}<small>/ {{ game.mode==='endless'?'∞':game.campaignLength || waves.length }}</small></strong><span>突破波次</span></div><div><strong>{{ game.stats.deploys }}</strong><span>出牌指令</span></div><div><strong>{{ game.stats?.kills || 0 }}</strong><span>击退敌军</span></div><div><strong>{{ game.stats?.bestHand || '—' }}</strong><span>最佳牌型</span></div></div><section v-if="game.runId" class="legacy-result" aria-label="红水晶收益" aria-live="polite">
        <template v-if="legacyReceipt"><h3>♦ 本局红水晶 +{{ legacyReceipt.award.total }}</h3>
        <p>守住 {{ legacyReceipt.cleared }} 波 +{{ legacyReceipt.award.waves }} · 击败 {{ legacyReceipt.bosses }} 位首领 +{{ legacyReceipt.award.bosses }}
          <span v-if="legacyReceipt.award.victory"> · 标准胜利 +{{ legacyReceipt.award.victory }}</span><span v-if="legacyReceipt.award.endless"> · 无尽深入 +{{ legacyReceipt.award.endless }}</span>
          <span v-if="legacyReceipt.difficulty==='veteran'"> · 险境 ×{{ PAYOUT.veteranMultiplier }}（+{{ legacyReceipt.award.difficulty }}）</span></p>
        <p v-for="m in legacyReceipt.award.first" :key="m.id">{{ m.name }} +{{ m.amount }}</p>
        <strong>红水晶余额 {{ profile.balance }}</strong></template><p v-else>{{ profileError || '正在核对终局账目…' }}</p>
        <button v-if="profileError" class="key-link" @click="settleCurrent">重试入账</button></section><WaveReport :combat="currentCombat" :live-events="presentationEvents" :report="report" :uses="game.fusionUses" :tactics="game.tacticsReport" :formation="formation.name"/><p v-if="runBest" class="daily-result">每日同局 · {{ game.seed.slice(6) }}<br/>本机最佳守住 {{ runBest.waves }} 波 · {{ runBest.lifeVersion===1?'生命':'旧制防线值' }} {{ runBest.gate }} · 击退 {{ runBest.kills }} 名</p><div v-if="game.promotions || game.fusions" class="result-training"><PixelSprite v-if="veteran" v-bind="getSpriteFrame(veteran)"/><div><strong v-if="veteran">幸存精英 · {{ veteran.fusionJobs?.length > 1 ? fusionProfessionNames(veteran).join(' · ') : FUSION_BY_ID[veteran.fusion]?.name }}</strong><small v-if="veteran">{{ veteran.suit }}{{ veteran.rank }} {{ displayName(veteran) }}</small><p>本局升星 {{ game.promotions }} 次 · 融合 {{ game.fusions }} 次</p></div></div><div class="result-jokers"><RelicArt v-for="joker in ownJokers" :key="joker.id" :item="joker" :frame="relicFrame(joker)" /></div>
        </div>
        <footer class="result-actions">
          <div class="modal-button-row"><button class="secondary-button key-ink" @click="startRun(game.seed, game.doctrine, game.difficulty)"><KeyMark name="cards"/>重试同一开局</button><button class="gold-button key-command" @click="leaveResult"><KeyMark name="trick"/>再开一局 <span>↗</span></button></div>
          <small class="result-seed">{{ hero.name }} · {{ chosenDoctrine.name }} · {{ game.difficulty === 'veteran' ? '险境' : '标准' }} · 种子 {{ game.seed }}</small>
        </footer>
      </section>
    </div>
  </div>
</template>

<style>
@media(min-width:1024px) and (max-width:1399px) and (orientation:landscape){
  #app .scene-shell .scene-tools:has([data-tool=finale]) button{padding-inline:8px;gap:4px}
}
@media(min-width:1024px) and (max-width:1199px) and (orientation:landscape){
  #app .scene-shell .scene-tools:has([data-tool=finale]) .key-mark{display:none}
}
</style>
