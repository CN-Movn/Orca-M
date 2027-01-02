# Orca-M 美术与图标资源体系规范

> 位置：`mobile/src/orcam/assets/**`（唯一事实源）
> 定位：Orca-M 全应用图标、品牌标、Bot 头像、空状态插画与 App Logo 的专职美术资源层。极简、秩序、静纸质感，彻底去 AI 味。

---

## 1. 审美铁律与禁止清单

### 1.1 零容忍反模式

- **禁止 Emoji 充当 UI 图标**：火箭、机器人、齿轮、闪光、火焰、对话气泡、文件夹等任何 Emoji、符号字体、颜文字都不得出现在图标、按钮、标题、状态标签或资源数据中（单元测试会扫描整个资源目录与全部注册表）。
- **禁止廉价炫彩**：无紫蓝渐变、无霓虹发光、无毛玻璃、无厚重 3D、无塑料高光。
- **禁止 AI 生成风 Bot 头像**：不做卡通机器人、膨胀圆润头身、夸张表情、3D 渲染；只走静纸墨迹徽章、瑞士几何与极简线描动物轮廓。
- **禁止线条与构图失序**：不混用线宽（系统图标统一 `1.75`，空状态统一 `1.5`，头像统一 `2`），不混搭实心/空心（选中态除外），不越出光学安全框，不圆角与直角随机混用（端帽、连接点统一 `round`）。
- **禁止外部依赖与图标字体**：仅复用 `mobile/` 既有 `react-native-svg` 与 `lucide-react-native`，零新增第三方依赖、零外网 CDN、应用内使用纯矢量，Android 启动资源按密度导出 PNG。
- **禁止跨层重复造轮子**：业务 UI 只通过 `mobile/src/orcam/assets/index.ts` 的契约组件消费资源，不直接内联 SVG 或 Emoji。

### 1.2 统一视觉语言

对标 Linear / Things 3 / Apple SF Symbols / Orca Desktop 静纸质感：

- 单色 `currentColor` 驱动：浅色主墨 `#111317`、次墨 `#525866`；深色主墨 `#F4F5F7`、次墨 `#9CA3AF`。
- 选中态克制表达：仅使用 **12% 透明填充**（`fillOpacity = 0.12`）或 **精准实心核心区**（如 Feed 下半托盘、Bots 镂空脸谱、Sessions 实心气泡、Usage 实心表盘）或主色实心圆点，不做炫彩、不做粗重描边膨胀。
- 先审计复用，再克制自绘：通用动作（搜索、返回、复制、删除、分享等）封装 `lucide-react-native` 的语义别名并统一锁死 `24×24` 栅格与 `1.75` 线宽；Orca-M 专属概念（Feed 托盘、Bot 脸谱、用量仪表、工作树分叉、Bot 协作群、本机 PRoot 引擎、编排、技能包、四视图、四态圆点等）手写极简几何路径。

---

## 2. 栅格、线宽与光学平衡

| 资产类型                        | viewBox     | 光学安全框                | 默认线宽 | 端点/连接         | 说明                                                                                                     |
| ------------------------------- | ----------- | ------------------------- | -------- | ----------------- | -------------------------------------------------------------------------------------------------------- |
| 系统线性图标 `OrcaMIcon`        | `24 × 24`   | `20 × 20`（四边内缩 2px） | `1.75`   | `round` / `round` | 手绘路径与 Lucide 别名均收敛在 `2..22` 内                                                                |
| 品牌标 `OrcaMBrandMark`         | `24 × 24`   | `20 × 20`（内缩 2px）     | 填充图形 | —                 | 24 栅格标志乘 `translate(2 2) scale(0.8333333333)`；OpenCode 512 画布乘 `translate(-4 -4) scale(0.0625)` |
| Bot 头像 `OrcaMBotAvatar`       | `48 × 48`   | 内容约 `10..38`           | `2`      | `round` / `round` | 圆角纸底 `rx = 11`，32dp–48dp 清晰辨识                                                                   |
| 空状态 `OrcaMEmptyIllustration` | `64 × 64`   | 内容约 `10..54`           | `1.5`    | `round` / `round` | 单色线描 + 极少实心点，安静融入静纸背景                                                                  |
| App Logo `OrcaMAppLogo`         | `100 × 100` | D1-b2 双路径居中优化      | 实心填充 | 深色 1px 细描边   | 圆角黑底徽章 `rx = 23`，D1-b2 等宽两竖与跃鲸右撇，单层黑底                                               |

实现细节：

- 所有手绘图标、品牌标、头像、空状态插画均以**纯路径数据**登记在纯 TypeScript 模块中，组件只负责映射 `stroke` / `fill` / `strokeWidth` / `fillOpacity`，便于统一渲染、静态校验与生成总览画册。
- 单元测试使用完整 SVG path 解析器校验每条自定义路径：命令合法、参数个数正确、圆弧半径有效、包围盒（含曲线控制点与圆弧极值）严格落在安全框内。
- 光学平衡：`feed` 托盘、`sessions` 气泡、`bots` 脸谱、`usage` 仪表、`more` 三圆点直接沿用 Orca 手机端既有 glyph 几何与比例；其余手绘图标统一在 `24` 栅格内以 `2..22` 为界，避免视觉重心忽大忽小。

