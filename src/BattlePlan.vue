<script setup>
import {finalWave} from './endless.js'
import {BELL_FLANK,wingThreat} from './wingRaid.js'
import KeyMark from './KeyMark.vue'
import { computed, ref } from 'vue'
import EnemyPortrait from './EnemyPortrait.vue'
import EnemyGuide from './EnemyGuide.vue'
import { ENEMY_CATALOG } from './enemyCatalog.js'
import { FORMATIONS, FORMATION_BY_ID, HOSTILE, SILENT_BOUNTY, BELL_WINDUP, EXTRA_BELL_DELAY, HUNT_PRIORITIES, huntOptions } from './tactics.js'

const props = defineProps({
  wave: { type: Object, required: true }, intel: { type: Object, required: true }, schedule: { type: Array, required: true },
  mode:String,difficulty:String,matchups:Object,quarryName:String,formation: { type: String, required: true }, inShop: Boolean, guideOnly: Boolean, embedded: Boolean,
  ambush:String, priority:String, shooters:Number, guards:Number, wingCover:Boolean,
})
const emit = defineEmits(['choose', 'close', 'prioritize'])
const options = computed(() => props.embedded && !props.inShop && props.formation === 'hunt' ? huntOptions(props.schedule) : [])
const browsing = ref(props.formation)
const guideOpen = ref(props.guideOnly), guideType = ref('raider')
const guideButton = ref(null)
function inspect(type) {
  guideType.value = type
  guideOpen.value = true
}
const selected = computed(() => FORMATION_BY_ID[props.inShop ? browsing.value : props.formation])
const seconds = value => Number(value.toFixed(1))
const intelRows = computed(() => [...props.intel.enemies].sort((a, b) => {
  const priority = { finalBoss:6, boss:5, cantor:4, hunter:3, bellkeeper:2, banner:1 }
  return (priority[b.type] || 0) - (priority[a.type] || 0) || b.count - a.count
}))
function choose(id) {
  if (props.inShop) browsing.value = id
  else emit('choose', id)
}
</script>

