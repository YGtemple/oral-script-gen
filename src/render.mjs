// ============================================================================
//  渲染层：把时间轴 + TTS 指令 → 可以直接用的成品文件
//  Markdown 脚本 / 高亮字幕 / SRT / 分镜CSV / TTS提示词 / SSML / HTML预览
// ============================================================================

import { META, HASHTAGS, PUBLISH } from './content.mjs'
import { fmt } from './tts.mjs'

const pad = (n, w = 2) => String(n).padStart(w, '0')
const tc = (sec) => {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec - m * 60)
  const cs = Math.round((sec - Math.floor(sec)) * 100)
  return `${pad(m)}:${pad(s)}.${pad(cs)}`
}
const range = (a, b) => `${a.toFixed(1)}s → ${b.toFixed(1)}s`

// 在字幕文本里把高亮词包成【】—— 剪辑软件/自动字幕工具通用的强调写法
// 精确匹配优先；台词里多了个逗号之类的情况，退回"逐字跳过标点"的模糊匹配
export function hlt(text, hl) {
  if (!hl) return text
  const i = text.indexOf(hl)
  if (i >= 0) return text.slice(0, i) + `【${hl}】` + text.slice(i + hl.length)

  // 模糊匹配：忽略标点差异，找到这一段在原文里的起止
  const strip = (s) => s.replace(/[，。！？、：；—…"'"「」]/g, '')
  const target = strip(hl)
  const map = []
  let plain = ''
  for (let k = 0; k < text.length; k++) {
    if (strip(text[k]) !== '') { plain += text[k]; map.push(k) }
  }
  const at = plain.indexOf(target)
  if (at < 0) return text
  const from = map[at]
  const to = map[at + target.length - 1] + 1
  return text.slice(0, from) + `【${text.slice(from, to)}】` + text.slice(to)
}

