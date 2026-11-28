// ============================================================================
//  时间层：把内容层的字，排进用户给死的秒表窗口。
//  全程确定性（无 Math.random），同样输入永远得到同样时间轴。
//
//  做法（这一版是"硬锁窗口 + 局部拉伸"）：
//   1) 每段的时间长度 = 用户给的窗口（0-23 / 24-96 / 97-134 / 135-150），
//      先算出来，再按台词量把这段的秒数分给每个 block —— 时间永远对得上表。
//   2) 每个 block 拿到自己的秒数后，反推它该用什么语速：
//      太短就靠停顿填满、太长就稍微提语速（都有上下限）。
//   3) 最后在 (整体语速 k, 停顿系数 pk) 上做搜索，挑最像真人说话的一版。
// ============================================================================

import { SECTIONS, DEFAULT_RATE } from './content.mjs'
import { parseLine } from './tts.mjs'

const START_OFFSET = 0.3 // 第一句不卡着0秒开口，留一点起手
const BASE_PAUSE_K = 0.85
const TARGET = SECTIONS[SECTIONS.length - 1].window[1]

// 每块拉伸的边界：语速不越过这两条线，块内说话时间占比不低于 MIN_FILL
const STRETCH = { maxRate: 6.7, minRate: 3.5, maxRateBoost: 1.35, maxFill: 0.9, minFill: 0.5 }

// 口播舒适区，越出去越扣分
const RATE_BAND = { lo: 4.2, hi: 6.4 }

const PAUSE_W = /[\uFF0C\u3001\uFF1A\u2014]/
// 引号里的话、数字、公式，字幕按词组整体出现，不切碎
const ATOMIC = /"[^"]*"|「[^」]*」|[0-9][0-9.]*[A-Za-z天年次个月百千万亿秒分]*|[A-Za-z]+/g
const SENTENCE_END = /[。！？；…~～]/

