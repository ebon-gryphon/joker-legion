# 1.13 · 两手牌怎样改变战局？

2026-12-17 · [离线试玩](../output/mvp113-core/legion-demo.html) · [浏览器截图对照](../output/mvp113-core/compare.html) · [命令日志](../output/mvp113-core/logs/)

本轮想验证一件事。牌分、军团和资源都一样，能不能靠上一手多带的牌、下一手的战团选择和布阵，打赢原本超时的首领？两个实战样本能做到。沿用原有自动策略时，648 局的胜负没有变化。

## 先看看要把战令交给谁

原有险境样本里有 29 局失利。6 局只有一个可选战团。其余 23 局从最后一手起只改派令对象，6 局可以获胜。[末手重放](../output/mvp113-core/checks/last-order.json)

例如种子 64 的 36 分对子，给铁卫共 81 盾，最终首领超时。给游侠共 54 盾，44.50 秒取胜，余 8 生命。两次都给同一人集训 3 经验，接令对象也会影响成长，不能把差异都归到护盾。这条路线没有多带黑牌，和下方奇袭样本分开计算。

因此先改选牌时的信息。战团选项显示当前受令人数、关键加成和当波威胁。「比较打法」能预选后续出牌，实际支付、派令与安置仍由玩家操作。安置改变阵容时重新核对受令者。

## 同样的两手，两个方向

