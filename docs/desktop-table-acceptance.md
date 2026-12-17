# 桌面牌桌与实时战场验收

2026 年 12 月 2 日。在本地开发版 Chrome 中使用 100% 页面缩放，分别以 1366×900 和 1920×1080 运行标准远征。截图、DOM 命中测量和模拟器重放使用同一份项目代码。

## 牌桌与战场

| 第五波备战，CSS 像素 | 1366×900 | 1920×1080 |
| --- | ---: | ---: |
| 主操作台宽 × 高 | 863 × 756 | 1213 × 936 |
| 战场栏宽 × 高 | 448 × 756 | 630 × 936 |
| 此状态下的实际画布宽 × 高 | 446 × 553 | 628 × 733 |
| 顶部状态栏高度 | 45 | 45 |

主操作台和战场栏各占两栏净宽的约 66% 和 34%。手牌、换牌和出牌按钮固定在计分明细的滚动区上方。进入工坊、军议或商店时顶部保留真实手牌。备战时点击这排小牌会返回出牌区并选中该牌。三选一仍然直接点击奖励领取。首领蓄力、戏法、引导和通知使用战场窗口自身的上下空间。常规备战通知的预留行使提示消失时画布坐标保持稳定。

战场读取原始开放战场像素图，裁掉源图顶部 12%，按等比例填满窗口，底图单独降对比。备战单位按各自原始绘制宽高放大 1.70 倍。交战时八名及以下用 1.65 倍，从九名起连续过渡，达到二十名后保持 1.45 倍。最终屏幕像素大小还取决于双方阵线距离。相机按存活单位两端、身体宽度和头部状态的预留空间取景。视图内命中、拖动抓点和布阵落点复用同一份投影数据。

桌面封面保留原画和双语标题。插画下独立预留 84 像素操作带，新玩家默认聚焦“开始新局”，有进行中存档时聚焦“继续远征”。模式、每日入口在开局选择页，传承、三本图鉴和设置保留在封面底栏。

## 实际操作

- 两档尺寸均在第五波把同一名正式士兵从画面上拖到世界坐标 (449, 321)，重新点中打开对应详情，刷新后站位仍一致。误差小于 0.001 个世界坐标单位。
- 在工坊顶部选牌、免费换牌、再次选牌、滚动计分明细、刷新读档、出牌并完成满编安置。明细滚到最底时，手牌、出牌和出战按钮的位置相同，中心仍能命中。
- 分别检查了第五波交战的 17 名存活单位，以及第十二波发出“断线裁决”时的 11 名存活单位。所有绘制边界均在窗口内。预警在画布上方，点击继续后由真实时钟推进。两档的小战场中，第五波最小单位的可点区域高度分别为 29、41 像素。
- 双兵融合、空槽继承、同技升级、满槽替换、取消与快捷融合均通过实际控件操作。五特技材料兵在两档尺寸都能同时看到五项特技和确认栏。三手连续融合的技能、经验、金币、RNG 以及随后的战报与规则重放一致。
- 两档均实际执行补给、购物、研习、军令预览、交战、战报和读档。救护记录为第三手签发，战斗 8.4 秒治疗闭盔刀卫 18。引导重看、零生命再次突破失败、胜负后重开和返回封面均已验证。
- 两个独立浏览器会话从无存档封面开始，以种子 4 各连续走完 162 个记录动作、十二波交战和最终胜利。回放按原脚本使用真实页面控件和出牌、融合处理函数，所有战斗通过浏览器模拟时钟完成。

## 命令与结果

临时服务使用 `npm run dev -- --host 127.0.0.1 --port 5235 --strictPort`。下表浏览器脚本均使用环境变量 `LEGION_TEST_URL=http://127.0.0.1:5235`。验收结束后已关闭这个 Vite 进程，并用 `lsof` 确认 5235 端口释放。

| 命令 | 结果 |
| --- | --- |
| `npm test` | 522 项通过，失败 0，跳过 0。含原有 519 项和新增 3 项相机与快照测试 |
| `npm run build` | Vite 生产构建成功，保留主 JS 包超过 500 kB 的体积提示 |
| `node scripts/verify-builds.mjs` | 三条标准路线均在第 12 波胜利 |
| `node scripts/verify-endless.mjs` | 标准对照与七条无尽路线通过 |
| `node scripts/check-desktop-table-ui.mjs` | 两档封面、真实手牌、布阵、点选、读档、投影边界、普通战和首领战通过 |
| `node scripts/check-interface-ui.mjs` | 桌面各 29 个页面状态；原有四种小窗口的商店与三种结局回归通过 |
| `node scripts/check-fusion-decisions-ui.mjs`、`node scripts/check-quick-fusion-ui.mjs` | 双兵融合、技能继承、安置、实战和战报通过 |
| `node scripts/check-experience-ui.mjs`、`node scripts/check-main-mvp-ui.mjs` | 引导、跳过、帮助重看、商店、军令、失败和胜利重开通过 |
| `node scripts/check-order-branches-ui.mjs`、`node scripts/check-book-rescue-ui.mjs` | 研习二、三级、坚守、真实低血救护和恢复测试通过 |
| `node scripts/check-combat-hud-ui.mjs` | 七种尺寸、首领预警、长提示、六位数余额、触控与实际指令目标通过 |
| `node scripts/check-battle-density-ui.mjs` | 三处密集战场、三种尺寸，六次战斗回放的终局哈希与对应纯引擎哈希一致 |
| `LEGION_ECONOMY_GROUPS=journey LEGION_JOURNEY_SIZE=1366x900 node scripts/check-economy-rewards-ui.mjs` | 从开局连续通关，第十二波直接胜利 |
| 上一命令将 `LEGION_JOURNEY_SIZE` 改为 `1920x1080` | 独立开局、连续通关，终局资源与击退数一致 |

