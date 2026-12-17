<script setup>
import {computed} from 'vue'
import {contributionKinds,contributionNumber,talentContributions} from './talentContributions.js'
import TalentBadge from './TalentBadge.vue'
const props=defineProps({events:Array})
const groups=computed(()=>talentContributions(props.events))
const totals=computed(()=>Object.entries(contributionKinds).map(([kind,meta])=>({
  kind,...meta,amount:groups.value.filter(g=>g.kind===kind).reduce((sum,g)=>sum+g.amount,0)
})))
</script>
<template>
  <details class="talent-report">
    <summary class="key-disclosure">特技贡献 <span>{{ groups.length }} 项有记录</span></summary>
    <template v-if="groups.length">
      <dl class="report-totals"><div v-for="m in totals" :key="m.kind" :data-metric="m.kind"><dt>{{ m.label }}</dt>
        <dd :title="String(m.amount)">{{ contributionNumber(m.amount) }} <small>{{ m.unit }}</small></dd></div></dl>
      <details v-for="g in groups" :key="g.id" class="talent-entry" :data-talent-report="g.id">
        <summary class="key-disclosure"><TalentBadge :id="g.id"/><span>记录触发 {{ g.count }} 次</span>
          <strong :title="String(g.amount)">{{ contributionKinds[g.kind].label }} {{ contributionNumber(g.amount) }} {{ contributionKinds[g.kind].unit }}</strong></summary>
        <ul><li v-for="(row,i) in g.members" :key="row.unitId+'-'+i" :data-contributor="row.unitId">
          <b>{{ row.name }} <small>#{{ row.unitId.split('-').pop() }}</small></b><span>Lv.{{ row.level }}</span>
          <span>记录触发 {{ row.count }} 次</span><strong :title="String(row.amount)">{{ contributionNumber(row.amount) }} {{ contributionKinds[g.kind].unit }}</strong>
        </li></ul>
      </details>
    </template>
    <p v-else>本波没有记录到特技贡献。</p>
  </details>
</template>