- **谢幕献礼**保留红牌授盾。同波后续对子再交给原团，两次都接令的士兵受非致命伤，已有治疗结算后仍低于半血，各可回援一次。原随打红牌每张提供最大生命 12% 的基础治疗，最多两张。
- **最后的笑声**保留黑牌引爆。同波改派另一团，该团首名普攻者奇袭一次。每张黑牌提供其攻击的 120%，最多两张。猎手阵可优先点名，目标倒下时按首领、后排、其他顺序选取。
- 只使用未计分的随手牌。搭档原有阵亡效果保留。战报用本波手序，授盾、回援、引爆、奇袭和阵亡触发分别归因。详见 [DESIGN](../DESIGN.md#113--同团回援与换团奇袭)。

### 真实浏览器对照

两版都从规则引擎正常推进得到的当波存档继续，在 Chrome 里点牌、出牌、安置、调整阵型、开战、查看战报并恢复。没有改血、塞物品或指定胜负。每对样本出战前的五人属性、生命、资源、战令对象和随机状态一致。两档桌面均复现。

| 鬼手 · 险境 · 第十二波 | 1.12 | 1.13 | 同局证据 |
| --- | --- | --- | --- |
| 66，护卫阵。♠3 ♥3 带 ♦7 ♥5 给铁卫，再用 ♥10 ♣10 给铁卫。两次集训 #60 | 180 盾，60 秒首领超时，5 人倒下 | 同样 180 盾，5 人回援实疗 1669。43.57 秒获胜，3 人倒下，余 6 生命 | [旧结局](../output/mvp113-core/final-before/1366x900/old-lost.png) · [新战报](../output/mvp113-core/final-after/1366x900/new-5.png) |
| 64，猎手阵点名猎巫刺客。♥6 ♠6 带 ♣J 给铁卫，♥2 ♠2 给游侠。两次集训 #54 | 引爆 3 敌实伤 108，60 秒首领超时，5 人倒下 | 金羽狙击手先奇袭刺客实伤 289，铁卫后引爆 2 敌实伤 72。44.77 秒获胜，4 人倒下，余 8 生命 | [旧结局](../output/mvp113-core/hunt-before/1920x1080/old-lost.png) · [新战报](../output/mvp113-core/hunt-after/1920x1080/new-5.png) |

种子 66 两版战前 RNG 均为 1642158379，终局均为 3913736271。种子 64 分别为 442428234 和 2714006126。289 是奇袭实际命中，不能当作全战净增伤。另测第十一波 2/5 人触发回援实疗 628，第十波引爆 144、奇袭护旗手 425。

## 样本范围与限制

| 比较方式 | 实际结果 |
| --- | --- |
| [原有策略 648 局](../output/mvp113-core/checks/regular.json)，险境种子 37–72，6 名角色、3 种购买策略 | 各 216 局，不买、按构筑购买、买首件分别胜 201、208、210 局。645 行完整记录一致，3 行波内有差异。648 局的结局、到达波、剩余生命、扣血、减员、终战用时与末尾 RNG 相同。 |
| [有意搭配两手 406 对](../output/mvp113-core/checks/links/comparison.json)，先固定集训人 | 红牌 229 对中的 65 对产生有效治疗，累计倒下 27 → 24 人。黑牌 177 对中的 154 对有实际收益，累计倒下 37 → 34 人。两组均未改变胜负。 |
| [第十二波 7 个失利起点](../output/mvp113-core/checks/stress/same-summary.json)，变化派令、集训对象与阵型，两手集训同一人 | 510 对中回援胜局 147 → 174，自动奇袭 26 → 26。共 27 对由败转胜，无反向变化。46 对减员更少，12 对普通扣血更多。普通扣血包括残敌超时，不含首领超时清零。 |
| [种子 64 猎手阵](../output/mvp113-core/checks/stress/hunt-summary.json)，20 种操作 × 5 种目标含自动 | 100 对胜局 7 → 15。增量全部在指定猎巫刺客的 20 对中，胜局 1 → 9。自动目标 2 → 2。 |

后两组重复使用起点且有重合，不能相加或据此预估总体胜率。新效果不主动抽随机数，510 对里有 53 对因真实战况分化而改变终局 RNG。黑牌点名能翻盘的证据集中在一个种子。还需观察真人能否自然发现两手配合，以及其他敌军组合是否也值得改派。

## 执行记录

- `npm test` 从 743 项增至 759 项，全部通过，0 跳过。`npm run build` 成功，主 JS 763.36 kB，仍有 Vite 大包提示。
- `node scripts/verify-builds.mjs` 标准 4、1、3 均第十二波胜，余 12 生命，击退 164、172、175。金币 86、138、225，蓝水晶 54、58、23。
- `node scripts/verify-endless.mjs` 通过。标准 4、1、3、8 分别到 40、34、30、31 波失守，险境 9、7 分别到 35、33 波。`node scripts/record-talent-baseline.mjs` 生成的 9 条路线与原基线逐字节相同。
- 在输出目录的 checks/legacy 下用 `replay.mjs verify` 和 `continuation.mjs verify` 从项目根目录校验。31 次旧档恢复一致，另验旧安置、签发、交战、爆炸后 4 个节点。两条新连携共 9 个中途恢复点，无重复兑现。
- 运行 `node scripts/check-名称-ui.mjs` 的现有脚本，名称为 endless、interface、tactical-brief、order-growth、order-branches、book-rescue、escort、court、market-builds、hand-routes、held-pair、growth-compare、core-decisions，全部通过。
- 1366×900 和 1920×1080 运行 `node scripts/check-last-order-ui.mjs`、`node scripts/check-escort-links-ui.mjs` 及后者的 `--final`、`--hunt`。旧版单独启动，使用 `--previous` 和 `--hunt --previous` 对照。用 `~/.bun/bin/bun scripts/build-legion-demo.mjs` 在隔离目录封装后，LEGION_TEST_URL 指向本地 HTML 重跑四组新版场景。离线初测依赖开发版 Vue 实例，改为读自动存档后，八份 results.json 与开发版逐字节相同。`node output/mvp113-core/checks/verify-gallery.mjs` 确认四组、两档尺寸、84 张截图加载成功，浏览器无错误。临时服务均已关闭。

### 复测模拟

从项目根目录执行。旧版规则取自修改前的本地工作区，[复测包](../output/mvp113-core/checks/replay112.tar.gz) 含旧 src、package.json 和用于两版对照的策略脚本。保留 1.12 已有的 final 与 holdout 记录作为基准。

```sh
old=output/mvp112-core/checks
out=output/mvp113-core/checks
node scripts/measure-market-builds.mjs "$out/final" 24 37
node scripts/measure-market-builds.mjs "$out/holdout" 12 61
node scripts/measure-last-order.mjs
export LEGION_112_ROOT="$(mktemp -d)"
tar xzf "$out/replay112.tar.gz" -C "$LEGION_112_ROOT"
node "$LEGION_112_ROOT/scripts/measure-escort-links.mjs" "$old" "$out/links" before
node scripts/measure-escort-links.mjs "$old" "$out/links" after
node scripts/measure-escort-links.mjs --compare "$out/links"
node scripts/measure-link-pressure.mjs
node scripts/measure-link-pressure.mjs --hunt
```

## 修改文件

- 规则与追踪在 src 下的 campaignRules.js、escort.js、scoreBreakdown.js、combatStats.js、combatHealth.js、combatActions.js、reportTelemetry.js、marketBuilds.js。
- 战团比较与提示在 src 下的 orderChoices.js、OrderTargets.vue、LegionGame.vue、desktop-table.css、handRoutes.js、HandRoutes.vue、BattlePlan.vue。
- 测试为 src/orderChoices.test.js、src/escortLinks.test.js。复测工具为 scripts 下的 measure-market-builds.mjs、measure-last-order.mjs、measure-escort-links.mjs、measure-link-pressure.mjs、check-last-order-ui.mjs、check-escort-links-ui.mjs。
- README.md、DESIGN.md 和本记录。离线包、基准、截图与命令输出保存在 output/mvp113-core。
