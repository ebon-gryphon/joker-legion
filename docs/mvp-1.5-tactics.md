# 1.5 · 两翼夜袭、追钟与假旗

2026-12-16 · [离线试玩](../output/mvp15-tactics/legion-demo.html) · [逐波对照](balance/wings-mvp15.csv) · [浏览器截图和原始数据](../output/mvp15-tactics/) · [执行日志](../output/mvp15-tactics/logs/)

## 同一手 44 分，差了两点生命

标准难度，种子 32，鬼手，轮流集训。第四波任命首名士兵为主将并解锁。第七波末手选 ♠6 和 ♥6，把新兵转为第一名士兵的集训经验。两次保留护卫阵，出战前均剩 5 军令、117 金，随机数状态均为 3692522152。唯一改动是对子交给谁。

| 受令战团 | 实际交战 | 战后生命 | 清场时间 | 桌面复核 |
|---|---|---:|---:|---|
| 铁卫 | 末手列盾封翼，夜翼正面接战 | 12 / 12 | 17.47 秒 | [出牌](../output/mvp15-tactics/wing-pair/1366x900/knight-preview.png) · [安置](../output/mvp15-tactics/wing-pair/1366x900/knight-placement.png) · [战报](../output/mvp15-tactics/wing-pair/1366x900/knight-report.png) |
| 牧师 | 上下翼各突破一次，每次扣 1 生命 | 10 / 12 | 19.13 秒 | [出牌](../output/mvp15-tactics/wing-pair/1920x1080/healer-preview.png) · [交锋](../output/mvp15-tactics/wing-pair/1920x1080/healer-battle.png) · [战报](../output/mvp15-tactics/wing-pair/1920x1080/healer-report.png) |

出牌同时会改变受盾对象和主将受令次数。两点损失均有对应夜翼的突破记录，清场时间差包含整手战令的全部影响。两条路线战后 RNG 分别为 2861286591 和 397885108。每条都与自身的独立引擎重放一致。

## 三处改变

1. **两翼夜袭。** 第 7 至 11 波有至少三只夜翼时，护卫阵上、下翼各分出一只，其余留在正面。末手对子主令或复令交给铁卫，且开战仍有正式铁卫，可以封翼。也可换阵、同侧近身阻击或远程击杀。军议、选牌、安置与战报均能核对。开战固定位于两翼的敌军编号，阵亡不补位，旧交战档没有标记就继续原路线。第 13 波以后的夜翼规则保持原样。
2. **指定追钟。** 首次打断发生后，猎手阵点名追钟的游侠和术士在能打到的多名鸣钟使中先打下一次最早鸣钟者，同时则选最近者。自动索敌不变。战报展示实际入账的止钟赏金。
3. **亮假旗。** 每面旗单独显示假设挂旗后的疑心、敌将目标、是否可误导和按时揭晓的净额。只看已发出的末手主令。出战付 2 金，第 5 秒开始诱敌，第 7 秒揭晓，成功净得 3 金，落空净损 2 金。原有结算和时点不变。

没有增加兵种、道具、敌军、波次或新的随机抽取。常规敌人仍同时入场。计分、成长和经济规则未调整。

## 中段压力对照

用相同测量脚本在改前副本和当前版本各跑 360 局。种子 1 至 36，标准与险境，五种培养策略。每波沿用推荐手牌，满编按策略处理，取第一份补给，不购物。保持护卫阵走完全局，另外在每个符合条件的备战点独立重放猎手与散兵。换阵试算不写回原局。

| 指标 | 改前 | 1.5 |
|---|---:|---:|
| 通关 | 339 / 360 | 339 / 360 |
| 全程未损生命的胜局 | 329 | 319 |
| 实际到达第 7 至 11 波且至少三只夜翼的战斗 | 198 | 197 |
| 其中护卫阵夜翼突破次数 | 0 | 16 |
| 对应实际生命损失 | 0 | 15 |
| 上述战斗平均耗时，含失败 | 16.74 秒 | 17.15 秒 |

197 场里，55 场本来就用对子给铁卫收尾，142 场实际分翼。其中 126 场仍然没有夜翼突破。一次突破发生在生命已为零时，触发失守，没有多扣生命。全局有两条由胜转负，两条由负转胜。224 条从未遇到该编成的路线，其记录的战绩、生命、资源消耗和 RNG 等摘要逐项相同。

首场侧袭前对照了 116 条实际分翼路线的军团职业、敌队、生命、RNG 和两种换阵结果。首场分歧后，后续手牌和遭遇可能不同，CSV 中的 sameStart 仅标记分歧前可对照的行。改前与改后到达的波数也可能不同。

另一组独立检查只取末手有对子、同时有铁卫和其他战团的 150 个备战点。同一对牌改派铁卫后，6 组多保住生命，144 组生命相同。这个结果说明封翼偶尔能改变战局，还需真人判断提示出现频率，以及换阵代价是否足够。[两种受令对象逐手记录](../output/mvp15-tactics/after/pairs.json)