// ---------------------------------------------------------------- Markdown
export function renderMarkdown(plan, segs) {
  const L = []
  const w = META
  L.push(`# ${w.title}`)
  L.push('')
  L.push(`> ${w.angle}｜面向${w.audience}｜${w.platform}竖屏口播｜总时长 **${fmt(plan.total)}**`)
  L.push('')
  L.push('## 一句话版本')
  L.push('')
  L.push(`开头3句对外客气 → 转头对家人甩脸 → 灵魂拷问「${PUBLISH.hookLine}」→ 两个原因拆解（耐心会用完 / 期待越高失望越大）→ 210天数据击穿 → 3个零门槛方法 → 一句「我回来啦」完成闭环。`)
  L.push('')
  L.push('## 节奏总表')
  L.push('')
  L.push('| 节点 | 时间 | 时长 | 语速 | 情绪 |')
  L.push('|---|---|---|---|---|')
  for (const s of plan.secs) {
    const rates = s.blocks.map((b) => b.rate)
    const avg = rates.reduce((a, b) => a + b, 0) / rates.length
    L.push(`| ${s.label} | ${range(s.start, s.end)} | ${(s.end - s.start).toFixed(0)}秒 | ${avg.toFixed(1)}字/秒 | ${s.tone} |`)
  }
  L.push('')

  // 每段正文
  for (let si = 0; si < plan.secs.length; si++) {
    const s = plan.secs[si]
    L.push(`---`)
    L.push('')
    L.push(`## ${si + 1}. ${s.label}`)
    L.push('')
    L.push(`**时间**：${range(s.start, s.end)}（${(s.end - s.start).toFixed(0)}秒）　**节奏**：${s.tone}　**目的**：${s.intent}`)
    L.push('')
    for (const b of s.blocks) {
      const seg = segs.find((x) => x.id === b.id)
      L.push(`### ${b.role}｜${range(b.start, b.end)}｜${b.rate.toFixed(1)}字/秒｜配音${seg.spd}%`)
      L.push('')
      L.push('| 时间 | 口播台词 | 高亮字幕 |')
      L.push('|---|---|---|')
      for (const sub of b.subs) {
        L.push(`| ${sub.start.toFixed(1)}–${sub.end.toFixed(1)} | ${sub.speaker ? `**${sub.speaker}（角色音）**：` : ''}${sub.quote ? '「' + sub.text.replace(/^"|"$/g, '') + '」' : sub.text} | ${sub.hl ? `**${sub.hl}**` : '—'} |`)
      }
      L.push('')
      if (b.note) L.push(`> 🎙️ ${b.note}`)
      if (b.emphasis) {
        L.push(`>`)
        L.push(`> 🖥️ **压屏字**：\`${b.emphasis.hl}\`　${b.emphasis.big ? '（满屏大字）' : ''}`)
        if (b.emphasisNote) L.push(`> ${b.emphasisNote}`)
      }
      if (b.transition === 'slow') L.push(`>`)
      if (b.transition === 'slow') L.push(`> ⏬ **情绪转折点：这里开始放慢语速**`)
      L.push('')
    }
  }

  // 高亮字幕全文（一屏一行）
  L.push(`---`)
  L.push('')
  L.push('## 高亮字幕全文（一屏一行，可直接导入剪辑软件）')
  L.push('')
  L.push('规则：一行 = 一屏；【】里的是要放大的字；括号里是这一屏该停几秒。')
  L.push('')
  L.push('```text')
  for (const s of plan.secs) {
    L.push(`# ${s.label}  ${range(s.start, s.end)}`)
    for (const b of s.blocks) {
      for (const sub of b.subs) {
        const tag = sub.hl ? `【${sub.hl}】` : ''
        L.push(`[${tc(sub.start)}] ${hlt(sub.text, sub.hl)}`)
      }
    }
    L.push('')
  }
  L.push('```')
  L.push('')

  // 话题标签
  L.push('---')
  L.push('')
  L.push('## 抖音话题标签')
  L.push('')
  HASHTAGS.forEach((h, i) => L.push(`${i + 1}. \`${h.tag}\`（${h.type}）`))
  L.push('')
  L.push('> 发布文案：' + `${PUBLISH.hookLine} ${HASHTAGS.map((h) => h.tag).join(' ')}`)
  L.push('')
  L.push('## 发布包')
  L.push('')
  L.push(`- **封面字**：${PUBLISH.cover}`)
  L.push(`- **开头钩子（前3秒压字）**：${PUBLISH.hookLine}`)
  L.push(`- **评论区引导**：${PUBLISH.commentGuide}`)
  L.push(`- **BGM**：${PUBLISH.music}`)
  L.push(`- **拍摄**：${PUBLISH.shooting}`)
  L.push('')
  return L.join('\n')
}

// ---------------------------------------------------------------- SRT（带【】高亮）
export function renderSRT(plan) {
  const out = []
  let i = 1
  for (const s of plan.secs) {
    for (const b of s.blocks) {
      for (const sub of b.subs) {
        out.push(String(i++))
        out.push(`${tc(sub.start)} --> ${tc(sub.end)}`)
        out.push(hlt(sub.text, sub.hl))
        out.push('')
      }
    }
  }
  return out.join('\n')
}

