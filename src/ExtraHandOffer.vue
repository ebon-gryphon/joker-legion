<script setup>
import KeyMark from './KeyMark.vue'
import SuitMark from './SuitMark.vue'
defineProps({warnReprise:Boolean,quote:{type:Object,required:true}})
const emit=defineEmits(['buy'])
const labels={hint:'提示',score:'高分',bank:'镀金'}
</script>

<template>
  <section data-extra-hand class="overtime" aria-label="加购前试牌">
    <header>
      <strong><KeyMark name="coin"/>再打一手？</strong>
      <span v-if="quote.banked" class="earned">本波镀金已得 {{ quote.banked }} 金</span>
      <span v-if="quote.discounted">本次用银边通行证</span>
      <span v-if="quote.options.length" class="wallet">现有 {{ quote.balance }} 金 · 加购后余 <b>{{ quote.balance-quote.price }}</b> 金</span>
      <span v-else class="wallet">加购需 {{ quote.price }} 金 · 还差 {{ quote.price-quote.balance }} 金，可直接出战</span>
    </header>
    <article v-for="option in quote.options" :key="option.route" :data-extra-line="option.route">
      <div class="faces" :aria-label="labels[option.route]">
        <span v-for="(card,i) in option.faces" :key="option.ids[i]" :class="{red:'♥♦'.includes(card.suit),extra:card.extra}">
          <SuitMark :suit="card.suit"/>{{ card.rank }}
        </span>
      </div>
      <div class="outcome">
        <div><b>{{ option.hand }} {{ option.score }} 分</b> · {{ option.profession }} <span>至少{{ option.grade }}</span>
          <span v-if="option.earned" class="earned">出牌结算 +{{ option.earned }} 金</span>
        </div>
        <div>{{ option.placement }} · {{ option.order }}</div>
      </div>
      <button type="button" class="key-tab" :data-buy-line="option.route"
        :aria-label="'花 '+quote.price+' 金币加一手并预选'+option.hand+'，不自动出牌'"
        @click="emit('buy',quote,option.route,$event)">付 {{ quote.price }} 金并选牌</button>
    </article>
    <footer v-if="quote.options.length">加购后可改选，下一手免军令。<b v-if="warnReprise" data-reprise-warning>加购后本波不能重奏。</b><template v-else>也可保留金币直接出战。</template></footer>
  </section>
</template>

<style scoped>
.overtime{margin:4px 0 12px;font:clamp(14px,1vw,17px)/1.5 var(--ui-body,sans-serif);color:#e4dbc6;font-variant-numeric:tabular-nums}
header,article,.faces,header strong{display:flex;align-items:center;flex-wrap:wrap;gap:5px 12px}
header strong{font:700 1.22em var(--serif);gap:6px}
header strong,b{color:#ffe4ae}
.wallet{margin-left:auto}
article{background:linear-gradient(105deg,#403931,#2d2a28);border-left:3px solid #c29960;padding:8px 12px;margin-top:7px}
article+article{background:linear-gradient(105deg,#2b4741,#262d2c);border-color:#79bda6}
.faces{gap:4px;flex:0 1 12em}
.faces span{display:inline-flex;align-items:center;gap:2px;padding:4px;background:#f0e2c8;color:#272330;box-shadow:0 2px #181519;font:bold 1.1em Georgia,serif}
.faces span.red{color:#a02a40}
.faces span.extra{background:#add7cb;transform:translateY(3px)}
.faces svg{width:.76em;height:.9em}
.outcome{flex:1 1 18em;min-width:0}
.outcome span{margin-left:6px}
.earned{color:#a7e5cc}
article button{min-height:40px;padding:6px 12px;font-size:1.05em;margin-left:auto}
footer{color:#cecebc;margin-top:5px}
</style>
