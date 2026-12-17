// Compare the same deck policy and reward policy over full campaigns.
// No changes to army or cards outside the normal engine actions.
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {playMuster,summarize} from './measure-muster.mjs'
import {activeProfessionJobs} from '../src/professionFusion.js'

const dir=resolve(process.argv[2] || 'output/mvp13-company/routes')
const captain=process.argv.includes('--captain')?'unlocked':process.argv.includes('--locked')?'locked':false
mkdirSync(dir,{recursive:true})
const rows=[],summary=[]
for(const policy of ['focus','rotate','partners','spreadTraining','specialists']){
  const group=[]
  for(const difficulty of ['standard','veteran'])for(let seed=1;seed<=36;seed++){
    const waves=[]
    const result=playMuster(seed,difficulty,policy,(g,n,complete)=>{
      if(!complete)return
      const front=g.allies.filter(u=>u.type==='knight' && u.echoUntil==null)
      const mixed=front.length>1 && front.every(u=>activeProfessionJobs(u).length>1)
      const paired=g.combatLedger.orders.slice(-1).some(o=>o.key==='pair' && !o.emptyGuard &&
        (o.target==='knight' || o.secondary==='knight'))
      waves.push({wave:g.wave,front:front.length,mixed,paired,
        partners:g.allies.filter(u=>activeProfessionJobs(u).length>1).length})
    },true,{captain})
    rows.push({...result,waves})
    group.push(result)
  }
  const totals=summarize(group)
  console.log(policy,JSON.stringify(totals))
  summary.push(totals)
}
writeFileSync(resolve(dir,captain?captain+'.json':'runs.json'),JSON.stringify({summary,rows})+'\n')
