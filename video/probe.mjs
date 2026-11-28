// 检查某个时间点画面里字幕区域有没有内容（用来定位"空屏"）
import { spawnSync } from 'node:child_process'

const times = process.argv.slice(2).map(Number)
for (const t of times) {
  const png = `build/probe-${t}.png`
  spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(t),
    '-i', 'out/家庭情感口播_对最亲的人脾气最大.mp4', '-frames:v', '1', png])
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', png,
    '-vf', 'crop=900:220:90:750,format=gray', '-f', 'rawvideo', '-'])
  let bright = 0
  for (const b of r.stdout || []) if (b > 120) bright++
  console.log(`${t.toFixed(1)}s  字幕区亮像素 ${bright}`)
}
