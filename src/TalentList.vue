<script setup>
import TalentBadge from './TalentBadge.vue'
import {ref,watch} from 'vue'
import {TALENTS,talentSlots,talentText} from './talents.js'
const props=defineProps({unit:Object,compact:Boolean,editable:Boolean})
const emit=defineEmits(['forget'])
const confirm=ref(null)
watch(()=>props.unit?.id,()=>confirm.value=null)
function forget(t){
  if(confirm.value?.id!==t.id || confirm.value.level!==t.level)return
  emit('forget',props.unit.id,t.id,t.level)
  confirm.value=null
}
</script>
<template>
  <div class="talent-list" :class="{compact}" aria-label="随机特技">
    <small v-if="compact">随机特技</small>
    <strong v-if="!compact">随机特技 · {{ unit.talents.length }}/{{ talentSlots(unit) }}</strong>
    <div v-for="t in unit.talents" :key="t.id" class="talent" :title="talentText(t)">
      <TalentBadge :id="t.id" :level="t.level"/>
      <small v-if="!compact">{{ TALENTS[t.id].family==='all'?'通用':'职业专属' }} · {{ talentText(t) }}</small>
      <button v-if="editable && confirm?.id!==t.id" type="button" class="key-link" :data-forget="t.id" @click="confirm={id:t.id,level:t.level}">遗忘</button>
      <div v-if="editable && confirm?.id===t.id" class="forget-prompt">
        <span>免费遗忘「{{ TALENTS[t.id].name }} Lv.{{ t.level }}」并释放此槽位？</span>
        <button type="button" class="key-ink" @click="confirm=null">取消</button>
        <button type="button" class="key-ticket" :data-confirm-forget="t.id" @click="forget(t)">确认遗忘</button>
      </div>
    </div>
    <small v-for="i in (compact?0:talentSlots(unit)-unit.talents.length)" :key="i">空槽</small>
  </div>
</template>
<style scoped>
.talent-list{display:grid;gap:4px;margin:8px 0}.talent-list.compact{display:flex;flex-wrap:wrap;gap:4px 12px}.talent{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px}.talent b{font-size:13px;color:#e7d7ac}.talent small,.talent-list>small{color:#cfc4bc;font-size:12px}.talent button{font:inherit;font-size:12px}
</style>
