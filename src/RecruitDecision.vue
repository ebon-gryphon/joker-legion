<script setup>
import {computed,ref} from 'vue'
import {REGIMENTS} from './orders.js'
import {placementImpact,captainCue} from './tacticalBrief.js'
import {quickFusionOffer,replacementOrder} from './recruitOrder.js'
import {growthCompare,fusionBudget,placementIdea} from './growthCompare.js'
import {branchFor} from './orderBranches.js'
import {materialMatch} from './musterLead.js'
import {fusionCost,fusionTierLabel,materialShare,mergeKind,percentage,transferLabel} from './forge.js'
import {MUSTER_GROWTH} from './campaignRules.js'
import {displayName} from './soldierIdentity.js'
import {professionName,professionJobs} from './professionFusion.js'
import {gradeOf} from './quality.js'
import {getSpriteFrame} from './spriteAtlas.js'
import {veteranLevel,orderGrowth} from './training.js'
import {TALENTS,inheritancePlan} from './talents.js'
import FusionOutcome from './FusionOutcome.vue'
import TalentList from './TalentList.vue'
import TalentChoice from './TalentChoice.vue'
import PixelSprite from './PixelSprite.vue'

const p=defineProps({game:Object, tactical:Boolean})
const emit=defineEmits(['resolve'])
const modes=[['replace','替换上阵'],['fusion','作为融合材料'],['reserve','进入候补'],['training','转为集训']]
const recruit=computed(()=>p.game.pendingRecruit.unit)
const recruitId=p.game.pendingRecruit.unit.id
const lastId=p.game.lastRecruitFusionLeaderId
const lastOffer=computed(()=>quickFusionOffer(p.game,lastId))
const resumed=lastId && !lastOffer.value.reason
const action=ref('fusion'),targetId=ref(resumed?lastId:''),editing=ref(false)
const manual=ref(false)
const idea=computed(()=>p.tactical && !editing.value ? placementIdea(p.game) : null)
const choosing=computed(()=>!targetId.value || (targetId.value===lastId && lastOffer.value.reason && !manual.value))
const quick=computed(()=>quickFusionOffer(p.game,targetId.value))
const hint=computed(()=>{
  if(!quick.value.merge)return ''
  const {target,merge}=quick.value
  const options=recruit.value.talents.map(t=>{
    const plan=inheritancePlan(target,recruit.value,{id:t.id},merge.result.grade ?? target.grade)
    const old=target.talents.find(o=>o.id===t.id)
    if(old && plan.ok)return {priority:0,text:'可升级'+TALENTS[t.id].name+' Lv.'+old.level+' → Lv.'+(old.level+1)}
    if(plan.ok || plan.needsSlot)return {priority:1,text:'可'+(plan.needsSlot?'替换后':'')+'继承'+TALENTS[t.id].name+' Lv.'+t.level}
  }).filter(Boolean).sort((a,b)=>a.priority-b.priority)
  return options.map(o=>o.text).join(' · ')
})
const targets=computed(()=>p.game.allies.filter(u=>u.hp>0 && !u.echoUntil))
const target=computed(()=>targets.value.find(u=>u.id===targetId.value))
const trainingRule=computed(()=>target.value && orderGrowth(p.game,target.value))
const trainingLabel=computed(()=>{
  const rule=trainingRule.value
  return (rule?.scoped?(rule.receives?'受令':'未受令')+' · ':'')+'历练属性 ×'+(rule?.factor ?? MUSTER_GROWTH.trainingFactor)
})
const toRecruit=ref(false)
const reroute=computed(()=>p.tactical && action.value==='replace' && target.value && replacementOrder(p.game,targetId.value))
const redirect=computed(()=>toRecruit.value && reroute.value ? reroute.value.target : null)
const orderTarget=computed(()=>redirect.value ?? p.game.pendingRecruit.preview?.target)
const impact=computed(()=>p.tactical && !(target.value && protectedMember(target.value)) && placementImpact(p.game,action.value,target.value,orderTarget.value,merge.value?.result))
const orderNote=computed(()=>{
  const {preview,secondary}=p.game.pendingRecruit
  const notes=[]
  if(preview.key==='three' && preview.branch){
    const {id,name,level,value}=preview.branch
    notes.push(name+' Lv.'+level+' · '+(redirect.value ? branchFor(preview.key,id).describe(value) : '游侠未受令，分支不生效。'))
  }
  if(redirect.value && reroute.value.royal)notes.push('新兵获得皇家加冕。')
  if(redirect.value && preview.captainBonus)notes.push('原战团主将不再获得本手加成。')
  if(secondary)notes.push('复令仍给'+REGIMENTS[secondary].name+'。')
  return notes.join(' ')
})
const growth=computed(()=>target.value && ['fusion','training'].includes(action.value) && growthCompare(p.game,targetId.value))
const merge=computed(()=>action.value==='fusion' && growth.value?.merge)
const priceReason=computed(()=>fusionTierLabel(p.game,merge.value?.cost))
const match=computed(()=>merge.value && materialMatch(p.game,target.value,recruit.value,merge.value.kind))
const benefits=computed(()=>targets.value.map(u=>{
  const kind=mergeKind(u,recruit.value)
  const fit=materialMatch(p.game,u,recruit.value,kind)
  const share=kind && percentage(materialShare(p.game,u,recruit.value,kind))
  const text=kind==='ascend'?'升品质':!kind?'同职传授':kind==='promote'?'升星':fit?'材料属性':'常规并入'
  const price=kind==='profession'?fusionCost(p.game,u,recruit.value):0
  return {fit,kind,price,rule:orderGrowth(p.game,u),text:share ? text+' '+share : text}
}))
const rosterLead=computed(()=>action.value==='fusion' && benefits.value.find(b=>b.fit)?.fit.lead)
const promotions=computed(()=>p.tactical && action.value==='fusion'
  ? targets.value.filter((u,i)=>!u.locked && benefits.value[i].kind==='promote') : [])
