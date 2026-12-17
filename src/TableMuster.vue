<script setup>
import {computed} from 'vue'
import {CARD_SUITS} from './cardCatalog.js'
import {getSpriteFrame} from './spriteAtlas.js'
import {gradeOf} from './quality.js'
import {ORDER_BOOK,REGIMENTS} from './orders.js'
import {FIELD_LIMIT} from './campaignRules.js'
import {armyIdentity,captainLine,formationLine} from './armyIdentity.js'
import RegimentFlag from './RegimentFlag.vue'
import PixelSprite from './PixelSprite.vue'
import SuitMark from './SuitMark.vue'

const props=defineProps({game:{type:Object,required:true}})
defineEmits(['inspect'])
const army=computed(()=>armyIdentity(props.game))
const orders=computed(()=>props.game.combatLedger?.orders || [])
const fighting=computed(()=>props.game.phase==='battle')
const captain=computed(()=>captainLine(props.game,army.value.captain))
const formation=computed(()=>formationLine(props.game))
const colors=Object.fromEntries(CARD_SUITS.map(r=>[r.type,r.color]))
function caption(m){
  return [m.identity.name,m.identity.profession,m.identity.quality,m.unit.level+'星',
    m.sideJob && '副职'+m.sideJob.name+' · '+m.sideJob.text,
    m.lessons && '传承 '+m.lessons+' 项',m.fallen?'本波倒下':'查看士兵详情'].filter(Boolean).join(' · ')
}
</script>
<template>
  <section class="table-muster" :class="{fighting,preparing:!fighting}" aria-label="当前军团与战令">
    <template v-if="army.members.length">
      <div class="company-colors" data-army-colors :data-partners="army.partners" :data-promoted="army.promoted">
        <RegimentFlag :standard="army.standard" :split="army.partners>0"/>
        <div class="line-title">
          <h3>{{ army.title }} <small>{{ army.standing }} / {{ fighting?army.members.length:FIELD_LIMIT }} {{ fighting?'在阵':'兵位' }}</small></h3>
          <div class="line-suits"><span v-for="r in army.groups" :key="r.type"><SuitMark :suit="r.suit" :style="{color:r.color}"/>{{ r.name }} {{ r.count }}</span></div>
        </div>
        <div class="line-hints">
          <div v-if="formation" :class="{warning:formation.warning}"><b>{{ formation.name }}</b> {{ formation.text }}</div>
          <div v-if="army.captain"><b>主将</b> {{ captain }}</div>
          <div v-else-if="army.members.length>=FIELD_LIMIT"><b>培养</b> 二星以上 {{ army.promoted }} 人 · 兼修 {{ army.partners }} 人</div>
        </div>
      </div>
      <div class="muster-roll">
        <button v-for="m in army.members" :key="m.unit.id" type="button" class="key-portrait"
          :data-muster-id="m.unit.id" :data-job="m.job" :data-partner="m.partner || ''"
          :data-stars="m.unit.level" :data-captain-id="m.captain?m.unit.id:null" :disabled="m.fallen"
          :class="{appointed:m.captain,fallen:m.fallen}" :data-regiment-card="m.unit.type"
          :style="{'--thread':colors[m.unit.type]}" @click="$emit('inspect',m.unit.id)" :title="caption(m)">
          <span class="muster-art">
            <span class="card-field"></span>
            <span class="portrait-tier" :data-grade="m.unit.grade" :style="{color:gradeOf(m.unit)?.color}">
              <SuitMark :suit="REGIMENTS[m.unit.type].suit"/>{{ m.identity.quality }}
            </span>
            <span :aria-label="m.unit.level+' 星'" class="rank-pins">
              <svg v-for="n in m.unit.level" :key="n" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true">
                <path fill="#f8d386" d="M5 0h1v2h1v2h4v1h-1v1H9v1H8v2h1v2H7v-1H6V9H5v1H4v1H2V9h1V7H2V6H1V5H0V4h4V2h1z"/>
              </svg>
            </span>
            <PixelSprite v-bind="getSpriteFrame(m.unit)"/>
            <span v-if="m.captain" class="captain-seal">
              <svg viewBox="0 0 15 11" shape-rendering="crispEdges" aria-hidden="true">
                <path fill="currentColor" d="M0 2h2v2h2v1h1V3h1V1h1V0h1v1h1v2h1v2h1V4h2V2h2v3h-1v3H1V5H0zm1 7h13v2H1z"/>
              </svg>主将
            </span>
            <span v-if="m.fallen" class="fallen-label">本波倒下</span>
          </span>
          <span class="muster-info">
            <strong>{{ m.identity.name }}</strong>
            <span class="role-pair">{{ m.identity.profession }}<template v-if="m.sideJob"><span aria-label="副职">＋{{ m.sideJob.name }}</span></template></span>
          </span>
          <span v-if="fighting && m.row" class="muster-counts">
            <span>伤害 <b>{{ Math.round(m.row.damage) }}</b></span>
            <span v-if="m.row.healed>0 || m.unit.type==='healer'" class="heals">治疗 <b>{{ Math.round(m.row.healed) }}</b></span>
            <span v-else>承伤 <b>{{ Math.round(m.row.taken) }}</b></span>
          </span>
          <span v-else-if="!fighting" class="muster-counts">
            <span>历练 {{ m.progress.level }}</span>
            <span :title="'当前经验 '+m.xp+(m.progress.next?'，下级需要 '+m.progress.next:'，历练已满')">{{ m.xp }}{{ m.progress.next?' / '+m.progress.next:' 经验' }}</span>
            <i v-if="m.progress.next" aria-hidden="true" :style="{width:(m.xp-m.progress.start)/(m.progress.next-m.progress.start)*100+'%'}"></i>
          </span>
        </button>
      </div>
    </template>
    <p v-else class="muster-empty">{{ fighting?'本波上阵士兵均已倒下。':'兵位空缺。打出第一手牌，招募对应职业入阵。' }}</p>
    <section v-if="orders.length" class="muster-orders" aria-label="本波战令">
      <header><h3>本波战令</h3><span>已出 {{ orders.length }} 手{{ orders.length>3?' · 最近三手':'' }}</span></header>
      <ol class="table-orders">
        <li v-for="order in orders.slice(-3)" :key="order.id">
          <span class="order-faces" v-if="order.scoreTrace?.scoringCards?.length">
            <span v-for="(card,i) in order.scoreTrace.scoringCards" :key="i" :class="{warm:card.suit==='♥'||card.suit==='♦'}">{{ card.rank }}<SuitMark :suit="card.suit"/></span>
          </span>
          <span class="order-record"><b>{{ order.name }}</b> {{ ORDER_BOOK[order.key]?.order }}</span>
          <span class="muster-target"><SuitMark :suit="REGIMENTS[order.target].suit" :style="{color:colors[order.target]}"/>{{ REGIMENTS[order.target].name }}<template v-if="order.secondary"> · 复令{{ REGIMENTS[order.secondary]?.name }}</template></span>
          <strong>{{ order.score }} 分</strong>
        </li>
      </ol>
    </section>
  </section>
</template>
