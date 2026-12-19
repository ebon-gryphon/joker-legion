<script setup>
import {computed,ref,watch} from 'vue'
import {formationHint} from './formationHint.js'
import {REGIMENTS} from './orders.js'
import SuitMark from './SuitMark.vue'
import {pixelAssetUrl} from './spriteAtlas.js'

const props=defineProps({actor:Object,lines:Array,game:Object})
const hint=computed(()=>formationHint(props.game))
const emit=defineEmits(['choose'])
const pending=ref(null)
watch(()=>props.lines,()=>{pending.value=null})
function select(line){
  if(!line.shift)return emit('choose',line)
  pending.value=line
}
</script>

<template>
  <section v-if="lines.length || hint" class="play-lines" aria-label="本手打法" @keydown.esc.stop="pending=null">
    <header><img :src="pixelAssetUrl(actor.art,'jpg')" alt=""><strong>{{ actor.name }} · 本手打法</strong>
      <span v-if="pending">确认改点才消耗本波戏法</span>
      <button v-else-if="hint" type="button" class="key-tab lineup" data-formation-hint
        @click="select(hint)" :title="'只选牌和受令战团，仍需手动出牌 · '+hint.faces.join(' ')">
        <b>按阵容</b>
        <span>{{ hint.hand }} {{ hint.score }} 分 · {{ hint.cost ? hint.cost+' 军令' : '免军令' }}</span>
        <span>{{ hint.profession }}{{ hint.overflow?'待安置':'' }} · 令{{ REGIMENTS[hint.target].name }}</span>
        <span>{{ hint.why }}</span>
      </button>
    </header>
    <div v-if="pending" class="shift-choice" data-shift-quote>
      <div><b>{{ pending.shift.from }} → {{ pending.shift.to }}　{{ pending.hand }} {{ pending.score }} 分</b>
        <span>{{ pending.profession }} · {{ pending.cost ? pending.cost+' 军令' : '免军令' }} · 仍需手动出牌</span>
      </div>
      <button type="button" class="key-tab" data-cancel-shift @click="pending=null">取消</button>
      <button type="button" class="key-ink" data-confirm-shift @click="emit('choose',pending,true)">确认改点</button>
    </div>
    <div v-else-if="lines.length" class="play-spread">
      <button v-for="row in lines" :key="row.id" class="key-face play-line" type="button"
        :data-play-line="row.id" :data-points="row.score" @click="select(row)">
        <span class="line-title"><strong>{{ row.title }}</strong>
          <span class="line-hands">{{ row.hand }} <b>{{ row.score }}</b> 分</span>
          <span>{{ row.cost ? row.cost+' 军令' : '免军令' }}</span>
        </span>
        <span class="line-cards">
          <span v-for="(card,i) in row.faces" :key="row.ids[i]" :aria-label="card.suit+card.rank+(card.extra?'随手牌':'')"
            :class="{red:'♥♦'.includes(card.suit),extra:card.extra}"><SuitMark :suit="card.suit"/>{{ card.rank }}</span>
          <span class="line-recruit">{{ row.profession }}{{ row.overflow?'待安置':'' }} · 令{{ REGIMENTS[row.target].name }} ×{{ row.count }}</span>
        </span>
        <span class="line-reason">{{ row.why }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.play-lines{margin:4px 0 12px;font:clamp(14px,1vw,17px)/1.45 var(--ui-body,sans-serif);font-variant-numeric:tabular-nums;color:#eedfc7}
header,.shift-choice,.line-title,.line-cards{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px}
header{margin-bottom:8px;color:#cfcebb}
header strong,.line-title strong,.shift-choice b{font:700 1.18em/1.4 var(--serif);color:#ffe4ae}
header img{width:2em;height:2em;object-fit:cover;image-rendering:pixelated;border:1px solid #ae956d}
header>span{margin-left:auto}
header .lineup{margin-left:auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;
  gap:4px 12px;padding:6px 12px;min-height:36px;font:inherit;color:#f3e5cc}
.lineup b{color:#ffe4ae}
.lineup span:last-child{color:#b0e5ce}
.play-spread{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,305px),1fr));gap:12px}
.play-spread .play-line,.shift-choice{
  min-width:0;padding:10px 14px;line-height:1.45;color:#eedfc7;
  border:0;border-left:3px solid #c29960;border-radius:1px;
  background:linear-gradient(105deg,#403931,#2d2a28);box-shadow:0 2px #151a17;text-shadow:none}
.play-spread .play-line{display:flex;align-items:stretch;flex-direction:column;text-align:left;gap:6px;font:inherit;cursor:pointer}
.play-line:not([data-play-line=score]):nth-child(2),.play-line[data-play-line=rally],.play-line[data-play-line=ambush]{border-color:#79bda6;background:linear-gradient(105deg,#2b4741,#262d2c)}
.play-line:is(:hover,:focus-visible){outline:2px solid #eac887;outline-offset:-2px}
.play-line:active{box-shadow:inset 0 3px #161918}
.line-title{justify-content:space-between}
.line-hands{margin-left:auto}
.line-hands b{font-size:1.28em;color:#ffedcc}
.line-cards{gap:5px}
.line-cards>span:not(.line-recruit){display:inline-flex;align-items:center;gap:2px;padding:3px 4px;background:#f0e2c8;color:#272330;box-shadow:0 2px #181519;font:bold 1.12em/1.2 Georgia,serif}
.line-cards>span.red:not(.line-recruit){color:#a02a40}
.line-cards>span.extra:not(.line-recruit){background:#add7cb;transform:translateY(3px)}
.line-cards svg{width:.76em;height:.9em}
.line-recruit{color:#e8d5bb;margin-left:3px}
.line-reason{margin-top:auto;color:#b0e5ce}
.shift-choice div{display:grid;gap:5px;flex:1 1 220px}
.shift-choice button{min-height:40px;padding:6px 14px;font:inherit}
</style>
