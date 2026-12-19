<script setup>
import { VETERAN_MARKS } from './training.js'
import { FINALE, rushRule } from './finale.js'
import {FUSION_PRICES,FUSION_COST} from './forge.js'
import {MUSTER_GROWTH as growth} from './campaignRules.js'
import {CAPTAIN} from './captainOrders.js'
import {BELL_FLANK,WING_RAID} from './wingRaid.js'
import KeyMark from './KeyMark.vue'
import TutorialCoach from './TutorialCoach.vue'
import {computed,ref} from 'vue'
import {FIELD_LESSONS,lessonView} from './onboarding.js'
const props=defineProps({game:{type:Object,required:true}})
const emit = defineEmits(['close','book','replay'])
const topics=Object.keys(FIELD_LESSONS),page=ref(-1)
const topic=computed(()=>lessonView(props.game,topics[page.value]))
function replay(){page.value=0;emit('replay')}
</script>

<template>
  <button class="modal-close key-close" aria-label="关闭玩法指南" @click="emit('close')"><KeyMark name="close"/></button>
  <h2 id="help-title">怎样带军团出战</h2>
  <button v-if="!topic" class="secondary-button key-ink" data-guide-replay @click="replay">重新查看新手引导</button>
  <TutorialCoach v-else :game="game" :lesson="topic" :review-label="'新手引导 · '+(page+1)+' / '+topics.length" aria-label="重新查看新手引导">
    <template #actions><button class="secondary-button key-ink" :disabled="page===0" @click="page--">上一条</button>
      <button class="secondary-button key-ink" @click="page=page+1<topics.length?page+1:-1">{{ page+1<topics.length?'下一条':'收起引导' }}</button></template>
  </TutorialCoach>
  <div class="help-grid">
    <details class="ui-card manual-topic"><summary class="key-disclosure">末手与压轴战术</summary>
      <p>第 {{ FINALE.fromWave }} 波起，打牌后可花 {{ FINALE.price }} 金选一项战术并出战，仅本波生效。普通出战可留金。若有假旗，另留押金。</p>
      <p>精兵 · 给一名二星或稀有以上的专职兵加 {{ FINALE.elitePower*100 }}% 攻疗与生命上限 {{ FINALE.eliteShield*100 }}% 的护盾。本人击杀敌军或用护盾挡下伤害，并存活守住本波，额外获得 {{ FINALE.eliteXp }} 经验。每波只奖一次，含归队经验最多累积 999，历练成长保留。</p>
      <p>主将达到 {{ VETERAN_MARKS.at(-1) }} 经验后，历练等级封顶，属性仍可缓慢增长。满编时可点「试算集训」比较培养其他队友的收益。缺治疗时，可让后排队友兼修牧师，保留主将的专职资格。</p>
      <p>重奏 · 本波不加购出牌，用已研习的牌型收尾。将主令数值再传给全军，二级 ×{{ FINALE.reprise[2] }}，三级 ×{{ FINALE.reprise[3] }}。不再征兵或重复触发分支技能和道具。</p>
      <p>快攻 · 末手至少一张计分黑牌。每名士兵从首次普攻开始补击，次数为计分黑牌数加一（最多 {{ FINALE.maxBlack+1 }} 次），本波常规治疗保留 {{ FINALE.healing*100 }}%。{{ rushRule }}</p>
    </details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">换人接令与猎手追击</summary>
      <p>护卫阵中，单名铁卫可以自守。多名铁卫需至少一名没有副职的铁卫带队。全员兼修时，把对子留作最后一手，给铁卫列盾也能获得直击减伤。若再打其他牌，原有护盾仍在，阵型减伤失效。开战后带队者倒下不影响本波减伤。</p>
      <p>满编后用「替换上阵」补进原本缺少的战团，可以把本手主令改派给新兵。原受令战团会失去本手主令，复令不动。比如三条换进首名游侠，改派集火后他就能使用已研习的齐射或狙杀。</p>
      <p>军议选猎手阵，可让游侠和术士在本波追击一种来敌。途中会放过近敌，也可能脱离保护。目标全灭后恢复自动选敌。换阵或进入下一波清除指定。副职不改变士兵的主战团。</p>
      <p>指定猎巫刺客时，专职铁卫主动迎击，游侠与术士优先攻击其他敌人。铁卫会离开原位，刺客仍会追击原目标。若专职铁卫全部倒下，远程再接手追击。</p>
    </details>
    <details class="ui-card manual-topic" open><summary class="key-disclosure">先打一手牌</summary><p>每波起手八张，自选一至五张。按「提示」才会选牌。每手招一名对应兵种，计分越高，品级保底越高。高牌也有机会出传说。</p></details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">把军令用在出战前</summary><p>战前有三次出牌机会，第一次加购花四金。最多上阵五人。开战时两军整队入场，自动交锋。无尽第十三波起面对 12 至 16 名混编精英，新兵与训练的波次成长逐渐放缓。</p></details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">养一位主将</summary>
      <p>点兵可立为主将并上锁。拖副手到主将身上，出现传授提示后松手。传授或存活守波各记一次，累计两次升二星，五次升三星。每次晋升增加 {{ CAPTAIN.starHealth }} 生命、{{ CAPTAIN.starPower }} 攻击，有治疗能力的主将另加 {{ CAPTAIN.starPower }} 治疗力。</p>
      <p>{{ CAPTAIN.marchXp }} 经验解锁亲征。让 K 参与计分，并把本手战令或复令给主将所在战团，每波可发动一次。主将攻疗提高 {{ CAPTAIN.power*100 }}%，全军获得护盾。</p>
      <p>{{ CAPTAIN.valorXp }} 经验解锁将威。主将本波每受一手战令获得一次机会，每第三次行动若附近有敌军，就消耗一次，攻击至多 {{ CAPTAIN.valorTargets }} 人并自疗。机会不跨波。</p>
    </details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">吞噬与品质融合</summary><p>新兵按品质获得 1 至 5 个随机特技。融合时可继承一项，同名升一级，最高 Lv.3。职业特技需要同体系；满槽可替换，点兵详情可遗忘。经验单独结算。参战归营获得 1 经验。拖副手给另一名士兵可继承经验，跨职业还能习得传承技。异职融合按新增的上阵双职兵计费。第 1 至第 {{ FUSION_PRICES.length }} 名依次需 {{ FUSION_PRICES.join('、') }} 金。主兵已有副职或消耗上阵双职材料时，仍付 {{ FUSION_COST }} 金。主兵保留身份、星级、射程、移速与行动间隔。首个副职随主兵出手，合入 {{ growth.firstPartner*100 }}% 永久基础属性。后续新职业学传承技，合入 {{ growth.newLesson*100 }}%。重复职业合入 {{ Number((growth.knownJob*100).toFixed(2)) }}%，无尽后段按预览递减。</p><p><b>满编融合看领牌。</b>领牌是计分牌中点数最高的一张，同点先选者优先，出牌前可切换。队中已有另一名双职兵时，给新任或现任双职主兵做异职融合或同职升星，领牌须匹配主兵战团（♠铁卫、♥牧师、♣游侠、♦术士）才能并入材料基础属性。花色不符仍保留经验、历练成长、职业能力与特技选择。品质融合、工坊老兵与收编枪兵不受影响。</p><p>满编免费集训只提高历练属性（×{{ growth.trainingFactor }}），不学特技。同职业仍可吞噬培养，或在工坊同星合编升星。两名传说直接拖合可得神话，两名神话可得棱彩。工坊的「品质融合」可预览结果，满编时招来的传说也可在候补席互融。</p><p><b>险境 · 第 {{ growth.veteranFrom }} 波起。</b>满编出牌时，先选受令战团，再决定培养谁。主令和替嗓复令都算受令。受令者集训的历练属性 ×{{ growth.trainingFactor }}，同职升星并入 {{ growth.promoteShare*100 }}% 材料属性。其他战团分别为 ×{{ growth.offOrderFactor }} 和 {{ growth.offOrderShare*100 }}%。经验和星级不打折。原有领牌限制和无尽递减仍生效。工坊、收编与升品不受此限制。</p></details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">红心是玩家生命</summary><p>标准以 12 生命开局，险境为 8。每名普通敌人突破或超时残留损失 1 生命。降到 0 仍可继续，但不能再放入任何敌人；0 生命时再漏一名才结束远征。首领突破或超时仍存活会直接结束远征。</p></details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">逛小丑商店</summary><p>每批三个货位，购买与刷新消耗蓝水晶，出售返还蓝水晶。金币用于加购、换牌、改印、研习与职业融合。独有搭档每种一件，叠层道具按件累加，消耗品每次触发只用一件。</p>
      <p>试牌用上波的计分牌、出牌顺序和当手分数加成，配上当前牌谱与库存。看多买一件或升一级能否跨过品质分线。优先展示能跨线的例子。下一波会重新抽牌，临时加分也可能到期。</p>
      <p>战报的「筹码贡献」会逐件列出拿掉该道具的分数和实际牌分。荆棘圣杯反击受疗者周围的敌人，迟暮提灯等敌人靠近且能普攻时才开始延迟。</p>
    </details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">战后怎样归队</summary><p>只要本波守住，倒下的正式士兵也会满血归队，保留经验、星级和融合职业。标准远征前十一波先免费三选一，再进入商店，第十二波直接胜利。无尽挑战每次守波都有三选一与商店，可在战后主动归营。</p></details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">进化高牌、对子与三条</summary><p>守波后在随军手册研习。升到二级时选择一个分支，三级强化同一分支。可在计分明细预览本手效果，在波后战报查看实际收益。旧牌谱可在随军手册免费补选一次。</p></details>
    <details class="ui-card manual-topic"><summary class="key-disclosure">积累本局构筑</summary><p>36 项补给中包括 12 项唯一构筑被动。按完整合法池权重抽取三项，不保证每个方向各有一项。被动可改变连打牌型、军令返还、战团能力、主将与融合培养；手册和战报只展示实际获得的被动与触发记录。</p></details>
  </div>
  <div class="hand-rules"><p>标准远征共十二波，无尽每过六波再遇首领。两种模式均在第六波迎战无冕之王，第十二波迎战缀命皇后。前两波按战前单手最高分截车。40 分取轻车，100 分取重车。提前清场照领达标车辆的赏金。鸣钟使会召唤可被击退的流寇援军，战前打过对子或更高牌型可自动打断首次召唤。</p>
    <p>第 {{ WING_RAID.from }}–{{ WING_RAID.through }} 波，夜翼至少 {{ WING_RAID.minimum }} 只就会分袭护卫阵两侧。险境第 {{ WING_RAID.veteranFrom }}–{{ WING_RAID.through }} 波只需 {{ WING_RAID.veteranMinimum }} 只。出战前可换阵，或用对子收尾给铁卫列盾，替嗓的副令也有效。</p>
    <p>第 {{ BELL_FLANK.from }}–{{ BELL_FLANK.through }} 波，鸣钟援军交替从上下两翼突进。想让援军走正面，可在任意阵型打出一手至少 {{ BELL_FLANK.threshold }} 分的牌，或以护卫阵出战，最后一手用对子为铁卫列盾。单手得分不累加，高分不会改变夜翼路线。两种打法都不能取消后续召唤。</p>
    <button class="secondary-button key-ink" @click="emit('book')"><KeyMark name="book"/>查看十二种牌型</button></div>
  <button class="gold-button key-command" @click="emit('close')"><KeyMark name="return"/>回到军团</button>
</template>