<template>
  <header class="brief-header">
    <div><small>{{ guideOpen ? '王城守军手册' : inShop ? '下一波军情' : '战前军议' }}</small><h2 id="brief-title">{{ guideOpen ? '敌军图鉴' : '第 ' + wave.id + ' 波 · ' + wave.name }}</h2></div>
    <button v-if="!guideOnly" ref="guideButton" class="brief-guide-link key-tab" :aria-pressed="guideOpen" @click="guideOpen = !guideOpen"><KeyMark :name="guideOpen?'return':'enemies'"/>{{ guideOpen ? '返回军情' : '敌军图鉴' }}</button>
    <button v-if="!embedded" class="forge-close key-close" :aria-label="guideOpen ? '关闭敌军图鉴' : '关闭军议'" @click="emit('close')"><KeyMark name="close"/></button>
  </header>
  <EnemyGuide v-if="guideOpen" :initial-type="guideType"/>
  <div v-else class="brief-body">
    <section class="brief-intel">
      <div class="brief-title"><h3>敌军编成</h3><b>共 {{ intel.total }} 名</b></div>
      <ul class="intel-ranks">
        <li v-for="entry in intelRows" :key="entry.type" :style="{ '--enemy-color': HOSTILE[entry.type].color }">
          <button class="intel-unit key-ticket" :aria-label="'查看' + entry.name + '图鉴'" @click="inspect(entry.type); guideButton?.focus()">
            <EnemyPortrait :type="entry.type"/><span><strong>{{ entry.name }}</strong><small>{{ ENEMY_CATALOG[entry.type].role }}</small></span><b>×{{ entry.count }}</b>
          </button>
        </li>
      </ul>
      <p v-if="intel.enemies.some(e=>e.type==='hunter')" class="brief-warning"><b>刺客追击</b> {{ quarryName || '等待友军入阵' }} · 优先牧师，其次游侠、术士。</p>
      <p v-if="wave.id>12 && schedule.some(e=>e.type==='bat')" class="brief-warning"><b>两翼夜袭</b> 夜翼从上下侧翼直飞我方。让近战守住侧翼，或用远程火力截击。</p>
      <p v-if="embedded && wingThreat(wave.id,schedule,difficulty)" class="brief-warning" data-wing-plan>
        <b>两翼夜袭</b>
        <template v-if="inShop">护卫阵两侧各有一只夜翼直飞。下波可留对子给铁卫收尾，或换阵。</template>
        <template v-else-if="selected.id!=='guard'">当前{{ selected.name }}已展开，夜翼从正面接战。</template>
        <template v-else-if="wingCover">末手列盾已封翼。直接出战，夜翼从正面接战。</template>
        <template v-else>护卫阵两侧各有一只直飞。末手对子给铁卫可封翼，也可换阵或让近战贴边拦截。</template>
      </p>
      <p v-if="intelRows.length" class="ui-positive"><b>{{ intelRows[0].name }}</b> · {{ ENEMY_CATALOG[intelRows[0].type].counter }}</p>
      <details><summary class="key-disclosure">查看入场、时限与技能</summary>
      <p class="brief-warning"><b>整队出击</b> 开战时 {{ schedule.length }} 名敌军同时入场。</p>
      <p class="brief-warning"><b>限时 {{ wave.duration }} 秒</b> 时间到，普通残敌逐名按突破结算，每名损失 1 生命。生命降到 0 仍可继续，但不能再放入任何敌人。<template v-if="wave.boss">首领突破或超时仍存活会直接结束远征。</template></p>
      <p v-if="intel.bells.length" class="brief-warning"><b>鸣钟使</b> 首名 {{ BELL_WINDUP }} 秒<template v-if="intel.bells.length>1">，其余 {{ BELL_WINDUP+EXTRA_BELL_DELAY }} 秒</template>首次鸣钟。召来的流寇可被击退，突破或超时扣生命。<template v-if="wave.id>=BELL_FLANK.from && wave.id<=BELL_FLANK.through">援军从上、下翼交替突进。本波任一手达到 {{ BELL_FLANK.threshold }} 分，或护卫阵末手对子给铁卫，迫使援军走正面。高分不影响夜翼。</template></p>
      <p v-if="intel.bossAt !== null" class="brief-warning"><b>{{ schedule.some(s=>s.type==='finalBoss') ? '缀命皇后' : '无冕之王' }}</b> {{ seconds(intel.bossAt) }} 秒入场。{{ schedule.some(s=>s.type==='finalBoss') ? '裁决锁定最强者；震荡蓄力时集中输出可打断，带盾可减伤。' : '半血后改为轰击后排，并延缓被击中者的行动。' }}</p>
      </details>
    </section>
    <section class="brief-orders">
      <div class="brief-title"><h3>{{ inShop ? '阵型手册' : '选择阵型' }}</h3><b>{{ inShop ? '可预览' : '本波生效' }}</b></div>
      <div class="formation-list" aria-label="军团阵型">
        <button class="key-ticket" v-for="item in FORMATIONS" :key="item.id" :title="item.rule" :aria-pressed="selected.id === item.id" :class="{ active: selected.id === item.id }" :style="{ '--formation-color': item.color }" @click="choose(item.id)">
          <span class="formation-glyph" :class="item.id" aria-hidden="true"><i v-for="n in 6" :key="n"></i></span>
          <span>
            <strong>{{ item.name }} <span v-if="matchups" class="formation-terms">{{ item.id==='guard' && matchups.guard.line==='unled' ? '当前无减伤' : item.terms }}</span></strong>
            <small v-if="matchups" class="formation-match" :class="{inactive:!matchups[item.id].active}">{{ matchups[item.id].text }}</small>
            <small v-else>{{ item.summary }}</small>
          </span><b aria-hidden="true">{{ selected.id === item.id ? '◆' : '◇' }}</b>
        </button>
      </div>
      <div v-if="options.length" class="hunt-plan">
        <div class="brief-title"><h3>本波追击</h3><b>游侠、术士共 {{ shooters }} 人</b></div>
        <div role="group" aria-label="本波优先目标" class="hunt-options">
          <button class="key-tab" data-priority="auto" :aria-pressed="!priority" @click="emit('prioritize',null)">自动</button>
          <button v-for="type in options" :key="type" class="key-tab" :data-priority="type"
            :disabled="!shooters" :aria-pressed="priority===type" @click="emit('prioritize',type)">{{ HOSTILE[type].name }}</button>
        </div>
        <p v-if="ambush" class="formation-rule" data-ambush-aim>{{ ambush }}</p>
        <p class="formation-rule" aria-live="polite">
          <template v-if="!shooters">缺少游侠或术士。用三条或同花让新兵上阵，副职不计。</template>
          <template v-else-if="priority==='hunter' && guards">{{ guards }} 名专职铁卫离队截击刺客，游侠和术士优先打其他敌人。刺客仍追原目标。</template>
          <template v-else-if="priority">前压追击{{ HOSTILE[priority].name }}，途中放过近敌。{{ HUNT_PRIORITIES[priority] }}目标清空后恢复自动。</template>
          <template v-else>{{ selected.rule }}指定目标后会离队前压。</template>
        </p>
      </div>
      <p v-else class="formation-rule" :style="{ '--formation-color': selected.color }"><b>{{ selected.name }}</b>{{ selected.rule }}</p>
      <p v-if="!inShop" class="brief-warning formation-placement-note">换阵会清除手动站位{{ priority ? '和追击目标' : '' }}，请在换阵后调整部署。</p>
    </section>
  </div>
  <footer v-if="!guideOpen" class="brief-footer"><p v-if="intel.bells.length">战前打过对子或更高牌型，可自动打断本波首次鸣钟召唤。<template v-if="!finalWave({mode,wave:wave.id})">守住此波且全程未成功鸣钟，额外获得 {{ SILENT_BOUNTY }} 金币。</template></p>
    <p v-else>{{ inShop ? '可先按敌军构成购买小丑、研习牌谱。' : '战前可自由换阵。开战后锁定阵型。' }}</p>
    <button v-if="!embedded" class="gold-button key-command" @click="emit('close')"><KeyMark name="return"/>{{ inShop ? '返回补给' : '返回营地' }} ↗</button></footer>
</template>
