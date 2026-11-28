// 静帧调试：底图 + 文字层 + 定位到某一秒，用来快速检查排版
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

import { buildTimeline } from '../src/timing.mjs'
import { toTTS } from '../src/tts.mjs'
import { buildBackdrop, buildText, textBatches } from './filters.mjs'

const plan = buildTimeline()
const segs = toTTS(plan)
const subs = plan.secs.flatMap((s) => s.blocks.flatMap((b) => b.subs))
const TOTAL = 150

const t = Number(process.argv[2] || 9.5)

const run = (args, label) => {
  const r = spawnSync('ffmpeg', args)
  if (r.status !== 0) {
    const err = String(r.stderr || '')
    console.log(`✗ ${label}: status=${r.status} code=${r.error && r.error.code}`)
    console.log(err.split('\n').filter((l) => /Error|error|Invalid|Unable|No such/i.test(l)).slice(0, 6).join('\n'))
    return false
  }
  return true
}

// 底图（1 帧）
writeFileSync('build/fc-backdrop.txt', buildBackdrop(TOTAL))
run(['-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:r=30:d=1',
  '-filter_complex', buildBackdrop(TOTAL),
  '-map', '[baseout]', '-frames:v', '1', 'build/still-backdrop.png'], '底图')

// 文字层：整条时间轴分批生成（每批不超过命令行上限），每批出一帧
// 注意：输入必须是"1秒的视频"而不是单张图——单张图只有1帧，
//       -ss 到 120 秒时根本没有帧可画，会悄悄输出一张空屏。
const batches = textBatches(subs, 18)
for (let i = 0; i < batches.length; i++) {
  const b = batches[i]
  const graph = buildText(plan, subs, TOTAL, b)
  const out = `build/still-batch-${i}.png`
  writeFileSync(`build/fc-text-${i}.txt`, graph)
  const ok = run(['-y', '-hide_banner', '-loglevel', 'error',
    '-loop', '1', '-t', '160', '-i', 'build/still-backdrop.png',
    '-filter_complex', graph, '-map', '[vout]',
    '-ss', String(t), '-frames:v', '1', out], `文字批次 ${i + 1}/${batches.length}`)
  if (ok) console.log(`  ✓ 批次 ${i + 1}：graph ${graph.length} 字符，输出 ${out}`)
}
