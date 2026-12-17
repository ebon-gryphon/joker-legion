<script setup>
import {BOOK_BRANCHES} from './orderBranches.js'
defineProps({hand:String,level:Number,selected:String})
defineEmits(['select'])
</script>
<template>
  <div class="book-branch-cards" role="group" aria-label="选择牌谱分支">
    <button v-for="b in BOOK_BRANCHES[hand]" :key="b.id" type="button" class="key-ticket"
      :data-book-branch="b.id" :aria-pressed="selected===b.id" @click="$emit('select',selected===b.id?null:b.id)">
      <b>{{ b.name }} · Lv.{{ level }}</b><span>{{ b.describe(b.values[level-2]) }}</span>
    </button>
  </div>
</template>
<style scoped>
.book-branch-cards{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.book-branch-cards button{min-width:0;text-align:left;padding:8px 12px;color:var(--corps-paper);line-height:1.45}
.book-branch-cards span{display:block;font-size:14px}.book-branch-cards b{font:700 16px/1.5 var(--serif)}
.book-branch-cards button[aria-pressed=true]{background:#4c2d38;outline:2px solid var(--corps-brass);outline-offset:-2px}
</style>
