<script setup>
import {SIGNATURES,signatureResult} from './signature.js'
import {FINALE_NAMES,finaleResult,grantedStats,strikeAmount} from './finale.js'
import {branchFor,reportBranch} from './orderBranches.js'
import {LURE_RESULTS} from './lure.js'
import {wingResult} from './wingRaid.js'
import {bellResult} from './tacticalBrief.js'
import TalentContributions from './TalentContributions.vue'
import {behaviorLabels} from './enemyBehavior.js'
import {HOSTILE} from './tactics.js'
import { computed,ref,watch } from 'vue'
import KeyMark from './KeyMark.vue'
import EconomySummary from './EconomySummary.vue'
import LifeReport from './LifeReport.vue'
import {BUILD_PASSIVE_BY_ID} from './buildPassives.js'
import { FUSION_BY_ID } from './forge.js'
import { reportLeaders } from './reportView.js'
import { formationRecap } from './formationRecap.js'
import { REGIMENTS } from './orders.js'
import { FORMATION_BY_ID } from './tactics.js'
import { escortSummary, itemEventGroups, actualEffectText, gateSourceRows, runOutcomeText } from './reportTelemetry.js'
import { deriveReportHighlights } from './presentationFacts.js'
import {chipImpact,bestExample} from './marketBuilds.js'
const props=defineProps({ expanded:Boolean, combat:{type:Object,default:null}, report:{type:Array,default:()=>[]}, uses:{type:Object,default:()=>({})}, tactics:{type:Object,default:()=>({})}, formation:{type:String,default:''}, liveEvents:{type:Array,default:()=>[]}, finalSettlement:{type:String,default:''} })
const eventLimit=ref(24)
const eventsOpen=ref(false)
watch(()=>props.combat?.waveId,()=>{eventLimit.value=24})
const recentEnemyEvents=computed(()=>eventsOpen.value ? (props.combat?.enemyEvents || []).slice(-eventLimit.value).reverse() : [])
const people=computed(()=>props.combat?.units.filter(row=>row.participated || row.damage || row.healed || row.taken || row.kills) || [])
function finaleName(member){
  const matches=people.value.filter(u=>u.name===member.name && !u.echo)
  const index=matches.findIndex(u=>u.unitId===member.id)
  if(matches.length<2 || index<0)return member.name
  const row=matches[index]
  return member.name+'（'+row.qualityLabel+row.jobLabel+' · '+(index+1)+'）'
}
const rounded=n=>Math.round(n || 0)
const regiment=type=>REGIMENTS[type]?.name || type
const escorts=computed(()=>escortSummary(props.combat))
const itemGroups=computed(()=>itemEventGroups(props.combat))
const chips=computed(()=>chipImpact(props.combat))
const chipExample=computed(()=>bestExample(chips.value))
const itemEventCount=computed(()=>itemGroups.value.reduce((count,group)=>count+group.events.length,0))
const gateSources=computed(()=>gateSourceRows(props.combat?.legacyGate?{gate:props.combat.legacyGate}:props.combat))
const outcomeText=computed(()=>runOutcomeText(props.combat))
const modernLife=computed(()=>props.combat?.lifeVersion===1)
const noFinalIncome=computed(()=>modernLife.value && props.combat?.runOutcome?.status==='victory')
const highlights=computed(()=>deriveReportHighlights(props.combat,{liveEvents:props.liveEvents}))
const shownFormation=computed(()=>props.combat ? FORMATION_BY_ID[props.combat.formation]?.name || '阵型未记录' : props.formation)
const shownTactics=computed(()=>props.combat ? props.combat.tacticsReport || {} : props.tactics)
const signature=computed(()=>shownTactics.value.signature)
const signatureTroop=id=>people.value.find(u=>u.unitId===id)?.name || props.combat.units.find(u=>u.unitId===id)?.name || id
const lifeline=computed(()=>shownTactics.value.lifeline)
const tiedSoldier=computed(()=>people.value.find(row=>row.unitId===lifeline.value?.unitId))
const march=computed(()=>shownTactics.value.march)
const valor=computed(()=>shownTactics.value.valor)
const wingSummary=computed(()=>wingResult(props.combat))
const bellSummary=computed(()=>bellResult(props.combat))
const bellBounty=computed(()=>props.combat?.economy?.gold?.bounty ?? shownTactics.value.bounty)
const focus=computed(()=>props.combat?.formation==='hunt' && shownTactics.value.focus)
const directValue=n=>n>0 && n<.1?'<0.1':Number(n.toFixed(1))
const formationResult=computed(()=>formationRecap(props.combat))
const shownUses=computed(()=>props.combat ? props.combat.fusionUses || {} : props.uses)
const legacyReport=computed(()=>props.combat ? Object.entries(props.combat.regimentReport || {}).map(([type,row])=>({type,label:regiment(type),damage:rounded(row.damage),healed:rounded(row.healed)})) : props.report)
const leaders=computed(()=>reportLeaders(props.combat))
const gateView=computed(()=> {
  const gate=props.combat?.legacyGate || (props.combat?.lifeVersion!==1?props.combat?.gate:null)
  if(!gate) return null
  const battle=gate.battleStart!==null
  return {start:battle?gate.battleStart:gate.start,end:gate.end,battle,
    netLoss:(battle?gate.battleStart:gate.start)-gate.end,
    partitioned:battle && gate.battleDamage!==undefined && gate.battleRepaired!==undefined,
    damage:battle?gate.battleDamage:gate.preparationDamage,repaired:battle?gate.battleRepaired:gate.preparationRepaired}
})
</script>

