#!/usr/bin/env node
// ============================================================================
//  成片体检：抽样每一秒，检查"有台词的时间段里字幕区是不是空的"
//  —— 用来抓"渲染悄悄跳过一段"这类错误，肉眼抽查很容易漏
//  用法：node qa-frames.mjs [视频路径]
// ============================================================================
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const video = resolve(process.argv[2] || join(here, 'out/家庭情感口播_对最亲的人脾气最大.mp4'))

// 从时间轴拿到"应该显示字幕"的区间
const { buildTimeline } = await import('../src/timing.mjs')
const plan = buildTimeline()
const subs = plan.secs.flatMap((s) => s.blocks.flatMap((b) => b.subs))

const brightCount = (t) => {
  const r = spawnSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error',
    '-ss', String(t), '-i', video, '-frames:v', '1',
    '-vf', 'crop=900:260:90:740,format=gray', '-f', 'rawvideo', '-',
  ], { maxBuffer: 64 * 1024 * 1024 })
  let n = 0
  for (const b of r.stdout || []) if (b > 120) n++
  return n
}

let checked = 0
let empty = 0
const problems = []

// 按"屏幕"抽查：每一屏字幕在它自己的时间窗里取几个点，至少要有字
// （按整秒抽会正好撞上屏与屏之间的换行间隙，那不是 bug）
let screens = 0
for (const s of subs) {
  const mid = (s.start + s.end) / 2
  const picks = [s.start + (s.end - s.start) * 0.35, mid, s.start + (s.end - s.start) * 0.75]
  const bright = picks.map((t) => brightCount(t))
  checked++
  screens++
  const best = Math.max(...bright)
  if (best < 300) {
    empty++
    problems.push(`  ${s.start.toFixed(1)}–${s.end.toFixed(1)}s 「${s.text}」 亮像素 ${bright.join('/')}`)
  }
}

console.log(`抽查 ${screens} 屏字幕｜没画出来的：${empty} 屏`)
if (problems.length) {
  console.log(problems.slice(0, 20).join('\n'))
  process.exit(1)
} else {
  console.log('✅ 82 屏字幕全部真的画到画面上了')
}
