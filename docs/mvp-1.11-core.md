# 1.11 · 留哪张牌，何时用戏法

2026-12-17 · [桌面离线试玩](../output/mvp111-core/legion-demo.html) · [两档实战截图对照](../output/mvp111-core/compare.html) · [实测记录](../output/mvp111-core/checks/comparison.json) · [验收日志](../output/mvp111-core/logs/)

## 三个可以复现的决定

### 夹层 · 标准种子 4，第二波商店

领军团攻击补给，点「选牌留袖」，先试 ♦K，再试 ♥7。另 51 张中有 3 张同点、12 张同花色。单出 ♥7 得 12 分，首手若成对得 48 分。黑蜡印的试算是 48–50，孪生墨水为 54。可以取消，只有点击「收入袖底」才消耗本波戏法。确认后刷新，还能看见已藏的牌。

从同一局面各走一次，第三波实际摸到 ♦7。打出 ♥7 ♦7，满编后选长枪卫士 #54 集训。三路牌序相同，士兵原有攻击 38、生命上限 326，已有 2 点经验。

| 购买 | 实际牌分 | 征募品质 | 集训所得经验 | 训练后攻击 / 生命上限 |
| --- | ---: | --- | ---: | ---: |
| 不买 | 24 × 2 = 48 | 常备 | 2 | 52 / 402 |
| 4 蓝晶买黑蜡印 | 24 × 2 = 48 | 常备 | 2 | 52 / 402 |
| 5 蓝晶买孪生墨水 | 27 × 2 = 54 | 精良 | 3 | 54 / 416 |

黑蜡印需要黑色计分牌，两张红牌没有加分。孪生墨水的三筹码让这对 7 跨过精良分线。三路均守住，浏览器的不买和墨水两路分别用时 19.53 和 19.50 秒，余 12 生命，战后 RNG 同为 3681615027。此例体现了培养差异，不能据此推断更高胜率。黑蜡印一路只跑了引擎。

[试藏](../output/mvp111-core/decisions/1920x1080/01-sleeve-trial.png) · [已藏](../output/mvp111-core/decisions/1366x900/02-sleeve-locked.png) · [48 分](../output/mvp111-core/decisions/1366x900/03-sleeve-skip.png) · [54 分](../output/mvp111-core/decisions/1366x900/03-sleeve-ink.png) · [三路原始记录](../output/mvp111-core/checks/sleeve.json)

### 铃铛 · 险境种子 41，第七波

原来落点不会超过敌人当前的横坐标，绕到前排身后的敌人只能停下或横移。现在打开响铃诱牌时，会列出最接近我方左侧的可引回目标，仍可点战场或从名册指定其他敌人。施放时锁定前排，之后不随士兵移动重算。首领、尚未越线的敌人保持原落点。

| 选择 | 上翼夜翼 #2875 | 下翼夜翼 #2877 | 剩余生命 | 守波用时 |
| --- | --- | --- | ---: | ---: |
| 不用戏法 | 突破 | 突破 | 2 | 33.53 秒 |
| 引回上翼，刷新续战 | 牵引中被击退 | 突破 | 3 | 32.83 秒 |

两路战后 RNG 均为 2981592694。一次戏法只处理一个目标，不会直接消灭它。标准种子 45 第十二波也能引回鸣钟援军，实测从余 11 生命到余 12 生命。终幕这一项仅用引擎复跑。

[目标选择](../output/mvp111-core/decisions/1366x900/04-bell-target.png) · [未施放](../output/mvp111-core/decisions/1366x900/05-bell-control.png) · [施放后战报](../output/mvp111-core/decisions/1366x900/05-bell-recall.png)

用种子 37–60 在两个难度测量铃铛。第七波起，每波首次出现横坐标小于 140 且已越过前排超过 50 的夜翼或钟援，就从该时点拆出一次施放对照。只有不施放的主线推进。没有根据未来突破结果挑目标。

- 保留原编成规则的 22 个相同检查点。目标突破从不施放的 22 次降到旧版施放的 14 次，再降到修改落点后的 0 次。所有敌人合计突破从 48 次降到 41 次，再降到 26 次。三组均时分别为 39.730、39.736、39.888 秒。
- 加入险境两翼调整后有 29 个检查点。不施放与施放分别有 29 和 0 次目标突破，所有敌人合计突破为 60 和 31 次，实际生命损失为 59 和 32。零生命时再次突破会直接失败，损失还包括超时，所以两者不等价。

以上只测单波可见危险中的救险价值，不能推断铃铛每局必救或整局胜率。

[旧落点](../output/mvp111-core/checks/old-lure.json) · [只改落点](../output/mvp111-core/checks/lure-only.json) · [最终版](../output/mvp111-core/checks/lure-final.json)