<template>
  <details :open="expanded" v-if="expanded || combat || report.length || Object.keys(shownUses).length || shownTactics.tolls || shownTactics.interrupts" class="field-report">
    <summary class="key-disclosure"><KeyMark name="order"/>本波战报 · {{ combat?'士兵贡献':'各兵种贡献' }}</summary>
    <template v-if="combat">

      <p v-if="combat.openingBenefits?.length">开局传承 · {{ combat.openingBenefits.join(' ／ ') }}</p>
      <p class="report-overview"><b>{{ combat.result==='lost'?'远征失守':combat.ended?'本波守住':'本波记录' }}</b><span>{{ combat.battleDuration===undefined?'已记录交战':'交战总时长' }} {{ (combat.battleDuration ?? combat.duration).toFixed(1) }} 秒<template v-if="combat.battleDuration===undefined">（旧口径）</template></span><span v-if="combat.enemyForce">编成 {{ combat.enemyForce.regular }} · 鸣钟召来 {{ combat.enemyForce.summoned }} · 分裂幼兽 {{ combat.enemyForce.brood }} · 实际出场 {{ combat.enemyForce.total }}</span><span>剩余军令 {{ rounded(combat.energyLeft) }}</span></p>
      <div class="report-headlines"><span v-if="leaders.hand">最高牌型 <b>{{ leaders.hand }}</b></span>
        <span v-if="leaders.soldier">主要贡献 <b>{{ leaders.soldier.name }}</b> · {{ leaders.soldier.jobLabel }}</span></div>
      <details v-if="signature && SIGNATURES[combat.doctrine]" data-signature-report>
        <summary class="key-disclosure">{{ SIGNATURES[combat.doctrine].name }} · {{ signature.members.filter(m=>m.used).length }}/{{ signature.members.length }} 人发动</summary>
        <p>{{ SIGNATURES[combat.doctrine].cue }}<template v-if="signature.orderId"> · 第 {{ combat.orders.findIndex(o=>o.id===signature.orderId)+1 }} 手</template><template v-if="combat.doctrine==='escape'"> · 保护 {{ signatureTroop(signature.targetId) }}</template></p>
        <p v-for="m in signature.members" :key="m.id">{{ signatureTroop(m.id) }} #{{ m.id.split('-').pop() }} · {{ signatureResult(combat.doctrine,m) }}</p>
      </details>
      <details v-if="shownTactics.finale" data-finale-report>
        <summary class="key-disclosure">{{ FINALE_NAMES[shownTactics.finale.id] }} · {{ shownTactics.finale.price }} 金 · {{ finaleResult(shownTactics.finale) }}</summary>
        <p>末手{{ shownTactics.finale.hand }} · {{ shownTactics.finale.id==='elite'?'临时攻疗与护盾本波有效，经验保留':'仅本波生效' }}<template v-if="shownTactics.finale.id==='rush'"> · 常规治疗保留 {{ shownTactics.finale.healing*100 }}%</template></p>
        <template v-if="shownTactics.finale.id!=='elite'">
          <p v-for="row in shownTactics.finale.members" :key="row.id">{{ finaleName(row) }} ·
            <template v-if="shownTactics.finale.id==='rush'">消耗 {{ row.used }}/{{ shownTactics.finale.strikes }} 次 · 实伤 {{ strikeAmount(row.damage) }} · 破盾 {{ strikeAmount(row.absorbed) }}</template>
            <template v-else>{{ grantedStats(row) || '已达行动间隔下限' }}</template>
          </p>
        </template>
      </details>
      <p v-if="formationResult" class="report-formation" :data-formation="combat.formation">
        <strong>{{ shownFormation }}</strong>
        <span title="按阵型生效时的伤害差计算，以目标当时的生命与护盾之和为限。后续护甲、护旗等效果仍会改变实际扣血。">{{ formationResult.label }} <b>{{ formationResult.value }}</b></span>
        <span>{{ formationResult.note }}</span>
      </p>
      <p v-for="row in escorts" :key="row.id" class="hunt-recap" :data-escort-report="row.itemId">
        <strong>{{ row.label }}</strong><span>{{ row.text }}</span>
      </p>
      <p v-if="wingSummary" class="hunt-recap" data-wing-result>
        <strong>两翼夜袭</strong><span>{{ wingSummary }}</span>
      </p>
      <p v-if="bellSummary" class="hunt-recap" :data-bell-result="combat.tacticsReport.bellFlank.route">
        <strong>鸣钟援军</strong><span>{{ bellSummary }}</span>
      </p>
      <p v-if="shownTactics.lure && combat.lureResult" class="hunt-recap" :data-lure-result="combat.lureResult">
        <strong>响铃诱牌</strong><span>{{ shownTactics.lure.recall ? '越线回引' : '诱向前排' }} · {{ HOSTILE[shownTactics.lure.type].name }} #{{ shownTactics.lure.unitId.split('-').pop() }} · {{ LURE_RESULTS[combat.lureResult] }}</span>
      </p>
      <p v-if="shownTactics.lantern" class="hunt-recap" data-lantern-result>
        <strong>迟暮提灯</strong><span>开场 {{ shownTactics.lantern.eligible }} 人中，{{ shownTactics.lantern.delayed }} 人进入首击延迟 · 每人 {{ shownTactics.lantern.seconds }} 秒</span>
      </p>
      <details v-if="chipExample" class="chip-recap">
        <summary class="key-disclosure">筹码贡献 · {{ chipExample.item }} · {{ chipExample.name }} {{ chipExample.before }} → {{ chipExample.after }} 分</summary>
        <p>每行仅去掉该道具，再与实得分比较。多件道具的分差不相加。</p>
        <p v-for="row in chips" :key="row.index+'-'+row.id" :data-chip-impact="row.id">
          <span>第 {{ row.index+1 }} 手 · {{ row.name }}</span>
          <strong>{{ row.item }}<template v-if="row.quantity>1 && row.id!=='score-ticket'"> ×{{ row.quantity }}</template> +{{ row.delta }} 筹码</strong>
          <span>{{ row.before }} → {{ row.after }} 分<template v-if="row.promotion"> · 达{{ row.promotion }}分线</template></span>
        </p>
      </details>
      <p v-if="march" class="hunt-recap" data-march>
        <strong>{{ march.suit }}K 御驾亲征</strong>
        <span>主将攻击 +{{ march.attack }}<template v-if="march.heal"> · 治疗力 +{{ march.heal }}</template></span>
        <span>{{ march.recipients }} 人各获 {{ march.shield }} 护盾</span>
      </p>
      <p v-if="valor" class="hunt-recap" data-valor>
        <strong>将威 {{ valor.uses }}/{{ valor.orders }} 次</strong>
        <span v-if="!valor.orders">本波主将没有受令</span>
        <template v-else>
          <span>实伤 {{ directValue(valor.damage) }} · 实际自疗 {{ directValue(valor.healed) }}</span>
          <span>已计入主将贡献</span>
        </template>
      </p>
      <p v-if="focus" class="hunt-recap" :data-priority-result="focus.type">
        <strong>优先{{ HOSTILE[focus.type].name }}</strong>
        <span>普攻直击 {{ focus.strikes }} 次 · 其中改换目标 {{ focus.redirected }} 次</span>
        <span>实伤 {{ directValue(focus.damage) }} · 破盾 {{ directValue(focus.absorbed) }}</span>
        <span v-if="focus.intercept" data-intercept>其中铁卫截击 {{ focus.intercept.strikes }} 次 · 远程转攻其他敌人 {{ focus.intercept.diverted }} 次</span>
        <span>实伤已计入士兵贡献，不含追加攻击</span>
      </p>
      <p v-if="lifeline" data-lifeline class="hunt-recap">
        <strong>逃生绳 · {{ tiedSoldier?.name || '受护友军' }}</strong>
        <span v-if="lifeline.shield">半血收绳 · 后撤 {{ rounded(lifeline.retreat) }} · 护盾 +{{ rounded(lifeline.shield) }}</span>
        <span>{{ lifeline.saved ? '致命伤拉回一次' : '未触发致命保护' }}</span>
      </p>
      <TalentContributions :events="combat.talentEvents"/>
      <LifeReport v-if="modernLife" :combat="combat"/>
      <template v-else-if="combat.postWaveLife"><p class="report-caveat">读档后波后生命 · 以下为新规则下的真实补给变化。</p><LifeReport :combat="combat.postWaveLife"/></template>
      <p v-if="gateView" class="report-gate"><b>旧制防线记录（不换算、不重复计入红心生命）</b><span>旧制数值 {{ rounded(gateView.start) }} → {{ rounded(gateView.end) }}</span><span v-if="gateView.partitioned">旧制损失 {{ rounded(gateView.damage) }} · 旧制恢复 {{ rounded(gateView.repaired) }}</span><span v-if="!gateView.partitioned">旧制整波损失 {{ rounded((combat.legacyGate || combat.gate).damage) }} · 恢复 {{ rounded((combat.legacyGate || combat.gate).repaired) }}（含备战）</span></p>
      <p v-if="combat.partial" class="report-caveat">其中记录了 {{ combat.duration.toFixed(1) }} 秒的贡献，早先数据没有分配给个人。</p>
      <p v-if="!modernLife && Math.abs(combat.gate?.untracked || 0)>.01" class="report-caveat">旧制另有 {{ rounded(Math.abs(combat.gate.untracked)) }} 点未分类变化，不计入新生命事件。</p>
      <p v-if="outcomeText" class="report-run-outcome">{{ outcomeText }}</p>
      <p v-if="shownTactics.convoy" data-income-source="convoy">截车赏金 · {{ shownTactics.convoy.name }} <b>+{{ shownTactics.convoy.gold }} 金币</b>（{{ shownTactics.convoy.early ? '提前清场补发' : '战中截获' }}，已单独入账）</p>
      <EconomySummary v-if="combat.ended" :settlement="noFinalIncome?null:combat.economy" :empty-text="noFinalIncome?'终幕直接胜利，不再发放波后收入。':combat.result==='lost'?'本波未守住，没有波后结算收入。':undefined"/>
      <details v-if="highlights.length" class="report-payoffs"><summary class="key-disclosure">关键兑现 · 只读实际记录</summary>
        <p v-for="item in highlights" :key="item.id"><strong>{{ item.label }}</strong><span>{{ item.detail }}</span></p>
        <small>只作归纳，不另加分、不重复计伤害，也不把战团总收益归给单独一手。</small>
      </details>
      <details v-if="gateView" class="report-gate-sources"><summary class="key-disclosure">旧制损失来源</summary><p v-if="gateSources===null" class="report-caveat">这份旧记录没有保存来源分类。</p><p v-else-if="!gateSources.length">旧制没有已记录的损失。</p><p v-for="source in gateSources || []" :key="source.id">{{ source.label }} <b>{{ rounded(source.amount) }}</b></p><small>仅回看旧制事实，不再扣除或恢复当前红心生命。</small></details>
      <details v-if="combat.bookEvents?.length || combat.unplayedBooks?.length" class="report-book"><summary class="key-disclosure">牌谱分支兑现 · {{ combat.bookEvents?.length || 0 }} 手</summary>
        <p v-for="r in combat.bookEvents" :key="r.hand">第 {{ r.hand }} 手 · <b>{{ branchFor(r.key,r.id).name }} Lv.{{ r.level }}</b> · {{ reportBranch(r) }}</p>
        <p v-for="b in combat.unplayedBooks" :key="b.name">{{ b.name }} Lv.{{ b.level }} · 本波未打出该分支牌型。</p>
      </details>
      <details v-if="combat.passiveEvents?.length" class="report-passive-events"><summary class="key-disclosure">构筑被动实际触发 · {{ combat.passiveEvents.length }} 条</summary><ol><li v-for="(event,index) in combat.passiveEvents" :key="event.eventId || index" :data-passive-event="event.id"><strong>{{ Number(event.at || 0).toFixed(1) }} 秒 · {{ BUILD_PASSIVE_BY_ID[event.id]?.name || event.id }} · {{ event.triggered?(event.effective?'已生效':'触发但无收益'):'未触发' }}</strong><p>{{ event.reason }}</p><small>{{ actualEffectText(event.effects) }}</small></li></ol><small>读取原触发记录；最终分与战令的合计结果不重复相加。</small></details>
      <details v-if="combat.enemyEvents?.length" class="enemy-event-report" @toggle="eventsOpen=$event.currentTarget.open"><summary class="key-disclosure">敌军行为 · {{ combat.enemyEvents.length }} 条</summary><p v-for="(e,i) in recentEnemyEvents" :key="i">{{ e.at.toFixed(1) }}秒 · {{ HOSTILE[e.type]?.name }} {{ e.actor }} · {{ behaviorLabels[e.kind] }} {{ e.name || e.target || '' }} {{ e.children?.join('、') }} {{ e.amount==null?'':Number(e.amount.toFixed(1)) }}<template v-if="e.kind==='strike'"> · 护盾吸收 {{ Number(e.absorbed.toFixed(1)) }}{{ e.killed?' · 击倒':'' }}</template></p><button v-if="eventsOpen && eventLimit<combat.enemyEvents.length" class="key-link" @click="eventLimit+=48">查看更早的记录</button></details>
      <details class="soldier-contributions"><summary class="key-disclosure">逐名查看士兵贡献 · {{ people.length }} 名</summary><table class="personal-report">
        <caption>个人贡献 · 伤害与承伤按生命损失计，治疗不计溢出</caption>
        <thead><tr><th scope="col">士兵</th><th scope="col">伤害</th><th scope="col">治疗</th><th scope="col">承伤</th><th scope="col">击杀</th></tr></thead>
        <tbody><tr v-for="row in people" :key="row.unitId">
          <th scope="row"><strong>{{ row.name }}</strong><em v-if="row.echo">镜像</em><small>{{ row.qualityLabel }} · {{ row.jobLabel }}</small><small v-if="row.deaths">本波倒下 · 波末归队</small></th>
          <td>{{ rounded(row.damage) }}</td><td>{{ rounded(row.healed) }}</td><td>{{ rounded(row.taken) }}<small v-if="row.absorbed">盾吸收 {{ rounded(row.absorbed) }}</small></td><td>{{ row.kills }}</td>
        </tr></tbody>
        <tfoot><tr><th scope="row">合计</th><td>{{ rounded(combat.totals.damage) }}</td><td>{{ rounded(combat.totals.healed) }}</td><td>{{ rounded(combat.totals.taken) }}</td><td>{{ combat.totals.kills }}</td></tr></tfoot>
      </table></details>
      <p v-if="!people.length" class="report-caveat">尚无个人战斗记录。</p>
      <div v-if="combat.systems.length" class="system-report"><strong>道具与其他来源</strong><p v-for="row in combat.systems" :key="row.id">{{ row.name }}<span>伤害 {{ rounded(row.damage) }} · 治疗 {{ rounded(row.healed) }} · 击杀 {{ row.kills }}</span></p><small>这些贡献已计入合计，单独保留来源。</small></div>
      <div v-if="combat.majorOrders.length" class="order-report"><strong>主要战令</strong><p v-for="order in combat.majorOrders" :key="order.key+'/'+order.target+'/'+order.secondary">{{ order.name }} → {{ regiment(order.target) }}<template v-if="order.secondary"> / {{ regiment(order.secondary) }}</template><span>×{{ order.count }} · 消耗 {{ order.cost }} 军令</span></p><small>含战前出牌；免费加购的出牌按实际军令消耗计。</small></div>
      <details class="report-item-events"><summary class="key-disclosure">本波计分与搭档事件 <small v-if="itemGroups.length">· {{ itemEventCount }} 条</small></summary><p v-if="!combat.itemEvents" class="report-caveat">这份旧记录没有保存道具事件。</p><p v-else-if="!itemGroups.length">本波尚无道具事件记录。</p><div v-for="group in itemGroups" :key="group.id" class="report-item-group" :data-item-history="group.id"><strong>{{ group.name }}</strong><span>触发 {{ group.triggers }} 次 · 产生收益 {{ group.effective }} 次</span><p>{{ actualEffectText(group.effects) }}</p><details class="report-item-timeline"><summary class="key-disclosure">查看 {{ group.events.length }} 条条件与实际结果</summary><ol><li v-for="event in group.events" :key="event.index"><b>{{ event.phase==='ready'?(event.orderOrdinal===null?'战前':'本局第 '+event.orderOrdinal+' 手（战前）'):event.at.toFixed(1)+' 秒' }} · {{ event.triggered?(event.effective?'生效':'触发但无收益'):'未触发' }}</b><p>{{ event.reason }}</p><small>{{ actualEffectText(event.effects) }}</small></li></ol></details></div><small v-if="itemGroups.length">这里的伤害与治疗已包含在上方贡献统计中。</small></details>
    </template>
    <p v-if="!formationResult || shownTactics.interrupts || shownTactics.tolls || bellBounty" class="report-skills">
      <template v-if="!formationResult">
        <strong>{{ shownFormation }}</strong>
        <span v-if="shownTactics.prevented">减免 {{ Math.round(shownTactics.prevented) }} 伤害</span>
        <span v-if="shownTactics.extraDamage">集火追加 {{ Math.round(shownTactics.extraDamage) }} 伤害</span>
      </template>
      <span v-if="shownTactics.interrupts">战令止钟 {{ shownTactics.interrupts }} 次</span>
      <span v-if="bellBounty" data-bell-bounty>止钟赏金 +{{ bellBounty }} 金币</span>
      <span v-if="shownTactics.tolls">{{ modernLife?'鸣钟召唤记录':'旧制钟击记录' }} {{ shownTactics.tolls }} 次<template v-if="!modernLife"> · 旧制损失 {{ shownTactics.gateDamage }}</template></span>
    </p>
    <table v-if="!combat">
      <thead><tr><th>兵种</th><th>直接伤害</th><th>有效治疗</th></tr></thead>
      <tbody><tr v-for="row in legacyReport" :key="row.type"><th>{{ row.label }}</th><td>{{ row.damage }}</td><td>{{ row.healed }}</td></tr></tbody>
    </table>
    <details v-else-if="combat.partial && legacyReport.length" class="legacy-report"><summary class="key-disclosure">旧记录的兵种汇总</summary><table><thead><tr><th>兵种</th><th>直接伤害</th><th>有效治疗</th></tr></thead><tbody><tr v-for="row in legacyReport" :key="row.type"><th>{{ row.label }}</th><td>{{ row.damage }}</td><td>{{ row.healed }}</td></tr></tbody></table></details>
    <div v-if="Object.keys(shownUses).length" class="report-skills"><strong>融合战技</strong><span v-for="(count, id) in shownUses" :key="id">{{ FUSION_BY_ID[id]?.skill || id }} × {{ count }}</span></div>
  </details>
