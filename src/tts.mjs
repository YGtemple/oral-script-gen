// ============================================================================
//  TTS 层：把时间轴翻译成配音员/语音合成能直接照做的指令
//  —— 语速百分比、停顿秒数、语气、重读词、情绪强度，全部算出来，不靠手写
//  —— 同时产出：一份给AI语音平台的"自然语言提示词"，和一份 SSML
// ============================================================================

const BASE_CHARS_PER_SEC = 5.0 // 100% 语速 = 5字/秒

// ---------------------------------------------------------------------------
//  行内配音指令： "@s:语气；语速+8%|台词正文"  （竖线半角全角都认）
//  —— 编辑可以直接在台词里写指令，计时引擎认语速、输出层认语气
// ---------------------------------------------------------------------------
export function parseLine(raw) {
  const m = String(raw).match(/^@s:([^|\uFF5C]*)[|\uFF5C]([\s\S]*)$/)
  if (!m) return { clean: String(raw), tone: null, ratePct: 0 }
  const spec = m[1]
  const clean = m[2]
  const rateHit = spec.match(/语速\s*([+-])\s*(\d+)\s*%/)
  const ratePct = rateHit ? (rateHit[1] === '-' ? -1 : 1) * Number(rateHit[2]) : 0
  const tone = spec.replace(/语速\s*[+-]\s*\d+\s*%/, '').replace(/[；;]\s*$/, '').trim() || null
  return { clean, tone, ratePct }
}

export function stripDirectives(s) { return parseLine(s).clean }

// 情绪强度：1最平，5最顶。按语速推：越慢越"往心里去"，越快要克制着念
function intensityOf(rate) {
  if (rate >= 6.0) return 2 // 快，但"绷着"，不要演
  if (rate >= 5.2) return 3
  if (rate >= 4.5) return 4
  return 5
}

const INTENSITY_WORDS = {
  2: '轻快、利索，像跟同事说话',
  3: '平稳、带一点疲惫，像跟朋友聊天',
  4: '放低、放慢，往心里说（不要哭腔）',
  5: '几乎是耳语，气声多一点，字与字之间留缝',
}

// 这块是"演"还是"说"
function deliveryOf(block) {
  const hasQuote = block.lines.some((l) => l.quote)
  const hasSpeaker = block.lines.some((l) => l.speaker)
  if (hasSpeaker) return '角色音'
  if (hasQuote) return '角色音→回讲述'
  if (block.id.startsWith('hook-police')) return '演"对外客气"'
  if (block.id === 'hook-turn') return '演"回家甩脸"'
  return '讲述'
}

// 自动取重读：优先用 hl 标注，没有就用块里的关键词
const HEAVY = ['最', '永远', '从来', '唯一', '只剩', '必须', '不能', '也会', '两千', '两百一十', '七']
function pickStress(block) {
  const fromHl = block.lines.map((l) => l.hl).filter(Boolean)
  if (fromHl.length) {
    // 整句都被标成高亮的（比如三句客气话），退回到句中的关键词再挑
    const short = fromHl.filter((h) => h.length <= 6)
    return (short.length ? short : fromHl).slice(0, 4)
  }
  const out = []
  for (const l of block.lines) for (const w of HEAVY) if (l.text.includes(w)) out.push(w)
  return [...new Set(out)].slice(0, 4)
}

// 情绪曲线：用块的 fill（说话时间占比）反推"这句话是咬着说还是松着说"
function rhythmOf(block) {
  const fill = block.speech / Math.max(block.dur, 0.01)
  const tail = block.tailPad || 0
  const bits = []
  if (fill > 0.92) bits.push('连着念，别拖')
  if (fill < 0.72) bits.push('句句之间要停住，不要赶')
  if (tail >= 0.8) bits.push(`块尾留白${tail.toFixed(1)}秒，让观众反应`)
  return bits.join('；') || '自然节奏'
}

