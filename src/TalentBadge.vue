<script setup>
import {TALENTS} from './talents.js'
import KeyMark from './KeyMark.vue'
defineProps({id:String,level:[Number,String]})
const stamp={strike:'enemies',flank:'enemies',tempo:'time',aid:'allies',self:'allies',bless:'order',ward:'order',cover:'order'}
</script>
<template><span class="talent-badge"><KeyMark :name="stamp[TALENTS[id].action]"/><b>{{ TALENTS[id].name }}</b><span v-if="level" class="talent-level">Lv.{{ level }}</span></span></template>
