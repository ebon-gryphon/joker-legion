<script setup>
import { computed, ref, shallowRef } from 'vue'
import { VETERAN_MARKS } from './training.js'
import { finaleChoices, rushRule } from './finale.js'
import { FUSION_PRICES, nextPartnerCost } from './forge.js'
import { armyIdentity } from './armyIdentity.js'
import { getSpriteFrame } from './spriteAtlas.js'
import KeyMark from './KeyMark.vue'
import PixelSprite from './PixelSprite.vue'

const props=defineProps({game:{type:Object,required:true}})
const emit=defineEmits(['cancel','forge','confirm'])
const stamps={elite:'allies',reprise:'cards',rush:'order'}
const army=computed(()=>armyIdentity(props.game))
const choices=computed(()=>finaleChoices(props.game))
const hand=computed(()=>props.game.combatLedger?.orders.at(-1)?.scoreTrace?.hand)
// Keep the quote the player saw. A changed offer must be selected again.
const quote=shallowRef(null)
const unitId=ref(null)
const stale=computed(()=>quote.value && JSON.stringify(quote.value)!==
  JSON.stringify(choices.value.find(row=>row.id===quote.value.id)))
const current=computed(()=>stale.value ? null : quote.value)
const targets=computed(()=>current.value?.targets?.map(target=>({
  ...target,member:army.value.members.find(m=>m.unit.id===target.id),
})) || [])
const target=computed(()=>targets.value.find(t=>t.id===unitId.value))
const canPay=computed(()=>props.game.phase==='ready' && current.value && !current.value.reason &&
  (current.value.id!=='elite' || !!target.value))

function select(row) {
  if(row.reason)return
  unitId.value=null
  quote.value=row
}
function confirm() {
  if(!canPay.value)return
  const request={quote:quote.value,unitId:unitId.value}
  quote.value=null
  unitId.value=null
  emit('confirm',request)
}
</script>

<template>
  <section class="finale" aria-label="本波压轴战术">
    <header>
      <h2>压轴战术</h2>
      <span>第 {{ game.wave }} 波 · 限选一项</span>
      <span v-if="hand">末手 {{ hand.name }} Lv.{{ hand.level }}</span>
      <strong><KeyMark name="coin"/> {{ game.gold }} 金</strong>
    </header>
    <p>先选战术预览，付款后立即出战。也可保留金币，点「全军出战」不付战术费。</p>
    <div class="offers" role="group" aria-label="选择战术">
      <button v-for="row in choices" :key="row.id" :data-finale="row.id" type="button" class="key-ticket"
        :disabled="!!row.reason" :aria-pressed="current?.id===row.id" @click="select(row)">
        <span class="heading"><KeyMark :name="stamps[row.id]"/><b>{{ row.name }}</b><strong>{{ row.price }} 金</strong></span>
        <span>{{ row.rule }}</span>
        <span class="result" :class="{blocked:row.reason}">{{ row.reason || row.summary }}</span>
      </button>
    </div>
    <div v-if="current?.id==='elite'" class="targets" role="group" aria-label="选择精兵">
      <button v-for="soldier in targets" :key="soldier.id" type="button" class="key-ticket"
        :data-finale-unit="soldier.id" :aria-pressed="soldier.id===unitId" :title="soldier.detail"
        @click="unitId=soldier.id">
        <PixelSprite v-if="soldier.member" v-bind="getSpriteFrame(soldier.member.unit)"/>
        <b>{{ soldier.name }} <span v-if="soldier.member">{{ soldier.member.unit.level }}星</span></b>
        <span v-if="soldier.member">{{ soldier.member.identity.quality }} · {{ soldier.member.identity.profession }}</span>
      </button>
    </div>
    <div v-else class="targets" aria-label="本波上阵成员">
      <div v-for="{unit,identity} in army.members" :key="unit.id">
        <PixelSprite v-bind="getSpriteFrame(unit)"/>
        <b>{{ identity.name }} <span>{{ unit.level }}星</span></b>
        <span>{{ identity.quality }} · {{ identity.profession }}</span>
      </div>
    </div>
    <div class="preview" aria-live="polite" data-finale-preview>
      <p v-if="stale" class="blocked">出战条件已变化，请重新选择战术。</p>
      <template v-else-if="!current">
        <p>本波尚未选择战术。取消或切换页面不会扣费。</p>
        <span v-if="choices[0].flagCost">本波已亮假旗，出战另付押金 {{ choices[0].flagCost }} 金。</span>
      </template>
      <p v-else-if="current.id==='elite' && !target">点选一名符合条件的士兵，查看本波强化。</p>
      <p v-else-if="target"><b>{{ target.name }}</b> · {{ target.detail }} ·
        <span data-elite-xp>{{ target.eliteXp ? '达标额外经验 +'+target.eliteXp : '归队后经验已满，无额外经验' }}</span>
      </p>
      <p v-else-if="current.id==='rush'"><b>快攻</b> · {{ rushRule }}</p>
      <p v-else><b>重奏</b> · 追加战令施予在阵 {{ army.standing }} 人，{{ current.summary }}</p>
      <span v-if="target?.member?.xp>=VETERAN_MARKS.at(-1)" data-elite-mature>历练已到最高等级，属性成长放缓。下次集训可改练队友。</span>
      <span v-if="current">战术 {{ current.price }} 金<template v-if="current.flagCost"> ＋ 假旗押金 {{ current.flagCost }} 金</template> · 出战后余 {{ game.gold-current.feeTotal }} 金</span>
    </div>
    <footer>
      <button type="button" class="key-ink" data-finale-cancel @click="emit('cancel')">取消</button>
      <button type="button" class="key-command" data-finale-go :disabled="!canPay" @click="confirm">
        {{ current ? '付 '+current.feeTotal+' 金并出战' : '选择战术后出战' }}
      </button>
    </footer>
    <div class="partners" data-finale-partners>
      <KeyMark name="forge"/>
      <div>
        <b>在阵双职 {{ army.partners }} 人</b>
        <span v-if="army.partners<FUSION_PRICES.length"> · 新增一名双职需 {{ nextPartnerCost(game) }} 金</span>
        <p>新增双职按人数计价 · {{ FUSION_PRICES.join(' / ') }} 金</p>
      </div>
      <button type="button" class="key-ink" @click="emit('forge')">去融合</button>
    </div>
  </section>