---

## 3. 配色表

### 3.1 中性色与静纸表面（`ORCAM_ASSET_SPEC.colors`）

| 角色                  | 浅色      | 深色      | 用途                              |
| --------------------- | --------- | --------- | --------------------------------- |
| 主墨 `primary`        | `#111317` | `#F4F5F7` | 默认图标颜色、主文本、主品牌 mono |
| 次墨 `secondary`      | `#525866` | `#9CA3AF` | 次要图标、空状态默认色、说明文本  |
| 静纸画布 `background` | `#F6F6F7` | `#0E0E10` | 页面画布、插画衬底                |
| 浮卡 `surface`        | `#FFFFFF` | `#18181B` | 卡片                              |

### 3.2 四态信号色（`ORCAM_ASSET_SPEC.signals`）

| 状态       | 键          | 色值      | 表达                                               |
| ---------- | ----------- | --------- | -------------------------------------------------- |
| 异常报错   | `error`     | `#E5484D` | 最高优先级，仅错误/异常/未登录等需要立即知晓的问题 |
| 需要你处理 | `needsYou`  | `#E5A000` | 待审批、提问、权限确认等 needs-you                 |
| 已交付未读 | `delivered` | `#2E9E5B` | 新回复/已交付未读，点开即消                        |
| 运行中     | `running`   | `#525866` | 静默轻环，不点亮底栏或角标                         |
| 静默空闲   | `idle`      | `#9CA3AF` | 无信号、无圆点                                     |

优先级：`error > needsYou > delivered > idle`（`ORCAM_ASSET_SPEC.signalPriority`）。

`OrcaMIcon` 的 `status-error` / `status-needs-you` / `status-delivered` / `status-running` / `status-idle` 在未显式传入 `color` 时会自动落到对应信号色；一旦传入 `color` 则以调用方为准。

### 3.3 D1-b2（黄金光学等粗 · 鲸韵锋芒版）· Orca-M 应用标志

`logo/logo.ts` 保存唯一的 100 × 100 母版双路径与精确换算变换：采用 `D1-b2` 居中权威矢量源 `proposal-c1.svg`（512 栅格 `translate(258.989305 256.588492522) scale(0.98010)`，白色双路径几何包围盒在 512 画布上左右/上下留白严格对称），按 `100 / 512` 精确换算为 `translate(50.5838486328125 50.114939945703125) scale(0.19142578125)`，白色双路径（等宽左右两竖与跃鲸右撇）在 100 网格内宽约 50.52%、高约 33.15% 且左右上下对称居中。徽章本身为 `rx = 23`（23%）的纯黑圆角矩形，直接立在页面背景上，禁止再套白色/浅色内边距卡片或双框。深色模式下叠加 1px `rgba(255,255,255,0.12)` 极细描边，避免黑底融进纯黑页面。三种变体共用同一双路径轮廓与换算变换。

| 变体       | 图形                | 背景    |
| ---------- | ------------------- | ------- |
| square     | #FFFFFF             | #000000 |
| dark       | #FFFFFF             | #000000 |
| monochrome | color，默认 #111317 | 透明    |

Android 资源在 `mobile/assets/orcam-launcher/`，文件名以双下划线分隔资源目录和文件名。Orca-M v0.3.1 起统一为 `D1-b2` 黑底白 M 品牌：纯黑 `#000000` 徽章底、纯白 `#FFFFFF` D1-b2 双路径，保留 mcode_icon_* 名称以兼容现有清单和 Expo 配置。按 mdpi、hdpi、xhdpi、xxhdpi、xxxhdpi 顺序导出。

| 资源              | 边长（px）                   | 绘制规范                                                                                             |
| ----------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| mcode_icon_fg     | 108 / 162 / 216 / 324 / 432  | 透明底白色 D1-b2，按 0.86 缩放居中（宽约 46.9 dp，最大半径约 27.85 dp），严格处于直径 66 dp 安全圆内 |
| ic_launcher       | 48 / 72 / 96 / 144 / 192     | 48 dp 画布内纯黑圆角徽章（`rx = 23%`），白色 D1-b2 双路径按 512 提议比例绘制，四角透明               |
| ic_launcher_round | 48 / 72 / 96 / 144 / 192     | 48 dp 纯黑圆形徽章，白色 D1-b2 双路径按 512 提议比例绘制，圆外透明                                   |
| splashscreen_logo | 288 / 432 / 576 / 864 / 1152 | 透明底白色 D1-b2，按包围盒居中（宽占 45%），适配 Android 12+ 中央 66.7% 安全圆，配合纯黑开屏底       |

