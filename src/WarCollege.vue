<script setup>
import BookBranchCards from './BookBranchCards.vue'
import {BOOK_BRANCHES,activeBranch,branchFor} from './orderBranches.js'
import KeyMark from './KeyMark.vue'
import { computed, ref, watch } from 'vue'
import { ORDER_BOOK, TRAINING_COST, MAX_ORDER_LEVEL, handScore } from './orders.js'
import {sleeveStudy} from './sleevePlan.js'
import { bestExample, sampleText, tryOrders } from './marketBuilds.js'
const props = defineProps({ desktop:Boolean, game: { type: Object, required: true }, researchOpen:{type:Boolean,default:true} })
const emit=defineEmits(['train','book','complete'])
const choice = ref('pair')
const draft=ref(null)
const level=computed(()=>props.game.handLevels[choice.value])
const current=computed(()=>activeBranch(props.game,choice.value))
const missing=computed(()=>!!BOOK_BRANCHES[choice.value] && level.value>1 && !current.value)
const selecting=computed(()=>!!BOOK_BRANCHES[choice.value] && !current.value)
const mayStudy=computed(()=>props.researchOpen && props.game.phase==='shop' && props.game.rewardChosen && !props.game.trainedHere)
watch([choice,level,()=>props.game.wave],()=>{draft.value=null})
const locked = computed(() => ORDER_BOOK[choice.value].secret && !props.game.discoveredHands.includes(choice.value))
const keptTrial=computed(()=>props.desktop && mayStudy.value && !missing.value &&
  sleeveStudy(props.game,choice.value))
const trial=computed(()=>mayStudy.value && !locked.value && !missing.value
  ? bestExample(tryOrders(props.game,{study:choice.value})) : null)
</script>
<template>
  <section class="war-college">
    <div class="study-page"><strong>研习牌谱</strong><div class="study-hand" :aria-label="ORDER_BOOK[choice].example"><i v-for="(face,i) in ORDER_BOOK[choice].example.split(' ')" :key="i" :class="{warm: ['♥','♦'].includes(face[0])}">{{ face }}</i></div><small>{{ ORDER_BOOK[choice].name }}当前为 {{ handScore(choice, game.handLevels[choice]).chips }} 筹码 × {{ handScore(choice, game.handLevels[choice]).mult }}。<template v-if="game.handLevels[choice] < MAX_ORDER_LEVEL">升一级加 {{ ORDER_BOOK[choice].chipGain }} 筹码、{{ ORDER_BOOK[choice].multGain }} 倍率。</template></small></div>
    <button class="text-button key-link" @click="$emit('book')"><KeyMark name="book"/>牌型图鉴</button>
    <select class="key-select" v-model="choice" aria-label="选择研习牌型">
      <option v-for="(item, key) in ORDER_BOOK" :key="key" :value="key">{{ item.name }} · {{ item.secret && !game.discoveredHands.includes(key) ? '待发现' : 'Lv.' + game.handLevels[key] }}{{ game.handBranches[key]?' · '+branchFor(key,game.handBranches[key]).name : BOOK_BRANCHES[key] && game.handLevels[key]>1?' · 待免费补选':'' }}</option>
    </select>
    <span v-if="keptTrial" class="study-trial" data-kept-study>
      袖底 {{ keptTrial.face }} · 下波首手{{ choice==='pair'?'若成对':'单出' }} <b>{{ keptTrial.before }} → {{ keptTrial.after }} 分</b> ·
      {{ game.gold>=TRAINING_COST?'研习后余 '+(game.gold-TRAINING_COST)+' 金':'还差 '+(TRAINING_COST-game.gold)+' 金' }}
    </span>
    <span v-else-if="trial" class="study-trial" data-study-fit>升一级试牌 · {{ sampleText(trial) }}（沿用上波牌面与加分、当前库存）</span>
    <BookBranchCards v-if="selecting && (missing || mayStudy)" :hand="choice" :level="missing?level:2" :selected="draft" @select="draft=$event"/>
    <p v-if="current" class="branch-study-line"><b>{{ current.name }} Lv.{{ level }}</b> · {{ current.description }}<template v-if="level===2"><br>Lv.3 · {{ branchFor(choice,current.id).describe(branchFor(choice,current.id).values[1]) }}</template></p>
    <button v-if="draft && selecting" class="key-link" type="button" @click="draft=null">取消选择</button>
    <button v-if="missing" type="button" class="key-command" :disabled="!draft || !['ready','shop'].includes(game.phase)" @click="emit('complete',choice,draft)">免费补选 · 确认{{ branchFor(choice,draft)?.name }}</button>
    <button v-else data-confirm-study class="secondary-button key-ink" @click="$emit('train', choice,draft)" :disabled="!researchOpen || (selecting && !draft) || game.phase!=='shop' || !game.rewardChosen || locked || game.trainedHere || game.gold < TRAINING_COST || game.handLevels[choice] >= MAX_ORDER_LEVEL"><KeyMark name="book"/>
      {{ !researchOpen?'随引导开放研习':game.phase!=='shop' || !game.rewardChosen ? '战后领取补给可研习' : locked ? '首次打出后可研习' : game.trainedHere ? '本次已研习' : game.handLevels[choice] >= MAX_ORDER_LEVEL ? '已达三级' : game.gold < TRAINING_COST ? '金币不足' : selecting && !draft ? '先选分支 · '+TRAINING_COST+' 金币' : '升至 Lv.' + (game.handLevels[choice] + 1) + ' · ' + TRAINING_COST + ' 金币' }}
    </button>
  </section>
</template>

<style scoped>
.study-trial{grid-column:1/-1;color:var(--ui-mint);font-size:14px;font-variant-numeric:tabular-nums}
.branch-study-line{grid-column:1/-1;margin:0;color:var(--corps-paper);font-size:14px}
</style>
