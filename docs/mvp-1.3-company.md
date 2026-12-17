# 1.2 与 1.3 联动试玩 · 谁来守前排

2026-12-16，桌面。沿用[领牌与满编培养](mvp-1.2-growth.md)、[换人接令与追击](mvp-1.3.md)。本轮把满编时的职业取舍带进了出牌和战斗。没有增加兵种、敌军、货币或战斗操作。

## 三处可以直接比较的选择

**满编培养。** 出牌前按保底品质显示同点领牌和可匹配的主兵，不预判随机升格。新兵安置时按实际品质重算。材料属性为 0% 时，另列职业能力和经验，玩家能看到仍然拿到什么。同职同星可直接找免费升星人选，并比较同一人免费集训后的属性。不会替玩家换人。

标准鬼手种子 4，第六波，轮流集训开局。给牧师 #213 处理同一手对子，两次都剩 101 金、13 军令，主兵都是 13 点经验。免费升星到二星后攻击 92、生命 703、治疗 185，42.30 秒无人倒下守住。单用集训则一星，攻击 69、生命 461、治疗 104，60 秒超时失守。[安置比较](../output/mvp13-company/lead-preview/1366x900/05-compare.png)

**铁卫全员兼修后怎么收尾。** 护卫阵中，一名铁卫可以自守，多人有专职铁卫带队时维持原 20% 直击减伤。多人全兼修要把最后一手对子交给铁卫，主令、复令都可。若再出其他牌，已发护盾仍保留。选择和取消不改变资格。安置预警按确认后的在场成员估算，工坊合编腾位后能直接入阵的铁卫也算带队，待安置的新兵不计入。开战时确定资格，阵亡不重算，跨波重新评估。旧交战快照保留原防护。

标准鬼手种子 2，轮流融合，第十二波。只出 ♥A 和 ♠A，满编后给第一人集训，直接出战。两次均为 141 分，开战前 124 金、14 军令、RNG 2969770852。

| 对子受令 | 阵型直击减免 | 倒下 | 交战 | 结果 |
|---|---:|---:|---:|---|
| [铁卫](../output/mvp13-company/company/1366x900/2-w12-knight-hand.png) | 1164 | 1 | 45.20 秒 | [12 生命通关](../output/mvp13-company/company/1366x900/2-w12-knight-report.png) |
| [游侠](../output/mvp13-company/company/1366x900/2-w12-ranger-hand.png) | 0 | 5 | 60 秒 | [首领超时失守](../output/mvp13-company/company/1366x900/2-w12-ranger-report.png) |

减免按阵型结算时的差额统计。受令对象同时决定谁拿到盾，不能把胜负差全部归给减伤。战况分岔后两条路线消耗的随机数也可能不同。跨种子共 [276 组配对](../output/mvp13-company/orders/pairs.json)，末手给铁卫后 35 组减员更少、4 组由败转胜。这批样本没有反向翻盘。只测已满足全兼修且起手能出对子的当波，未衡量留牌代价。

**猎手阵截击。** 指定追击猎巫刺客，场上同时有专职铁卫和游侠或术士时，由专职铁卫离队迎击。远程优先打其他敌人，专职铁卫全倒下后再接手。刺客不改变追击目标，也不获得后排分类。仅转向或移动不计为一次攻击。

标准鬼手种子 2，集中培养，第九波。自动选敌 18.07 秒，倒下 1 人。指定刺客后 17.53 秒，无人倒下。[战报](../output/mvp13-company/company/1920x1080/2-w9-hunter-report.png)中铁卫直击刺客 2 次、实际伤害 243，远程改打其他目标 1 次。另一面，同种子第七波从倒下 1 人变成 2 人。共 [216 组刺客对照](../output/mvp13-company/finalFocus/pairs.json)，102 组具备分工条件，36 组有实际转攻。102 组中 10 组减员更少，8 组更多，未改变当波胜负。

## 两档难度各 36 个种子

每条路线标准和险境各 36 局。鬼手，按推荐牌出牌，轮流融合和首次兼修尽量匹配领牌，护卫阵，优先拿第一项补给，不购物，不手动继承。下表主试验不任命主将。无损指整局没有损失玩家生命，允许士兵倒下。均耗金只算融合，终幕耗时只算获胜局。

| 策略 | 之前胜局 | 当前胜局 | 标准/险境胜局 | 当前无损胜局 | 均耗金 | 终幕均秒 |
|---|---:|---:|---:|---:|---:|---:|
| 单核集中融合 | 67 | 67 | 33 / 34 | 65 | 123.4 | 39.3 |
| 五人轮流融合 | 72 | 70 | 36 / 34 | 68 | 121.2 | 30.7 |
| 各取首副职再集训 | 71 | 69 | 35 / 34 | 65 | 24.9 | 31.1 |
| 专职免费升星优先 | 70 | 70 | 35 / 35 | 69 | 0 | 37.0 |
| 只轮流集训 | 52 | 52 | 29 / 23 | 42 | 0 | 41.9 |

同一测量脚本在修改前副本与当前源码各跑 360 局。单核、专职、只集训三组共 216 局的逐局记录完全相同，含随机数终值。全员兼修少了无条件防护，仍有清场速度优势。专职省金，单核的单人攻击高。这里只比较固定策略，样本中没有把省下的金币继续投入购物或额外出牌。

另外各跑 360 局，第四波任命第一人为主将。保持锁定时，对该主将的快捷融合会回退为集训。手动解锁后，单核、轮流融合、首次兼修、专职升星四条路线均为 72 胜，分别有 72、71、70、72 局全程无损。这个组合仍明显偏稳，本轮未继续改主将成长或敌军。真人对材料属性 0% 的理解和主动留牌意愿仍需试玩。

