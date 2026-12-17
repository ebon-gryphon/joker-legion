<script setup>
import {REGIMENTS} from './orders.js'
import SuitMark from './SuitMark.vue'

defineProps({counts:Object, selected:String, disabled:Boolean, direct:Boolean, note:String, choices:Object})
defineEmits(['choose'])
</script>

<template>
  <div class="order-targets" :class="{'direct-orders':direct,'quoted-orders':choices && Object.keys(choices).length}" role="group" aria-label="选择受令兵种">
    <strong>{{ direct ? '受令战团' : '牌型加成给' }}</strong>
    <button v-for="(role,type) in REGIMENTS" :key="type" class="key-tab" :data-regiment="type"
      :aria-pressed="selected === type" :aria-label="'向'+role.name+'下令'"
      :aria-describedby="choices?.[type] ? 'choice-'+type : undefined"
      :title="choices?.[type] ? choices[type].note : counts[type] ? '向'+counts[type]+' 名'+role.name+'下令' : '没有可受令的'+role.name"
      :disabled="disabled || !counts[type]" @click="$emit('choose',type)">
      <SuitMark v-if="direct" :suit="role.suit"/><template v-else>{{ role.suit }}</template>
      {{ role.name }} <small>×{{ counts[type] }}</small>
      <span v-if="choices?.[type]" :id="'choice-'+type" :data-order-gain="type">
        {{ choices[type].gain }}<span class="order-reason">{{ choices[type].note }}</span>
      </span>
    </button>
    <span v-if="direct" class="order-scope">{{ note }}</span>
  </div>
</template>
