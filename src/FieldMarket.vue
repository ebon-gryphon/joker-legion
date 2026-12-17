<script setup>
import {computed} from 'vue'
import KeyMark from './KeyMark.vue'
import OfferCard from './OfferCard.vue'
import RelicArt from './RelicArt.vue'
import {shopActionAvailability} from './fieldShop.js'
import {escortRule} from './escort.js'
import {shopFit} from './marketBuilds.js'
import { CHIP_ITEMS } from './itemTrace.js'
const props=defineProps({
  game: {type:Object,required:true}, offers: {type:Array,required:true},
  sleeve:Object, researchOpen:Boolean, frameOf: {type:Function,required:true},
})
defineEmits(['purchase','reroll','study'])
const reroll=computed(()=>shopActionAvailability(props.game,'reroll'))
const quantity=id=>{
  const item=props.game.jokers.find(row=>(row.id ?? row)===id)
  return item ? item.quantity ?? 1 : 0
}
const purchase=item=>shopActionAvailability(props.game,'buy',item.id)
const fits=computed(()=>Object.fromEntries(props.offers.map(({id})=>[id,shopFit(props.game,id)])))
const hint=id=>props.sleeve?.offers[id] || fits.value[id]
const trialVisible=computed(()=>props.offers.some(({id})=>CHIP_ITEMS.includes(id) && fits.value[id]))
</script>

<template>
  <section class="field-market" aria-label="小丑商店">
    <header class="desk-section-title"><div><h3>小丑商人的货架</h3><p class="market-balance">蓝水晶余额 <b>{{ game.crystals ?? 0 }}</b><small>购买与刷新消耗，出售返还蓝水晶</small></p></div>
      <div class="market-reroll"><button class="secondary-button key-ink" :disabled="!reroll.available" :aria-describedby="!reroll.available?'market-reroll-reason':undefined" @click="$emit('reroll')"><KeyMark name="reroll"/>换一批 · {{ reroll.price ? reroll.price+' 蓝水晶' : '本次免费 · 商行契约' }}</button><small v-if="!reroll.available" id="market-reroll-reason" class="market-unavailable">{{ reroll.reason }}</small></div>
    </header>
    <div v-if="sleeve" class="sleeve-read" role="status" data-sleeve-plan>
      <strong>{{ game.keptCardId?'已藏':'试藏' }} {{ sleeve.face }}<template v-if="sleeve.original">（原 {{ sleeve.original }}）</template></strong>
      <span>另 {{ sleeve.total }} 张里，同点 {{ sleeve.rankCount }} 张，同花色 {{ sleeve.suitCount }} 张</span>
      <span>下波首手 · 单出 <b>{{ sleeve.high }}</b> 分<template v-if="sleeve.pair">，若成对 <b>{{ sleeve.pair }}</b> 分</template></span>
    </div>
    <div class="stall-grid">
      <OfferCard :description="escortRule(joker.id)+joker.description" v-slot="{lead}" v-for="joker in offers" :key="joker.id" class="stall-item" :class="{sold:game.soldShop.includes(joker.id)}" :style="{ '--item-ink':joker.color }">
        <div class="item-showcase"><small>{{ joker.rarity }}</small><RelicArt :item="joker" :frame="frameOf(joker)" class="stall-art"/></div>
        <div class="item-offer"><h4>{{ joker.name }}</h4><p>{{ lead }}
          <span v-if="hint(joker.id)" :data-market-fit="joker.id" class="market-fit" :class="{'no-wages':joker.id==='field-pay' && game.wave===game.campaignLength-1 && game.mode!=='endless'}">{{ hint(joker.id) }}</span>
        </p>
          <div class="stall-stock"><span>持有 {{ quantity(joker.id) }}</span><span>库存 {{ game.soldShop.includes(joker.id)?0:1 }}</span></div>
          <button class="purchase-button key-price" :disabled="!purchase(joker).available" :aria-describedby="!purchase(joker).available?'market-reason-'+joker.id:undefined" :aria-label="game.soldShop.includes(joker.id) ? joker.name+' 已售出' : '购买'+joker.name+' · '+purchase(joker).price+' 蓝水晶'" @click="$emit('purchase',joker)">
            <strong v-if="game.soldShop.includes(joker.id)" class="sold-print">已售出</strong>
            <span v-else>{{ purchase(joker).available?'购买':'暂不可购' }}</span>
            <b v-if="!game.soldShop.includes(joker.id)">◆ {{ purchase(joker).price }} 蓝水晶</b>
          </button><small v-if="!purchase(joker).available" :id="'market-reason-'+joker.id" class="market-unavailable">{{ purchase(joker).reason }}</small></div>
      </OfferCard>
      <p v-if="!offers.length">本批搭档已售罄。</p>
    </div>
    <div class="market-study">
      <button v-if="researchOpen" class="key-link" type="button" data-market-study @click="$emit('study')"><KeyMark name="book"/>牌谱研习</button>
      <span v-if="sleeve">箭头比较买入前后。首手按同点牌试算，含下波加分，不保证摸到。「试牌」示例取自上波。</span>
      <span v-else-if="trialVisible">试牌沿用上波牌面与加分，按当前牌谱和库存比较多买一件的牌分。</span>
    </div>
  </section>
</template>

<style scoped>
.sleeve-read{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 16px;padding:8px 0;margin-bottom:8px;border-block:1px solid #91734970;font:14px/1.5 var(--ui-body);color:#eadfc9;font-variant-numeric:tabular-nums}
.sleeve-read strong,.sleeve-read b{color:var(--ui-mint);font-size:16px}
.market-fit{display:block;margin-top:4px;color:var(--ui-mint);font-variant-numeric:tabular-nums}
.no-wages{color:var(--ui-danger)}
.market-study{display:flex;align-items:center;flex-wrap:wrap;gap:4px 16px;font:14px/1.5 var(--ui-body);color:var(--ui-muted)}
</style>
