<script setup>
import {computed,ref} from 'vue'
import {REGIMENTS} from './orders.js'
import {QUALITIES} from './quality.js'
import SuitMark from './SuitMark.vue'

const props=defineProps({routes:Array,sideRoutes:Array,pinned:Boolean})
// Keep the familiar growth and formation choices first for a generic
// five-card passive. Explicit selections take priority over suggestions.
const alternate=ref(null)
const follow=computed(()=>props.routes.find(r=>r.continuation || r.id==='rally' || r.id==='ambush'))
const side=computed(()=>props.sideRoutes?.length && (alternate.value ?? (props.pinned ||
  props.sideRoutes.some(row=>['royal','shield','blast'].includes(row.id)))))
const shown=computed(()=>side.value?props.sideRoutes:props.routes)
defineEmits(['choose'])
</script>
<template>
  <section id="hand-routes" class="hand-routes" aria-label="比较当前手牌">
    <header><strong>{{ side?'同分，带哪张？':'同一手牌，怎么打？' }}</strong>
      <button v-if="sideRoutes?.length" type="button" class="key-tab" data-route-mode @click="alternate=!side">
        {{ side ? (follow ? '看'+(follow.continuation?.split(' · ')[0] || follow.title)+'与培养' : '看阵型与培养') : '比较随手牌' }}
      </button><span v-else>点击预选手牌与战团，仍需手动出牌</span></header>
    <div class="route-spread" :class="{many:shown.length>3}">
      <button v-for="row in shown" :key="row.id" type="button" class="key-face" :data-route="row.id"
        :class="{defense:row.id==='guard'||row.hold,command:row.id==='march',growth:row.id==='grow'}"
        @click="$emit('choose',row)">
        <span class="route-title"><strong>{{ row.title }}</strong><small>{{ row.plan.prepaid?'免军令':row.plan.cost+' 军令' }}</small></span>
        <span class="route-faces">
          <b v-for="card in row.faces" :key="card.id" :class="{extra:!row.plan.scoringIds.includes(card.id),red:['♥','♦'].includes(card.suit)}">
            <span>{{ card.rank }}</span><SuitMark :suit="card.suit"/><span class="route-reader">{{ card.suit }}</span>
          </b>
        </span>
        <span class="route-score">{{ row.plan.name }} <b>{{ row.plan.score.total }} 分</b></span>
        <span>{{ QUALITIES[row.plan.grade].name }}保底 · {{ row.plan.profession }}</span>
        <span class="route-order"><SuitMark :suit="REGIMENTS[row.target].suit"/>{{ REGIMENTS[row.target].name }} ×{{ row.plan.targetCount }} · {{ row.plan.order }}</span>
        <span>{{ row.plan.description }}</span>
        <span v-if="row.side" class="net">{{ row.tradeoff }}</span>
        <span class="route-note">{{ row.note }}<span v-if="row.continuation" class="net">{{ row.continuation }}</span></span>
      </button>
    </div>
    <footer v-if="side">下移的随手牌不加分。点击预选，集训按保底品质估算，未计经验上限。</footer>
    <footer v-else><b v-if="routes.some(r=>r.hold)">留对时{{ routes.find(r=>r.hold).tradeoff }}。</b>
      只看当前手牌，培养按保底品质预览，以实际安置为准。</footer>
  </section>
</template>
<style scoped>
.hand-routes{font-size:clamp(14px,1vw,17px);color:var(--corps-paper,#efe2ca);font-variant-numeric:tabular-nums;padding:8px 2px 12px}
header,.route-title,.route-score{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px}
header strong{font:700 1.35em var(--serif)}
header span,footer{color:#d1cfb8}
footer b{color:#a3decd}
.route-spread{display:flex;gap:clamp(8px,1vw,20px);margin-block:12px}
.hand-routes .route-spread button{
  --trim:#e5bd7c;flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;
  padding:clamp(12px,1vw,20px);font:inherit;line-height:1.4;text-align:left;align-items:stretch;
  background:linear-gradient(145deg,#464038,#272526 80%);color:#eee2ce;
  border:1px solid #867760;border-top:3px solid var(--trim);border-radius:3px;
  box-shadow:0 3px #181b1a;cursor:pointer;transition:transform .15s,background-color .15s
}
.hand-routes .defense{--trim:#a3decd;background:linear-gradient(145deg,#2e4943,#1e2e2c 80%)}
.hand-routes .command{--trim:#f1ad99;background:linear-gradient(145deg,#58383e,#312127 80%)}
.hand-routes .growth{--trim:#bbd4ee;background:linear-gradient(145deg,#354652,#252a32 80%)}
.hand-routes button:is(:hover,:focus-visible){border-color:var(--trim);box-shadow:inset 0 0 0 1px var(--trim),0 3px #181b1a}
.hand-routes button:focus-visible{outline:2px solid #fff;outline-offset:2px}
@media(prefers-reduced-motion:no-preference){
  .hand-routes button:hover{transform:translateY(-2px)}
  .hand-routes button:active{transform:translateY(1px)}
}
.route-title strong{font:700 1.28em var(--serif);color:var(--trim)}
.route-title small{font:inherit;color:#f1dab7}
.route-faces,.route-order{display:flex;align-items:center;gap:5px}
.route-faces{margin:6px 0;min-height:3em}
.route-faces b{display:grid;justify-items:center;gap:2px;min-width:0;width:1.95em;padding:4px 0;line-height:1;
  font:700 1.12em/1 Georgia,serif;color:#292232;background:#ebdec0;border:1px solid #b29c79;border-radius:2px;box-shadow:0 2px #130f12}
.route-faces .red{color:#a2283a}
.route-faces svg{width:1em;height:1.06em}
.route-spread.many{display:grid;grid-template-columns:repeat(3,1fr)}
.route-faces b.extra{position:relative;top:5px;background:#add7cb;border-color:#94c5bd}
.route-faces b:not(.extra)+b.extra{margin-left:5px}
.net{display:block;color:#acdcca}
.route-reader{position:absolute;clip-path:inset(50%)}
.route-score{font-size:1.16em;font-weight:700}
.route-score b{font-size:1.16em;color:var(--trim)}
.route-order{margin-top:4px;color:#ffe1a9;font-weight:700}
.route-note{margin-top:auto;padding-top:8px;border-top:1px solid #e9cf9f42;color:var(--trim);font-weight:700}
</style>
