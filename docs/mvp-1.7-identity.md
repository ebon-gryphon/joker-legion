# 1.7 · 看清自己的军团

2026-12-16　[离线试玩](../output/mvp17-identity/legion-demo.html) · [实机图切换对照](../output/mvp17-identity/compare.html) · [验收日志](../output/mvp17-identity/logs/)

## 先看同一批士兵

标准种子 2，第七波。两局上阵同五人，主将、主职、手牌、计分牌、受令对象和备战 RNG 一致。三手分别是对子、两对、顺子，战令都交给牧师。两局此前的培养和花费不同。下表记录真实结果，不能据此断言某条路线总是更强。

| 路线 | 二星及以上 | 带副职 | 铁卫直击减免 | 盾吸收 | 治疗 | 伤害 | 清场 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [专职](../output/mvp17-identity/army-identity/1366x900/2-w7-specialists-recap.png) | 5 | 0 | 318.8 | 150 | 1955 | 5430 | 14.77 秒 |
| [兼修](../output/mvp17-identity/army-identity/1366x900/2-w7-rotate-recap.png) | 1 | 5 | 0 | 436 | 1321 | 5430 | 14.03 秒 |

专职队有铁卫带队。兼修队的三名铁卫都有副职，最后一手又没给铁卫列盾，护卫阵没有直击减免。两局战后 RNG 均为 1789438812。

另一条[种子 9 兼修实战](../output/mvp17-identity/army-identity/1920x1080/9-w7-rotate-report.png)的末手对子交给了铁卫。护卫阵实际减免 253.4。主将亲征，三次受令提供三次将威机会，实战发动一次，伤害约 507。全队 13.87 秒守波，战后 RNG 为 2357333292。

## 美术与数据

- 保留牵线小丑封面、扑克、原有士兵图集及右侧战场。将左侧军团改成带战团色的兵牌。使用现有的花色像素图形，自绘军旗、主将冠章和星标。备战与交战使用同一组位置。点兵沿用原详情入口。
- `src/TableMuster.vue`、`src/RegimentFlag.vue`、`src/desktop-table.css` 展示军旗、主副职、经历、当波贡献和最近三手战令。交战时牌面下方展示实际参与计分的牌，不计未计分的余牌。
- `src/armyIdentity.js` 只读当前上阵成员、参战记录、已确定的阵型与主将战报。阵亡后名册中的归营副本可能已满血，不能用它推算存活或承伤。镜像、候补不占兵位。只展示实际生效的副职，传承不算第二个副职。
- `src/LegionGame.vue`、`src/ArmyRecap.vue` 在守波后展示参战构成和实绩。缺少完整逐兵记录的旧档省略新摘要。方底战报旗只表示主战团，不反推当时未保存的星级或副职。
- 规则验证在 `src/armyIdentity.test.js`。浏览器回归在 `scripts/check-army-identity-ui.mjs` 和 `scripts/compare-army-identity-ui.mjs`。README 和 DESIGN 同步。未改战斗、存档、随机、经济、牌型或兵模。

## 实测与复现

- `npm test` 改动前 647 项，改动后 654 项全部通过，未跳过。含真实阵亡归队、部分旧档、镜像、主将和持续读取战况的完整快照对照。
- `npm run build` 通过。Vite 仍提示主 JS 包大于 500 kB。用 `bun scripts/build-legion-demo.mjs` 在隔离目录生成约 38.4 MiB 单文件。
- `node scripts/verify-builds.mjs` 标准种子 4、1、3 全部十二波胜利，生命均为 12。分别剩金币 86、138、216，蓝晶 54、58、35，击退 164、172、172。`node scripts/verify-endless.mjs` 通过，七条无尽路线在 30 至 40 波之间正常失败。
- 在项目副本使用本机 5317 端口运行 Chrome，测试输出独立于以往验收。设置 `LEGION_TEST_URL=http://127.0.0.1:5317`，执行下列命令，两档均通过。服务已关闭。

```sh
node scripts/check-army-identity-ui.mjs
node scripts/check-desktop-table-ui.mjs
node scripts/check-company-ui.mjs
node scripts/check-captain-ui.mjs
node scripts/check-held-pair-ui.mjs
node scripts/check-hand-routes-ui.mjs
node scripts/check-wing-pair-ui.mjs
node scripts/check-tutorial-h-ui.mjs
node scripts/check-growth-compare-ui.mjs
LEGION_ECONOMY_GROUPS=journey LEGION_JOURNEY_SIZE=1366x900 node scripts/check-economy-rewards-ui.mjs
LEGION_ECONOMY_GROUPS=journey LEGION_JOURNEY_SIZE=1920x1080 node scripts/check-economy-rewards-ui.mjs
```

- 种子 4 从封面开局连续走完 165 步，未换档。两档均十二波胜利，生命 12、金币 86、蓝晶 54、击退 164。[1366×900 结算](../output/mvp17-identity/army-identity/1366x900/victory.png) · [1920×1080 结算](../output/mvp17-identity/army-identity/1920x1080/victory.png)
- 军团验收使用从首波正常推进生成的第七波检查点。分别在开发版和断网单文件运行，核对三手战令首屏、五个可点击兵位、主将详情、战中暂停、刷新后继续、结算和展开战报。六组各自对照未中断的引擎战果，含伤害、治疗、阵型、逐兵数据、生命、货币和 RNG，浏览器错误为空。[1366×900 数据](../output/mvp17-identity/army-identity/1366x900/checks.json) · [1920×1080 数据](../output/mvp17-identity/army-identity/1920x1080/checks.json)
- 新旧版对照脚本在验收副本以 `proof.mjs` 运行。首次等待图集加载后才比备战快照，出现备战时间、连击倒计时与模拟余时的差异。改为恢复后立即全量比对，再等图集加载截图。未忽略任何字段。交战固定在第 8 秒暂停。两档各 8 张对照图通过，另外逐张点选对照页检查图片尺寸与滚动范围。复现命令如下。

```sh
LEGION_TEST_URL="file://$PWD/output/mvp17-identity/legion-demo.html" node scripts/check-army-identity-ui.mjs
node scripts/compare-army-identity-ui.mjs output/mvp16-hands/legion-demo.html output/mvp17-identity/legion-demo.html
```

## 留给试玩的判断

军旗与冠章能否在玩家不读标题时就区分两支军团，还需要真人盲看。数字牌依然主要靠角标和单个大花色读点，右侧近身混战仍有遮挡。本轮只处理桌面军团辨识度。