Android 8+ 使用纯黑背景与透明前景（白色 D1-b2），Android 13+ 单色矢量复用前景变换。通知栏使用 24 dp 透明底白色 D1-b2 矢量。Android 插件按资源名复制开屏 PNG，其他平台的开屏配置独立。`mobile/assets/icon.png` 为 1024 满版纯黑 D1-b2，`adaptive-icon.png` 沿用前景比例，`splash-icon.png` 为透明底 45% 宽 D1-b2，`favicon.png` 与 mdpi 圆角图标一致，`notification-icon.png` 为 56 px 透明底单色 D1-b2 轮廓。

---

## 4. 公共导出契约（`mobile/src/orcam/assets/index.ts`）

```ts
export const ORCAM_ASSET_SPEC // 统一规格：viewBox / 安全框 / 1.75 线宽 / 调色板 / 信号色 / 各资源默认值
export function OrcaMAppLogo(props: { size?: number; variant?: 'square' | 'monochrome' | 'dark'; color?: string }): JSX.Element
export function OrcaMIcon(props: { name: OrcaMIconName; size?: number; color?: string; strokeWidth?: number; active?: boolean }): JSX.Element
export const ORCAM_ICON_NAMES // 109 个语义键（只读元组，无重复）
export const ORCAM_ICON_SOURCES // 语义键 → 手绘 glyph / Lucide 别名
export const ORCAM_ICON_GROUPS // navigation / settings / workspace / status / actions 分组
export const ORCAM_SETTINGS_ENTRIES // 20 个设置入口与图标的显式映射
export function OrcaMBrandMark(props: { brand: OrcaMBrandId; size?: number; tone?: 'mono' | 'subtle'; dark?: boolean }): JSX.Element
export const ORCAM_BRAND_IDS // 9 家品牌：opencode / codex / antigravity / claude / github / slack / linear / google / mcp
export function OrcaMBotAvatar(props: { preset: OrcaMAvatarPreset; size?: number; dark?: boolean }): JSX.Element
export const ORCAM_AVATAR_PRESETS // 10 套头像预设
export function OrcaMEmptyIllustration(props: { kind: OrcaMEmptyKind; size?: number; color?: string }): JSX.Element
export const ORCAM_EMPTY_KINDS // feed / bots / projects / diff / tasks / artifacts / search
```

同时导出全部类型：`OrcaMAppLogoProps`、`OrcaMAppLogoVariant`、`OrcaMIconName`、`OrcaMIconProps`、`OrcaMIconSource`、`OrcaMIconShape`、`OrcaMCustomIconDef`、`OrcaMBrandId`、`OrcaMBrandTone`、`OrcaMBrandMarkProps`、`OrcaMAvatarPreset`、`OrcaMBotAvatarProps`、`OrcaMEmptyKind`、`OrcaMEmptyIllustrationProps`、`OrcaMThemeMode`、`OrcaMSignalName`、`OrcaMSignalPriority`，以及原始数据注册表 `ORCAM_LOGO`、`ORCAM_LOGO_DARK`、`ORCAM_CUSTOM_ICONS`、`ORCAM_BRANDS`、`ORCAM_AVATARS`、`ORCAM_EMPTY_ILLUSTRATIONS`。

### 4.1 典型用法

```tsx
import {
  OrcaMAppLogo,
  OrcaMIcon,
  OrcaMBrandMark,
  OrcaMBotAvatar,
  OrcaMEmptyIllustration,
  ORCAM_ASSET_SPEC
} from '@/orcam/assets'

// 1. 系统图标（浅色主墨 / 深色主墨由调用方传入）
<OrcaMIcon name="view-chat" size={20} />
<OrcaMIcon name="terminal" size={20} color={ORCAM_ASSET_SPEC.colors.dark.primary} active />

// 2. 底栏（选中态自动切换为克制实心核心）
<OrcaMIcon name="feed" size={24} active={tab === 'feed'} />
<OrcaMIcon name="bots" size={24} active={tab === 'bots'} />
<OrcaMIcon name="projects" size={24} active={tab === 'projects'} />
<OrcaMIcon name="more" size={24} active={moreOpen} />

// 3. 四态信号
<OrcaMIcon name="status-error" size={8} />
<OrcaMIcon name="status-needs-you" size={8} />
<OrcaMIcon name="status-delivered" size={8} />

// 4. App Logo：方形 / 单色 / 深色
<OrcaMAppLogo size={32} variant="square" />
<OrcaMAppLogo size={32} variant="dark" />
<OrcaMAppLogo size={28} variant="monochrome" color="#111317" />

// 5. 品牌标：列表默认 mono，详情卡头部可用 subtle 低饱和点缀
<OrcaMBrandMark brand="codex" size={20} />
<OrcaMBrandMark brand="claude" size={24} tone="subtle" />
<OrcaMBrandMark brand="opencode" size={24} tone="subtle" dark />

// 6. Bot 头像与空状态
<OrcaMBotAvatar preset="orca" size={40} />
<OrcaMBotAvatar preset="seal" size={32} dark />
<OrcaMEmptyIllustration kind="search" size={64} />
<OrcaMEmptyIllustration kind="diff" size={64} color={ORCAM_ASSET_SPEC.colors.dark.secondary} />
```

