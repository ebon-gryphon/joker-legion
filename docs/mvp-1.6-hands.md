# 1.6 · 同一手牌，怎么打？

2026-12-16 · [桌面离线试玩](../output/mvp16-hands/legion-demo.html) · [两档桌面截图](../output/mvp16-hands/) · [逐组对照](balance/hand-routes-mvp16.csv) · [原始数据](../output/mvp16-hands/hand-routes.json) · [运行日志](../output/mvp16-hands/logs/)

满编后从第三波起，在手牌上方点「比较打法」。每项都能直接预选牌和受令战团，点出牌前可以自由调整。保底培养示例与集训示例使用同一名士兵。新兵揭晓后，按正式属性再比较融合和免费集训。

## 先看手牌，再对照战报

### 末手需要多少分

标准种子 6，轮流融合，第七波剩最后一手。场上五名铁卫，持有三张 5 和黑桃 K。[1366 牌桌](../output/mvp16-hands/hand-routes/1366x900/6-w7-compare.png) · [1920 牌桌](../output/mvp16-hands/hand-routes/1920x1080/6-w7-compare.png)

| 选择 | 消耗军令 | 波后生命 | 用时 | 实际战报 |
|---|---:|---:|---:|---|
| 135 分三条集火 | 4 | 13 | 15.00 秒 | [下翼突破一次](../output/mvp16-hands/hand-routes/1366x900/6-w7-score-report.png) |
| 40 分对子列盾 | 3 | 14 | 13.83 秒 | [守住两翼](../output/mvp16-hands/hand-routes/1366x900/6-w7-guard-report.png) |
| 15 分黑桃 K 亲征 | 2 | 13 | 18.20 秒 | [下翼突破一次](../output/mvp16-hands/hand-routes/1366x900/6-w7-march-report.png) |

### 提前留一对值不值

这次使用轮流集训路线。第七波尚余两手，两次都把新兵交给同一名老兵集训。每次选择只读当时能看到的牌，打完才知道会补到什么。

| 标准种子 | 留对收尾 | 连续选本手高分 | 观察 |
|---|---|---|---|
| 6 | [64＋28 分，14 生命，14.80 秒](../output/mvp16-hands/held-pair/1366x900/6-w7-hold-report.png) | [92＋135 分，13 生命，16.73 秒](../output/mvp16-hands/held-pair/1366x900/6-w7-score-report.png) | 留下原手中的 ♣2 和 ♥2，避开一次下翼突破 |
| 18 | [44＋28 分，12 生命，17.83 秒](../output/mvp16-hands/held-pair/1920x1080/18-w7-hold-report.png) | [72＋171 分，12 生命，15.77 秒](../output/mvp16-hands/held-pair/1920x1080/18-w7-score-report.png) | 两翼本来就能拦住，连续冲分快 2.06 秒 |

[第一手看分差与下手费用](../output/mvp16-hands/held-pair/1366x900/6-w7-hold-1-compare.png) · [下一手选回原牌](../output/mvp16-hands/held-pair/1920x1080/6-w7-hold-2-kept.png)

### 谁接战令

标准种子 15，轮流集训，第十二波。[同一个开战前存档](../output/mvp16-hands/hand-routes/1366x900/15-w12-compare.png)中，84 分两对给牧师，[60 秒首领仍在，失守](../output/mvp16-hands/hand-routes/1366x900/15-w12-score-ending.png)。只把这手改派给铁卫，[53.80 秒胜利](../output/mvp16-hands/hand-routes/1366x900/15-w12-score-knight-ending.png)。同一受令战团改用 15 分黑桃 K 亲征，[46.70 秒胜利](../output/mvp16-hands/hand-routes/1920x1080/15-w12-march-ending.png)。两次胜利都剩 10 生命。改派和改牌都有影响，不能把两条胜负路径的差异全算给亲征。

### 一名老兵的两种培养方式

标准难度，专职升星路线第三波。表内是去掉临时战令后的实际攻击、最大生命、治疗。两条路径均给同一人 4 经验，刷新后核对新兵去向、属性、金币与 RNG。

