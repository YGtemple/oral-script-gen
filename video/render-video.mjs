#!/usr/bin/env node
// ============================================================================
//  画面渲染：把时间轴做成 1080x1920 的镜头画面
//  分两遍（Windows 命令行长度限制）：
//    1) 底图：渐变 + 光斑 + 柔光 + 暗角 + 卡片 + 页眉 + 底部提示 + 进度条
//    2) 文字：字幕（逐屏）+ 高亮词 + 压屏大字 → 再与配音合成
//
//  用法：
//    node render-video.mjs                 只出画面
//    node render-video.mjs --audio a.wav   出带配音的成片
//    node render-video.mjs --still 3.2     出一张 3.2 秒处的静帧，用来检查排版
// ============================================================================
import { writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

import { buildTimeline } from '../src/timing.mjs'
import { toTTS } from '../src/tts.mjs'
import { buildBackdrop, buildText, textBatches } from './filters.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const build = join(here, 'build')
const outDir = join(here, 'out')
mkdirSync(build, { recursive: true })
mkdirSync(outDir, { recursive: true })

const plan = buildTimeline()
const segs = toTTS(plan)
const subs = plan.secs.flatMap((s) => s.blocks.flatMap((b) => b.subs))
const TOTAL = 150

const argv = process.argv
const argOf = (flag) => {
  const i = argv.indexOf(flag)
  return i > 0 ? argv[i + 1] : null
}
const stillAt = argOf('--still')
const audioArg = argOf('--audio')

const ffmpeg = (args, label) => {
  console.log(`▸ ${label}`)
  const r = spawnSync('ffmpeg', args, { stdio: 'inherit' })
  if (r.status !== 0) {
    console.error(`✗ ${label} 失败（退出码 ${r.status}）`)
    process.exit(r.status || 1)
  }
}

const size = (p) => (existsSync(p) ? `${(statSync(p).size / 1024 / 1024).toFixed(1)} MB` : '未生成')

// ---------------------------------------------------------------------------
//  只出一张静帧：快速检查排版
// ---------------------------------------------------------------------------
if (stillAt) {
  const t = Number(stillAt)
  const backdrop = join(build, 'still-backdrop.png')
  writeFileSync(join(build, 'fc-backdrop.txt'), buildBackdrop(TOTAL), 'utf8')
  ffmpeg(['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `color=c=black:s=1080x1920:r=30:d=1`,
    '-filter_complex', buildBackdrop(TOTAL).replace(/\[baseout\]/, '[bo]'),
    '-map', '[bo]', '-frames:v', '1', backdrop], '生成静帧底图')

  // 文字层：把整条时间轴压进 1 秒，直接 seek 到目标时刻
  const graph = buildText(plan, subs, TOTAL).replace('[vout]', '[tout]')
  const out = join(outDir, `预览_${t}s.png`)
  ffmpeg(['-y', '-hide_banner', '-loglevel', 'error',
    '-loop', '1', '-i', backdrop,
    '-filter_complex', graph,
    '-map', '[tout]', '-ss', String(t), '-frames:v', '1', out], `静帧 ${t}s`)
  console.log(`🖼  ${out}`)
  process.exit(0)
}

// ---------------------------------------------------------------------------
//  完整渲染
// ---------------------------------------------------------------------------
const backdropMp4 = join(build, 'backdrop.mp4')
writeFileSync(join(build, 'fc-backdrop.txt'), buildBackdrop(TOTAL), 'utf8')
ffmpeg([
  '-y', '-hide_banner', '-loglevel', 'error', '-stats',
  '-f', 'lavfi', '-i', `color=c=black:s=1080x1920:r=30:d=${TOTAL}`,
  '-filter_complex', buildBackdrop(TOTAL),
  '-map', '[baseout]',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-t', String(TOTAL),
  backdropMp4,
], '第一遍：底图')

const textMp4 = join(build, 'video-only.mp4')
// 文字层按批渲染，避免 Windows 命令行长度上限。
// 关键：每批都从同一个底图重新开始，并在两批之间校验帧数——
// 一旦某批没画出来（比如滤镜图拼接出错），后面的批次会整段带空字幕，必须当场拦住。
let stageIn = backdropMp4
const batches = textBatches(subs, 18)
const FRAMES = TOTAL * 30
const countFrames = (p) => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-count_packets',
    '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', p], { encoding: 'utf8' })
  return Number((r.stdout || '0').trim()) || 0
}
// 取某一秒字幕区的亮像素数：用来确认这一帧真的画上了字
const brightAt = (p, t) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', p,
    '-frames:v', '1', '-vf', 'crop=900:260:90:740,format=gray', '-f', 'rawvideo', '-'],
    { maxBuffer: 64 * 1024 * 1024 })
  let n = 0
  for (const b of r.stdout || []) if (b > 120) n++
  return n
}

batches.forEach((b, i) => {
  const isLast = i === batches.length - 1
  const stageOut = isLast ? textMp4 : join(build, `stage-${i}.mp4`)
  // 每一批都以"底图 + 已有批次"为输入，串起来
  ffmpeg([
    '-y', '-hide_banner', '-loglevel', 'error', '-stats',
    '-i', stageIn,
    '-filter_complex', buildText(plan, subs, TOTAL, b),
    '-map', '[vout]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-t', String(TOTAL),
    stageOut,
  ], `第二遍 ${i + 1}/${batches.length}：字幕 ${b.from + 1}–${b.to} 屏`)

  const n = countFrames(stageOut)
  if (Math.abs(n - FRAMES) > 30) {
    console.error(`✗ 第 ${i + 1} 批帧数异常：${n}（应为 ${FRAMES}），渲染中止`)
    process.exit(1)
  }
  stageIn = stageOut

  // 分段校验：这一批的头一屏和尾一屏，在它们的时间点必须真的画出来了
  for (const idx of [b.from, b.to - 1]) {
    const s = subs[idx]
    if (!s) continue
    const t = (s.start + s.end) / 2
    const px = brightAt(stageOut, t)
    if (px < 200) {
      console.error(`✗ 第 ${i + 1} 批在 ${t.toFixed(1)}s 没画出字幕「${s.text}」（亮像素 ${px}），渲染中止`)
      process.exit(1)
    }
  }
})

const cover = join(outDir, '封面.png')
ffmpeg(['-y', '-hide_banner', '-loglevel', 'error',
  '-ss', '6.6', '-i', textMp4, '-frames:v', '1', cover], '导出封面帧')

if (audioArg && existsSync(resolve(audioArg))) {
  const finalMp4 = join(outDir, '家庭情感口播_对最亲的人脾气最大.mp4')
  ffmpeg([
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', textMp4, '-i', resolve(audioArg),
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest',
    finalMp4,
  ], '合成配音 → 成片')
  console.log(`\n✅ 成片：${finalMp4}（${size(finalMp4)}）`)
} else {
  console.log(`\n⚠️ 没传配音，只出了画面：${textMp4}（${size(textMp4)}）`)
  console.log('   用法：node render-video.mjs --audio build\\voice.wav')
}

console.log(`🖼  封面：${cover}`)
console.log(`📊 字幕 ${subs.length} 屏｜总长 ${TOTAL}s｜段落 ${plan.secs.length} 个`)
