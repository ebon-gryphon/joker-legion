# 1.12 · 同一手牌，多带一张值不值？

2026-12-17 · [打开离线试玩](../output/mvp112-core/legion-demo.html) · [两档桌面实战对照图](../output/mvp112-core/compare.html) · [命令日志](../output/mvp112-core/logs/)

本轮只沿着出牌和购物做构筑选择。皇家密令原本就看整手人头牌，但先前的「比较打法」会过滤带未计分牌的方案。对 89 局买过皇家密令的险境样本回看，320 手满足条件，其中 255 手依靠未计分的 J、Q、K。旧比较页漏掉的恰好是最常用的打法。谢幕献礼和最后的笑声原来都需要等到自己人阵亡才有发挥机会。这次保留阵亡效果，增加两个由玩家出牌决定的用法。

## 先试这三手

先在牌桌点选希望保留的计分牌，再点「比较打法」。没有预选时会寻找一个能展示差异的组合。下移的青底小牌随手消耗，在主手牌中，触发这些效果的牌角标「助」。选择方案只预选，仍可换牌、改派主令或取消。点「看阵型与培养」回到原有选择。战报按原手牌记账，阵亡效果单独列入搭档事件。

### 1. 鬼手，险境 38，第五波

第四波选融合军规，花 10 蓝晶买皇家密令。把主令交给铁卫，用新兵给 #54 集训，直接开战。两手同为 60 分对子，支付 3 军令，列盾 28。

| 打法 | 实际经验 | 训练后攻击 / 最大生命 | 阵亡 | 交战 |
| --- | ---: | ---: | ---: | ---: |
| 买后只出 ♦Q ♥Q | 4 | 136 / 1101 | 1 | 29.30 秒 |
| 买后再带 ♠J | 10 | 164 / 1265 | 0 | 27.07 秒 |

两条购买路线战后 RNG 同为 3523427467。引擎另跑了不买但带 ♠J 的对照，只获得 4 经验。购买独有搭档会改变下次货架可抽商品，跨购买决策的战后 RNG 不一定相同。

### 2. 铃铛，险境 44，第十一波

已有轻装进发和五牌军势。买入密令，三条路线都打 ♣Q ♠Q，主令铁卫，#59 集训，60 分。相同军令标价下，剩余军令反映轻装进发是否实际返还。

| 打法 | 余军令 | 列盾 | 集训经验 |
| --- | ---: | ---: | ---: |
| 只出两张 | 14 | 28 | 4 |
| 添一张人头牌 | 13 | 28 | 10 |
| 添 ♦3 ♥5 ♦J | 13 | 35 | 10 |

浏览器实打两张和五张两路，均余 8 生命，交战 23.57 秒。中间一路由引擎验证。另在鬼手种子 52 第七波用引擎对照，单出 ♠K 与加带 ♦Q ♠J 都是 15 分。指定 #54 集训，3 经验变为 12，30.50 秒变为 21.00 秒，原先突破的鸣钟援军被击退，余 7 生命变为 8。开战前两路 RNG 相同，实际战斗过程不同，战后 RNG 不同。

[皇家密令十条引擎记录](../output/mvp112-core/court/engine.json) · [1366 浏览器](../output/mvp112-core/court/1366x900/results.json) · [1920 浏览器](../output/mvp112-core/court/1920x1080/results.json)

### 3. 鬼手，险境 3，第四波同一货架

领取磨砺锋芒，分别买谢幕献礼或最后的笑声。每一路再比较同一笔购买下的纯对子与随手牌。第五波的 ♠3 ♥3 均为 32 分，主令铁卫，同一人实得 2 集训经验，余 13 军令。开战前 RNG 均为 2587038377。

| 购买 | 加带 | 随手牌收益 | 纯对子 → 带牌时剩余生命 | 阵亡 |
| --- | --- | --- | ---: | ---: |
| 谢幕献礼，7 蓝晶 | ♦K ♥6 | 5 名铁卫各得 36 盾 | 4 → 7 | 5 → 4 |
| 最后的笑声，8 蓝晶 | ♣K ♠10 | 首次普攻引爆，命中 3 人，实伤 145 | 5 → 5 | 5 → 5 |

四路均打到 43 秒，战后 RNG 均为 4027380708。180 是授盾量，不能当作挡伤。黑牌名义威力为每人 72，战报按真实生命损失记录。浏览器实打两个带牌分支并核对安置后刷新，纯对子对照由引擎运行。

[四路引擎记录](../output/mvp112-core/escort/engine.json) · [1366 浏览器](../output/mvp112-core/escort/1366x900/results.json) · [1920 浏览器](../output/mvp112-core/escort/1920x1080/results.json)

## 整局与单波分别测

种子 37–72，六名角色，险境，沿用原推荐选牌和自动安置策略。没有主将和主动戏法。保留原购物算法，包含它只按计分牌检查密令的局限。「不买」仍可能获得免费赠品。按实际生命损失判定无损，回复不抵消损失。

| 购物策略 | 局数 | 1.11 胜场 → 1.12 | 无损胜场 |
| --- | ---: | ---: | ---: |
| 不买 | 216 | 201 → 201 | 133 → 133 |
| 按阵容 | 216 | 208 → 208 | 162 → 162 |
| 买首件可购买商品 | 216 | 210 → 210 | 140 → 140 |

各局最终生命、胜负和 RNG 不变。排除新搭档记账差异，10 局观测到其他记录变化，其中 6 局交战用时发生变化。只计购买所得，随打红牌共 25 次、授盾 1620。黑牌共签发 16 次，9 次有实际收益，实际生命伤害 859.5。签发和引爆归入同一次，阵亡爆炸另外计算。旧版没有记录的有效次数保留为空。

