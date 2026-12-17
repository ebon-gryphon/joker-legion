import { isBoss } from './bossRules.js'
import {BELL_FLANK,WING_RAID} from './wingRaid.js'
import { BELL_WINDUP, EXTRA_BELL_DELAY, BELL_INTERVAL } from './tactics.js'
// The king uses the original royal atlas; the queen has a separate authored pose sheet.
export const ENEMY_CATALOG = {
  banner: {atlas:'hostile-company',frame:0,width:65,height:72,role:'后排护旗',wave:4,attack:'半径120内的其他普通敌军减伤25%，多个光环只计一次。',counter:'用游侠、术士或刺客优先击倒持旗者。'},
  hunter: {atlas:'hostile-company',frame:1,width:62,height:48,role:'追击后排',wave:7,attack:'依次追击牧师、游侠、术士，最后选择铁卫。攻击前三类目标增伤25%。',counter:'给被追者列盾，或在猎手阵指定刺客，让专职铁卫迎击。'},
  splitter: {atlas:'hostile-company',frame:2,width:66,height:48,role:'击杀分裂',wave:5,attack:'母体被击杀后在原地分裂，最多生成两只幼兽，各继承35%基础攻血。',counter:'把范围攻击留到分裂后，同时处理幼兽。'},
  brood: {atlas:'hostile-company',frame:2,width:34,height:25,role:'分裂子代',wave:5,attack:'每只幼兽可独立作战、被击杀，突破损失1生命。',counter:'用溅射清理聚集的幼兽。'},
  cantor: {atlas:'hostile-company',frame:3,width:61,height:65,role:'后排治疗',wave:9,attack:'每4.5秒准备治疗，蓄力1.5秒，为最多两名其他伤员各恢复8%最大生命。',counter:'看连线集火，蓄力中击杀祭司即可阻断治疗。'},
  raider: { frame: 0, width: 51, height: 51, role: '近战突进', wave: 1,
    attack: '流寇要走到跟前才能挥斧。一个人威胁有限，成群突破防线时很难收拾。', counter: '先招黑桃铁卫挡住去路，让后排安心输出。' },
  bat: { frame: 1, width: 61, height: 36, role: '快速近战', wave: 2,
    attack: `第 ${WING_RAID.from} 至 ${WING_RAID.through} 波至少 ${WING_RAID.minimum} 只夜翼时，护卫阵两翼各有一只直飞。险境第 ${WING_RAID.veteranFrom} 至 ${WING_RAID.through} 波只需 ${WING_RAID.veteranMinimum} 只。无尽第 13 波起，所有夜翼沿两翼直飞，遇到同侧近身守军才停下交锋。`, counter: '第 7 至 11 波可用末手对子给铁卫列盾，或换阵封翼。也可让近战贴边阻截，远程提前射击。' },
  archer: { frame: 2, width: 57, height: 54, role: '后排射击', wave: 2,
    attack: '暗弓手进入射程就停步放箭。前排交战越久，它能射出的箭就越多。', counter: '用猎手阵，让游侠和术士优先攻击射程内的敌方后排。' },
  brute: { frame: 3, width: 71, height: 68, role: '近身溅射', wave: 1,
    attack: '重锤落下时，目标身边最多两名战友也会受伤。碎盾巨兵走得慢，普通敌兵中只有鸣钟使比它更耐打。', counter: '用散兵阵减少溅射，趁巨兵走近前让远程多打几轮。' },
  warlock: { frame: 4, width: 57, height: 58, role: '远程溅射', wave: 4,
    attack: '猩红术士的施法距离比暗弓手更远。法术击中一人，也会波及附近最多两名战友。', counter: '远程兵多时用猎手阵集火。前排容易成片倒下时，散兵阵能减轻溅射。' },
  bellkeeper: { frame: 5, width: 62, height: 61, role: '鸣钟召唤援军', wave: 3,
    attack: `首名蓄力 ${BELL_WINDUP} 秒，其余各 ${BELL_WINDUP+EXTRA_BELL_DELAY} 秒。每次鸣钟从右侧召来一名流寇，可被击退，突破或超时扣生命。鸣钟或被打断后，隔 ${BELL_INTERVAL} 秒再试。`, counter: `战前打出对子或更高牌型可打断首次召唤。用猎手阵优先击倒鸣钟使。第 ${BELL_FLANK.from}–${BELL_FLANK.through} 波援军交替绕翼。单手达到 ${BELL_FLANK.threshold} 分，或护卫阵末手对子给铁卫，可迫使援军走正面。` },
  boss: { frame: 6, width: 101, height: 91, role: '中期首领 · 前后排轰击', wave: 6, boss:true,
    attack: '猩红轰击先标记前线，三秒后命中该区域。半血后转为破阵轰击，标记后排并推迟被命中者的下次行动。首领突破或限时未击败会直接结束远征。', counter: '出战前分散站位，用对子给前排或治疗者列盾。散兵阵可减少轰击伤害。第六波击败他后继续第七波。' },
  finalBoss: { atlas:'queen-motion', frame: 0, width: 108, height: 98, role: '最终首领 · 裁决与全军震荡', wave: 12, boss:true,
    attack: '断线裁决标记战力最高者，3.2 秒后打击落点。王庭震荡蓄力四秒后攻击全军，半血后伤害提升 20%。突破或超时会直接失守。', counter: '出战前分散站位，给战力最高者所在的战团列盾。震荡蓄力期间首领损失最大生命的 8% 即被打断。未打断时带盾者额外减伤 50%，散兵阵也能减伤。' },
}
export const KING_ENRAGED_FRAME = 7
export function enemyFrame(type, enraged = false) {
  if(type==='finalBoss')return 0
  return isBoss(type) && enraged ? KING_ENRAGED_FRAME : ENEMY_CATALOG[type]?.frame ?? 0
}