const promote=computed(()=>p.tactical && merge.value?.kind==='promote')
const xp=computed(()=>growth.value?.training?.xp ?? 0)
const budget=computed(()=>p.tactical && merge.value && fusionBudget(p.game,merge.value.cost))
const compare=computed(()=>p.tactical && !!merge.value && !choosing.value && !editing.value)
const quickReason=computed(()=>compare.value && target.value.locked && p.game.gold>=merge.value.cost
  ? '主兵已锁定，可手动确认融合。' : quick.value.reason)
const signed=value=>value<0?'−'+Math.abs(value):'+'+value
function gainText(gain){
  return '经验 '+signed(gain.xp)+' · 攻击 '+signed(gain.atk)+' · 生命 '+signed(gain.hp)+
    (gain.heal || target.value.heal || growth.value.fusion?.heal?' · 治疗 '+signed(gain.heal):'')
}
const training=computed(()=>growth.value?.training ? gainText(growth.value.training) : '')
const captainPreview=computed(()=>{
  if (!p.tactical || !p.game.champion) return ''
  const {preview,secondary}=p.game.pendingRecruit
  let projected
  if (target.value && target.value.id===p.game.champion.unitId) {
    if (action.value==='training') projected=(target.value.trainingXp || 0)+xp.value
    if (action.value==='fusion') projected=merge.value?.result?.trainingXp
  }
  return captainCue(p.game,preview,{target:orderTarget.value,secondary,xp:projected,decided:!!target.value || action.value==='reserve'})
})
function inspectIdea(){
  const choice=idea.value
  if(!choice || recruitId!==p.game.pendingRecruit?.unit.id)return
  action.value=choice.action
  selectTarget(choice.unit.id)
}
function selectMode(id) { action.value=id; selectTarget('') }
function selectTarget(id) { targetId.value=id; editing.value=false;manual.value=true;toRecruit.value=false }
function quickFuse(){
  if(p.game.pendingRecruit?.unit.id!==recruitId || action.value!=='fusion' || choosing.value || quick.value.reason)return
  emit('resolve',recruitId,'quick-fusion',targetId.value)
}
function quickTrain() {
  if(p.game.pendingRecruit?.unit.id!==recruitId || action.value!=='fusion' || choosing.value || editing.value || !target.value || !xp.value)return
  emit('resolve',recruitId,'training',targetId.value)
}
function protectedMember(u) { return action.value==='replace' && (u.locked || u.standard || u.command) }
const allowed=computed(()=>action.value==='reserve'?recruit.value.grade===4 : !!target.value && (action.value==='training' || action.value==='replace' && !protectedMember(target.value)))
function fuse(leaderId, donorId, choice) {
  if(p.game.pendingRecruit?.unit.id===recruitId && action.value==='fusion' && targetId.value===leaderId && recruitId===donorId)
    emit('resolve',donorId,'fusion',leaderId,choice)
}
function place() {
  if(p.game.pendingRecruit?.unit.id===recruitId && allowed.value)
    emit('resolve',recruitId,action.value,targetId.value,redirect.value ? {orderTarget:redirect.value} : undefined)
}
</script>
<template>
  <section class="new-recruit" aria-label="满编新兵处理">
    <div class="placement-main"><header v-if="action!=='fusion' || choosing" class="muster-head"><PixelSprite v-bind="getSpriteFrame(recruit)"/><div>
      <small>军团已满 · 新兵安置</small><h3>{{ displayName(recruit) }}</h3>
      <span>{{ gradeOf(recruit).name }} · {{ professionName(recruit) }} · 征召 +{{ recruit.statBonus }}%</span>
    </div><div class="muster-strength"><b>攻 {{ recruit.atk }} · 生命 {{ recruit.maxHp }}</b><small v-if="recruit.heal">治疗 {{ recruit.heal }}</small>
      <small v-if="game.pendingRecruit.preview">{{ game.pendingRecruit.preview.name }} · {{ game.pendingRecruit.preview.score.total }} 分</small></div>
    </header>
    <TalentList v-if="action!=='fusion' || choosing" :unit="recruit" compact/>
    <p v-if="action==='fusion' && !manual && lastId && lastOffer.reason" class="fusion-intent" role="status">{{ lastOffer.reason }}</p>
    <section v-if="action && action!=='reserve' && (action!=='fusion' || choosing)" class="muster-targets" aria-label="选择士兵">
      <strong>{{ action==='replace'?'选择退役者':action==='fusion'?'选择保留的主兵':'选择经验接收者' }}</strong>
      <small v-if="rosterLead" class="roster-lead">领牌 {{ rosterLead.suit }}{{ rosterLead.rank }} · 比例只计材料基础属性。0% 仍保留经验，特技按原规则继承。</small>
      <div class="talent-cards"><button v-for="(u,i) in targets" :key="u.id" type="button" class="key-ticket muster-target"
        :data-recipient="u.id" :data-recommended="u.id===(game.pendingRecruit.preview?.trainerId || game.pendingRecruit.trainerId || targets[0]?.id)" :aria-pressed="targetId===u.id" :disabled="!!protectedMember(u)" @click="selectTarget(u.id)">
        <PixelSprite v-bind="getSpriteFrame(u)"/><span><b>{{ displayName(u) }} <em>#{{ u.id.split('-').pop() }}</em></b><small>{{ protectedMember(u)?'受保护':professionName(u)+' · '+u.level+'★' }}</small>
          <small v-if="action==='training' && benefits[i].rule.scoped" :data-fit="benefits[i].rule.receives">
            {{ benefits[i].rule.receives?'受令':'未受令' }} · 属性 ×{{ benefits[i].rule.factor }}
          </small>
          <small v-else-if="promotions.includes(u)" data-promotion :data-fit="benefits[i].fit?.matched">
            {{ benefits[i].fit?benefits[i].fit.regiment.suit:professionJobs(u).length===1?'专职':'' }} 免费升星<template v-if="benefits[i].fit || benefits[i].rule.scoped"> · {{ percentage(materialShare(game,u,recruit,'promote')) }}</template>
          </small>
          <small v-else-if="rosterLead || (action==='fusion' && benefits[i].price)" :data-fit="benefits[i].fit?.matched">
            <template v-if="benefits[i].fit">{{ benefits[i].fit.regiment.suit }} </template>{{ benefits[i].text }}<template v-if="benefits[i].price"> · {{ benefits[i].price }} 金</template>
          </small></span>
      </button></div>
    </section>
    <p v-if="action==='replace' && target">{{ displayName(target) }} 退役，新兵接替其部署位置。</p>
    <div v-if="reroute" class="replacement-orders" role="group" aria-label="替换后的战令归属">
      <strong>本手{{ game.pendingRecruit.preview.order }}</strong>
      <button v-for="type in [reroute.original,reroute.target]" :key="type" type="button" class="key-tab"
        :data-replacement-order="type" :aria-pressed="orderTarget===type" @click="toRecruit=type===reroute.target">
        {{ type===reroute.target?'改派新兵':'原令' }} · {{ REGIMENTS[type].name }} ×{{ type===reroute.target?1:reroute.remaining }}
      </button>
      <small v-if="orderNote" role="status">{{ orderNote }}</small>
    </div>
    <p v-if="action==='training' && target">{{ displayName(target) }} · {{ training }}<br>经验 {{ target.trainingXp }} → {{ target.trainingXp+xp }}（历练 Lv.{{ veteranLevel(target.trainingXp+xp) }}）</p>
    <p v-if="action==='reserve'">{{ displayName(recruit) }} 将进入候补席。</p>

    <template v-if="action==='fusion' && target && !choosing">
      <div class="placement-heading"><strong>{{ manual?'本次主兵':'上次融合主兵' }} · {{ displayName(target) }}</strong>
        <small v-if="idea?.action==='fusion' && targetId===idea.unit.id" data-idea-preview>{{ idea.reason }}</small>
        <small v-if="!editing && !promote && promotions.length" data-promotion-hint>{{ displayName(promotions[0]) }}{{ promotions.length>1?'等 '+promotions.length+' 人':'' }}可免费升星</small>
        <button class="key-link" data-change-leader @click="selectMode('fusion')">更换主兵</button></div>
      <p v-if="compare || match || promote" class="lead-transfer" :data-fit="match?.matched" role="status">
        <template v-if="match">领牌 {{ match.lead.suit }}{{ match.lead.rank }} · 主兵 {{ match.regiment.suit }}{{ match.regiment.name }} {{ match.matched?'契合':'花色不同' }}</template>
        <template v-else-if="promote">{{ professionJobs(target).length===1?'专职':'同职' }}免费升星 · 不限花色</template>
        <template v-else-if="merge.kind==='ascend'">免费升品 · {{ gradeOf(merge.result).name }}</template>
        <b v-if="merge.kind!=='drill'"><template v-if="promote && trainingRule.scoped">{{ trainingRule.receives?'受令':'未受令' }} · </template>材料属性 {{ percentage(materialShare(game,target,recruit,merge.kind)) }}</b>
        <span v-if="!compare" data-merge-xp>经验 +{{ growth.fusion.xp }}</span>
        <span v-if="merge.kind==='promote'">升至 {{ merge.result.level }}★</span>
        <span v-else data-transfer>{{ growth.transfer }}</span>
        <b v-if="compare && priceReason">{{ priceReason }}</b>
        <b v-if="growth.spendsWhistle">消耗 1 枚训练哨</b>
      </p>
      <TalentChoice v-if="editing && merge" :leader="target" :donor="recruit" :result="merge.result" :cost="merge.cost" :cost-note="priceReason" :gold="game.gold"
        @cancel="editing=false" @confirm="fuse"/>
      <template v-else-if="merge">
        <FusionOutcome :leader="target" :donor="recruit" :result="merge.result"/>
        <p v-if="hint" class="inherit-hint">{{ hint }}</p>
        <div v-if="compare || match || promote" class="train-alternative" data-training-benefit>
          <div class="growth-lines">
            <div v-if="compare" data-fusion-growth><b>{{ merge.kind==='drill'?'传授':'融合' }} · {{ merge.cost?merge.cost+' 金':'免费' }}</b><span data-merge-xp>{{ gainText(growth.fusion) }}</span>
              <span v-if="budget" data-fusion-budget> · {{ budget.due ? '还差 '+budget.due+' 金' : '付后余 '+budget.left+' 金' }}<template v-if="budget.pending">，安置后镀金 +{{ budget.pending }}</template></span></div>
            <div data-training-growth><b>同一主兵集训</b>{{ training }}</div>
            <small>{{ trainingLabel }} · 不升星，不继承职业与特技</small>
          </div>
          <button type="button" class="key-ink" data-quick-train :disabled="!xp" @click="quickTrain">{{ xp?'确认免费集训':'经验已满' }}</button>
        </div>
        <div class="fusion-actions quick-actions">
          <span v-if="!compare || quickReason"><template v-if="!compare"><template v-if="priceReason">{{ priceReason }} · </template>{{ merge.cost ? merge.cost+' 金币' : '免费融合' }}</template><small v-if="quickReason" role="status">{{ quickReason }}</small></span>
          <button class="key-ink" data-adjust-talents @click="editing=true">{{ recruit.talents.length?'调整特技':'查看融合预览' }}</button>
          <button class="gold-button key-command" data-quick-fusion :disabled="!!quick.reason" @click="quickFuse">不继承并融合</button>
        </div>
      </template>
      <p v-else>两名士兵当前无法融合。</p>
    </template>
    <footer v-if="action && action!=='fusion'" class="fusion-actions">
      <button type="button" class="secondary-button key-ink" @click="selectMode('')">取消</button>
      <button class="gold-button key-command" :disabled="!allowed" @click="place">确认安置</button>
    </footer>
    </div>
    <aside class="placement-options"><h3>安置方式</h3>
    <details v-if="action==='fusion' && !choosing" class="muster-recruit-details"><summary class="key-disclosure">新兵征召明细 · {{ displayName(recruit) }}</summary><p>{{ gradeOf(recruit).name }} · {{ professionName(recruit) }} · 征召 +{{ recruit.statBonus }}% · 攻 {{ recruit.atk }} · 生命 {{ recruit.maxHp }}</p><TalentList :unit="recruit" compact/></details>
    <small v-if="game.pendingRecruit.preview">安置后下达{{ game.pendingRecruit.preview.order }}<template v-if="tactical"> → {{ REGIMENTS[orderTarget]?.name }}</template> · {{ game.pendingRecruit.preview.description }}</small>
    <small v-if="captainPreview" data-placement-captain class="captain-preview" role="status">{{ captainPreview }}</small>
    <small v-if="impact" class="placement-impact" :class="{warning:impact.warning}" role="status">{{ impact.text }}</small>
    <nav class="muster-tabs" aria-label="新兵去向">
      <button v-for="[id,label] in modes" :key="id" class="key-tab" :data-placement="id" :aria-pressed="id===action"
        :disabled="id==='reserve' && recruit.grade!==4" @click="selectMode(id)">{{ label }}</button>
    </nav>
    <button v-if="idea && (action!==idea.action || targetId!==idea.unit.id || choosing)"
      type="button" class="key-ink placement-idea" data-placement-idea :data-idea-target="idea.unit.id" @click="inspectIdea">
      <b>{{ idea.reason }}</b>
      <span>试算{{ idea.action==='training'?'集训':'融合' }} · {{ displayName(idea.unit) }} #{{ idea.unit.id.split('-').pop() }}</span>
      <span v-if="idea.gain">经验 +{{ idea.gain.xp }} · 生命 +{{ idea.gain.hp }} · 攻击 +{{ idea.gain.atk }}</span>
      <span v-else>保留主兵 · {{ idea.cost }} 金</span>
    </button>
    <small v-if="merge?.kind==='profession' && !match && !compare" data-transfer>{{ transferLabel(game,target,recruit) }}</small>
    <small v-if="target && (action==='fusion' && !compare && !match && !promote && !editing || action==='training')" data-training-benefit>免费集训 · {{ trainingLabel }}，不继承特技。</small>
    <small v-if="recruit.grade!==4">候补席接收传说新兵。</small>
    </aside>
  </section>