[1,440 局逐局 CSV](balance/company-mvp13.csv) 中 baseSeries/runs 为改前，finalSeries/runs 为联动版，locked 和 unlocked 为保留与解除主将锁定的对照。seconds 为最后进入的一波的时长，atk 是结束时队内最高攻击。原始 JSON 另含每波铁卫、兼修与末手列盾状态。

## 复测

测量用 `node scripts/measure-company.mjs DIR`。另两种策略在命令后追加 `--locked` 或 `--captain`。首次主将试跑保留自动上锁，拆分参数后明确用 `--locked` 复现。配对使用 `node scripts/measure-guard-orders.mjs DIR` 和 `node scripts/measure-priorities.mjs DIR`，分别指定独立输出目录。均通过正常出牌和安置到达检查点。

- `npm test` 609 项全部通过，含原有 595 项和新增 14 项。没有跳过。覆盖新兵直接入阵与满编差异、同点领牌、空令、复令、改选、截击接替、战中续档和战报读回。
- `npm run build` 通过，Vite 仍提示主脚本压缩前超过 500 kB。
- `node scripts/verify-builds.mjs` 标准种子 4、1、3 均第十二波胜利，均剩 12 生命，击退 164、172、172，余金 86、138、216，蓝水晶 54、58、35。
- `node scripts/verify-endless.mjs` 通过，标准种子 4、1、3、8 到达 40、36、34、34 波，险境 9、7 到达 35、33 波。

浏览器以独立源码副本启动 Vite，设置 `LEGION_TEST_URL=http://127.0.0.1:5313`，分别检查 1366×900 和 1920×1080。以下脚本在项目下使用 `node scripts/脚本名` 执行。

| 脚本 | Chrome 实测 |
|---|---|
| `check-lead-preview-ui.mjs` | 同点换领牌、0% 属性提示、实际免费升星与集训。两档共 4 场。 |
| `check-company-ui.mjs` | 同一终幕换受令对象，第九波指定追击或自动。两档共 8 场。逐场核对战前读档、战后实际生命、RNG、时长、战报与引擎结果。列盾与截击各含战中暂停刷新。 |
| `check-growth-ui.mjs`、`check-tactical-brief-ui.mjs`、`check-mvp13-ui.mjs` | 各 14、16、18 场。覆盖老存档、阵型、换人与其他追击目标。 |
| `check-quick-fusion-ui.mjs`、`check-fusion-decisions-ui.mjs`、`check-interface-ui.mjs` | 连续融合、特技继承与替换、工坊、安置、商店与结算回归通过。 |
| `check-economy-rewards-ui.mjs` | `LEGION_ECONOMY_GROUPS=journey`，分别传入两档 `LEGION_JOURNEY_SIZE`。每档从封面开始，165 步连续通过十二波。种子 4 最终 12 生命、86 金、54 蓝晶、击退 164。 |
| `check-order-branches-ui.mjs`、`check-book-rescue-ui.mjs` | 坚守二级、第五波交战、战报、三级与续档通过。救护在 8.4 秒为闭盔刀卫实际治疗 18，两档一致。 |
| `check-desktop-table-ui.mjs` | 初次并行时 1920 换阵后拖动没取到新站位。测试现在先确认已换阵，等待画布绘制后再取坐标。保留原落点容差、点兵与刷新断言。在两个独立目录并行重跑，均通过两档封面、手牌、布阵、点兵、刷新、普通战及首领战。 |

**离线验收。** 用 `~/.bun/bin/bun scripts/build-legion-demo.mjs` 内联生产构建，38.3 MiB。Chrome 断网后从本地 HTML 运行领牌和阵型两组脚本，四份结果文件与开发版逐字节相同，浏览器错误均为空。第九波刺客 3.2 秒即倒下，原先在切到两倍速后取样，偶尔只能看到「已转自动」。现先断言「铁卫截击」，再确认切速、刷新与「已转自动」。标准和无尽引擎均重跑两次，标准三条路线及无尽结果记录一致。验收后临时服务已关闭。

**仍需留意。** 首轮离线重测中一次 1920 宽度刷新后未找到继续按钮。当时没有读取前后快照，无法确认根因。已在脚本中增加刷新前后快照可恢复、页面重载、波次、阶段、runId 和 RNG 的断言。相同离线场景连续重载 10 次及每个目标各 240 份备战快照均通过，未再复现。未改写用户存档或绕过校验。复现脚本副本在日志目录，`repeat.mjs` 需放到项目的 `scripts` 目录执行。

## 文件范围

- 领牌和满编选择涉及 `src/musterLead.js`、`src/forge.js`、`src/RecruitDecision.vue`。
- 阵型、实战与存档涉及 `src/tactics.js`、`src/campaign.js`、`src/combatActions.js`、`src/combatStats.js`、`src/gameSave.js`。
- 讲解与呈现涉及 `src/LegionGame.vue`、`src/BattlePlan.vue`、`src/tacticalBrief.js`、`src/formationRecap.js`、`src/WaveReport.vue`、`src/FieldManual.vue`、`src/enemyCatalog.js`、`src/desktop-table.css`。
- 单测新增 `src/leadPreview.test.js`、`src/companyTactics.test.js`。脚本涉及 `measure-muster.mjs`、`measure-company.mjs`、`measure-guard-orders.mjs`、`check-company-ui.mjs`、`check-lead-preview-ui.mjs` 和 `check-desktop-table-ui.mjs`。
- 说明更新于 `README.md`、`DESIGN.md`、`docs/mvp-1.3.md`、本页及 `docs/balance/company-mvp13.csv`。

[试玩版](../output/mvp13-company/legion-demo.html) · [浏览器截图、日志与原始对照](../output/mvp13-company/)
