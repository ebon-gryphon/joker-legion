<script setup>
import {computed} from 'vue'
import {displayName} from './soldierIdentity.js'
import {gradeOf} from './quality.js'
import {professionName} from './professionFusion.js'
import {getSpriteFrame} from './spriteAtlas.js'
import {veteranLevel} from './training.js'
import PixelSprite from './PixelSprite.vue'

const props=defineProps({leader:Object, donor:Object, result:Object, showPair:{type:Boolean,default:true}})
const after=computed(()=>({...props.leader,...props.result}))
const changes=computed(()=>[
  ['经验',props.leader.trainingXp,after.value.trainingXp],
  ['历练',veteranLevel(props.leader.trainingXp),veteranLevel(after.value.trainingXp)],
  ['攻击',props.leader.atk,after.value.atk],['生命',props.leader.maxHp,after.value.maxHp],
  ...(after.value.heal || props.leader.heal?[['治疗',props.leader.heal,after.value.heal]]:[]),
])
</script>
<template>
  <div class="forge-outlook">
    <div v-if="showPair" class="muster-equation">
      <template v-for="([role,u],i) in [['保留主兵',leader],['消耗材料',donor],['融合结果',after]]" :key="role">
        <span v-if="i" aria-hidden="true" class="equation-sign">{{ i===1?'＋':'→' }}</span>
        <div class="portrait-entry" :data-role="i">
          <PixelSprite v-bind="getSpriteFrame(u)"/>
          <div><small>{{ role }}</small><strong>{{ displayName(u) }}</strong><span>{{ gradeOf(u).name }} · {{ professionName(u) }} · {{ u.level }}★</span></div>
        </div>
      </template>
    </div>
    <dl class="outcome-deltas"><div v-for="[label,before,next] in changes" :key="label">
      <dt>{{ label }}</dt><dd>{{ before ?? 0 }} <span>→</span> <b>{{ next ?? 0 }}</b></dd>
    </div></dl>
  </div>
</template>
