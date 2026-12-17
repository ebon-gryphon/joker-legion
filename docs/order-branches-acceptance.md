# 牌谱分支进化 · 桌面验收

## 实际操作

种子 4，标准远征，鬼手。浏览器从既有构筑路线生成的第四波战后存档进入。1366×900 与 1920×1080 各走完一次以下操作，均使用游戏自己的购买、出牌、安置、开战和读档入口。

| 操作 | 实测 |
| --- | --- |
| 领取波后奖励，从小丑商店打开高牌研习 | 两张分支卡与确认按钮均在首屏，中心点命中自身。取消选择后金币与研习次数均保留。 |
| 选择坚守，支付 5 金币并刷新 | 读回高牌 Lv.2、坚守、本商店已研习。确认前后的 RNG 相同。 |
| 第五波选高牌，展开计分明细，出牌并安置新兵 | 手牌与计分明细分开显示。第 13 手使三名受令铁卫各获得 10 盾，受令者 ID 为 ally-67、ally-226、ally-536。 |
| 开战并打开波后战报 | 战报显示实际额外赋盾 30。这个数值表示发给士兵的盾量，吸收伤害另在战斗中结算。 |
| 战后再支付 5 金币，续升后刷新 | 研习只显示坚守从 10 盾到 18 盾。刷新保留 Lv.3、金币余额及上一波的 30 盾记录。 |

两档尺寸各留存五张原始截图，按研习、出牌预览、交战、战报和三级强化顺序编号。浏览器脚本错误均为零。[1366×900](../output/order-branches/1366x900/) · [1920×1080](../output/order-branches/1920x1080/) · [逐次验收数据](../output/order-branches/acceptance.json)

## 规则与重放

| 验证 | 结果 |
| --- | --- |
| `npm test` | 506 项通过，0 失败，0 跳过。原有 486 项保留，新增 20 项。 |
| `npm run build` | 构建成功。Vite 提示主 JS 包压缩前超过默认 500 kB 警戒值。 |
| `node scripts/verify-builds.mjs` | 标准种子 4、1、3 均在第十二波胜利。 |
| `node scripts/verify-endless.mjs` | 无尽种子 4、1、3、8、9、7、6 分别在 48、41、30、32、43、41、30 波失败。 |
| `LEGION_TEST_URL=http://127.0.0.1:5232 node scripts/check-order-branches-ui.mjs` | 两档桌面尺寸通过。端口可替换为本地开发服务器地址。 |

六个分支分别覆盖二、三级。引擎验证实际赋盾后受击、低血量选取与治疗截断、飞行中的箭续档、原目标已死时追加生命伤害为零，以及首领、行为型单位与普通敌军的增伤差异。齐射、梅花猎令、双生箭在同一场战斗内按三个来源记录。满编安置中刷新、选错牌型分支、升级时尝试换支、旧高级牌谱免费补选及重复提交均有断言。

与修改前的九条基线逐条比较，模式、难度、种子、最终波次、胜负和最终 RNG 相同。快照哈希按新增的牌谱和战报字段重新生成。同一种子重放相同分支选择时，整场战斗后的完整快照一致。两种不同的高牌分支也单独比较了下一波牌序、货架与奖励抽取。

## 本轮文件

| 范围 | 仓库内路径 |
| --- | --- |
| 分支定义、研习、奖励与存档 | `src/orderBranches.js`、`src/campaign.js`、`src/fieldShop.js`、`src/waveRewards.js`、`src/gameSave.js` |
| 战令预览与出牌结算 | `src/orders.js`、`src/handPlan.js`、`src/scoreBreakdown.js`、`src/recruitOrder.js` |
| 命中、治疗与战报 | `src/orderBranchCombat.js`、`src/combatClock.js`、`src/combatActions.js`、`src/combatHealth.js`、`src/combatStats.js`、`src/itemEffects.js` |
| 桌面界面 | `src/BookBranchCards.vue`、`src/WarCollege.vue`、`src/LegionGame.vue`、`src/FieldMarket.vue`、`src/HandBook.vue`、`src/FieldManual.vue`、`src/SoldierSheet.vue`、`src/CampRoster.vue`、`src/SquadBench.vue`、`src/ScoreBreakdown.vue`、`src/WaveReport.vue` |
| 规则用例与夹具 | `src/orderBranches.test.js`、`src/orders.test.js`、`src/economy.test.js`、`src/rewardIntegration.test.js`、`src/waveRewards.test.js`、`src/rewardFixtures.js`、`docs/balance/talent-baseline.json` |
| 路线与浏览器验收 | `scripts/verify-builds.mjs`、`scripts/check-order-branches-ui.mjs`、`scripts/check-economy-rewards-ui.mjs`、`scripts/check-life-builds-ui.mjs`、`scripts/check-presentation-ui.mjs` |
| 文档 | `README.md`、`DESIGN.md`、本记录 |

首版浏览器完整交互选择了坚守。救护时机的后续回归见下节。

## 对子 · 救护时机回归

固定种子 1，标准远征，鬼手，跳过引导。第一波先后打两手高牌并正常交战。军团受伤后满血归队，领取战地补给并研习二级救护。第二波用 ♣7、♥7 招兵，列盾提供 29 护盾，同时签发本局第 3 手的救护令。备战治疗为零。

战斗第 8.37 秒，暗弓手命中闭盔刀卫，其生命降至 105.52／216，触发救护恢复至 123.52。战报按「牌谱·救护」记 18 点治疗。再次受伤、战斗续档和波后刷新均保留这一次记录。

引擎用例覆盖两级治疗、全额破盾、半血等号、致命伤和保命、镜像及候补、同一步多名受伤者、治疗加成和缺血截断、重复签发、旧档迁移与损坏凭据。相同操作从满血归队打完整波，在签发、触发前、触发后与波后读档得到的最终快照与连续重放一致。

桌面回归命令为 `LEGION_TEST_URL=http://127.0.0.1:5199 node scripts/check-book-rescue-ui.mjs`，端口取启动的本地服务。两档尺寸分别保存分支选择、出牌预览、受伤触发和波后战报。[救护验收输出](../output/book-rescue/)

本次修复后，`npm test` 共 511 项通过，0 失败、0 跳过。`npm run build` 构建成功，Vite 提示主包超过 500 kB。`node scripts/verify-builds.mjs` 的标准种子 4、1、3 均在第十二波胜利。救护事件和预览文案改变了快照哈希，使用原有生成器更新基线，九条原路线的到达波次、胜负与最终 RNG 保持一致。

| 本次修改 | 文件 |
| --- | --- |
| 救护令、预览与列盾签发 | `src/bookRescue.js`、`src/orderBranches.js`、`src/handPlan.js`、`src/orderBranchCombat.js`、`src/recruitOrder.js` |
| 实际受伤、战报、归队及读档 | `src/combatHealth.js`、`src/combatStats.js`、`src/campaign.js`、`src/gameSave.js` |
| 规则与浏览器验证 | `src/orderBranches.test.js`、`scripts/rescue-route.mjs`、`scripts/check-book-rescue-ui.mjs`、`docs/balance/talent-baseline.json` |
| 使用说明与验收记录 | `README.md`、`DESIGN.md`、`docs/order-branches-acceptance.md` |
