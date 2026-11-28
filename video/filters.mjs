// ============================================================================
//  滤镜图：用画图的方式拼出每一帧
//  因为 Windows 命令行有长度上限，画面分两遍做：
//    第一遍  底图：渐变 + 柔光 + 暗角 + 卡片 + 页眉 + 底部提示 + 进度条
//    第二遍  文字：字幕（逐屏）+ 高亮词 + 压屏大字
//  —— 所有元素都按时间轴出现/消失，字幕与配音完全同源
// ============================================================================

import { PUBLISH } from '../src/content.mjs'

const W = 1080

// 每段的配色（暗调，抖音竖屏友好）
export const SECTIONS_PALETTE = {
  hook: { top: '0x2b1220', accent: '0xff6f5c' },
  why: { top: '0x171226', accent: '0xffd166' },
  how: { top: '0x122230', accent: '0x7fd7c4' },
  close: { top: '0x1f1830', accent: '0xffc8a8' },
}

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, '\u2019')
const between = (t, a, b) => `between(t\\,${a.toFixed(2)}\\,${b.toFixed(2)})`

// 淡入淡出 alpha：淡入0.18秒，淡出0.18秒
function alphaExpr(start, end, dur = 0.18) {
  const s = start.toFixed(2), e = end.toFixed(2), iE = (start + dur).toFixed(2), oS = Math.max(start + dur, end - dur).toFixed(2)
  return `if(lt(t\\,${s})\\,0\\,if(lt(t\\,${iE})\\,(t-${s})/${dur}\\,if(lt(t\\,${oS})\\,1\\,if(lt(t\\,${e})\\,(${e}-t)/${dur}\\,0))))`
}

function paletteAt(t) {
  if (t < 24) return SECTIONS_PALETTE.hook
  if (t < 97) return SECTIONS_PALETTE.why
  if (t < 135) return SECTIONS_PALETTE.how
  return SECTIONS_PALETTE.close
}

const SECTIONS_META = [
  { id: 'hook', label: '开篇 · 对外人永远客气', t0: 0, t1: 23 },
  { id: 'why', label: '中段 · 为什么专挑家人发火', t0: 24, t1: 96 },
  { id: 'how', label: '落地 · 三个今晚就能做的动作', t0: 97, t1: 134 },
  { id: 'close', label: '结尾 · 家是我们的充电站', t0: 135, t1: 150 },
]

// ---------------------------------------------------------------- 第一遍：底图
export function buildBackdrop(TOTAL) {
  const FONT_R = 'C\\:/Windows/Fonts/msyh.ttc'
  const parts = []

  // 背景直接在主线里砌：三块色阶 + 两团光斑，然后柔化 + 暗角
  // （不要用 overlay 去叠不透明层：opaque 输入会把背景整个吃掉）
  parts.push('[0:v]format=rgb24')
  parts.push(`drawbox=x=0:y=0:w=${W}:h=640:color=0x2b1220@1:t=fill`)
  parts.push(`drawbox=x=0:y=640:w=${W}:h=640:color=0x171226@1:t=fill`)
  parts.push(`drawbox=x=0:y=1280:w=${W}:h=640:color=0x141a24@1:t=fill`)
  parts.push(`drawbox=x=120:y=180:w=520:h=520:color=0xff6f5c@0.16:t=fill`)
  parts.push(`drawbox=x=520:y=1180:w=620:h=620:color=0x7fd7c4@0.10:t=fill`)
  parts.push(`gblur=sigma=90:steps=2`)
  parts.push(`vignette=angle=PI/4:mode=forward`)

  // 字幕卡片（半透明黑，靠 drawbox 的 alpha 混合）
  const cardTop = 380, cardH = 1160
  parts.push(`drawbox=x=64:y=${cardTop}:w=${W - 128}:h=${cardH}:color=0x0a0a0f@0.34:t=fill`)
  parts.push(`drawbox=x=64:y=${cardTop}:w=${W - 128}:h=3:color=0xffffff@0.14:t=fill`)
  parts.push(`drawbox=x=64:y=${cardTop + cardH - 3}:w=${W - 128}:h=3:color=0xffffff@0.07:t=fill`)

  // 页眉：栏目名 + 强调色短线
  SECTIONS_META.forEach((s) => {
    const pal = SECTIONS_PALETTE[s.id]
    const on = s.t0 === 0 ? `lt(t\\,${s.t1})` : `between(t\\,${s.t0}\\,${s.t1})`
    parts.push(`drawtext=fontfile='${FONT_R}':text='${esc(s.label)}':x=80:y=250:fontsize=34:fontcolor=0xffffff@0.66:enable='${on}'`)
    parts.push(`drawbox=x=80:y=308:w=120:h=4:color=${pal.accent}@0.85:t=fill:enable='${on}'`)
  })

  // 右上角标签 + 底部提示 + 进度条
  parts.push(`drawtext=fontfile='${FONT_R}':text='家庭情感 · 真实':x=w-tw-80:y=252:fontsize=28:fontcolor=0xffffff@0.40`)
  parts.push(`drawtext=fontfile='${FONT_R}':text='${esc(PUBLISH.hookLine)}':x=(w-tw)/2:y=1706:fontsize=30:fontcolor=0xffffff@0.42`)
  parts.push(`drawbox=x=0:y=1878:w=iw:h=12:color=0xffffff@0.12:t=fill`)
  parts.push(`drawbox=x=0:y=1878:w='iw*t/${TOTAL}':h=12:color=0xff6f5c@0.90:t=fill`)

  parts.push(`format=yuv420p[baseout]`)
  return parts.join(',')
}