---

## 5. 全量资产目录

### 5.1 资产总数统计

| 类别                                       |    数量 | 明细                                                     |
| ------------------------------------------ | ------: | -------------------------------------------------------- |
| 语义图标键 `ORCAM_ICON_NAMES`              | **109** | 手绘语义键 39（含别名）+ Lucide 语义别名 70              |
| 独立手绘图标几何 `ORCAM_CUSTOM_ICONS`      |  **30** | 含 idle / active 两套几何变体                            |
| 品牌标 `ORCAM_BRAND_IDS`                   |   **9** | 每家 2 种 tone × 2 种主题 = 36 套渲染组合                |
| Bot 头像 `ORCAM_AVATAR_PRESETS`            |  **10** | 每套浅色/深色双配色，支持 32 / 40 / 48 / 72 尺寸         |
| 空状态插画 `ORCAM_EMPTY_KINDS`             |   **7** | 每套 4–9 条单色线描路径                                  |
| App Logo                                   |   **1** | D1-b2 双路径矢量，3 个变体（square / monochrome / dark） |
| 20 个设置入口映射 `ORCAM_SETTINGS_ENTRIES` |  **20** | 与 Orca 桌面端设置树 20 个一级入口一一对齐               |

分组计数：`navigation` 12、`settings` 23（20 项主映射 + engine/proot/hosts/account 补充）、`workspace` 12、`status` 5、`actions` 62。

### 5.2 设置树 20 项映射（`ORCAM_SETTINGS_ENTRIES`）

|   # | 设置入口           | 语义图标键         | 来源                       | 说明                                             |
| --: | ------------------ | ------------------ | -------------------------- | ------------------------------------------------ |
|   1 | 通用               | `general`          | Lucide `SlidersHorizontal` | 工作区目录、编辑器与 Diff、确认、CLI、代理       |
|   2 | 外观               | `appearance`       | Lucide `SunMoon`           | 浅/深主题、用量显示、语言、终端字体              |
|   3 | 智能体             | `agents`           | Lucide `Cpu`               | Chat/TUI 打开方式、检测与安装、权限、更新        |
|   4 | AI 提供商账户      | `accounts`         | 手绘 `accounts`            | 12+ 家提供商登录、账号切换与优先级               |
|   5 | Bots               | `bots`             | 手绘 `bots`                | 启用开关、排队跟进、Soul / Memory                |
|   6 | 聊天与语音         | `chat-voice`       | 手绘 `chat-voice`          | 字号、回合摘要、听写与语音                       |
|   7 | 编排               | `orchestration`    | 手绘 `orchestration`       | 编排技能、Worker 嵌套层数、协调者审批            |
|   8 | 自动化             | `automations`      | Lucide `Zap`               | 入口开关、日程/Cron、运行历史                    |
|   9 | 技能与 MCP         | `skills`           | 手绘 `skills`              | 本机 Skills 目录、MCP 服务器目录与探测           |
|  10 | 统计与用量         | `usage`            | 手绘 `usage`               | 工作时长、PR 统计、分提供商额度                  |
|  11 | 工作区与清理       | `cleanup`          | 手绘 `cleanup`             | 手动审阅、自动清理规则、保护                     |
|  12 | 终端               | `terminal`         | 手绘 `terminal`            | 字体预览、按键行、预测回显、PRoot Shell          |
|  13 | Git 与代码审查     | `git-review`       | Lucide `GitPullRequest`    | 分支前缀、重命名模板、Commit/PR 食谱             |
|  14 | 项目设置           | `project-settings` | 手绘 `project-settings`    | 图标、仓库成员、密钥、Hooks、MCP                 |
|  15 | 集成（代码与任务） | `integrations`     | 手绘 `integrations`        | GitHub / GitLab / Bitbucket / Linear / Jira      |
|  16 | 浏览器             | `browser`          | 手绘 `browser`             | 链接打开方式、主页/搜索引擎、Browser Use         |
|  17 | 通知               | `notifications`    | Lucide `Bell`              | 完成/需输入/响铃、仅需我时、声音震动             |
|  18 | 隐私、搜索与诊断   | `privacy`          | 手绘 `privacy`             | 会话全文搜索、匿名数据、故障排查与脱敏导出       |
|  19 | 实验性             | `experimental`     | 手绘 `experimental`        | 空闲智能体休眠、浅克隆 Git 存储整理              |
|  20 | 关于与更新         | `about`            | 手绘 `about`               | Orca-M 版本、GitHub Release 检查与安装、开源支持 |

### 5.3 图标分组总览

