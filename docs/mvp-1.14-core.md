# 1.14 · 六个角色拿到同一副牌，会怎么打？

2026-12-18 · [直接试玩](../output/mvp114-core/legion-demo.html) · [30 张实战截图](../output/mvp114-core/compare.html) · [日志](../output/mvp114-core/logs/)

六个角色有不同的有效选择。最清楚的例子是鬼手面对同一张 ♣K，能在快攻和补治疗之间选择。铃铛与替嗓已有值得追的战术收益。夹层的收入能对账，但多挣的钱是否能转化为更好的购买和改印选择，仍需验证。先让玩家看见这些取舍，保留原数值、军团、背景和音乐。

## 鬼手的第二波

险境种子 44，无局外升级。第一波把 ♥5 改为 ♥6 凑四条 588，接葫芦 264 和高牌 ♣A 16，均令游侠。领第一项补给，不购物。两条路线从[同一波初存档](../output/mvp114-core/roles/seed44-ready.json)出发，两铁卫、一游侠，生命 8，RNG 3832226361。

| [选牌前](../output/mvp114-core/desktop/1366x900/ghost.png) | 首手 | 第二波实战 | 后续引擎重放 |
| --- | --- | --- | --- |
| [♣K 改 Q](../output/mvp114-core/desktop/1366x900/four-preview.png) | 四条 700，6 军令，刺客，令游侠 | [12.93 秒，倒下 2 人](../output/mvp114-core/desktop/1366x900/four-report.png) | [第 5 波超时失守](../output/mvp114-core/roles/seed44-role.json) |
| [♣K 改 A](../output/mvp114-core/desktop/1366x900/pair-preview.png) | 对子 64，3 军令，随军牧师，令牧师 | [16.03 秒，倒下 1 人](../output/mvp114-core/desktop/1366x900/pair-report.png) | [第 12 波胜利，余 6 生命](../output/mvp114-core/roles/seed44-pair-first.json) |

两次第二波战后都是 8 生命、RNG 4264662140。Chrome 复测覆盖第二波完整出牌、安置和战斗。后续整局由规则引擎按两套策略运行，后续手牌和决策可能分化。不能把胜负差距全部归因于这一张牌。

额外对照只在有铁卫、缺牧师且还有兵位时考虑改出对子。种子 37–60 共 24 局，11 局改变选择，通关 19 → 22，整组倒下人次 76 → 50，第二波后仍缺牧师的局数 6 → 1。另取 61–72，前后都通关 12 局，倒下人次 14 → 12。没有把对子写成必选项。[分组数据](../output/mvp114-core/roles/pair-first.json)

## 看得见的选择和真实战果

先对六人分别用险境种子 37–72 走首波原 H 提示。36 组的第一手选牌、分数、目标都一样，34 组的前三手都一样。每手出牌前另取只读建议，复制存档验证可选性，再用原 H 继续。下表的「不同」表示角色选项在牌、分数、目标、改点或副队中至少有一项不同。每人 108 次机会。新手引导未开放戏法时界面仍以引导为先，不能把这个数字当作真人看见或点击次数。[逐手记录](../output/mvp114-core/checks/line-offers.json)

另跑种子 37–60，六人各 24 局 × 三种策略，共 432 局、5127 波、15381 手。各组统一领首个奖励，不购物、不设主将。第一组照 H 且不用戏法，第二组加用戏法，第三组围绕角色选牌、派令与施放。各组胜场以 24 为分母。这是策略对照，模拟器不会自动点击桌面建议。[分角色统计](../output/mvp114-core/roles/summary.json)

| 角色 | 有选项 / 不同 | 三组胜场 | 角色策略实测及取舍 |
| --- | --- | --- | --- |
| 鬼手 | 107 / 107 | 21 / 19 / 19 | 238 次改点。追高分会挤掉牧师，单独验证补牧师的条件见上表。 |
| 双面 | 108 / 45 | 23 / 24 / 22 | 281 次复制，镜像实伤约 64919。为等特定职业改变起手未必划算，先看当前主力和第三幕。 |
| 铃铛 | 98 / 29 | 22 / 23 / 24 | 244 次诱敌，4 次召回。红心回响 706 次留待战中，实疗约 9893。诱敌与治疗各自记账。 |
| 夹层 | 100 / 46 | 22 / 22 / 21 | 藏牌 257 次，其中 224 次参与计分。镀金从第一组的 588 金到第三组的 780 金。收益增加未带来更多胜局。 |
| 替嗓 | 96 / 91 | 21 / 24 / 22 | 285 次复令，副队累计 612 人次。两团即可复令，强追游侠会牺牲其他选择。 |
| 活扣 | 96 / 60 | 24 / 24 / 23 | 235 次系绳，发盾 5601，挡致命伤 3 次。圣杯另按实际治疗反击，不能全归功于逃生绳。 |

