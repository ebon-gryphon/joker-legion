<script setup>
import { championProgress } from "./training.js"
import { CAPTAIN } from './captainOrders.js'
import {displayName} from './soldierIdentity.js'
import { jobOf } from './recruitment.js'
import {computed,onBeforeUnmount,ref,watch} from 'vue'
import DraggedSoldier from './DraggedSoldier.vue'
import SoldierSheet from './SoldierSheet.vue'
import PixelSprite from './PixelSprite.vue'
import {getSpriteFrame} from './spriteAtlas.js'
import {drillPreview,FIELD_LIMIT} from './engine.js'
import {ORDER_BOOK} from './orders.js'
import {gradeOf} from './quality.js'

const props = defineProps({game:Object})
const emit = defineEmits(['drill','champion','lock','forget'])
const selected = ref(''), hover = ref(''), drag = ref(null)
const chosen = computed(()=>props.game.allies.find(u=>u.id===selected.value))
const lifted = computed(()=>drag.value?.moving && props.game.allies.find(u=>u.id===drag.value.id))
const staged = computed(()=>lifted.value && drillPreview(props.game,lifted.value.id,hover.value))
const members = computed(()=>props.game.allies.filter(u=>u.hp>0))
const milestones = [CAPTAIN.marchXp+'经验后，K计分并受令可亲征',CAPTAIN.valorXp+'经验后，每受一令可用一次将威','受令可用将威 · K计分并受令可亲征']
const title = u=>jobOf(u).name
watch(()=>[props.game.wave, members.value.some(u=>u.id===selected.value)],()=>{ if(!chosen.value) selected.value='' })
function pointed(e) { return document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-soldier]')?.dataset.soldier || '' }
let tracking
function down(e,id) {
  if (!e.isPrimary || e.button!==0) return
  drag.value={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moving:false,
    touch:e.pointerType==='touch',grip:{width:64,height:72,x:.5,y:.56}}
  tracking?.abort()
  tracking=new AbortController()
  const options={signal:tracking.signal}
  window.addEventListener('pointermove',move,options)
  window.addEventListener('pointerup',up,options)
  window.addEventListener('pointercancel',cancel,options)
  window.addEventListener('blur',cancel,options)
  e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e) {
  const d=drag.value
  if(!d || d.pointer!==e.pointerId || Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<5 && !d.moving) return
  d.moving=true; d.x=e.clientX; d.y=e.clientY
  hover.value=pointed(e)
}
function cancel() { tracking?.abort(); drag.value=null; hover.value='' }
onBeforeUnmount(cancel)
function up(e) {
  const d=drag.value
  if (!d || d.pointer!==e.pointerId) return
  if(d.moving && drillPreview(props.game,d.id,pointed(e))) {
    const target=pointed(e)
    emit('drill',d.id,target)
    selected.value=target
  } else if(!d.moving) selected.value=selected.value===d.id?'':d.id
  cancel()
}
</script>
<template>
  <section class="squad-line" aria-label="整编兵位" v-if="members.length || game.champion">
    <DraggedSoldier v-if="lifted" :unit="lifted" :drag="drag"
      :hint="lifted.locked?'已锁定':staged?staged.text+' · 松手预览':''"/>
    <div class="squad-slots">
      <button v-for="u in members" :key="u.id" type="button" class="squad-token key-face" :data-soldier="u.id" :data-lifted="drag?.moving && drag.id===u.id" :data-chosen="selected===u.id" :data-over="hover===u.id && staged ? 'yes':''" :style="{'--ink':u.color}"
        :aria-pressed="selected===u.id" :aria-label="displayName(u)+'，'+title(u)+'，'+u.level+'星，'+gradeOf(u).name+(u.locked?'，已锁定，':'，')+(u.trainingXp||0)+'经验'"
        :title="displayName(u)+' · '+gradeOf(u).name+(u.locked?' · 已锁定':'')+' · '+jobOf(u).text" @pointerdown="down($event,u.id)" @keydown.esc="cancel" @click="e=>{if(e.detail===0) selected=u.id}">
        <PixelSprite v-bind="getSpriteFrame(u)"/>
        <i v-if="u.locked" class="soldier-padlock" aria-hidden="true"></i><span><strong>{{ u.id===game.champion?.unitId?'♛ ':'' }}{{ displayName(u) }}</strong><small>{{ title(u) }} · {{ u.suit }}{{ u.rank }} · {{ '★'.repeat(u.level) }}</small></span>
      </button>
      <i v-for="n in Math.max(0,FIELD_LIMIT-members.length)" :key="'slot'+n" class="vacancy" aria-hidden="true">◇</i>
    </div>
    <div class="squad-instruction" aria-live="polite">
      <template v-if="chosen">
        <small v-if="chosen.id===game.champion?.unitId">{{ milestones[chosen.trainingXp<CAPTAIN.marchXp?0:chosen.trainingXp<CAPTAIN.valorXp?1:2] }}</small>
        <small v-if="!chosen.locked">选择接收者后可预览融合经验、属性与材料消耗。</small>
        <details v-if="members.length>1 && !chosen.locked" class="bench-receivers">
          <summary class="key-disclosure">消耗此兵 · 选择接收者</summary>
          <button v-for="u in members.filter(m=>m.id!==chosen.id)" :key="u.id" class="key-ink" :disabled="!drillPreview(game,chosen.id,u.id)"
            :title="drillPreview(game,chosen.id,u.id)?.text" @click="emit('drill',chosen.id,u.id)">{{ displayName(u) }} · #{{ u.id.split('-').pop() }}</button>
        </details>
      </template>
      <span v-else-if="game.champion">主将 {{ game.champion.pattern ? ORDER_BOOK[game.champion.pattern].name : game.champion.slot }} · {{ game.champion.xp }}经验 · {{ game.champion.unitId ? championProgress(game.champion) : (game.champion.pattern?'再打此牌型即可归队':'让本命牌计分可归队') }}</span>
      <span v-else>拖副手给目标传授经验与职业传承技；两名传说可融合为神话 · 点兵可锁定或立主将</span>
    </div>
    <SoldierSheet :game="game" v-if="chosen" :unit="chosen" :champion="game.champion" @forget="(...args)=>emit('forget',...args)" @lock="id=>emit('lock',id)" @champion="id=>emit('champion',id)"/>
  </section>