| 分组         | 键数 | 语义键                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------ | ---: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `navigation` |   12 | `feed` `bots` `bot` `projects` `more` `sessions` `activity` `usage` `automations` `tasks` `artifacts` `skills`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `settings`   |   23 | `general` `appearance` `agents` `accounts` `bots` `chat-voice` `orchestration` `automations` `skills` `usage` `cleanup` `terminal` `git-review` `project-settings` `integrations` `browser` `notifications` `privacy` `experimental` `about` `engine` `hosts` `account`                                                                                                                                                                                                                                                                                                             |
| `workspace`  |   12 | `worktree` `branch` `bot-group` `view-chat` `chat` `view-diff` `diff` `view-terminal` `view-files` `files` `file` `panel`                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `status`     |    5 | `status-error` `status-needs-you` `status-delivered` `status-running` `status-idle`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `actions`    |   62 | `search` `plus` `close` `check` `minus` `chevron-right` `chevron-down` `chevron-left` `chevron-up` `arrow-left` `arrow-right` `arrow-up` `arrow-down` `external-link` `reset` `refresh` `lock` `grip` `info` `alert` `copy` `edit` `delete` `share` `download` `upload` `filter` `sort` `calendar` `clock` `play` `pause` `stop` `mic` `paperclip` `send` `handoff` `user` `users` `folder` `sliders` `link` `pin` `star` `eye` `eye-off` `wifi` `wifi-off` `sun` `moon` `monitor` `globe` `wrench` `shield` `life-buoy` `mute` `clone` `import` `history` `engine` `proot` `orcad` |

### 5.4 全部 109 个语义图标键