## 浏览器实战

Chrome 在 1366×900、1920×1080 运行。四个新增脚本在开发版和断网单文件各走了两档共 18 场。分别比对 9 种打法的真实战后数据，均与对应的引擎记录一致，浏览器错误列表为空。[两档与离线结果对照](../output/mvp15-tactics/logs/outcomes.log)

| 场景 | 实测结果 |
|---|---|
| [种子 6，第七波](../output/mvp15-tactics/wings/1366x900/guard-plan.png) | 同一名册，护卫阵下翼第 12.27 秒突破，生命从 14 到 13，用时 16.47 秒。散兵和猎手均保留 14 生命，用时 13.77 秒。均在战中暂停、刷新、续战。三阵最终 RNG 相同。[战报](../output/mvp15-tactics/wings/1920x1080/guard-report.png) |
| [种子 5，第八波双钟](../output/mvp15-tactics/bell-order/1920x1080/5-w8-bellkeeper-battle.png) | 指定追钟用时 15.03 秒，零召援、获得 3 金赏金、减员 1 人。自动用时 17.07 秒，召援 1 人、无赏金、零减员。两条都在首次止钟后刷新续战。[赏金](../output/mvp15-tactics/bell-order/1366x900/5-w8-bellkeeper-bounty.png) |
| [种子 2，第七波假旗](../output/mvp15-tactics/feint/1366x900/ranger-preview.png) | 同挂铁卫旗，末手主令给游侠，金币 46 → 44 → 49。改给铁卫则 46 → 44 → 44。两档均核对挂旗、刷新、揭晓和战报。提前结束和挂旗资格不足用规则测试覆盖。 |
| 种子 4，连续通关 | 两档各从封面开局，连续执行 165 步，十二波直接胜利。生命 12、金币 86、蓝晶 54、击退 164。[1366](../output/mvp15-tactics/mvp/journey-1366x900/economy-journey-wave12-actual-wave-end.png) · [1920](../output/mvp15-tactics/mvp/journey-1920x1080/economy-journey-wave12-actual-wave-end.png) |

## 命令与回归

- `npm test` 改前 619 项，改后 632 项全部通过，未跳过。新增侧翼 6 项、追钟 4 项、假旗 3 项。原断言保留。
- `npm run build` 通过。Vite 仍提示部分代码块超过 500 kB。`~/.bun/bin/bun scripts/build-legion-demo.mjs` 将生产包内联为 38.3 MiB 单文件。
- `node scripts/verify-builds.mjs` 种子 4、1、3 均在第十二波胜利，均余 12 生命。击退分别 164、172、172，金币 86、138、216，蓝晶 54、58、35。
- `node scripts/verify-endless.mjs` 通过。标准种子 4 获胜。无尽种子 4、1、3、8、9、7、6 分别在第 40、36、34、34、35、33、30 波失守。
- 改前副本和当前版本分别运行 `node scripts/measure-flanks.mjs 目录`。用 `node scripts/measure-wing-orders.mjs 目录` 独立对照末手受令对象。可用 `node scripts/compare-flanks.mjs output/mvp15-tactics/before output/mvp15-tactics/after` 重算摘要和 CSV。
- 开发版用 `LEGION_TEST_URL=http://127.0.0.1:5313`，离线版改用单文件的 file URL。分别以 `node scripts/脚本名.mjs` 执行 `check-wings-ui`、`check-wing-pair-ui`、`check-bell-order-ui`、`check-feint-ui`。首次并发截图时，侧翼检查在暂停前已经走到商店，脚本改为先暂停再截战场，保留读档与结算断言，开发版和断网版均重跑通过。
- 开发版另跑 `check-desktop-table-ui`、`check-tactical-brief-ui`、`check-company-ui`、`check-captain-ui` 及 `check-economy-rewards-ui`，全部通过。连续通关设置 `LEGION_ECONOMY_GROUPS=journey` 和对应的 `LEGION_JOURNEY_SIZE`。离线版 `check-save-quota-ui` 通过当前档满额、旧档可写、旧档满额后恢复。临时服务已关闭。

## 文件和范围

- 侧翼与追钟涉及 `src/wingRaid.js`、`campaign.js`、`combatActions.js`、`tactics.js`、`gameSave.js`、`combatStats.js`、`hostileSignals.js`、`enemyCatalog.js`。
- 预览与回顾涉及 `src/tacticalBrief.js`、`LegionGame.vue`、`BattlePlan.vue`、`WaveReport.vue`、`battlePlans.js`、`FeintTable.vue`。
- 测试与测量涉及 `src/wingRaid.test.js`、`bellPriority.test.js`、`feint.test.js` 和上述四个新增浏览器脚本、三个测量与对照脚本。同步更新 README、DESIGN 与本页。

本轮只验桌面。抽样策略没有覆盖所有小丑、购买与融合变化，胜局数相同不代表长期平衡已经确定。
