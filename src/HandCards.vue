<script setup>
import {computed} from 'vue'
import {escortMarks} from './escort.js'
import SuitMark from './SuitMark.vue'
import PixelSprite from './PixelSprite.vue'
import { CARD_SUITS, getCardDesign as cardDesign } from './cardCatalog.js'

const props=defineProps({ cards:Array, game:Object, preview:Object, palmId:String, palming:Boolean, sleeveId:String, sleevePicking:Boolean, ordersOpen:Boolean, held:Array })
const marks=computed(()=>escortMarks(props.preview?.scoreTrace))
const emit = defineEmits(['inspect','choose'])
const suitLabels = { '♠':'黑桃', '♥':'红桃', '♣':'梅花', '♦':'方片' }
const factionOf = suit => CARD_SUITS.find(faction => faction.suit === suit)
const alteration=(card,game)=>game.palmedCard?.id===card.id?'已改点':game.returnedCardId===card.id?(card.baseFace?'藏牌·改印':'藏牌'):card.baseFace?'已改印':''
</script>

<template>
  <div class="hand-cards">
    <button v-for="(card, index) in cards" :key="card.id" class="playing-card key-face" :class="{ palming: palming && palmId === card.id, altered: game.palmedCard?.id === card.id, selected: game.selected.includes(card.id), unscored: game.selected.includes(card.id) && !preview.scoringIds.includes(card.id), red: card.suit === '♥' || card.suit === '♦' }"
        :style="{ '--card-index': index, '--faction': factionOf(card.suit).color }" :data-faction="cardDesign(card).atlas" :data-sleeve="sleeveId===card.id ? (sleevePicking?'candidate':'kept') : undefined" :data-card-id="card.id"
        :title="`${card.suit}${card.rank} · 计分点数 ${card.rank==='A'?11:Math.min(10,Number(card.rank)||10)}${marks[card.id]?' · 随手牌触发'+marks[card.id]:''} · 右键查看牌绘`" @contextmenu.prevent="emit('inspect',card)"
        :aria-label="`${suitLabels[card.suit]}${card.rank}，手牌${sleevePicking ? '，可试算藏牌' : ''}${sleeveId===card.id ? (sleevePicking?'，待确认':'，已收入袖底') : ''}${sleevePicking && card.baseFace?'，原牌'+card.baseFace:''}${alteration(card,game)}${held?.includes(card.id)?'，建议留到下一手':''}${game.selected.includes(card.id) ? (preview.scoringIds.includes(card.id)?'，已选择，参与计分':'，已选择，随手牌'+(marks[card.id]?'，触发'+marks[card.id]:'')) : ''}`" :aria-pressed="sleeveId===card.id || game.selected.includes(card.id)"
        :disabled="!ordersOpen || (!palming && !game.selected.includes(card.id) && game.selected.length >= 5)" @click="emit('choose',card.id)">
        <span class="hand-corner"><b class="hand-rank">{{ card.rank }}</b><SuitMark :suit="card.suit" class="hand-suit"/>
        </span>
        <SuitMark v-if="!['J','Q','K'].includes(card.rank)" :suit="card.suit" class="hand-pip"/>
        <PixelSprite v-else class="hand-portrait" :atlas="cardDesign(card).atlas" :frame="cardDesign(card).frame"/>
        <span class="card-character-name">{{ cardDesign(card).name }}</span>
        <span class="card-key">{{ game.palmedCard?.id === card.id ? '已改点' : index + 1 }}</span>
        <small v-if="alteration(card,game)" aria-hidden="true" class="hand-alteration">{{ alteration(card,game) }}</small>
        <span v-if="held?.includes(card.id)" data-held title="建议留到下一手，仍可选出或换掉">留</span>
        <span v-if="game.selected.includes(card.id)" class="card-check" :data-assist="marks[card.id]" :class="{ kicker: !preview.scoringIds.includes(card.id) }"
        :title="preview.scoringIds.includes(card.id) ? '参与计分' : marks[card.id] || '随手打出，不计分、不征兵'">{{ preview.scoringIds.includes(card.id) ? '✓' : marks[card.id]?'助':'−' }}</span>
        </button>
  </div>
</template>

<style scoped>
.hand-corner {position:absolute;z-index:1;left:7%;top:6%;display:flex;align-items:center;gap:2px;line-height:1;color:#212230}
.hand-corner .hand-rank {position:static;font:800 clamp(14px,1.3vw,21px)/1 Georgia,serif;letter-spacing:-.04em}
.hand-corner .hand-suit {display:block;width:.88em;height:1em}
.playing-card.red .hand-corner,.playing-card.red .hand-pip {color:#a62d45}
.playing-card .hand-pip {position:absolute;inset:auto 19% 8% auto;width:48%;height:47%;color:#292332}
.playing-card .hand-portrait {position:absolute;inset:30% 6% 4%;width:88%;height:66%;image-rendering:pixelated}
.hand-alteration{display:none}
@media(min-width:1024px) and (orientation:landscape){
  #app .hand-section .hand-cards .playing-card.unscored:has([data-assist]){outline-color:#9bcdb8;filter:none}
  .playing-card .card-check.kicker[data-assist]{background:#255346;color:#f4f6d7;font:bold 14px/18px var(--serif)}
  [data-held]{position:absolute;top:0;right:4%;padding:4px 5px 7px;clip-path:polygon(0 0,100% 0,100% 100%,50% 84%,0 100%);color:#f1ffea;background:#1e554e;font:700 15px/1.2 var(--serif)}
  .hand-alteration{display:block;position:absolute;left:5%;bottom:4%;padding:1px 3px;background:#4e303f;color:#fff1d0;font:600 12px/1.2 var(--ui-body,sans-serif)}
}
</style>