|   # | 语义键             | 来源                       | 说明                        |
| --: | ------------------ | -------------------------- | --------------------------- |
|   1 | `feed`             | 手绘 `feed`                | 动态收件托盘                |
|   2 | `bots`             | 手绘 `bots`                | Bot 脸谱（Orca 原版 glyph） |
|   3 | `bot`              | 手绘 `bots`                | 别名 → bots                 |
|   4 | `projects`         | 手绘 `projects`            | 项目 / 工作区文件夹         |
|   5 | `more`             | 手绘 `more`                | 更多（三圆点，选中略大）    |
|   6 | `sessions`         | 手绘 `sessions`            | 会话气泡                    |
|   7 | `activity`         | Lucide `Bell`              | 活动通知铃铛                |
|   8 | `usage`            | 手绘 `usage`               | 用量仪表盘                  |
|   9 | `automations`      | Lucide `Zap`               | 自动化闪电                  |
|  10 | `tasks`            | Lucide `ListTodo`          | 任务清单                    |
|  11 | `artifacts`        | Lucide `Files`             | 产物文件组                  |
|  12 | `skills`           | 手绘 `skills`              | 技能包 / 叠层               |
|  13 | `general`          | Lucide `SlidersHorizontal` | 通用                        |
|  14 | `appearance`       | Lucide `SunMoon`           | 外观                        |
|  15 | `agents`           | Lucide `Cpu`               | 智能体                      |
|  16 | `accounts`         | 手绘 `accounts`            | AI 提供商账户               |
|  17 | `chat-voice`       | 手绘 `chat-voice`          | 聊天与语音                  |
|  18 | `orchestration`    | 手绘 `orchestration`       | 编排（协调者→Worker）       |
|  19 | `cleanup`          | 手绘 `cleanup`             | 工作区与清理                |
|  20 | `terminal`         | 手绘 `terminal`            | 终端                        |
|  21 | `git-review`       | Lucide `GitPullRequest`    | Git 与代码审查              |
|  22 | `project-settings` | 手绘 `project-settings`    | 项目设置                    |
|  23 | `integrations`     | 手绘 `integrations`        | 集成（插头）                |
|  24 | `browser`          | 手绘 `browser`             | 浏览器                      |
|  25 | `notifications`    | Lucide `Bell`              | 通知                        |
|  26 | `privacy`          | 手绘 `privacy`             | 隐私、搜索与诊断            |
|  27 | `experimental`     | 手绘 `experimental`        | 实验性                      |
|  28 | `about`            | 手绘 `about`               | 关于与更新                  |
|  29 | `engine`           | 手绘 `engine`              | 本机 PRoot 引擎（容器）     |
|  30 | `proot`            | 手绘 `engine`              | 别名 → engine               |
|  31 | `orcad`            | 手绘 `engine`              | 别名 → engine               |
|  32 | `hosts`            | Lucide `MonitorSmartphone` | 主机 / 本机设备             |
|  33 | `account`          | Lucide `User`              | 账户                        |
|  34 | `worktree`         | 手绘 `worktree`            | 工作树分叉                  |
|  35 | `branch`           | 手绘 `worktree`            | 别名 → worktree             |
|  36 | `bot-group`        | 手绘 `bot-group`           | Bot 协作群                  |
|  37 | `view-chat`        | 手绘 `view-chat`           | 工作区四视图 · 对话         |
|  38 | `chat`             | 手绘 `view-chat`           | 别名 → view-chat            |
|  39 | `view-diff`        | 手绘 `view-diff`           | 工作区四视图 · 变更 / Diff  |
|  40 | `diff`             | 手绘 `view-diff`           | 别名 → view-diff            |
|  41 | `view-terminal`    | 手绘 `terminal`            | 工作区四视图 · 终端         |
|  42 | `view-files`       | 手绘 `view-files`          | 工作区四视图 · 文件         |
|  43 | `files`            | 手绘 `view-files`          | 别名 → view-files           |
|  44 | `file`             | 手绘 `view-files`          | 别名 → view-files           |
|  45 | `panel`            | Lucide `PanelRight`        | Bot 面板                    |
|  46 | `status-error`     | 手绘 `status-error`        | 异常报错（#E5484D）         |
|  47 | `status-needs-you` | 手绘 `status-needs-you`    | 需要你处理（#E5A000）       |
|  48 | `status-delivered` | 手绘 `status-delivered`    | 已交付未读（#2E9E5B）       |
|  49 | `status-running`   | 手绘 `status-running`      | 运行中轻环                  |
|  50 | `status-idle`      | 手绘 `status-idle`         | 静默空闲                    |
|  51 | `search`           | Lucide `Search`            | 搜索                        |
|  52 | `plus`             | Lucide `Plus`              | 新建 / 添加                 |
|  53 | `close`            | Lucide `X`                 | 关闭 / 清除                 |
|  54 | `check`            | Lucide `Check`             | 确认 / 完成                 |
|  55 | `minus`            | Lucide `Minus`             | 移除 / 减少                 |
|  56 | `chevron-right`    | Lucide `ChevronRight`      | 右折叠箭头                  |
|  57 | `chevron-down`     | Lucide `ChevronDown`       | 下展开箭头                  |
|  58 | `chevron-left`     | Lucide `ChevronLeft`       | 左箭头                      |
|  59 | `chevron-up`       | Lucide `ChevronUp`         | 上箭头                      |
|  60 | `arrow-left`       | Lucide `ArrowLeft`         | 返回                        |
|  61 | `arrow-right`      | Lucide `ArrowRight`        | 前进                        |
|  62 | `arrow-up`         | Lucide `ArrowUp`           | 上移                        |
|  63 | `arrow-down`       | Lucide `ArrowDown`         | 下移                        |
|  64 | `external-link`    | Lucide `ArrowUpRight`      | 外链 ↗                      |
|  65 | `reset`            | Lucide `RotateCcw`         | 重置顺序                    |
|  66 | `refresh`          | Lucide `RefreshCw`         | 刷新                        |
|  67 | `lock`             | Lucide `Lock`              | 锁定（Feed 固定首位）       |
|  68 | `grip`             | 手绘 `grip`                | 拖拽手柄                    |
|  69 | `info`             | Lucide `Info`              | 信息                        |
|  70 | `alert`            | Lucide `TriangleAlert`     | 警示                        |
|  71 | `copy`             | Lucide `Copy`              | 复制                        |
|  72 | `edit`             | Lucide `Pencil`            | 编辑                        |
|  73 | `delete`           | Lucide `Trash2`            | 删除                        |
|  74 | `share`            | Lucide `Share2`            | 分享 / 导出                 |
|  75 | `download`         | Lucide `Download`          | 下载                        |
|  76 | `upload`           | Lucide `Upload`            | 上传 / 导入                 |
|  77 | `filter`           | Lucide `Filter`            | 筛选                        |
|  78 | `sort`             | Lucide `ArrowUpDown`       | 排序                        |
|  79 | `calendar`         | Lucide `Calendar`          | 日程                        |
|  80 | `clock`            | Lucide `Clock`             | 时间 / 最近                 |
|  81 | `play`             | Lucide `Play`              | 播放 / 启动                 |
|  82 | `pause`            | Lucide `Pause`             | 暂停                        |
|  83 | `stop`             | Lucide `Square`            | 停止                        |
|  84 | `mic`              | Lucide `Mic`               | 语音 / 听写                 |
|  85 | `paperclip`        | Lucide `Paperclip`         | 附件                        |
|  86 | `send`             | Lucide `Send`              | 发送 / 交办                 |
|  87 | `handoff`          | Lucide `Forward`           | 交办给 Bot                  |
|  88 | `user`             | Lucide `User`              | 用户                        |
|  89 | `users`            | Lucide `Users`             | 成员 / 群组                 |
|  90 | `folder`           | Lucide `Folder`            | 文件夹                      |
|  91 | `sliders`          | Lucide `SlidersHorizontal` | 调节 / 设置                 |
|  92 | `link`             | Lucide `Link`              | 链接                        |
|  93 | `pin`              | Lucide `Pin`               | 置顶                        |
|  94 | `star`             | Lucide `Star`              | 收藏                        |
|  95 | `eye`              | Lucide `Eye`               | 可见                        |
|  96 | `eye-off`          | Lucide `EyeOff`            | 隐藏                        |
|  97 | `wifi`             | Lucide `Wifi`              | 在线                        |
|  98 | `wifi-off`         | Lucide `WifiOff`           | 离线                        |
|  99 | `sun`              | Lucide `Sun`               | 浅色                        |
| 100 | `moon`             | Lucide `Moon`              | 深色                        |
| 101 | `monitor`          | Lucide `Monitor`           | 桌面 / 显示器               |
| 102 | `globe`            | Lucide `Globe`             | 网络 / 全局                 |
| 103 | `wrench`           | Lucide `Wrench`            | 故障排查                    |
| 104 | `shield`           | Lucide `Shield`            | 安全 / 隐私                 |
| 105 | `life-buoy`        | Lucide `LifeBuoy`          | 支持                        |
| 106 | `mute`             | Lucide `BellOff`           | 静音 / 免打扰               |
| 107 | `clone`            | Lucide `GitFork`           | 克隆仓库                    |
| 108 | `import`           | Lucide `FolderInput`       | 导入文件夹                  |
| 109 | `history`          | Lucide `History`           | 历史记录                    |

