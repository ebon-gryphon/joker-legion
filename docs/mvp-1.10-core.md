# 1.10 · 一个受疗位置，一条牌分线

2026-12-17 · [断网试玩](../output/mvp110-core/legion-demo.html) · [原始对照](../output/mvp110-core/checks/) · [命令日志](../output/mvp110-core/logs/)

## 可以直接复测的选择

**鬼手，险境，种子 39。** 按 `playMuster` 的 specialists 路线走到第十一波商店，领取黑桃铁律。这时有 65 蓝晶、242 金币，持有宫廷火漆。货架里分红筹码已没有后续军饷，红线线轴用上波第二手葫芦试算为 412 → 427。这里仍看不到第十二波牌。

分两次从同一存档出发。下波首手均选 ♥10 ♦J ♥9 ♦7 ♠8，疾行给铁卫，指定 #54 集训，直接出战。

| 选择 | 同一手顺子 | 钟援入场 / 突破 | 剩余生命 | 终战 |
| --- | --- | --- | --- | --- |
| 省下蓝晶 | 76 × 4 = 304，稀有分线 | 侧翼 3 / 3 | 5 | 34.50 秒胜 |
| 花 4 蓝晶买红线线轴 | 80 × 4 = 320，卓越分线 | 正面 3 / 0 | 8 | 24.53 秒胜 |

商店购买不改金币、牌序或 RNG。上述两手都含火漆的 2 筹码。红线贡献 4 筹码，达到 320 后钟援改走正面。购买组的三名钟援均被击退。跨档还影响征募，出牌后的 RNG 及战局可以分流。不能把相差的 3 点生命记成红线直接治疗。

[1366 商店](../output/mvp110-core/market-builds/1366x900/39-red-thread-shop.png) · [304 对照](../output/mvp110-core/market-builds/1366x900/39-control-report.png) · [320 战报](../output/mvp110-core/market-builds/1366x900/39-red-thread-report.png) · [1920 明细](../output/mvp110-core/market-builds/1920x1080/39-red-thread-detail.png) · [研习试牌](../output/mvp110-core/assists/1366x900/01-study.png)

## 活扣的优势从哪里来

种子 37–60，标准、险境各跑有无主将两组，每组 24 局。默认使用推荐牌，不施放戏法，不花钱，同职可免费升星时优先升星，其余轮流集训，补给取首项。无损按全程没有损失生命计算，回满不算。

| 默认处理，96 局 | 胜局 | 无损胜 |
| --- | ---: | ---: |
| 1.9 活扣 | 96 | 96 |
| 1.9 鬼手只换初始搭档为圣杯，诊断对照 | 96 | 96 |
| 1.9 活扣只关圣杯转伤，诊断对照 | 93 | 56 |
| 测试命中最近五人 | 96 | 95 |
| 1.10 实装最近三人 | 96 | 87 |

两条诊断对照只在测量进程内执行。五人仍几乎全程无损，因此选三人。维持 70 点有效治疗、每目标 15 基础伤害，按受疗者位置选敌。标准组圣杯占实伤从 21.79% 降至 12.42%，险境从 23.46% 降至 12.59%。标准终战均时从 30.35 秒变为 32.64 秒，险境从 31.87 秒变为 34.78 秒。逃生绳、治疗量、士兵成长、敌军和出场队列未改。

真实交战样本为种子 3 第十一波。8.73 秒时场上仍有 11 名活敌，圣杯命中 3 人，实伤 41.25。整波 12 次共鸣，实伤 536.25。暂停刷新后战报逐项和不中断重放相同。

[受疗目标](../output/mvp110-core/grail/1366x900/grail-targets.png) · [精确事件](../output/mvp110-core/grail/1920x1080/checks.json)

## 提灯与购物

迟暮提灯旧版在登场时加冷却。种子 1–36、双难度共 72 次自然上架且买得起的检查点。原版 914 个开场单位都加了冷却，但对照组实际出手的 740 名敌人首击时间完全没变。修复后，双方都出手的 612 个单位中，610 个更晚，2 个相同。另有 128 个仅未买组出手、1 个仅买入组出手。先后击杀、换目标和施法会改变时间差。

标准种子 2 第三波领取军团生命奖励后买提灯。第四波 10 个初始敌军，8 个实际进入延迟。鸣钟使首次普通攻击从 4.033 秒变为 4.833 秒。两局同为 14.53 秒结束，友军承伤 641.9 → 430.9。战报不把两局差额记成道具减伤。[1366 战报](../output/mvp110-core/lantern-ui/1366x900/02-lantern-report.png) · [1920 战报](../output/mvp110-core/lantern-ui/1920x1080/02-lantern-report.png)

六角色，险境种子 37–60，无主将和主动戏法。每波最多买一件，不刷新，不研习。匹配购买按上波牌面、阵容和伤亡使用固定优先表。每一行的每个版本各 144 局。终战时间只统计胜局。

| 策略 | 1.9 胜 / 无损 | 1.10 胜 / 无损 | 1.10 累计损血 | 花费蓝晶 | 终战均时 |
| --- | --- | --- | ---: | ---: | ---: |
| 不购物 | 134 / 106 | 134 / 102 | 207 | 0 | 39.50 秒 |
| 匹配购买 | 143 / 125 | 138 / 113 | 155 | 7599 | 35.67 秒 |
| 直接买第一件买得起的商品 | 141 / 105 | 140 / 100 | 166 | 8043 | 38.77 秒 |

