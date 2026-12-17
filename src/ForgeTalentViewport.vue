<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const viewport = ref(null)
const list = ref(null)
const overflowing = ref(false)
const moreBelow = ref(false)
let observer

function updateCue() {
  const area = viewport.value
  // The cue has its own row. Compare with the space available without that row
  // so collapsing a replacement preview can also remove the reserved space.
  overflowing.value = area.clientHeight > 0 && list.value.offsetHeight > area.parentElement.clientHeight + 1
  moreBelow.value = overflowing.value && area.scrollTop + area.clientHeight < area.scrollHeight - 1
}
onMounted(() => {
  observer = new ResizeObserver(updateCue)
  for (const el of [viewport.value.parentElement, viewport.value, list.value]) observer.observe(el)
  updateCue()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div class="forge-talent-space">
    <div ref="viewport" class="forge-talent-viewport" :tabindex="overflowing ? 0 : undefined"
      :role="overflowing ? 'region' : undefined" :aria-label="overflowing ? '可滚动的特技选项' : undefined" @scroll.passive="updateCue">
      <div ref="list" class="forge-talent-list"><slot/></div>
    </div>
    <small v-if="overflowing" class="forge-talent-cue" :class="{'at-end':!moreBelow}">向下查看特技 ↓</small>
  </div>
</template>
