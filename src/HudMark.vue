<script setup>
import {hudMarks,hudPath} from './combatHud.js'
const paths=Object.fromEntries(Object.entries(hudMarks).map(([name,rows])=>[name,hudPath(rows)]))
defineProps({name:{type:String,required:true}})
</script>
<template><svg class="hud-mark" aria-hidden="true" viewBox="0 0 9 8" shape-rendering="crispEdges"><path :d="paths[name]" fill="currentColor"/></svg></template>