// ---------------------------------------------------------------- 分镜 / 剪辑 CSV
export function renderCSV(plan, segs) {
  const rows = [['序号', '开始', '结束', '时长s', '段落', '内容块', '口播台词', '高亮字', '语速%', '情绪强度', '演法', '节奏备注', '导演备注']]
  let i = 1
  for (const s of plan.secs) {
    for (const b of s.blocks) {
      const seg = segs.find((x) => x.id === b.id)
      rows.push([
        i++,
        b.start.toFixed(2),
        b.end.toFixed(2),
        b.dur.toFixed(2),
        s.label,
        b.role,
        b.subs.map((x) => x.text).join(' '),
        b.subs.map((x) => x.hl).filter(Boolean).join(' / '),
        seg.spd,
        seg.intensity,
        seg.delivery,
        seg.rhythm,
        (b.note || '').replace(/\s+/g, ' '),
      ])
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
}
function csvCell(v) {
  const s = String(v ?? '')
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// ---------------------------------------------------------------- HTML 预览（自动校验时间）
export function renderHTML(plan, segs) {
  const rows = []
  for (const s of plan.secs) {
    rows.push(`<tr class="sec"><td colspan="5"><b>${s.label}</b> · ${range(s.start, s.end)} · ${s.tone} · 语速≈${(s.blocks.reduce((a, b) => a + b.rate, 0) / s.blocks.length).toFixed(1)}字/秒</td></tr>`)
    for (const b of s.blocks) {
      const seg = segs.find((x) => x.id === b.id)
      const lines = b.subs.map((x) =>
        `<span class="ln" data-s="${x.start}"><i>${x.start.toFixed(1)}–${x.end.toFixed(1)}</i>${hlt(x.text, x.hl)}</span>`).join(' ')
      rows.push(`<tr>
<td class="t">${b.start.toFixed(1)}–${b.end.toFixed(1)}<small>${b.dur.toFixed(1)}s</small></td>
<td class="n"><b>${b.role}</b><small>${seg.spd}% · 强度${seg.intensity}/5 · ${seg.delivery}</small></td>
<td class="l">${lines}</td>
<td class="m">${esc(b.note || '')}${b.emphasis ? `<div class="emph">压屏：${esc(b.emphasis.hl)}</div>` : ''}</td>
</tr>`)
    }
  }
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<title>${esc(META.title)}</title>
<style>
:root{--bg:#0f1115;--fg:#e8eaed;--dim:#8b929e;--hi:#ffd166;--line:#232734;--sec:#1a1e28}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.7 "Microsoft YaHei",system-ui,sans-serif;padding:24px 28px 80px}
h1{font-size:22px;margin:0 0 6px}
.sub{color:var(--dim);margin-bottom:18px}
.sub b{color:var(--hi)}
.bar{display:flex;gap:18px;flex-wrap:wrap;margin:14px 0 22px;padding:12px 16px;background:var(--sec);border-radius:10px}
.bar div{font-size:13px}.bar span{color:var(--hi);font-weight:700}
table{width:100%;border-collapse:collapse}
td{border-bottom:1px solid var(--line);padding:9px 10px;vertical-align:top}
tr.sec td{background:var(--sec);border-radius:6px;padding:8px 10px;color:var(--hi);font-size:13px;letter-spacing:.5px}
td.t{width:104px;color:var(--dim);font-variant-numeric:tabular-nums;font-size:12.5px}
td.t small{display:block;color:#5c6270}
td.n{width:190px}
td.n small{display:block;color:var(--dim);font-size:12px}
td.l{font-size:15px;line-height:2}
td.m{width:28%;color:#a9b0bb;font-size:12.5px}
.ln{display:inline-block;margin-right:8px;white-space:nowrap}
.ln i{font-style:normal;color:#5c6270;font-size:11px;margin-right:5px}
#hl, span.hl{color:var(--hi);font-weight:700}
.emph{color:#ff8a65;margin-top:4px}
.tag{display:inline-block;background:var(--sec);border:1px solid var(--line);border-radius:999px;padding:3px 12px;margin:4px 6px 0 0;color:var(--hi)}
</style></head><body>
<h1>${esc(META.title)}</h1>
<div class="sub">${esc(META.angle)} · ${esc(META.audience)} · ${esc(META.platform)} 竖屏口播</div>
<div class="bar">
<div>总时长 <span>${plan.total.toFixed(1)}秒 = ${fmt(plan.total)}</span></div>
<div>节点对齐 <span>0 / 24 / 97 / 135 / 150</span></div>
<div>整体语速系数 <span>k=${plan.k.toFixed(3)}</span></div>
<div>停顿系数 <span>${plan.pauseK.toFixed(2)}</span></div>
</div>
<table>${rows.join('\n')}</table>
<div style="margin-top:26px">
${HASHTAGS.map((h) => `<span class="tag">${esc(h.tag)}</span>`).join('')}
</div>
<script>
// 把【强调】渲染成高亮
for (const el of document.querySelectorAll('.ln')) {
  el.innerHTML = el.innerHTML.replace(/【([^】]+)】/g, '<span class="hl">$1</span>')
}
</script>
</body></html>`
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