</template>
<style scoped>
@media(min-width:1280px) and (max-width:1599px) and (orientation:landscape){
  .placement-options:has(.placement-idea){grid-template-columns:minmax(0,1fr) 16rem;gap:8px 16px}
  .placement-options:has(.placement-idea)>:not(.placement-idea){grid-column:1}
  .placement-options .placement-idea{grid-column:2;grid-row:1 / span 3;align-content:center}
}
@media(min-width:1024px) and (orientation:landscape){
  .placement-options .placement-idea{display:grid;gap:3px;white-space:normal;text-align:left;justify-items:start;padding:8px 12px;font:14px/1.45 var(--ui-body);font-variant-numeric:tabular-nums}
  .placement-heading [data-idea-preview],.placement-idea b{color:var(--corps-gain)}
  .lead-transfer{display:flex;align-items:baseline;gap:4px 14px;flex-wrap:wrap;font-variant-numeric:tabular-nums}
  .lead-transfer span{color:var(--corps-paper)}
  .lead-transfer [data-merge-xp],.placement-heading [data-promotion-hint],.muster-target [data-promotion]{color:var(--corps-gain);font-weight:700}
  .placement-heading [data-promotion-hint]{margin-left:auto}
  .growth-lines{font-variant-numeric:tabular-nums;line-height:1.55}
  .growth-lines b{display:inline-block;min-width:7em;color:var(--corps-brass)}
  .growth-lines [data-training-growth] b{color:var(--corps-gain)}
  .growth-lines small{color:var(--corps-muted)}
}
.replacement-orders{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-variant-numeric:tabular-nums}
.replacement-orders button{min-height:36px;padding:6px 12px}
.replacement-orders button[aria-pressed=true]{background:#56412c;color:#ffe2a1;outline:2px solid var(--corps-brass);outline-offset:-2px}
.replacement-orders small{flex-basis:100%;color:var(--corps-muted)}
</style>