</template>
<style scoped>
.squad-token[data-lifted=true] .pixel-sprite{visibility:hidden}
.squad-line{background:linear-gradient(100deg,#292239,#211c2d 70%);border-left:3px solid #c6a16d;padding:5px 8px;color:#eee0c5}
.squad-slots{display:flex;gap:5px;align-items:stretch}.squad-token,.vacancy{flex:1;max-width:130px;min-width:0}
.squad-token{display:flex;gap:3px;align-items:center;text-align:left;cursor:grab;touch-action:none;user-select:none;color:#f2e7d5;background:linear-gradient(125deg,#363044,#201e2a);border:1px solid var(--ink);border-radius:1px 6px 1px 4px;padding:1px 3px;min-height:32px}
.squad-token{position:relative}.soldier-padlock{position:absolute;top:2px;right:3px;width:9px;height:7px;background:#ffda8c;border:1px solid #413342;border-radius:1px}.soldier-padlock::before{content:'';position:absolute;width:5px;height:4px;border:1px solid #ffd88c;border-bottom:0;border-radius:3px 3px 0 0;left:0;top:-5px}.soldier-padlock::after{content:'';position:absolute;left:3px;top:2px;width:1px;height:3px;background:#493337}
.squad-token[data-chosen=true],.squad-token[data-over=yes]{outline:2px solid #f3ce84;outline-offset:-2px;background:#57432e}.squad-token .pixel-sprite{width:28px;height:30px;flex:none}.squad-token span{min-width:0}.squad-token strong,.squad-token small{display:block;white-space:nowrap}.squad-token strong{font-size:11px;overflow:hidden;text-overflow:ellipsis;max-width:100%}.squad-token small,.squad-instruction{font-size:10px;color:#d4c4b2}
.vacancy{display:grid;place-items:center;border:1px dashed #675a71;color:#a18ca4;font-style:normal}.squad-instruction{min-height:17px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:3px}.squad-instruction button,.squad-instruction select{font:inherit;color:#f7dfae;background:#38303f;border:1px solid #9a805b;padding:2px 6px}.squad-instruction b{color:#ffdb8d}
@media(max-width:600px){.squad-token{display:grid;justify-items:center;gap:0}.squad-token .pixel-sprite{width:23px;height:23px}.squad-token span{text-align:center}.squad-token small{font-size:9px}.squad-slots{gap:2px}}
</style>
