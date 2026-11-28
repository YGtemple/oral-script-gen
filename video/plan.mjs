#!/usr/bin/env node
// ============================================================================
//  渲染第一步：把时间轴翻译成"逐段配音任务"
//  —— 每段文字、语速（SAPI Rate，-10~10）、目标秒数，一次交清
// ============================================================================
import { writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildTimeline } from '../src/timing.mjs'
import { toTTS } from '../src/tts.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const build = join(here, 'build')
mkdirSync(build, { recursive: true })

const plan = buildTimeline()
const segs = toTTS(plan)

// 字/秒 → SAPI Rate(-10..10)。Huihui 100%≈5.5字/秒，Rate 每 +1 大约快 14%
const sapiRateOf = (charsPerSec) => {
  const ratio = charsPerSec / 5.5
  return Math.max(-6, Math.min(6, Math.round(Math.log(ratio) / Math.log(1.14))))
}

const segments = segs.map((s) => ({
  idx: s.idx,
  id: s.id,
  section: s.section,
  block: s.block,
  start: s.startSec,
  dur: s.durationSec,
  chars: s.lines.reduce((a, l) => a + l.chars, 0),
  sapiRate: sapiRateOf(s.charsPerSec),
  spd: s.spd,
  intensity: s.intensity,
  lines: s.lines.map((l) => l.text),
}))

const out = { total: plan.total, segments }
writeFileSync(join(build, 'tts-plan.json'), JSON.stringify(out, null, 2), 'utf8')

console.log(`写出 ${segments.length} 段配音任务，总目标 ${plan.total.toFixed(1)}秒`)
for (const s of segments) {
  console.log(`  #${String(s.idx).padStart(2, '0')} ${s.start.toFixed(1).padStart(6)}s 目标${s.dur.toFixed(1).padStart(5)}s ${String(s.chars).padStart(3)}字 SAPI${String(s.sapiRate).padStart(2)} ${s.block}`)
}