| 真实出牌 | 选择融合 | 同一主兵免费集训 | 余额与选择 |
|---|---|---|---|
| [种子 2，♣J ♥J](../output/mvp16-hands/growth-compare/1366x900/2-w3-promote-preview.png) | 46 / 409 / 118 | 35 / 269 / 68 | [都余 44 金，前者升至二星](../output/mvp16-hands/growth-compare/1366x900/2-w3-promote-compare.png) |
| [种子 3，♠K ♥K](../output/mvp16-hands/growth-compare/1920x1080/3-w3-profession-preview.png) | 77 / 652 / 43 | 69 / 556 / 0 | [前者余 39 金并学到首个副职，后者余 44 金](../output/mvp16-hands/growth-compare/1366x900/3-w3-profession-compare.png) |

## 360 局里看到了什么

取种子 1 至 36，标准与险境各跑五种培养策略。沿用 `playMuster` 的选牌与奖励规则，第四波任命第一人为主将并解锁，轮流融合与首副职路线可同点换领。未购物，未手选特技。以下融合花费按该策略全部 72 局平均，末波时间只统计获胜局。

| 路线 | 胜局 | 全程未损生命的胜局 | 平均融合花费 | 胜局末波均时 |
|---|---:|---:|---:|---:|
| 专职升星 | 71 | 70 | 0 金 | 32.59 秒 |
| 轮流融合 | 71 | 68 | 122.43 金 | 27.63 秒 |
| 首副职优先 | 70 | 67 | 24.93 金 | 27.73 秒 |
| 集中融合 | 68 | 62 | 121.18 金 | 31.33 秒 |
| 轮流集训 | 59 | 52 | 0 金 | 35.92 秒 |

与 1.5 的 `after/flanks.json` 逐条比较，360 条主路线的全部 14 个摘要字段一致，含终局、生命、损血、花费、次数、最高攻击、末波用时及 RNG。两次测量的完整 JSON 逐字节相同。未改动计分、出牌、安置、融合、特技、经济、敌军、战斗、存档或推荐选牌规则。

在第 6 至 12 波复制合法备战快照，在副本上各自打完当波，统一给第一名士兵集训，原路线继续前逐字段核对快照。1,202 个末手决策点中有 798 组铁卫列盾对照、491 组亲征对照，两者有交集。804 个可留对的两手局面中 14 个与高分路线操作完全相同，余 790 组参与比较。

| 对照本手高分 | 组数 | 由败转守住 | 由守住转败 | 同守住时多留生命 | 同守住时快 / 慢至少 4 秒 |
|---|---:|---:|---:|---:|---:|
| 末手铁卫列盾 | 798 | 1 | 2 | 11 | 6 / 21 |
| 主将亲征 | 491 | 4 | 0 | 2 | 145 / 0 |
| 提前留对 | 790 | 1 | 0 | 13 | 11 / 25 |

留对和列盾救回的局面是同一条种子 25 第八波，改派补到的新对子也能守住。亲征对照有 415 组同时改变了战团，保持同一战团的 76 组里仍有 15 组快了至少 4 秒。以上是同波选择的实测，包含重复种子和相关局面。没有据此调整数值，也没有推算真人长期胜率。

## 复测记录