export function toTTS(plan) {
  const segs = []
  let idx = 1
  for (const sec of plan.secs) {
    const shown = sec.end - sec.start
    const spoken = sec.blocks.reduce((a, b) => a + b.dur, 0)
    // 这一段最后镜头外还压着的屏，交给最后一块"多站一会儿"
    const hold = Math.max(0, shown - spoken)
    for (const b of sec.blocks) {
      const isFinalBlock = b === sec.blocks[sec.blocks.length - 1]
      const holdHere = isFinalBlock ? hold : 0
      const lastIdx = b.subs.length - 1
      const lines = b.subs.map((s, i) => {
        const isLast = i === lastIdx
        // 停顿来源：标点（。！？本来就该停）/ 脚本书面 pauseAfter / 块尾留白
        const punctPause = /[，、：—]/.test(s.text.slice(-1)) ? 0.25
          : /[。！？]/.test(s.text.slice(-1)) ? 0.4 : 0
        const scripted = (s.lineRef?.pauseAfter ?? 0) > 0
        const tail = isLast ? (b.tailPad || 0) + holdHere : 0
        const pause = Math.max(punctPause, scripted ? s.lineRef.pauseAfter : 0, Math.min(tail, 2.5))
        return {
          text: s.text,
          start: s.start, end: s.end,
          chars: Math.round(s.units || 0),
          toldPause: +pause.toFixed(2),
          fromPunct: punctPause > 0,
          fromScript: scripted,
          fromTail: tail > 0.05,
          stress: s.hl || null,
        }
      })
      const ratePct = Math.round((b.rate / BASE_CHARS_PER_SEC) * 100)
      const intensity = intensityOf(b.rate)
      const tones = [...new Set(b.lines.map((l) => (l.toneText || '').trim()).filter(Boolean))]
      segs.push({
        idx: idx++,
        section: sec.label,
        block: b.role,
        id: b.id,
        time: `${b.start.toFixed(1)}s – ${b.end.toFixed(1)}s`,
        startSec: b.start,
        endSec: b.end,
        durationSec: +b.dur.toFixed(2),
        charsPerSec: b.rate,
        spd: clamp(ratePct, 60, 150),
        emotion: tones.length ? tones.join(' → ') : INTENSITY_WORDS[intensity],
        intensity,
        delivery: deliveryOf(b),
        stress: pickStress(b),
        rhythm: rhythmOf(b),
        tailPad: b.tailPad || 0,
        note: b.note || '',
        lines,
        ssmlDuration: `${Math.round(b.dur)}s`,
      })
    }
  }
  return segs
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }

// ---------------------------------------------------------------------------
//  给AI语音平台的"一整段提示词"（直接复制粘贴）
// ---------------------------------------------------------------------------
export function toVoicePrompt(plan, segs, meta) {
  const slow = segs.filter((s) => s.intensity >= 4)
  const fastest = Math.max(...segs.map((s) => s.spd))
  const slowest = Math.min(...segs.map((s) => s.spd))
  const head = [
    `【任务】请按下面的标注，把这条 ${fmt(plan.total)} 的家庭情感口播脚本读出来。`,
    `【音色】30岁左右，男女均可，普通话，嗓音干净偏暖，不要播音腔，不要演播腔，像深夜跟朋友视频聊天。`,
    `【整体节奏】前快后慢：开场最快 ${fastest}%，中段往下掉，数据段最慢 ${slowest}%，结尾小幅回温后收住。`,
    `【情绪总则】克制。可以有哽咽的趋势，但不要真的哭；可以有笑，但只在一处。全程不要夸张重音、不要喊。`,
    `【标点规则】看到〔停0.5〕就停0.5秒；看到 **加粗** 要重读；引号里的话要当作别人在说，换语气。`,
    `【分段】共 ${segs.length} 段，每段开头标了时间码、语速百分比和情绪强度，照着走就行，不要自己加戏。`,
    '',
    '━━━━━━━━━━ 分段配音指令 ━━━━━━━━━━',
    '',
  ]
  const body = []
  for (const s of segs) {
    body.push(`#${String(s.idx).padStart(2, '0')}｜${s.time}｜${s.section}／${s.block}｜共${fmt(s.durationSec)}`)
    body.push(`语速 ${s.spd}%（约${s.charsPerSec.toFixed(1)}字/秒）｜情绪强度 ${s.intensity}/5：${s.emotion}`)
    body.push(`演法：${s.delivery}｜重读：${s.stress.length ? s.stress.join('、') : '无'}｜节奏：${s.rhythm}`)
    if (s.note) body.push(`注意：${s.note}`)
    body.push('台词：')
    for (const l of s.lines) {
      body.push(`  ${l.stress ? `**${l.text}**` : l.text}${l.toldPause ? `  〔停${l.toldPause}〕` : ''}`)
    }
    body.push('')
  }
  return head.concat(body).join('\n')
}

// ---------------------------------------------------------------------------
//  SSML（Azure / 讯飞 / 火山 等基本都吃 break + emphasis + prosody rate）
// ---------------------------------------------------------------------------
export function toSSML(segs) {
  const parts = []
  let cursor = 0
  for (const s of segs) {
    const gap = Math.max(0, s.startSec - cursor)
    if (gap > 0.3) parts.push(`  <break time="${Math.round(gap * 1000)}ms"/>`)
    const inner = s.lines.map((l) => {
      const t = l.stress ? `<emphasis level="strong">${esc(l.text)}</emphasis>` : esc(l.text)
      return `    <s>${t}</s>` + (l.toldPause ? `\n    <break time="${Math.round(l.toldPause * 1000)}ms"/>` : '')
    }).join('\n')
    parts.push(`  <!-- ${s.time} ${s.block} -->`)
    parts.push(`  <p><prosody rate="${s.spd}%">\n${inner}\n  </prosody></p>`)
    cursor = Math.max(cursor, s.endSec)
  }
  parts.push(`  <break time="1500ms"/>`)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- 直接喂给 Azure/讯飞/火山 都行；不支持 emphasis 的平台会自动忽略，不影响朗读 -->',
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-CN">',
    '  <voice name="zh-CN-XiaoxiaoNeural">',
    parts.join('\n'),
    '  </voice>',
    '</speak>',
  ].join('\n')
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') }
export function fmt(sec) {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return m > 0 ? `${m}分${s.toFixed(1)}秒` : `${s.toFixed(1)}秒`
}