// ---------------------------------------------------------------- 第二遍：文字
//  Windows 命令行有 32K 上限，所以文字层切成几批，每批只画一屏范围的字幕
//  batch = { from, to } 是字幕索引区间（左闭右开）
export function buildText(plan, subs, TOTAL, opts = {}) {
  const FONT = 'C\\:/Windows/Fonts/msyhbd.ttc'
  const batchFrom = opts.from ?? 0
  const batchTo = opts.to ?? subs.length
  const parts = []
  let chain = '0:v'
  let n = 0

  subs.forEach((s, i) => {
    if (i < batchFrom || i >= batchTo) return
    const start = Math.max(0.01, s.start)
    const end = Math.min(TOTAL, s.end + 0.06)
    const text = s.text.replace(/^"(.*)"$/, '$1')
    const lines = splitForBox(text, 13)
    const pal = paletteAt((start + end) / 2)
    const yBase = lines.length > 1 ? 770 : 830
    const fade = alphaExpr(start, end)

    lines.forEach((ln, li) => {
      const out = `t${n++}`
      parts.push(
        `[${chain}]drawtext=fontfile='${FONT}':text='${esc(ln)}':x=(w-tw)/2:y=${yBase + li * 96}:fontsize=64:` +
        `fontcolor=0xffffff@0.96:borderw=2:bordercolor=0x000000@0.30:shadowcolor=0x000000@0.55:shadowx=0:shadowy=4:` +
        `alpha='${fade}'[${out}]`
      )
      chain = out
    })

    // 高亮词：叠一层强调色，位置按字数估算（中文等宽，误差很小）
    if (s.hl) {
      const li = lines.findIndex((ln) => ln.includes(s.hl))
      if (li >= 0) {
        const ln = lines[li]
        const before = ln.slice(0, ln.indexOf(s.hl))
        const charW = 64
        const x = Math.round((W - [...ln].length * charW) / 2 + [...before].length * charW)
        const y = yBase + li * 96
        const out = `t${n++}`
        parts.push(
          `[${chain}]drawtext=fontfile='${FONT}':text='${esc(s.hl)}':x=${x}:y=${y}:fontsize=64:` +
          `fontcolor=${pal.accent}:borderw=0:shadowcolor=0x000000@0.50:shadowx=0:shadowy=3:` +
          `alpha='${fade}'[${out}]`
        )
        chain = out
      }
    }
  })

  // 压屏大字（两个情绪高点）：放在卡片内、字幕上方，按字数自动选字号，绝不溢出
  const lastBatch = (opts.to ?? subs.length) >= subs.length
  if (lastBatch) {
    plan.secs.forEach((sec) => sec.blocks.forEach((b) => {
      if (!b.emphasis) return
      const start = b.start + 0.15
      const end = b.end
      const chars = [...b.emphasis.hl].length
      // 卡片内可用宽度 880px，留 20px 边距
      const maxSize = b.emphasis.big ? 86 : 64
      const size = Math.max(34, Math.min(maxSize, Math.floor(840 / Math.max(chars, 1))))
      const out = `t${n++}`
      parts.push(
        `[${chain}]drawtext=fontfile='${FONT}':text='${esc(b.emphasis.hl)}':x=(w-tw)/2:y=520:` +
        `fontsize=${size}:fontcolor=${b.emphasis.big ? '0xffd166' : '0xffffff'}@0.96:` +
        `borderw=3:bordercolor=0x000000@0.35:shadowcolor=0x000000@0.60:shadowx=0:shadowy=6:` +
        `alpha='${alphaExpr(start, end, 0.25)}'[${out}]`
      )
      chain = out
    }))
  }

  // 首尾淡入淡出：只在第一批淡入、最后一批淡出。
  // 批次之间绝对不能淡——否则每批交界处会闪一下黑屏，字幕就没了。
  const isFirst = (opts.from ?? 0) === 0
  const fadeIn = isFirst ? 'fade=t=in:st=0:d=0.4,' : ''
  const fadeOut = lastBatch ? `fade=t=out:st=${(TOTAL - 0.6).toFixed(2)}:d=0.6,` : ''
  parts.push(`[${chain}]${fadeIn}${fadeOut}format=yuv420p[vout]`)
  return parts.join(';\n')
}

// 把字幕按批次切开，保证每批的滤镜图不超过命令行上限
export function textBatches(subs, perBatch = 20) {
  const out = []
  for (let i = 0; i < subs.length; i += perBatch) {
    out.push({ from: i, to: Math.min(subs.length, i + perBatch) })
  }
  return out
}

// 一屏字幕最多13个字，超了就在标点处断成两行
function splitForBox(text, max = 13) {
  const chars = [...text]
  if (chars.length <= max) return [text]
  const parts = text.match(/[^，。！？；：]+[，。！？；：]?/g) || [text]
  if (parts.length >= 2) {
    const mid = Math.ceil(parts.length / 2)
    return [parts.slice(0, mid).join(''), parts.slice(mid).join('')].map((x) => x.trim())
  }
  return [chars.slice(0, max).join(''), chars.slice(max).join('')]
}