### 替嗓 · 险境种子 8，第十波

最后一手打 ♥9 ♦9，牧师接主令，指定 #54 集训。两路都得 56 分，花 3 军令，集训得 6 经验，两名牧师各得 28 盾。选铁卫复令才会提示两翼和钟援同时改走正面。

| 选择 | 三名铁卫各有护盾 | 夜翼突破 | 钟援路线 | 剩余生命 | 守波用时 |
| --- | ---: | ---: | --- | ---: | ---: |
| 单令牧师 | 48 | 2 | 侧翼 | 6 | 29.23 秒 |
| 复令铁卫 | 62 | 0 | 正面 | 8 | 28.70 秒 |

两路实际均召来 3 名钟援，战后 RNG 都为 3120382152。铁卫施令没有新增费用或改变复令倍率。另用引擎确认猎手阵、散兵阵均可避开本次两翼分袭。标准难度不改，险境第 9–11 波将护卫阵侧袭门槛从三只夜翼改为两只，敌军数量、行动周期、伤害与血量保持原值。测试过从第七波就生效，会改变种子 42 第八波的后续手牌，最终保留前八波的原规则。

[军情](../output/mvp111-core/decisions/1366x900/06-voice-warning.png) · [复令预览](../output/mvp111-core/decisions/1366x900/07-voice-preview.png) · [单令](../output/mvp111-core/decisions/1920x1080/08-voice-control.png) · [复令](../output/mvp111-core/decisions/1920x1080/08-voice-echo.png)

## 购物与中后段压力

先测种子 37–60，再用 61–72 复核。险境、六个角色、三种购物策略，每版共 648 局。每波最多三手推荐，优先免费同职升星，否则轮流集训，补给取首项，不用主将和主动戏法。每波最多购买一件，按阵容购买使用固定清单、当前阵容与上一波报告。「首件」取货架上首个合法且买得起的商品。第十一波标准远征的分红筹码仍按原顺序出现，但无法误买。随手买策略在本组的无效分红购买从 11 次降至 0 次。

| 每组 216 局，1.10 → 1.11 | 胜局 | 无损胜 | 第 7–11 波有损血的局数 | 中段累计损血 | 胜局终战均时 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 不购物 | 206 → 201 | 144 → 133 | 26 → 48 | 64 → 124 | 39.34 → 39.41 秒 |
| 按阵容购买 | 208 → 208 | 170 → 162 | 12 → 26 | 20 → 44 | 35.18 → 35.15 秒 |
| 首件 | 211 → 210 | 146 → 140 | 10 → 29 | 18 → 60 | 37.29 → 37.30 秒 |

前八波的逐波测量记录在 648 对样本中全部相同。第九波之后战局可能分流，后续抽牌或随机状态没有全局相同的保证。复核组的三种策略在新版分别获胜 68、70、71 局，各 72 局。无损胜分别为 41、57、46 局。无损按实际损失计算，补回不抵消。

按阵容购买比买首件多 22 场无损胜，终战平均快 2.15 秒，总胜场少 2 局。不购物仍有 201 场胜利，其中活扣 35 胜、29 场无损。角色起始物品和随机赠品仍生效。后续应先观察真人何时放弃购物或使用戏法，暂不据此削弱角色或上调敌军属性。

[前 24 个种子旧版](../output/mvp111-core/checks/before/results.json) · [新版](../output/mvp111-core/checks/final/results.json) · [后 12 个种子旧版](../output/mvp111-core/checks/holdout-before/results.json) · [新版](../output/mvp111-core/checks/holdout/results.json)

## 验收记录

浏览器从引擎正常游玩得到的存档进入商店、备战或交战。播到检查点之前由脚本代打，之后通过真实页面操作，未向存档写入指定牌、物品、站位或伤害。每次打完都与从战斗存档独立推进的引擎结果核对。

| 实际执行 | 结果 |
| --- | --- |
| `npm test` | 改前 703 项，改后 722 项全部通过，跳过 0 项。增加 19 项，原测试未改 |
| `npm run build` | Vite 生产构建通过。主 JS 743.83 kB，仍有超过 500 kB 的体积警告 |
| `node scripts/verify-builds.mjs` | 标准种子 4、1、3 全部第十二波胜，剩余生命均为 12。依次击退 164、172、175，剩余金币 86、138、225，蓝晶 54、58、23 |
| `node scripts/verify-endless.mjs` | 无尽标准 4、1、3、8 分别于第 40、34、30、31 波失守，险境 9、7 分别于第 35、33 波失守 |
| `node scripts/lure-sweep.mjs <输出路径>` | 新版测量独立复跑，逐字节相同 |
| `node scripts/measure-market-builds.mjs <输出目录> 24` 及追加的 `12 61` | 新旧代码各跑 648 局，见上表 |
| `~/.bun/bin/bun scripts/build-legion-demo.mjs` | 用相同的 dist 打包单文件，约 38.4 MiB。保留以往试玩包 |

