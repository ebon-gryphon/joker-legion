<script setup>
import {computed} from 'vue'
import {companyRecap} from './armyIdentity.js'
import RegimentFlag from './RegimentFlag.vue'
import SuitMark from './SuitMark.vue'
const props=defineProps({combat:Object})
const recap=computed(()=>companyRecap(props.combat))
</script>

<template>
  <section v-if="recap" class="army-recap" data-army-recap :data-damage="recap.damage" :data-healed="recap.healed" aria-label="本波上阵士兵贡献">
    <RegimentFlag :standard="recap.standard" report/>
    <div>
      <div class="line-suits"><b>本波参战</b><span v-for="r in recap.groups" :key="r.type">
        <SuitMark :suit="r.suit" :style="{color:r.color}"/>{{ r.name }} {{ r.count }}</span>
      </div>
      <div class="recap-values">伤害 <b>{{ recap.damage }}</b> 治疗 <b>{{ recap.healed }}</b> 护盾吸收 <b>{{ recap.absorbed }}</b></div>
      <div v-if="recap.formation" class="recap-effect">{{ recap.formation.label }} <b>{{ recap.formation.value }}</b>
        <template v-if="recap.formation.value==='0'"> · {{ recap.formation.note }}</template>
        <template v-if="recap.valor?.orders"> · 将威 {{ recap.valor.uses }}/{{ recap.valor.orders }} 次，伤害 {{ Math.round(recap.valor.damage) }}</template>
      </div>
    </div>
  </section>
</template>