export function weigh(text) {
  let n = 0
  let pause = 0
  for (const ch of text) {
    if (/[""\u201C\u201D「」"']/.test(ch)) continue
    if (SENTENCE_END.test(ch)) pause += 0.22
    else if (PAUSE_W.test(ch) || /[,.!?]/.test(ch)) pause += 0.12
    else if (/\s/.test(ch)) continue
    else if (/[0-9]/.test(ch)) n += 0.85 // 数字念出来比看起来长
    else n += 1
  }
  return { units: n, innerPause: pause }
}

// 按 ~maxUnits 个字切句：优先在标点处断，其次在"词"边界断（不拆词），
// 拆出来的每一屏尽量 10-16 字，符合抖音单屏字幕的阅读节奏
export function chunkLine(text, maxUnits = 15) {
  if (weigh(text).units <= maxUnits) return [text]
  const atomic = []
  const re = new RegExp(ATOMIC.source, 'g')
  let m
  while ((m = re.exec(text))) atomic.push([m.index, m.index + m[0].length])
  const inAtomic = (i) => atomic.some(([a, b]) => i >= a && i < b)

  const tokens = []
  let buf = ''
  let units = 0
  const push = () => { if (buf.trim()) tokens.push(buf); buf = ''; units = 0 }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const isBreak = /[，、：—。！？；]/.test(ch)
    const u = isBreak ? 0 : 0.95

    if (units + u > maxUnits && !inAtomic(i)) {
      if (isBreak) { buf += ch; push(); continue }
      // 在缓冲区里往回找最近的"安全断点"（虚词之后），找不到就从当前字断
      let cut = buf.length
      while (cut > 1 && !SAFE_TAIL.test(buf[cut - 1])) cut--
      if (cut <= 1) cut = buf.length
      const head = buf.slice(0, cut)
      const tail = buf.slice(cut)
      if (head.trim()) tokens.push(head)
      buf = tail
      units = weigh(tail).units
    }
    buf += ch
    units += u
  }
  push()
  return tokens.length ? tokens : [text]
}

// 可以断在这些字后面（虚词/助词/代词/标点），不会把词拆开
const SAFE_TAIL = /[的了着过们是很就都也还又再才最更在被把给和与或而但可会让说要想对向从为这那你我他她它吗呢吧啊嘛，、：—。！？；""」]/

function tailHl(t) {
  const m = t.replace(/[""\u201D」]$/, '').match(/[^，。！？、：；—]{3,7}$/)
  return m ? m[0] : null
}

// 一屏的正文里真的包含这个词吗（忽略标点）
function hlFits(text, hl) {
  if (!hl) return null
  if (text.includes(hl)) return hl
  return null
}

// 这一屏自己的"重点词"：去掉标点和虚词之后，挑最像重点的那一段
// 规则：优先句尾短语；句尾太长就退到最后一个逗号后面的短语；实在没有就整句亮
function autoHl(text) {
  const t = text.replace(/^[""「]/, '').replace(/[""」]$/, '').replace(/[。！？；…]$/, '')
  const clauses = t.split(/[，、：—]/).filter((x) => x.trim())
  const last = clauses[clauses.length - 1]?.trim() || t
  const LEN = (s) => [...s].length
  if (LEN(last) >= 4 && LEN(last) <= 9) return last
  if (clauses.length > 1) {
    const two = clauses.slice(-2).join('，')
    if (LEN(two) <= 12) return two
    return clauses[clauses.length - 2]?.trim() || last
  }
  // 没有标点的一整句：不超过12字就整句亮
  if (LEN(t) <= 12) return t
  return null
}

// 整句切屏：按标点切成短语，再把短语贪心拼成每屏不超过 maxUnits 的块
// 好处：永远不会出现"发|脾气"这种把词劈开的断法
function splitByClauses(text, maxUnits = 14) {
  const parts = text.match(/[^，。！？；：]+[，。！？；：]?/g) || [text]
  const out = []
  let buf = ''
  for (const p of parts) {
    if (buf && weigh(buf + p).units > maxUnits) { out.push(buf); buf = p }
    else buf += p
  }
  if (buf) out.push(buf)
  // 单个短语就超长（比如没标点的长句）：退回按字符均匀切
  return out.flatMap((p) => (weigh(p).units > maxUnits + 6 ? chunkLine(p, maxUnits) : [p]))
}

function toSubtitleLines(block) {
  const out = []
  for (const raw of block.lines) {
    // 行内配音指令 @s:语气|台词 —— 台词进字幕，语气留给TTS层
    const { clean, tone } = parseLine(raw.text)
    const line = { ...raw, text: clean, toneText: tone }
    const pinned = line.quote || line.formula
    const pieces = pinned ? [line.text] : splitByClauses(line.text, 14)
    // 作者的重点词如果还是被切开了，就整句上屏，不让它断在词中间
    const usePieces = (line.hl && pieces.length > 1 && !pieces.some((p) => p.trim().includes(line.hl)))
      ? [line.text] : pieces
    usePieces.forEach((t, idx) => {
      const txt = t.trim()
      let hl = hlFits(txt, line.hl)   // 作者标的高亮：能对上就用
      if (!hl) hl = autoHl(txt)       // 对不上就给这一屏自己的重点
      out.push({
        text: txt,
        hl,
        lineRef: line,
        quote: !!line.quote,
        formula: !!line.formula,
        counter: !!line.counter && idx === usePieces.length - 1,
        speaker: line.speaker || null,
      })
    })
  }
  return out
}

// 一块太短靠停顿填满、太长微提语速，只动这一块
// 块里有 @s:语速+N% 的行内指令时，按比重调这块的换算语速
function syncRate(block) {
  const pcts = block.lines.map((l) => (l.linePct || 0)).filter(Boolean)
  if (!pcts.length) { block.wRate = block.rate; return }
  const avg = pcts.reduce((a, b) => a + b, 0) / pcts.length
  block.wRate = +(block.rate * (1 + avg / 100)).toFixed(2)
}

function pickRate(block, len) {
  let rate = block.wRate || block.rate
  if (len < block.dur && len > 0) {
    const need = block.speech / len // 块长就是预算：说话时间必须塞得进去
    rate = Math.min(STRETCH.maxRate, Math.max(rate, need))
    rate = Math.min(rate, (block.wRate || block.rate) * STRETCH.maxRateBoost)
  } else if (len > block.dur && block.dur > 0) {
    rate = Math.min(rate, (rate * block.dur) / len)
    rate = Math.max(STRETCH.minRate, rate)
  }
  return +rate.toFixed(2)
}

// 块长决定块内语速，块内语速又不能越界。
// 做法：如果有块被"挤"到需要更快的语速，就把整段基准语速往上抬，
// 抬到最挤那块刚好进舒适区为止，剩下的富余交给停顿。
function calibration(rates, k) {
  const need = rates.reduce((a, r) => Math.max(a, r), 0)
  if (need <= RATE_BAND.hi) return k
  return Math.min(STRETCH.maxRate / DEFAULT_RATE, k * (need / RATE_BAND.hi))
}

// 分配块长：保底（最低语速下念完+最小空隙）+ 富余秒数按台词量分
function splitLengths(blocks, len, pk) {
  const minGap = 0.28 * pk
  const mins = blocks.map((b) => b.speech / STRETCH.minRate + minGap)
  const totalMin = mins.reduce((a, b) => a + b, 0)
  const needSum = blocks.reduce((a, b) => a + b.need, 0) || 1
  if (totalMin >= len) {
    const f = len / totalMin
    return mins.map((m) => m * f)
  }
  // 富余秒数按"台词量×平方根阻尼"分：说话多的块多拿一点，但不会吃掉短块的呼吸
  const spare = len - totalMin
  const w = blocks.map((b) => b.need * Math.sqrt(b.need / needSum + 0.2))
  const wsum = w.reduce((a, b) => a + b, 0) || 1
  const lens = mins.map((m, i) => m + (spare * w[i]) / wsum)
  const tot = lens.reduce((a, b) => a + b, 0) || 1
  return lens.map((v) => (v * len) / tot)
}

// ---------------------------------------------------------------------------
//  排版：给定 k / pauseK，排完整条时间轴（每段硬锁进用户窗口）
// ---------------------------------------------------------------------------
export function schedule(k, pauseK = BASE_PAUSE_K) {
  const secs = []
  const pk = pauseK

  // 把一段内容按给定 k 预排成"块 + 字幕 + 需求时长"
  const buildBlocks = (section, kk) => section.blocks.map((block) => {
    const rate0 = DEFAULT_RATE * kk * ((block.rate || DEFAULT_RATE) / DEFAULT_RATE)
    const lines = block.lines.map((l) => {
      const p = parseLine(l.text)
      return { ...l, text: p.clean, linePct: p.ratePct, toneText: p.tone }
    })
    const subs = []
    let t = 0
    let speech = 0
    for (const sl of toSubtitleLines({ ...block, lines })) {
      const { units, innerPause } = weigh(sl.text)
      const dur = units / rate0 + innerPause * pk
      subs.push({ ...sl, units, innerPause })
      speech += units / rate0
      t += dur + (sl.lineRef.pauseAfter ?? 0) * pk
    }
    t += (block.pause ?? 0) * pk
    return { ...block, lines, rate: +rate0.toFixed(2), wRate: +rate0.toFixed(2), subs, need: t, speech, tailPad: 0 }
  })

  for (let si = 0; si < SECTIONS.length; si++) {
    const section = SECTIONS[si]
    const [lo, hi] = section.window
    const len = si === 0 ? hi - START_OFFSET : hi - lo
    const secStart = si === 0 ? 0 : lo

    // 1) 预排 + 2) 分块长 + 全局校准（块内语速越界就整段抬，最多迭代4次）
    let blocks = buildBlocks(section, k)
    let lens = splitLengths(blocks, len, pk)
    let kUse = k
    for (let iter = 0; iter < 4; iter++) {
      const rates = lens.map((L, i) => pickRate(blocks[i], L))
      const kNext = calibration(rates, kUse)
      if (kNext - kUse < 0.004) break
      kUse = kNext
      blocks = buildBlocks(section, kUse)
      lens = splitLengths(blocks, len, pk)
    }

    // 3) 落时间：块起点、字幕、块尾留白
    let bStart = secStart === 0 ? START_OFFSET : secStart
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]
      const L = lens[i]
      const rate = pickRate(b, L)
      const innerEnd = b.subs.reduce((acc, s) => acc + (s.units / rate + s.innerPause * pk) + (s.lineRef.pauseAfter ?? 0) * pk, 0)
      const innerLen = Math.min(innerEnd, L) // 块内说话时间不许超出块长
      // 块内按比例缩放：块长就是这一块的时间预算，绝不越界到下一块
      const scale = innerEnd > 1e-6 ? innerLen / innerEnd : 1
      let t = 0
      const inner = b.subs.map((s) => {
        const dur = (s.units / rate + s.innerPause * pk) * scale
        const o = { ...s, rate, t0: t, t1: t + dur, dur }
        t += dur + (s.lineRef.pauseAfter ?? 0) * pk * scale
        return o
      })
      for (const s of inner) {
        s.start = +(bStart + s.t0).toFixed(2)
        s.end = +(bStart + s.t1).toFixed(2)
      }
      b.rate = rate
      b.start = +bStart.toFixed(2)
      b.end = +(bStart + L).toFixed(2)
      b.dur = +L.toFixed(2)
      b.tailPad = +Math.max(0, L - innerLen).toFixed(2)
      b.speech = +b.subs.reduce((a, s) => a + ((s.units / rate) * scale), 0).toFixed(2)
      b.subs = inner
      bStart += L
    }
    const secEnd = bStart
    secs.push({
      ...section, blocks, kUsed: +kUse.toFixed(3),
      start: +secStart.toFixed(2),
      end: +secEnd.toFixed(2),
      speech: +blocks.reduce((a, b) => a + b.speech, 0).toFixed(2),
    })
  }
  return { secs, total: secs[secs.length - 1].end, k, pauseK: pk }
}

