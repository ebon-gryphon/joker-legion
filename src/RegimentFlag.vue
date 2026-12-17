<script setup>
import SuitMark from './SuitMark.vue'
defineProps({standard:Object,split:Boolean,report:Boolean})
</script>
<template>
  <svg viewBox="0 0 44 48" class="regiment-flag" :data-cloth="standard?.type || 'mixed'"
       shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <!-- Crossbar, finials and the two loops over the rod. -->
    <path fill="#19171f" d="M1 6h3V4h3v1h12V3h1V1h4v2h1v2h12V4h3v2h3v4h-3v2h-4v-1H8v1H4v-2H1Z"/>
    <path fill="#a46a3b" d="M2 7h40v2H2zM4 5h2v6H4zM38 5h2v6h-2zM20 4h4v6h-4zM21 2h2v2h-2z"/>
    <path fill="#ffe3a0" d="M2 7h40v1H2zM4 6h2v2H4zM38 6h2v2h-2zM21 3h2v2h-2z"/>
    <path fill="#6e402e" d="M6 9h2v5H6zm30 0h2v5h-2zM11 5h5v6h-5zm17 0h5v6h-5z"/>
    <path fill="#ddb366" d="M12 5h3v5h-3zm17 0h3v5h-3zM6 11h1v7H6zm31 0h1v7h-1z"/>
    <path fill="#b74042" d="M5 16h3v3H5zm31 0h3v3h-3z"/>
    <path fill="#fac87d" d="M5 16h2v2H5zm31 0h2v2h-2z"/>
    <!-- A second active job is shown by the split hem and two-tone weave. -->
    <path v-if="report" fill="#171821" d="M8 9h28v31H8z"/>
    <path v-else-if="split" fill="#171821" d="M8 9h28v35h-4v-2h-4v-2h-4v-2h-4v2h-4v2h-4v2H8z"/>
    <path v-else fill="#171821" d="M8 9h28v29h-4v2h-4v2h-4v3h-4v-3h-4v-2h-4v-2H8z"/>
    <path fill="var(--flag)" d="M9 10h26v26H9z"/>
    <path fill="var(--fold)" d="M9 10h4v26H9zm19 0h4v26h-4zM17 10h1v26h-1z"/>
    <path v-if="split" fill="#91363f" d="M22 10h13v26H22z"/>
    <path fill="#ffeab8" opacity=".15" d="M14 10h3v26h-3zm12 0h2v26h-2z"/>
    <path fill="#dbac60" d="M9 10h26v1H9zm1 2h1v24h-1zm23 0h1v24h-1zM12 13h3v1h-3zm17 0h3v1h-3z"/>
    <path v-if="report" fill="#e0b368" d="M9 35h26v3H9z"/>
    <path v-else-if="split" fill="#e0b368" d="M9 35h26v7h-3v-2h-4v-2h-4v-2h-4v2h-4v2h-4v2H9z"/>
    <path v-else fill="#e0b368" d="M9 35h26v2h-4v2h-4v2h-4v2h-2v-2h-4v-2h-4v-2H9z"/>
    <path fill="#ffe0a3" d="M12 31h2v2h-2zM16 31h2v2h-2zM20 31h2v2h-2zM24 31h2v2h-2zM28 31h2v2h-2zM30 33h2v2h-2zM14 33h2v2h-2zM18 33h2v2h-2zM22 33h2v2h-2zM26 33h2v2h-2z"/>
    <SuitMark v-if="standard" :suit="standard.suit" x="14" y="13" style="width:16px;height:18px;color:#ffe3a1"/>
    <path v-else fill="#ffe3a1" d="M14 18h3v3h3v-3h1v-3h2v3h1v3h3v-3h3v3h-2v5H16v-5h-2zm3 9h10v2H17z"/>
  </svg>
</template>
<style scoped>
.regiment-flag{--flag:#934753;--fold:#642938;display:block;width:100%;height:auto;filter:drop-shadow(0 3px #18131566)}
[data-cloth=knight]{--flag:#435d82;--fold:#2c3d5b}
[data-cloth=healer]{--flag:#a33d51;--fold:#762737}
[data-cloth=ranger]{--flag:#8a572f;--fold:#623822}
[data-cloth=mage]{--flag:#745290;--fold:#553868}
</style>
