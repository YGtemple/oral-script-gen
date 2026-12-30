# 家庭情感口播 · 脚本与时间轴生成器

我把家庭情感口播的内容和节奏写进代码，希望修改台词后，时间轴、配音指令、字幕与分镜表可以一起更新。内容放在 src/content.mjs，生成流程负责分配时长、渲染和校验。

## 从这里开始

| 文件或目录 | 内容 |
| --- | --- |
| [gen.mjs](gen.mjs) | 生成与校验入口 |
| [src/content.mjs](src/content.mjs) | 台词、语气和时间窗口 |
| [src/timing.mjs](src/timing.mjs) | 节奏分配 |
| [tests/script.test.mjs](tests/script.test.mjs) | 回归测试 |
| [video/README.md](video/README.md) | 可选视频制作流程 |

## 使用方法

使用 Node.js 18+，在根目录执行：

```sh
node gen.mjs
node gen.mjs --check
node --test tests/script.test.mjs
```

结果写入 out，包括脚本、配音提示词、SSML、SRT、分镜 CSV 和 HTML 预览。

## 当前状态

文字与时间轴生成无需安装依赖。配音及视频渲染是可选流程，需要自行准备相应工具、素材和 FFmpeg；SSML 应按所用服务支持的标签调整。
