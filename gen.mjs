#!/usr/bin/env node
// ============================================================================
//  入口：一条命令生成整包交付物
//    node gen.mjs            → 生成到 ./out
//    node gen.mjs --check    → 只跑校验，不写文件
// ============================================================================
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { META } from './src/content.mjs'
import { buildTimeline } from './src/timing.mjs'
import { toTTS, toVoicePrompt, toSSML } from './src/tts.mjs'
import { renderMarkdown, renderSRT, renderCSV, renderHTML, hlt } from './src/render.mjs'
import { check } from './src/check.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, 'out')

const plan = buildTimeline()
const segs = toTTS(plan)

const problems = check(plan, segs)
if (problems.length) {
  console.error('⚠️  校验没通过：')
  for (const p of problems) console.error('   -', p)
  if (process.argv.includes('--check')) process.exit(1)
}

if (process.argv.includes('--check')) {
  console.log(`✅ 校验通过｜总时长 ${plan.total.toFixed(1)}秒｜${plan.secs.length}个节点｜${segs.length}个配音段`)
  process.exit(0)
}

mkdirSync(outDir, { recursive: true })
const files = {
  '01-口播脚本.md': renderMarkdown(plan, segs),
  '02-配音提示词.txt': toVoicePrompt(plan, segs, META),
  '03-配音.ssml': toSSML(segs),
  '04-高亮字幕.srt': renderSRT(plan),
  '05-分镜剪辑表.csv': '\ufeff' + renderCSV(plan, segs),
  '06-脚本预览.html': renderHTML(plan, segs),
}
for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(outDir, name), content, 'utf8')
  console.log('✓', name, `(${(Buffer.byteLength(content) / 1024).toFixed(1)} KB)`)
}

console.log(
  `\n总时长 ${plan.total.toFixed(1)}秒（${Math.floor(plan.total / 60)}分${(plan.total % 60).toFixed(1)}秒）｜` +
  `语速系数 k=${plan.k.toFixed(3)}｜停顿系数 ${plan.pauseK.toFixed(2)}`
)
for (const s of plan.secs) {
  console.log(`  ${s.id.padEnd(6)} ${s.start.toFixed(0).padStart(3)}s → ${s.end.toFixed(0).padStart(3)}s  ${(s.end - s.start).toFixed(0).padStart(3)}秒  ${s.label}`)
}
console.log(`\n预览：${join(outDir, '06-脚本预览.html')}`)