匹配购买组中，去掉付费层再比较同一手，有 343 手保底品质下降，76 手跌破 320，44 个有钟援路线判定的波次完全靠付费层达分。这个对照只比较当手牌分，没有推算避免了多少次突破。匹配购买较随手买少花 444 蓝晶、无损胜多 13 局、少胜 2 局。仍需要真人检查是否能从提示判断何时花钱或留钱。

## 回归与复现

在同版隔离副本运行路线和浏览器脚本，输出单独归档，保留旧证据。浏览器命令使用本机临时 Vite 服务的 `LEGION_TEST_URL`，验收后端口 5317 已关闭。

| 执行内容 | 结果 |
| --- | --- |
| `npm test`，`npm run build`，`bun scripts/build-legion-demo.mjs` | 改前 694，改后 703 全过，0 跳过。生产构建和离线包成功。仍有 500 kB 分块提醒。 |
| `node scripts/verify-builds.mjs` | 4、1、3 全部第 12 波胜利，均 12 生命。金币 86 / 138 / 225，蓝晶 54 / 58 / 23，击退 164 / 172 / 175。 |
| `node scripts/verify-endless.mjs`，`node scripts/record-talent-baseline.mjs` | 4、1、3、8、9、7 在 40、34、30、31、35、33 波失守，均先有过渡损血波。额外两条种子 6 到 24、34 波失败。九局快照经独立生成、逐波核对，二次生成一致。 |
| `node scripts/measure-order-growth.mjs` 及追加 `align` | 共 1152 局。默认处理标准 288/288 胜、险境 276/288 胜，定向培养两档均 288/288 胜。 |
| `node scripts/measure-grail.mjs`，`node scripts/measure-market-builds.mjs output/market-final 24`，`node scripts/measure-lantern.mjs` | 上述角色、购物和单波对照。诊断变量见脚本开头。保留了只改圣杯的中间结果。 |
| `node scripts/check-market-builds-ui.mjs`，`node scripts/check-grail-ui.mjs`，`node scripts/check-lantern-ui.mjs` | 1366×900、1920×1080 均通过。核对购买、上架、真实出牌、集训、交战、暂停恢复与战报。红线与圣杯另在断网离线包通过。 |
| `node scripts/check-interface-ui.mjs`、`check-desktop-table-ui.mjs`、`check-order-branches-ui.mjs`、`check-book-rescue-ui.mjs`、`check-role-orders-ui.mjs`、`check-study-recommendation-ui.mjs`、`check-bell-flanks-ui.mjs` | 均在 scripts 下由 Node 执行。两档桌面通过，含高牌 16 → 52 的研习试算、坚守、救护、复令、改印与拖动。 |
| `LEGION_ECONOMY_GROUPS=journey LEGION_JOURNEY_SIZE=1366x900 node scripts/check-economy-rewards-ui.mjs`，另跑 `1920x1080` | 同一新局从封面连续打到第 12 波，种子 4 两次胜利，浏览器 errors 为空。[1366](../output/mvp110-core/journey/1366x900/economy-journey-main-12-wave-victory.png) · [1920](../output/mvp110-core/journey/1920x1080/economy-journey-main-12-wave-victory.png) |
| `node scripts/check-endless-ui.mjs` | 1366×900 通过，含幼兽、真实突破、无尽第十三波、主动归营、表现开关、红晶防重与双标签页购买。 |

### 回归中发现的问题

- 标准 4 和 1 的逐波战果、军团、牌库与 RNG 不变。3 的圣杯总伤害从 13399.22 降至 8558.10，终战 44.17 → 50.30 秒。新版选敌不调用 RNG，但交战与后续动作变了，种子 3 从第五波起的波末 RNG 随之分流。[逐波核对](../output/mvp110-core/checks/wave-audit.json)
- 无尽种子 1 的夜翼更早突破，新战局另有幼兽、分裂兽和巨兵突破，按真实顺序逐项更新断言。手动提前结束战斗时残留提灯标记会影响下一波存档，现已在结算清除。旧档不追补提灯。
- 原第五波幼兽出现约 0.1 秒就会阵亡。改为在独立重放中寻找两只都能存活至少 0.75 秒的真实分裂事件，浏览器在第七波逐一核对 ID。离线版首次圣杯检查读到了 0.7 秒的自动存档，改为在出战点击当次读取游戏刚写入的零秒快照，保留完整战报与 RNG 比对。
- 这里验证的是固定策略。标准仍宽松，定向培养几乎不依赖购买，活扣未用戏法也仍然强。试牌只提供历史样例，缺失旧轨迹时不显示，终幕无军饷只提示零收益，仍可自行购买。没有验证长期真人胜率。

## 变更文件

- `src/` 下的 `FieldManual.vue`、`FieldMarket.vue`、`WarCollege.vue`、`WaveReport.vue`、`campaign.js`、`campaignRules.js`、`combatActions.js`、`combatHealth.js`、`combatStats.js`、`deck.js`、`endlessBalance.test.js`、`gameSave.js`、`handPlan.js`、`itemEffects.js`、`itemTrace.js`、`marketBuilds.js`、`marketBuilds.test.js`、`orders.js`、`performers.js`、`recruitOrder.js`。
- `scripts/` 下的 `check-grail-ui.mjs`、`check-lantern-ui.mjs`、`check-market-builds-ui.mjs`、`check-order-branches-ui.mjs`、`measure-grail.mjs`、`measure-lantern.mjs`、`measure-market-builds.mjs`、`verify-endless.mjs`。
- `docs/` 下的 `mvp-1.10-core.md`、`balance/talent-baseline.json`。
- 项目根目录的 `README.md`、`DESIGN.md`。离线包、实测截图、对照数据与命令日志保存在 `output/mvp110-core/`。
