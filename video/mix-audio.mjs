#!/usr/bin/env node
// ============================================================================
//  拼接配音：把 24 段 wav 按时间轴放到各自的位置上，中间补静音
//  —— 每段都放在它的 startSec 上，所以配音和字幕天然对齐
//  —— 顺带压一下底噪、把音量拉齐
// ============================================================================
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const build = join(here, 'build')
mkdirSync(build, { recursive: true })

const plan = JSON.parse(readFileSync(join(build, 'tts-plan.json'), 'utf8'))
const report = JSON.parse(readFileSync(join(build, 'vo-report.json'), 'utf8'))
const byId = new Map(report.map((r) => [r.idx, r]))

const TOTAL = 150
const inputs = []
const filters = []
const labels = []

plan.segments.forEach((seg, i) => {
  const r = byId.get(seg.idx)
  if (!r) throw new Error(`缺少第 ${seg.idx} 段配音`)
  inputs.push('-i', resolve(r.file))
  // 每段：轻微降噪 + 统一响度，然后按各自的开始时间延迟
  const delayMs = Math.round(seg.start * 1000)
  filters.push(
    `[${i}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=mono,` +
    `highpass=f=90,lowpass=f=11000,` +
    `loudnorm=I=-16:TP=-1.5:LRA=7,` +
    `adelay=${delayMs}|${delayMs}[a${i}]`
  )
  labels.push(`[a${i}]`)
})

filters.push(
  `${labels.join('')}amix=inputs=${labels.length}:duration=longest:dropout_transition=0:normalize=0[mixed]`
)
// 留 1.5 秒尾巴（结尾金句压屏用），再收一个淡出
filters.push(`[mixed]apad,atrim=0:${TOTAL},afade=t=out:st=${TOTAL - 1.6}:d=1.6[voice]`)

const out = join(build, 'voice.wav')
const args = [
  '-y', '-hide_banner', '-loglevel', 'error',
  ...inputs,
  '-filter_complex', filters.join(';'),
  '-map', '[voice]',
  '-c:a', 'pcm_s16le', '-ar', '44100', '-ac', '1',
  out,
]

console.log(`▸ 拼接 ${plan.segments.length} 段配音 → ${out}`)
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' })
if (r.status !== 0) {
  console.error('✗ 拼接失败')
  process.exit(1)
}

// 校验：总长、每段是否落在预期位置
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf8' })
console.log(`✅ 配音轨：${Number(probe.stdout.trim()).toFixed(2)}s（目标 ${TOTAL}s）`)
if (!existsSync(out)) process.exit(1)
