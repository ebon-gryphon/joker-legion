<script setup>
import {computed, ref, watch} from 'vue'
import {TALENTS, TALENT_SLOTS, inheritancePlan, talentText} from './talents.js'
import FusionOutcome from './FusionOutcome.vue'
import ForgeTalentViewport from './ForgeTalentViewport.vue'
import TalentBadge from './TalentBadge.vue'
import KeyMark from './KeyMark.vue'

const props = defineProps({
  leader: Object, donor: Object, result: Object, cost: {type:Number,default:0}, costNote: String, gold: Number,
  disabled: Boolean, workshopScroll: Boolean, actionDock: Object, showPair: {type:Boolean,default:true},
})
const emit = defineEmits(['confirm','cancel'])
// Draft choices belong only to this pair. Nothing here mutates either soldier.
const choice = ref(null)
const grade = computed(() => props.result.grade ?? props.leader.grade)
const slots = computed(() => TALENT_SLOTS[grade.value])
watch(() => [props.leader.id, props.donor.id, grade.value, props.leader.talents, props.donor.talents],
  () => { choice.value = null }, {flush:'sync'})
const options = computed(() => props.donor.talents.map(skill => ({
  skill, rule:TALENTS[skill.id], plan:inheritancePlan(props.leader, props.donor, {id:skill.id}, grade.value),
})))
const selected = computed(() => options.value.find(o => o.skill.id === choice.value?.id))
const oldSkill = computed(() => props.leader.talents.find(t => t.id === choice.value?.replace))
const plan = computed(() => inheritancePlan(props.leader, props.donor, choice.value, grade.value))
const accepted = computed(() => !props.disabled && props.gold >= props.cost && plan.value.ok &&
  (!options.value.length || choice.value?.skip || selected.value) &&
  (!selected.value?.plan.needsSlot || (oldSkill.value && choice.value.confirmLevel === oldSkill.value.level)))
const blockedReason=computed(()=>{
  if(props.disabled)return '材料状态已变化，请重新核对。'
  if(props.gold<props.cost)return '还缺 '+(props.cost-props.gold)+' 金币'
  if(options.value.length && !choice.value)return '请选择特技，或选择不继承。'
  if(selected.value?.plan.needsSlot && oldSkill.value && !choice.value.confirmLevel)return '请先确认替换主兵特技。'
  return plan.value.ok?'':plan.value.reason
})
const resultingSkill = computed(() => plan.value.talents?.find(t => t.id === choice.value?.id))
function confirm() {
  if (accepted.value) emit('confirm',props.leader.id,props.donor.id,choice.value || {})
}
</script>

<template>
  <section class="fusion-review" aria-label="融合预览">
    <FusionOutcome :leader="leader" :donor="donor" :result="result" :show-pair="showPair"/>
    <section v-if="options.length" class="talent-choice">
      <header><strong>继承一项特技</strong><small>主兵槽位 {{ leader.talents.length }}/{{ slots }} · {{ slots-leader.talents.length ? '空槽 '+(slots-leader.talents.length) : '已满槽' }}</small></header>
      <component :is="workshopScroll ? ForgeTalentViewport : 'div'" class="talent-options" :key="leader.id+'/'+donor.id">
        <div class="talent-cards">
          <button v-for="{skill,rule,plan:offer} in options" :key="skill.id" type="button" class="key-ticket skill-card"
            :data-inherit="skill.id" :disabled="!offer.ok && !offer.needsSlot" :aria-pressed="choice?.id===skill.id"
            :title="talentText(skill)+' '+offer.reason" @click="choice={id:skill.id}">
            <TalentBadge :id="skill.id" :level="skill.level"/><small>{{ rule.family==='all'?'通用':'职业' }} · {{ offer.needsSlot?'需替换':offer.reason }}</small>
          </button>
          <button type="button" class="key-ink skill-card skip-choice" data-inherit-skip :aria-pressed="!!choice?.skip" @click="choice={skip:true}">不继承并融合<small>保留全部融合经验</small></button>
        </div>
        <template v-if="selected?.plan.needsSlot">
          <header><strong>选择要遗忘的主兵特技</strong></header>
          <div class="talent-cards">
            <button v-for="t in leader.talents" :key="t.id" type="button" class="key-ticket skill-card replace-card" :data-replace="t.id"
              :aria-pressed="choice.replace===t.id" :title="talentText(t)" @click="choice={id:selected.skill.id,replace:t.id}">
              <TalentBadge :id="t.id" :level="t.level"/>
            </button>
          </div>
        </template>
        <div v-if="choice" class="fusion-intent" aria-live="polite">
          <span v-if="oldSkill">将遗忘 <b class="ui-loss">{{ TALENTS[oldSkill.id].name }} Lv.{{ oldSkill.level }}</b>，将继承 <b>{{ selected.rule.name }} Lv.{{ selected.skill.level }}</b></span>
          <span v-else-if="resultingSkill">{{ plan.reason }} · {{ selected.rule.name }} Lv.{{ resultingSkill.level }} · {{ talentText(resultingSkill) }}</span>
          <span v-else>{{ choice.skip?'保留主兵全部特技，照常获得融合经验。':plan.reason }}</span>
          <button v-if="oldSkill && !choice.confirmLevel" type="button" class="key-ink" data-approve-replace @click="choice={...choice,confirmLevel:oldSkill.level}">替换技能并继承</button>
        </div>
      </component>
    </section>
    <slot/>
    <Teleport :to="actionDock || 'body'" :disabled="!actionDock">
    <footer class="fusion-actions forge-commit">
      <small :id="'fusion-status-'+leader.id+'-'+donor.id"><template v-if="costNote">{{ costNote }} · </template>{{ cost ? cost+' 金币' : '免费融合' }}<template v-if="blockedReason"> · {{ blockedReason }}</template></small>
      <button type="button" class="secondary-button key-ink" @click="emit('cancel')">取消</button>
      <button type="button" class="gold-button key-command" data-fusion-confirm :aria-describedby="'fusion-status-'+leader.id+'-'+donor.id" :disabled="!accepted" @click="confirm"><KeyMark name="forge"/>确认融合</button>
    </footer>
    </Teleport>
  </section>
</template>