### 5.5 品牌标（9 家，`ORCAM_BRAND_IDS`）

统一使用 `viewBox="0 0 24 24"`，以 `sourceGrid`（原始坐标栅格）加显式 `transform` 收敛到 `2..22` 的安全框：

| id            | 名称                 | 源画布 | 变换                                 | 低饱和浅色 `subtle` | 低饱和深色 `subtle` |
| ------------- | -------------------- | -----: | ------------------------------------ | ------------------- | ------------------- |
| `opencode`    | OpenCode             |    512 | `translate(-4 -4) scale(0.0625)`     | `#4A6070`           | `#9DB5C4`           |
| `codex`       | Codex / OpenAI       |     24 | `translate(2 2) scale(0.8333333333)` | `#3F7D70`           | `#86B8AB`           |
| `antigravity` | Antigravity / Gemini |     24 | `translate(2 2) scale(0.8333333333)` | `#4C7BA6`           | `#93B6D8`           |
| `claude`      | Claude / Anthropic   |     24 | `translate(2 2) scale(0.8333333333)` | `#B26B4F`           | `#D59E86`           |
| `github`      | GitHub               |     24 | `translate(2 2) scale(0.8333333333)` | `#4A5260`           | `#C3CAD4`           |
| `slack`       | Slack                |     24 | `translate(2 2) scale(0.8333333333)` | `#7E6785`           | `#B7A2BE`           |
| `linear`      | Linear               |     24 | `translate(2 2) scale(0.8333333333)` | `#5F6DB3`           | `#9BA6DE`           |
| `google`      | Google               |     24 | `translate(2 2) scale(0.8333333333)` | `#4F7DAA`           | `#9ABADB`           |
| `mcp`         | MCP                  |     24 | `translate(2 2) scale(0.8333333333)` | `#566778`           | `#A6B4C3`           |

模式约定：

- `tone="mono"`（默认）：纯单色填充，浅色 `#111317` / 深色 `#F4F5F7`，用于列表、设置项、徽标。
- `tone="subtle"`：低饱和品牌点缀色（见上表，按 `dark` 切换），仅用于详情卡头部、账号行等需要一眼区分的少量场景。
- 严禁渐变与多色霓虹；OpenCode 原版内方块保留 `opacity = 0.28` 的克制层次。

### 5.6 Bot 头像预设（10 套，`ORCAM_AVATAR_PRESETS`）

| preset  | 中文名   | 英文名        | 纸底色 浅/深          | 墨色 浅/深            | 点缀色 浅/深          |
| ------- | -------- | ------------- | --------------------- | --------------------- | --------------------- |
| `orca`  | 虎鲸背鳍 | Orca fin      | `#DCE7EF` / `#22303B` | `#16242E` / `#E6EEF4` | `#FFFFFF` / `#A9C9DC` |
| `fox`   | 几何狐面 | Geometric fox | `#F1E2D7` / `#352A25` | `#4A342B` / `#F1DDD2` | `#C58B6B` / `#D8A88E` |
| `crane` | 线描鹤   | Line crane    | `#E8EAEC` / `#272B30` | `#2F3640` / `#E5E9EE` | `#8FA3B0` / `#9FB3C2` |
| `moth`  | 极简飞蛾 | Minimal moth  | `#EFE9E2` / `#302C28` | `#3D372F` / `#EDE5DA` | `#B49B7A` / `#C9B393` |
| `arch`  | 瑞士拱门 | Swiss arch    | `#F0ECE4` / `#2F2C27` | `#3D3A34` / `#EDE8DF` | `#B7A78F` / `#C7B79F` |
| `grid`  | 瑞士方格 | Swiss grid    | `#E6E8EB` / `#25282D` | `#24292F` / `#E7EAEF` | `#8E9AA8` / `#9AA7B6` |
| `orbit` | 静轨     | Quiet orbit   | `#E1E8EC` / `#222C32` | `#23313B` / `#E3EDF3` | `#7E9AAB` / `#9AB4C4` |
| `sprig` | 鼠尾草枝 | Sage sprig    | `#E3EBE1` / `#252E29` | `#32463A` / `#E2ECE6` | `#8BA78E` / `#9DBBA2` |
| `tide`  | 潮线     | Tide lines    | `#DDE7EE` / `#212D36` | `#243746` / `#E4EEF5` | `#90A8BA` / `#A8BFD0` |
| `seal`  | 墨迹印章 | Ink seal      | `#F2EFE9` / `#2E2B27` | `#38342E` / `#EEE9E1` | `#B08968` / `#C49E7E` |