高密度脚本原来的种子 7 在当前玩法版本的第六波会上阵牧师、长弓手和枪兵，无法验证骑兵。本轮保留骑兵、首领同时在场的硬断言，使用合法路线 A 的种子 6，并用纯引擎重放固定精确的终局哈希。原来的拥挤度阈值、死亡与点选检查仍保留。历史截图与新版本回放分别存放。

| 标准种子 | 结局 | 剩余生命 | 金币 | 蓝水晶 | 击退 |
| ---: | --- | ---: | ---: | ---: | ---: |
| 4 | 第 12 波胜利 | 12 | 89 | 54 | 162 |
| 1 | 第 12 波胜利 | 12 | 144 | 62 | 163 |
| 3 | 第 12 波胜利 | 12 | 216 | 35 | 172 |

## 截图和测量记录

| 实际页面 | 1366×900 | 1920×1080 |
| --- | --- | --- |
| 首次封面 | [截图](../output/desktop-table/1366x900/01-cover-new.png) | [截图](../output/desktop-table/1920x1080/01-cover-new.png) |
| 有存档的封面 | [截图](../output/desktop-table/1366x900/02-cover-saved.png) | [截图](../output/desktop-table/1920x1080/02-cover-saved.png) |
| 第五波手牌与计分 | [截图](../output/desktop-table/1366x900/04-hand-preview.png) | [截图](../output/desktop-table/1920x1080/04-hand-preview.png) |
| 拖兵后打开对应详情 | [截图](../output/desktop-table/1366x900/03-inspect-after-drag.png) | [截图](../output/desktop-table/1920x1080/03-inspect-after-drag.png) |
| 五特技融合预览 | [截图](../output/fusion-review/1366x900/05-five-talents.png) | [截图](../output/fusion-review/1920x1080/05-five-talents.png) |
| 波后补给 | [截图](../output/ui-review/1366x900/20-reward.png) | [截图](../output/ui-review/1920x1080/20-reward.png) |
| 小丑商店 | [截图](../output/ui-review/1366x900/21-market.png) | [截图](../output/ui-review/1920x1080/21-market.png) |
| 军令研习 | [截图](../output/order-branches/1366x900/01-study.png) | [截图](../output/order-branches/1920x1080/01-study.png) |
| 普通战与首领预警 | [普通战](../output/desktop-table/1366x900/05-ordinary-battle.png) · [首领战](../output/desktop-table/1366x900/06-boss-warning.png) | [普通战](../output/desktop-table/1920x1080/05-ordinary-battle.png) · [首领战](../output/desktop-table/1920x1080/06-boss-warning.png) |
| 战报、胜利、失败 | [战报](../output/corps-review/1366x900/04-wave-report.png) · [连续通关](../output/mvp/journey-1366x900/economy-journey-main-12-wave-victory.png) · [失败](../output/mvp/1366x900/03-zero-loss.png) | [战报](../output/corps-review/1920x1080/04-wave-report.png) · [连续通关](../output/mvp/journey-1920x1080/economy-journey-main-12-wave-victory.png) · [失败](../output/mvp/1920x1080/03-zero-loss.png) |

[页面逐项检查](../output/ui-review/index.html) · [实际坐标与点选结果](../output/desktop-table/measurements.json) · [三场战斗的普通与快速回放哈希](../output/battle-density/desktop-table/after/report.json)

## 文件与限制

- 页面与牌桌样式涉及 `src/LegionGame.vue`、`src/JokerTable.vue`、`src/HandCards.vue`、`src/TableMuster.vue`、`src/desktop-table.css`、`src/main.js`。
- 视图投影与标记涉及 `src/tableCamera.js`、`src/battlefield.js`、`src/battlefieldUnits.js`、`src/fieldReadability.js`、`src/hostileSignals.js`。
- 回归涉及 `src/tableCamera.test.js`、`scripts/check-desktop-table-ui.mjs`、`scripts/check-quick-fusion-ui.mjs`、`scripts/check-combat-hud-ui.mjs`、`scripts/check-battle-density-ui.mjs` 和本记录。

近战接触时仍允许局部遮挡，命中测试以实际绘制顺序中的前景单位为准。验收覆盖桌面 Chrome 的实测状态与现有响应式回归；本轮没有进行跨浏览器或低配显卡帧率测量。