</template>

<style scoped>
.finale{display:grid;gap:12px;color:var(--ui-paper);font:14px/1.5 var(--ui-body);font-variant-numeric:tabular-nums}
.finale h2{margin:0}
#app .finale p{margin:0;font:inherit}
.finale :is(header,.heading,footer,.partners){display:flex;gap:12px;align-items:center}
.finale h2,.finale .heading b{font:800 24px/1.3 var(--ui-display);color:var(--ui-paper)}
.finale :is(header,.partners,.preview)>span,.finale .partners p{color:var(--ui-muted)}
.finale strong{margin-left:auto;font-size:17px;color:var(--ui-gold)}
.offers,.targets{display:grid;gap:10px;grid-template-columns:repeat(3,minmax(0,1fr))}
.finale button.key-ticket{display:grid;min-width:0;gap:8px;padding:16px;text-align:left;color:var(--ui-paper);font:inherit;white-space:normal}
.offers .key-ticket{grid-template-rows:auto 1fr auto}
.offers .key-ticket>span{text-wrap:pretty}
.finale .heading{gap:6px}
.finale .heading b{font-size:21px}
.offers .result{padding-top:8px;min-height:calc(3em + 9px);border-top:1px solid var(--ui-stitch);color:var(--ui-mint);font-weight:600}
.finale .blocked{color:var(--ui-life)}
.finale button.key-ticket:disabled{filter:none;opacity:1;color:var(--ui-muted);--ticket-ink:var(--ui-stitch)}
.finale button.key-ticket[aria-pressed=true],.finale button.key-ticket:focus-visible{--ticket-ink:var(--ui-gold);outline:2px solid var(--ui-gold);outline-offset:-3px}
.targets{grid-template-columns:repeat(auto-fit,minmax(100px,1fr))}
.targets button.key-ticket,.targets>div{display:grid;justify-items:center;align-content:center;gap:1px;padding:8px 4px;text-align:center}
.targets>div{color:var(--ui-muted);border:1px solid transparent}
.targets>div b{color:var(--ui-paper)}
.targets b span{font-weight:500;font-size:14px}
.targets .pixel-sprite{width:48px;height:48px;image-rendering:pixelated}
.targets b,.preview b{font-size:16px;color:var(--ui-gold)}
.preview{display:grid;align-content:center;min-height:calc(3em + 23px);padding:10px 16px;background:var(--ui-night);border-left:3px solid #ab8753}
.finale footer{justify-content:end}
#app .finale button:is(.key-command,.key-ink){min-height:42px;padding:8px 20px;font-size:16px}
.finale .key-command{min-width:200px}
.partners{border-top:1px solid var(--ui-stitch);padding-top:12px}
.partners button{margin-left:auto}
@media(min-width:1600px){
  .finale{font-size:16px;gap:18px}
  .offers button.key-ticket{padding:24px;gap:14px}
  .targets .pixel-sprite{width:60px;height:60px}
}
</style>