| 命令或检查 | 结果 |
|---|---|
| `npm test` | 原有 632 项，新增手牌选择与留对 10 项、同兵培养 5 项。最终 647 项通过，0 失败、0 跳过 |
| `npm run build` | 生产构建成功。Vite 仍提示主 JS 包超过 500 kB |
| `node scripts/verify-builds.mjs` | 种子 4、1、3 均第 12 波胜利，剩 12 生命。金币依次为 86、138、216，蓝水晶 54、58、35，击退 164、172、172 |
| `node scripts/verify-endless.mjs` | 通过。种子 4、1、3、8、9、7、6 分别于第 40、36、34、34、35、33、30 波失守 |
| `node scripts/measure-hand-routes.mjs <输出目录>` | 360 条路线，2,079 组同波对照，原路线状态逐次核对 |
| `node scripts/check-hand-routes-ui.mjs` | 每档 6 条，核对预选、刷新、手动改派、安置和实战。种子 6 验证生命损失及来源，15 验证首领超时和胜利 |
| `node scripts/check-held-pair-ui.mjs` | 每档 4 条两手对照，核对原卡 ID、军令、安置、开战队列、生命事件、战报和 RNG |
| `node scripts/check-growth-compare-ui.mjs` | 每档 4 条，对照同兵融合和集训，核对正式攻血疗、费用和刷新结果 |
| `LEGION_ECONOMY_GROUPS=journey LEGION_JOURNEY_SIZE=<分辨率> node scripts/check-economy-rewards-ui.mjs` | 两档各从封面新开种子 4，连续操作 165 步。均第 12 波胜利、生命 12、金币 86、蓝晶 54、击退 164。[1366 结算](../output/mvp16-hands/mvp/journey-1366x900/economy-journey-main-12-wave-victory.png) · [1920 结算](../output/mvp16-hands/mvp/journey-1920x1080/economy-journey-main-12-wave-victory.png) |
| `~/.bun/bin/bun scripts/build-legion-demo.mjs` | 使用生产构建生成单文件试玩，保留 1.5 包。断网检查使用独立 Chrome 测试目录和本地文件 |

开发版地址使用 `LEGION_TEST_URL=http://127.0.0.1:5313`，离线版使用指向生成文件的 `file://` 地址并禁用浏览器网络。三项新浏览器检查分别在 1366×900 和 1920×1080 下运行，起点是通过正常操作取得的检查点。每档 14 条，开发版和离线版合计 56 条，控制台错误均为空。逐组断言实际结果与引擎一致，再核对两种尺寸和两个版本的结果摘要。开关面板时若恰逢备战自动保存，用同一引擎补跑经过的时钟步数，再比较完整存档。[核对日志](../output/mvp16-hands/logs/ui-cross-check.log)

末次排查发现改印会原地更新手牌。把两张 2 同时印成 K 时，原来的留对提示会错误保留。已将标记改为记录当时的独立牌面，增加先失败后通过的规则测试。重新构建并在开发版、断网版的两档尺寸分别重跑留对脚本，含 4 次额外改印检查。核对原卡 ID 没变、牌面已变、改印费用和 RNG 正确、旧标记及快捷入口均已消失。[改印后实拍](../output/mvp16-hands/held-pair/1366x900/6-w7-reprinted.png)

另用 `node scripts/<脚本名>.mjs` 运行 `check-quick-fusion-ui`、`check-fusion-decisions-ui`、`check-lead-preview-ui`、`check-growth-ui`、`check-company-ui`、`check-desktop-table-ui` 与 `check-tutorial-h-ui`，全部通过。首次在隔离目录运行融合检查时缺构筑夹具，使用 `verify-builds` 正常生成后复测。初测发现新按钮缺游戏控件样式、冷启动截图可能早于背景解码、预览集训示例可能指向另一名士兵，均已修复并复测。

## 文件与边界

- 出牌比较及标记使用 `src/handRoutes.js`、`src/HandRoutes.vue`、`src/HandCards.vue`、`src/LegionGame.vue`、`src/desktop-table.css`。
- 培养和安置对照使用 `src/growthCompare.js`、`src/RecruitDecision.vue`、`src/ScoreBreakdown.vue`。
- 自动化覆盖在 `src/handRoutes.test.js`、`src/growthCompare.test.js`、三个新增浏览器脚本、`scripts/verify-ready-selection.mjs` 与 `scripts/measure-hand-routes.mjs`。同步更新 README、DESIGN、本记录和逐组 CSV。
- 比较只列最多三条代表性选择，不穷举随手牌触发、同点换领顺序、手动复令或未来补牌。实际升格和随机特技仍在正式出牌后揭晓。绿签只存在本次打开的牌桌，刷新后已选手牌和战团仍按旧存档恢复，留对提示本身不恢复。未改移动端。
- 下一步值得观察玩家看到这些取舍后会怎样选，尤其是主将亲征和专职升星的选择频率，以及玩家是否愿意把节省的金币用于改印、研习和额外出牌。
