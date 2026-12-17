<script setup>
import { computed } from 'vue'
import { FEINT, feintPreview, scoutRead } from './battlePlans.js'
import { REGIMENTS } from './orders.js'
import KeyMark from './KeyMark.vue'

const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['choose'])
const read = computed(() => scoutRead(props.game))
const choices = computed(() => Object.keys(REGIMENTS).map(flag=>feintPreview(props.game,flag)))
const selected = computed(() => choices.value.find(row=>row.flag===props.game.feint?.flag))
const order = computed(() => REGIMENTS[props.game.lastDeploy?.target])
const disabled = {absent:'未上阵',alone:'需两支战团',gold:'金币不足',closed:'仅限备战'}
const signed = n => n>0?'+'+n:'−'+Math.abs(n)
</script>

<template>
  <section class="feint-table">
    <header><h2>亮假旗</h2><strong data-last-order>末手主令 · {{ order?.name || '尚未发令' }}</strong></header>
    <p>敌将盯住疑心最高的战团。让它与末手受令的战团错开，才有机会误导敌将。</p>
    <div class="feint-flags" aria-label="选择假旗">
      <button v-for="row in choices" :key="row.flag" type="button" class="key-ticket" :data-flag="row.flag"
        :disabled="!!row.blocked" :aria-pressed="game.feint?.flag===row.flag" @click="$emit('choose',row.flag)">
        <b :data-suit="REGIMENTS[row.flag].suit">{{ REGIMENTS[row.flag].suit }}</b>
        <strong>{{ REGIMENTS[row.flag].name }}旗</strong>
        <small v-if="row.blocked">{{ disabled[row.blocked] }}</small>
        <template v-else>
          <small>挂旗后疑心 {{ row.scores[row.flag] }}</small>
          <span :data-bait="row.target">敌将盯住{{ REGIMENTS[row.target].name }}</span>
          <strong :data-mislead="row.canMislead">{{ row.canMislead?'可误导':'必落空' }}</strong>
          <small>揭晓净额 {{ signed(row.netAtReveal) }} 金</small>
        </template>
      </button>
    </div>
    <p class="feint-reading" role="status">
      <strong v-if="selected?.blocked">{{ disabled[selected.blocked] }}，出战时自动收旗，不扣金。</strong>
      <strong v-else-if="selected">已挂{{ REGIMENTS[selected.flag].name }}旗 · 敌将盯住{{ REGIMENTS[selected.target].name }}（疑心 {{ selected.scores[selected.target] }}）· {{ selected.canMislead ? '揭晓时可误导' : order ? '与主令同队，必落空' : '尚未发令，必落空' }}</strong>
      <strong v-else>尚未挂旗 · 不扣金</strong>
      <button v-if="game.feint" type="button" class="key-link" @click="$emit('choose',null)"><KeyMark name="return"/>收起假旗</button>
      <span v-if="read.fielded.length<2">先集结两支不同的战团。</span>
      <span v-else-if="game.gold<FEINT.stake">亮旗需要 {{ FEINT.stake }} 金，当前仅有 {{ game.gold }} 金。</span>
      <span v-else>{{ game.handsLeft?'可回到出牌征兵，下一手改派主令后再看敌将盯谁。':'本波出牌次数已用完。' }}即使必落空，也能挂旗引敌。</span>
    </p>
    <p class="feint-terms">出战押 {{ FEINT.stake }} 金。第 {{ FEINT.opens }} 秒开始诱敌，第 {{ FEINT.reveal }} 秒揭晓。误导成功收回 {{ FEINT.payout }} 金，在场普通敌军下次普攻推迟 {{ FEINT.delay }} 秒。揭晓前战斗结束也算落空，损失 {{ FEINT.stake }} 金。</p>
    <details><summary class="key-disclosure">疑心怎么算</summary>
      <p>每颗兵星算 1 点，末手主令加 3 点，挂旗加 4 点。同分按上方从左到右优先。敌将在出战时决定目标。</p>
    </details>
  </section>
</template>

<style scoped>
.feint-table{font-variant-numeric:tabular-nums}
.feint-table header,.feint-table .feint-reading{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px}
.feint-table header strong{color:#ebcc92}
.feint-table .feint-reading{border-left:3px solid #b88f54;padding:8px 16px;background:#261e24}
.feint-table .feint-reading>span{flex-basis:100%}
.feint-table .feint-reading .key-link{margin-left:auto}
.feint-table p,.feint-flags button small{font-size:14px}
.feint-table .feint-flags button{padding:16px 8px;align-content:center;gap:6px;font-size:16px;line-height:1.4;color:#f5e5cf}
.feint-table .feint-flags button b{color:#c2d5ea}
.feint-table .feint-flags button b:is([data-suit="♥"],[data-suit="♦"]){color:#ffab99}
.feint-flags small{color:#e2d3bc}
.feint-flags [data-bait]{border-top:1px solid #795c4c;padding-top:8px;margin-top:4px;width:85%}
.feint-flags [data-mislead=true]{color:#9de0bc}
.feint-flags [data-mislead=false]{color:#ffad9a}
.feint-table .feint-flags button:disabled{opacity:.78}
.feint-table .feint-terms{margin:16px 0}
@media(min-width:1600px) and (orientation:landscape){
  .feint-table p,.feint-flags button small{font-size:16px}
  .feint-table .feint-flags button{font-size:18px;padding-block:24px;gap:8px}
}
</style>