为观察玩家主动选牌的效果，在 88 局持有红黑搭档的 513 波中，固定第三手计分牌、领牌、战团、品质和安置，分叉到本波结算。374 手有可比较方案，一手可能提供多种方案。排除 1 对安置不同的样本，得到 416 对。其中 70 对伴随返令、密令等其他变化，另列在数据中。

| 只改变随手牌效果 | 配对数 | 实际损血合计 | 阵亡合计 | 本波平均交战 |
| --- | ---: | ---: | ---: | ---: |
| 谢幕献礼 | 203 | 51 → 51 | 19 → 18 | 24.95 → 24.88 秒 |
| 最后的笑声 | 143 | 16 → 16 | 7 → 7 | 23.94 → 23.71 秒 |

纯黑牌 143 对中，64 对更快，16 对更慢，2 对少损血，2 对多损血。鬼手 65 第十二波主令牧师，♦5 加带 ♠4 ♣2，实伤 198，交战从 40.77 秒缩到 37.27 秒，却多漏一名敌人。416 对都没有翻转本波胜负。红牌授盾转化成实际保兵的比例偏低，黑牌引爆可能改变交锋顺序。现阶段仍需真人测试前两手是否值得消耗下手想留的牌。单波分叉无法证明长局最优打法。

648 局和 416 对单波样本在独立目录复跑，结果文件均逐字节相同。[重放校验记录](../output/mvp112-core/checks/replay.json) · [文件校验值](../output/mvp112-core/SHA256SUMS)

[整局同种子对照](../output/mvp112-core/checks/comparison.json) · [末手逐对数据](../output/mvp112-core/checks/explore.json)

## 验收

- `npm test` 改前 722 项，改后 743 项通过，失败和跳过均为 0。新增 21 项，包括改派、空主令、双颜色、重复发令、旧合同、预览只读、破盾与过量截断、战中读档、随手牌标记及实战。原测试和基线未改。
- `npm run build` 成功，主 JS 753.50 kB，仍有 Vite 超过 500 kB 的体积警告。使用 `~/.bun/bin/bun scripts/build-legion-demo.mjs` 在隔离目录用相同 dist 打包 38.4 MiB 单文件，旧试玩包保留。
- `node scripts/verify-builds.mjs` 三条标准路线第十二波胜，均剩余 12 生命。种子 4、1、3 分别击退 164、172、175，金币 86、138、225，蓝晶 54、58、23。
- `node scripts/verify-endless.mjs` 无尽标准种子 4、1、3、8 到第 40、34、30、31 波失守，险境 9、7 到第 35、33 波失守。临时目录运行 `node scripts/record-talent-baseline.mjs` 并用 `cmp` 核对，九条路线的逐波快照摘要和最终 RNG 与原基线一致。
- 初测发现改写商品说明会改变未领取赠品合同。改为展示时追加规则，回放改前引擎的 239 份波末存档均可恢复。4 份相关赠品逐份验证了领取成功、重复领取失败。另一个初测问题是五牌军势默认挤掉免费升星，已修正默认视图，原浏览器断言通过。
- `node scripts/court-route.mjs`、`node scripts/escort-route.mjs`、`node scripts/measure-market-builds.mjs output/mvp112-core/checks/final 24`、`node scripts/measure-market-builds.mjs output/mvp112-core/checks/holdout 12 61`、`node scripts/compare-escort.mjs` 和 `node scripts/measure-market-builds.mjs --explore` 生成上述对照。
- 以 `LEGION_TEST_URL=http://127.0.0.1:5322` 运行 `node scripts/check-court-ui.mjs` 和 `node scripts/check-escort-ui.mjs`，再以单文件的 file 地址模拟断网重跑。1366×900 和 1920×1080 分别用 Chrome 实测，四份结果与开发版逐字节相同，错误列表为空。浏览器从合法策略到达的商店存档开始，实际点击、刷新和交战，没有注入指定手牌或战果。[截图对照页](../output/mvp112-core/compare.html) 的两个尺寸、28 张图也已验证加载。
- 同一服务器运行原有 `check-core-decisions-ui`、`check-hand-routes-ui`、`check-held-pair-ui`、`check-growth-compare-ui`、`check-market-builds-ui`、`check-interface-ui`、`check-order-branches-ui`、`check-book-rescue-ui`、`check-endless-ui`，命令均为 `node scripts/脚本名.mjs`。覆盖戏法、留牌、培养、胜负、救护、无尽续波、快速战斗和传承防重复。既有脚本在临时目录运行，避免覆盖往期证据。[回归数据](../output/mvp112-core/regression/) · [执行日志](../output/mvp112-core/logs/)
- 未做跨浏览器、长期胜率或移动端新增适配。没有改动背景、兵模、音乐、角色技能、商品价格、敌军及波次时限。

## 本轮文件

- 规则与结算在 `src/escort.js`、`src/campaignRules.js`、`src/handPlan.js`、`src/recruitOrder.js`、`src/combatActions.js`、`src/combatHealth.js`。
- 选牌、提示与记账在 `src/handRoutes.js`、`src/itemTrace.js`、`src/scoreBreakdown.js`、`src/combatStats.js`、`src/reportTelemetry.js`、`src/marketBuilds.js`。
- 桌面接入在 `src/LegionGame.vue`、`src/FieldMarket.vue`、`src/HandCards.vue`、`src/HandRoutes.vue`、`src/ScoreBreakdown.vue`、`src/WaveReport.vue`。
- 测试与复测脚本在 `src/escort.test.js`、`scripts/court-route.mjs`、`scripts/escort-route.mjs`、`scripts/check-court-ui.mjs`、`scripts/check-escort-ui.mjs`、`scripts/measure-market-builds.mjs`、`scripts/compare-escort.mjs`。
- 说明在 `README.md`、`DESIGN.md` 和本文。
