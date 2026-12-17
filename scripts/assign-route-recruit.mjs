// Mirror the documented build route policy with the same controls available to a player.
export async function assignRouteRecruit(run,click) {
  while(await run('!!document.querySelector(".new-recruit")')){
    const reserve=await run('!!document.querySelector(".new-recruit [data-placement=reserve]:enabled")')
    await click('.new-recruit [data-placement='+(reserve?'reserve':'training')+']')
    if(!reserve)await click('.new-recruit [data-recipient][data-recommended=true]')
    await click('.new-recruit .key-command')
  }
}
