# 支配之环 · 玛奇玛：素材说明

这是一套面向 Codex 桌面原生侧栏与底部撰写器的暗色主题。所有位图均不含 UI、文字或按钮；装饰层应保持 `pointer-events: none`。

## 素材与用途

| 文件 | 尺寸 | 用途 |
| --- | ---: | --- |
| `background.png` | 2560 × 1440 | 16:9 全窗口背景；主体在右侧，左侧与底部保持低细节，任务页使用环境化呈现。 |
| `control-emblem.png` | 1254 × 1254 | `hero` 槽：首页右侧支配之眼徽记，透明度 0.12、缩放 0.82。 |
| `chain-ornament.png` | 2172 × 724 | `corner` 槽：全部页面右侧链条装饰，透明度 0.24、缩放 0.9。 |
| `makima-medallion.png` | 1254 × 1254 | `sidebar` 槽：首页侧栏徽章，透明度 0.18、缩放 0.82。 |

## 色板

- 炭黑 `#090B0F`
- 黑梅红 `#160B12`
- 深酒红 `#211017`
- 环瞳金 `#D8A531`
- 暖金 `#E8BB62`
- 珊瑚红 `#B84B37`
- 牛血红 `#5B1019`
- 暖白 `#F1E9DE`
- 灰褐 `#B9A99D`

## 生成提示词

### `background.png`

```text
Use case: stylized-concept
Asset type: 16:9 Codex desktop theme wallpaper
Primary request: Makima from Chainsaw Man as the sole character in a cinematic anime key visual for a desktop coding workspace
Scene/backdrop: dark modern Public Safety headquarters corridor at rainy crimson dusk, restrained architectural geometry, subtle chain motifs fading into the atmosphere
Subject: Makima, adult woman, placed entirely in the rightmost 36% of the canvas, waist-up, long red hair braided down the back with straight bangs, golden eyes with clearly visible concentric red rings, white collared shirt, black tie, dark coat draped neatly, calm controlled gaze
Style/medium: premium polished anime illustration, cinematic cel shading with painterly atmospheric depth, crisp facial features and fabric detail
Composition/framing: exact 16:9 landscape wallpaper; preserve the left 55% as low-detail negative space for sidebar, headings, and chat UI; keep the face in the upper-right safe area; do not crop the head or shoulders
Lighting/mood: moody, elegant, commanding, deep red rim light and soft gold eye highlights
Color palette: charcoal black, wine red, muted crimson, warm ivory, antique gold
Constraints: pure wallpaper only; no app UI, no windows, no panels, no buttons, no fake interface, no text, no typography, no logo, no watermark, no other characters, no gore
```

### `control-emblem.png`

```text
Use case: stylized-concept
Asset type: optional theme emblem overlay
Primary request: an original Control Devil eye sigil inspired by Makima's concentric ring eyes
Subject: one perfectly centered circular sigil made of nested antique-gold and crimson rings, a small black pupil, four subtle chain-link accents arranged symmetrically around the outer ring
Style/medium: clean premium anime UI ornament, mostly flat graphic with restrained metallic highlights, sharp readable silhouette
Composition/framing: square canvas, centered, generous padding, emblem occupies about 72% of canvas
Scene/backdrop: perfectly flat solid #00ff00 chroma-key background for background removal
Constraints: the background must be one uniform #00ff00 with no shadows, gradients, texture, reflections, floor plane, or lighting variation; do not use #00ff00 anywhere in the emblem; no cast shadow; no text; no logo; no watermark
```

### `chain-ornament.png`

```text
Use case: stylized-concept
Asset type: optional corner decoration overlay
Primary request: a refined diagonal chain ornament with sparse deep-red camellia petals and tiny antique-gold eye-ring charms, designed for the lower-right corner of a dark desktop theme
Style/medium: clean anime decorative asset, crisp opaque shapes, elegant rather than busy, consistent black-crimson-gold palette
Composition/framing: wide horizontal asset around 3:1; decoration follows a diagonal from upper-left toward lower-right; generous empty padding; all elements fully inside frame
Scene/backdrop: perfectly flat solid #00ff00 chroma-key background for background removal
Constraints: background must be uniform #00ff00 with no shadows, gradients, texture, reflections, floor plane, or lighting variation; do not use #00ff00 in the ornament; no cast shadow; no text; no logo; no watermark
```

### `makima-medallion.png`

```text
Use case: stylized-concept
Asset type: optional character medallion overlay
Primary request: a circular portrait medallion of Makima from Chainsaw Man for a desktop theme
Subject: adult Makima head-and-shoulders portrait contained fully inside a solid circular medallion; long red hair with straight bangs and braid, golden concentric-ring eyes, white shirt and black tie, composed subtle smile; antique-gold ring border with small black chain accents
Style/medium: premium polished anime portrait, crisp cel shading, highly legible at small size
Composition/framing: square canvas; circular medallion centered and occupies 78% of canvas; every hair strand remains inside the opaque circular border so the outer cutout edge is simple and clean
Scene/backdrop: perfectly flat solid #00ff00 chroma-key background outside the medallion for background removal
Constraints: background must be uniform #00ff00 with no shadows, gradients, texture, reflections, floor plane, or lighting variation; do not use #00ff00 inside the medallion; no cast shadow; no text; no logo; no watermark; no other characters
```

三张装饰图先在纯绿色背景上生成，再使用 ImageGen 技能随附的 `remove_chroma_key.py` 以软边 Alpha、despill 模式转换；背景图由生成器的 1672 × 941 输出等比裁切并规范化到 2560 × 1440。人物与作品相关权利归各自权利人所有，本预设不代表官方授权或背书。