</template>

<style scoped>
.chip-recap{margin:8px 0;color:var(--ui-paper);font:14px/1.5 var(--ui-body);font-variant-numeric:tabular-nums}
.chip-recap p{display:flex;flex-wrap:wrap;gap:4px 16px;margin:6px 0}
.chip-recap p:first-of-type{color:var(--ui-muted)}
.chip-recap strong{color:var(--ui-mint)}
.report-formation{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;margin:8px 0;line-height:1.5}
.report-formation strong{color:var(--ui-gold)}.report-formation b{font-variant-numeric:tabular-nums;color:var(--ui-paper)}
.report-formation span:last-child{color:var(--ui-muted)}
.report-overview{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font-size:12px}
.report-gate{font-size:12px;line-height:1.7}.report-gate span{display:block;color:#b1adbd}
.report-caveat{font-size:11px;line-height:1.6;color:#d8bd8f}
.personal-report{width:100%;table-layout:fixed}.personal-report caption{text-align:left;font-size:10px;line-height:1.6;color:#aaa6b7;padding-bottom:7px}.personal-report th:first-child{width:36%}.personal-report th,.personal-report td{padding:8px 4px;font-size:11px;text-align:right;vertical-align:top}.personal-report th:first-child{text-align:left}.personal-report th strong{display:block;font-size:12px;overflow-wrap:anywhere}.personal-report small{display:block;font-size:9px;font-weight:normal;color:#b4aebf;line-height:1.5}.personal-report em{font-size:9px;color:#bba6e8;font-style:normal}.personal-report tfoot{border-top:1px solid #655a70}
.system-report,.order-report{margin:12px 0;padding-top:9px;border-top:1px solid #51465d;font-size:11px}.system-report p,.order-report p{margin:6px 0;line-height:1.6}.system-report span,.order-report span{display:block;color:#c5b7a3}.system-report>small,.order-report>small{color:#aaa6b6;line-height:1.6}.legacy-report{font-size:11px}
.report-gate-sources,.report-item-events{margin:9px 0;font-size:11px;line-height:1.6}.report-gate-sources>p{display:flex;gap:8px;justify-content:space-between;margin:4px 0}.report-gate-sources>small,.report-item-events>small{color:#aaa6b6}.report-run-outcome{font-size:11px;color:#e2c79c}.report-item-group{border-top:1px solid #51465d;padding:8px 0}.report-item-group>span{display:block;color:#bfb0c7}.report-item-group>p{color:#e2c79c;margin:3px 0}.report-item-timeline ol{padding-left:18px;margin:5px 0}.report-item-timeline li{margin:5px 0 9px;overflow-wrap:anywhere}.report-item-timeline p{margin:3px 0}.report-item-timeline small{color:#d9c6aa}
.report-payoffs{margin:10px 0;padding:8px 10px;border-left:2px solid #b69662;background:#302638;font-size:11px;line-height:1.6}.report-payoffs p{margin:7px 0}.report-payoffs strong,.report-payoffs span{display:block}.report-payoffs strong{color:#e5c18a}.report-payoffs span{color:#e7dccb}.report-payoffs>small{color:#baadc7}
</style>