换团奇袭和猎手阵点名分开解释。按原版首件可购策略跑六人共 1080 局，1159 个持有最后的笑声的满编两手起点里，796 个缺游侠或术士，105 个缺合适黑牌。其余 258 个起点做 1134 对同目标比较。点名改变全队追击，不能替玩家自动点名。[完整筛选和反例](../output/mvp114-core/hunt/README.md)

## 实际回归

- 变更前 759 项通过。新增 16 项。最终 [npm test](../output/mvp114-core/logs/test.log) 775 项全过，零跳过。[npm run build](../output/mvp114-core/logs/build.log) 成功，保留 Vite 大于 500 kB 的分包提醒。git diff --check 通过。
- node scripts/verify-builds.mjs 三条标准远征种子 4、1、3 都在第十二波胜利，生命均为 12，击退 164、172、175。node scripts/verify-endless.mjs 通过。六条无尽主样本分别在 40、34、30、31、35、33 波失守。与修改前代码重跑九条路线，操作序列和 239 份完整波末快照 SHA-256 全部一致。[摘要与 RNG](../output/mvp114-core/checks/snapshots.json)
- 另核对 648 局商店样本。599 局统计逐项相同，49 局仅增加 266 条已支付的镀金收据，共计原有 641 金。648 局最终 RNG 全相同。旧已结算档不补发，满编待安置档完成安置才支付。旧重放先验证计分方片、收益和触发计数，再依归档格式比对。新档保留真实收益。[账目对照](../output/mvp114-core/checks/receipt-audit.json)
- 早期回归查出商店简写漏掉 ♠，已恢复花色并重跑。新奇袭测试还查到同手的红心治疗 16 也出现在账本，现按来源分别核对奇袭 289、治疗 16。历史快照对账只在测试副本依据计分牌补齐新增收据，不改原档或余额。原断言保留。
- node scripts/check-role-lines-ui.mjs 在 1366×900、1920×1080 各跑开发版和断网离线包。核对选角、改点取消和确认、实际出牌、主副令、满编、读档、战斗与[夹层实得 3 金](../output/mvp114-core/desktop/1920x1080/diamonds-report.png)。两个尺寸各自的桌面与离线记录逐字节一致，Chrome 错误为空。每个尺寸各 15 张截图。临时服务已关闭。
- 另跑 [15 项既有浏览器回归](../output/mvp114-core/logs/browser.status)，采用 scripts/check-名称-ui.mjs，均退出 0。含新手 H、角色战令、战斗戏法、分支救护、阵容、手牌比较、留对、随手牌联动、商店、界面等。离线包用 Bun 执行 scripts/build-legion-demo.mjs 生成，独立保存在本版目录。

## 复测入口

```sh
node scripts/measure-line-offers.mjs
node scripts/measure-role-play.mjs 24 37 output/mvp114-core/roles
node scripts/measure-role-play.mjs --pair-first output/mvp114-core/roles
node scripts/measure-market-builds.mjs output/mvp114-core/checks/final 24 37
node scripts/measure-market-builds.mjs output/mvp114-core/checks/holdout 12 61
node scripts/measure-last-order.mjs
# LEGION_112_ROOT 指向解压的 1.12 规则，历史回放在临时目录执行
node scripts/measure-link-pressure.mjs
node scripts/measure-link-pressure.mjs --hunt
LEGION_TEST_URL=http://127.0.0.1:5334 node scripts/check-role-lines-ui.mjs
```

角色模拟重复执行两次对账，包含 144 局原有不购物基线。猎手阵扩样的命令和 1.12 数据依赖见上方筛选记录。波后供给、购买和操作顺序会改变后续手牌。真人能否自然发现同团回援、是否会在满编前为牧师留位、夹层能否把额外金币用出优势，仍需试玩。

## 本轮文件

- 本手打法、角色和商店说明位于 src 下的 roleLines.js、PlayLines.vue、handRoutes.js、HandRoutes.vue、LegionGame.vue、JokerTable.vue、performers.js、PerformerGuide.vue、marketBuilds.js。
- 收据和战报涉及 itemEffects.js、itemTrace.js、recruitOrder.js、scoreBreakdown.js、ScoreBreakdown.vue、combatStats.js、reportTelemetry.js。新增 roleLines.test.js 和 diamondBank.test.js。
- scripts 下新增 measure-line-offers.mjs、measure-role-play.mjs、measure-hunt-options.mjs、check-role-lines-ui.mjs。历史回放兼容涉及 measure-market-builds.mjs、measure-last-order.mjs 和 measure-link-pressure.mjs。
- README.md、DESIGN.md 和本记录。试玩文件、截图、统计、日志放在 output/mvp114-core。