// ---------------------------------------------------------------------------
//  目标函数：窗口已经锁死，这里只挑"最像真人说话"的那一版
// ---------------------------------------------------------------------------
function cost(plan) {
  let c = 0
  for (const s of plan.secs) for (const b of s.blocks) {
    const r = b.rate
    if (r > RATE_BAND.hi) c += (r - RATE_BAND.hi) ** 2 * 60
    if (r < RATE_BAND.lo) c += (RATE_BAND.lo - r) ** 2 * 60
    const fill = b.speech / Math.max(b.dur, 0.01)
    if (fill < 0.55) c += (0.55 - fill) ** 2 * 200   // 块里空太多
    if (fill > STRETCH.maxFill) c += (fill - STRETCH.maxFill) ** 2 * 400 // 没有喘息
  }
  c += Math.abs(plan.total - TARGET) * 200
  return c
}

function solve() {
  let best = { c: Infinity, plan: null }
  for (let k = 0.80; k <= 1.40; k += 0.01) {
    for (let pk = 0.5; pk <= 1.5; pk += 0.05) {
      const plan = schedule(k, pk)
      const c = cost(plan)
      if (c < best.c) best = { c, plan }
    }
  }
  return best.plan
}

export function buildTimeline() {
  const plan = solve()
  // 把剥好的台词写回内容层，后续渲染/校验看到的都是干净文本
  for (const s of plan.secs) {
    const src = SECTIONS.find((x) => x.id === s.id)
    for (const b of s.blocks) {
      const sb = src.blocks.find((x) => x.id === b.id)
      if (sb) sb.lines.forEach((l, i) => { l.text = b.lines[i].text })
    }
  }
  return plan
}