以下为实际执行的浏览器脚本，命令为 `LEGION_TEST_URL=http://127.0.0.1:5321 node scripts/脚本名.mjs`。沿用旧脚本时使用独立的临时输出目录，以免覆盖旧版验收证据。

- `check-core-decisions-ui` 在 1366×900、1920×1080 检查夹层试选、取消、留牌、购物、刷新、出牌、安置，铃铛选敌与牵引读档，替嗓副队、路线预览、交战和战报。关键控件检查尺寸、中心命中、文字宽度和浏览器异常。
- `check-market-builds-ui` 核对种子 39 末次商店的分红筹码禁购原因和红线线轴跨过 320 分的终战。 [商店](../output/mvp111-core/regression/market-builds/1366x900/39-control-shop.png) · [战报](../output/mvp111-core/regression/market-builds/1920x1080/39-red-thread-report.png)
- `check-role-orders-ui`、`check-field-tricks-ui`、`check-bell-flanks-ui`、`check-wings-ui`、`check-wing-pair-ui` 均通过。覆盖复令齐射与坚守、其他角色戏法、钟援、换阵与末手对子。
- `check-interface-ui`、`check-desktop-table-ui`、`check-order-branches-ui`、`check-book-rescue-ui`、`check-endless-ui` 均通过。包含拖动、读档、研习到 Lv.3、实战救护 18、标准第十二波直接胜利、无尽第十二波商店与继续。

另在临时副本执行 `node scripts/record-talent-baseline.mjs`，与项目原版 `docs/balance/talent-baseline.json` 逐字节比较，三条标准与六条无尽路线的逐波快照摘要、结果和 RNG 全部相同。没有写回基线。这九条路线只证明所选操作兼容，不能代替新策略的实测。

### 离线版与剩余风险

将 LEGION_TEST_URL 指向单文件的 file 地址，Chrome 通过开发者协议模拟断网，再执行 `check-core-decisions-ui.mjs`。第一次 1920×1080 在留牌后刷新，等待「继续远征」超时。当时没有记录刷新前后的存档，原因未确认。补充了刷新前后存档可恢复性、波次、RNG、已藏牌 ID、戏法使用标记的直接比对，保留封面按钮和继续交战检查。未改游戏存取逻辑。

随后完整连续跑过三轮离线双尺寸验收。每轮每个尺寸 6 条路线，战报摘要与开发版逐字节一致，异常列表为空。最后一轮在开发服务关闭后完成。两档对照页均检查过 15 个本地链接和 6 张并排截图的原始尺寸。尚未长期验证高负载下频繁关页重开及不同浏览器的本地文件存储行为。

[1366 开发版](../output/mvp111-core/decisions/1366x900/results.json) · [1920 开发版](../output/mvp111-core/decisions/1920x1080/results.json) · [1366 离线版](../output/mvp111-core/offline/1366x900/results.json) · [1920 离线版](../output/mvp111-core/offline/1920x1080/results.json)

## 本轮文件

- 角色与计分在 `src/lure.js`、`src/performerActions.js`、`src/performers.js`、`src/sleevePlan.js`、`src/handPlan.js`、`src/fieldShop.js`、`src/marketBuilds.js`。
- 路线、预览与存档在 `src/wingRaid.js`、`src/tacticalBrief.js`、`src/handRoutes.js`、`src/armyIdentity.js`、`src/combatStats.js`、`src/gameSave.js`、`src/enemyCatalog.js`、`src/onboarding.js`。
- 桌面交互在 `src/LegionGame.vue`、`src/HandCards.vue`、`src/FieldMarket.vue`、`src/WaveReport.vue`、`src/BattlePlan.vue`、`src/FieldManual.vue`、`src/desktop-table.css`。
- 新测试在 `src/bellLure.test.js`、`src/sleevePlan.test.js`、`src/shopDecisions.test.js`、`src/veteranWings.test.js`。
- 新脚本在 `scripts/lure-route.mjs`、`scripts/lure-sweep.mjs`、`scripts/wing-decision-route.mjs`、`scripts/sleeve-route.mjs`、`scripts/check-core-decisions-ui.mjs`。更新 `scripts/measure-muster.mjs`、`scripts/measure-hand-routes.mjs`、`scripts/measure-wing-orders.mjs`、`scripts/compare-flanks.mjs`、`scripts/check-market-builds-ui.mjs`。
- 说明在 `README.md`、`DESIGN.md` 和本文。未修改配乐、美术、出场总量、牌型分值、商品价格或原战斗时限。