设计说明：圆角纸底 `rx = 11`（48 栅格），内容以墨线/墨块 + 1 个克制点缀色构成；`orca` 虎鲸背鳍、`fox` 几何狐面、`crane` 线描鹤、`moth` 极简飞蛾为动物轮廓，其余为瑞士几何徽章与静纸印章（`seal` 中央为致敬 MCode 的极简 M 线）。

### 5.7 空状态插画（7 个，`ORCAM_EMPTY_KINDS`）

| kind        | 中文说明     | 英文说明         | 路径数 |
| ----------- | ------------ | ---------------- | -----: |
| `feed`      | 暂无动态     | All quiet        |      6 |
| `bots`      | 还没有 Bot   | No bots yet      |      7 |
| `projects`  | 还没有项目   | No projects yet  |      6 |
| `diff`      | 暂无改动     | No changes yet   |      9 |
| `tasks`     | 暂无任务     | All clear        |      9 |
| `artifacts` | 暂无产物     | No artifacts yet |      4 |
| `search`    | 没有找到结果 | Nothing found    |      4 |

默认尺寸 `64`、默认颜色 `#525866`（深色场景请传 `#9CA3AF` 或 `ORCAM_ASSET_SPEC.colors.dark.secondary`）；所有线描 `strokeWidth = 1.5`，仅保留极少量实心小圆点作为“点线面”节奏。

---

## 6. 目录结构与维护约定

```text
mobile/src/orcam/assets/
├─ index.ts                          # 公共导出契约（唯一对外入口）
├─ spec.ts                           # ORCAM_ASSET_SPEC 与类型
├─ logo/
│  ├─ logo.ts                        # D1-b2 双路径矢量与色值（只读常量）
│  └─ OrcaMAppLogo.tsx
├─ icons/
│  ├─ custom-icons.ts                # 30 套手绘几何（纯路径数据）
│  ├─ icon-sources.ts                # 109 个语义键、分组、20 设置映射
│  ├─ lucide-icons.ts                # Lucide 语义别名实现映射
│  └─ OrcaMIcon.tsx
├─ brands/
│  ├─ brand-marks.ts                 # 9 家品牌矢量与低饱和配色
│  └─ OrcaMBrandMark.tsx
├─ avatars/
│  ├─ avatar-presets.ts              # 10 套静纸头像数据
│  └─ OrcaMBotAvatar.tsx
├─ empty-states/
│  ├─ empty-illustrations.ts         # 7 套 64 栅格线描数据
│  └─ OrcaMEmptyIllustration.tsx
└─ __tests__/
   └─ assets.test.ts                 # 注册表、路径、Logo、Emoji、组件导出测试
```

维护规则：

1. 新增图标先判断是否属通用语义（可直接封装 Lucide 别名并进入 `ORCAM_ICON_SOURCES`）；若为 Orca-M 专属概念，在 `custom-icons.ts` 手写 `2..22` 安全框内的路径，并同步补充 `icon-sources.ts`、分组与总览画册。
2. 任何自定义路径都必须通过 `assets.test.ts` 的路径解析与安全框断言；不得引入 Emoji、渐变或外部资源。
3. 修改资源后核对浅色和深色主题下的图标表现。
4. 业务层只从 `@/orcam/assets` 导入；不得绕过 `index.ts` 直接依赖内部数据文件。

---

## 7. 验证与总览画册

- 单元测试：`mobile/src/orcam/assets/__tests__/assets.test.ts`（15 项）
  - `ORCAM_ASSET_SPEC` 栅格 / 线宽 / 配色 / 信号色断言；
  - D1-b2 Logo 双路径、换算变换、填充色精确校验及三种变体渲染断言；
  - 图标 / 品牌 / 头像 / 空状态注册表键非空、无重复、全覆盖校验；
  - 20 个设置入口映射校验（含 20 项唯一 key 与全部图标存在）；
  - 全部手绘图标 / 品牌标 / 头像 / 空状态路径逐条解析并验证落在安全框内；
  - 全部 109 个语义图标 idle + active 渲染断言（统一 `1.75` 线宽、round 端点、12% 填充与实心核心）；
  - 9 家品牌 mono / subtle × light / dark 渲染断言（`viewBox 24`、无渐变）；
  - 10 套头像与 7 套空状态浅深模式渲染断言（`strokeWidth 2` / `1.5`）；
  - 整个资源目录与注册表零 Emoji 扫描；
  - 全部公共组件、常量与类型导出完整性断言。
