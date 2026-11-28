# 视频渲染管线

把 `../src/content.mjs` 里那套台词，渲染成一条 1080×1920 的抖音竖屏成片。

## 一条命令出片

```bash
cd oral-script-gen/video
node plan.mjs                                  # 1. 时间轴 → 逐段配音任务
powershell -ExecutionPolicy Bypass -File .\tts.ps1   # 2. 调用系统中文语音，24 段 wav
node mix-audio.mjs                             # 3. 按时间轴拼成一条配音轨
node render-video.mjs --audio build\voice.wav  # 4. 底图 + 字幕 + 合成 → out/*.mp4
node qa-frames.mjs                             # 5. 体检：82 屏字幕是否都真的画出来了
```

单看某一秒的排版（不渲染整条）：

```bash
node still.mjs 121    # → build/still-batch-*.png
```

## 文件

| 文件 | 作用 |
|---|---|
| `plan.mjs` | 时间轴 → `build/tts-plan.json`（每段文字、目标秒数、语速） |
| `tts.ps1` | Windows 中文语音（Microsoft Huihui）逐段合成；先标定 rate 曲线，再按实际时长反馈微调 |
| `mix-audio.mjs` | 24 段 wav 按各自起点放到时间轴上，补静音、统一响度 |
| `filters.mjs` | 画面滤镜图：底图（渐变/光斑/暗角/卡片/页眉/进度条）、文字层（字幕/高亮/压屏字） |
| `render-video.mjs` | 两遍渲染 + 合成配音，出 `out/` 成片与封面 |
| `still.mjs` | 单帧预览 |
| `qa-frames.mjs` | 成片体检：逐屏检查字幕有没有真画上 |
| `probe.mjs` | 单点探测字幕区亮像素，排查空屏用 |

## 踩过的坑（都在代码里做了防护）

1. **命令行长度上限**：整条滤镜图 8 万字符，Windows 命令行最多 32K。
   → 画面分两遍、文字层再按 18 屏一批；每批都验帧数和首尾字幕。
2. **`-filter_complex_script` 在 ffmpeg 9.0 被移除**。→ 滤镜图作为单个参数从 Node 传入。
3. **`overlay` 叠不透明层会把背景整个吃掉**。→ 底色不走 overlay，直接在主线上砌。
4. **单张图输入只有 1 帧**，`-ss 120` 时没有帧可画，会静默输出空屏。
   → 静帧预览改成用"1 帧 → 循环成 160 秒"的输入。
5. **换屏之间本来就有 0.15 秒空档**（alpha 淡入淡出），按整秒抽检会误报空屏。
   → 体检改成按"屏"抽三点。
6. **PowerShell 5.1 读 UTF-8 无 BOM 的脚本会乱码**。→ `tts.ps1` 必须存成 UTF-8 with BOM；
   而它写出的 JSON 必须是**不带 BOM**，否则 Node 解析失败。

## 音色说明

用的是系统自带的 `Microsoft Huihui Desktop`（zh-CN，女声）。它能把每个字念清楚、时间轴也对得准，
但**情感是平的**，做不到"哽咽/带笑/往心里说"。想发正式版，把 `tts.ps1` 换掉，改成
`../out/02-配音提示词.txt` 里标好的语速和停顿交给专业 AI 语音（ElevenLabs / 火山 / MiniMax 等），
或真人对着 `../out/01-口播脚本.md` 录一遍，其余步骤都不用改。
