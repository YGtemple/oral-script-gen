// ============================================================================
//  校验：会写脚本的代码，必须自己会检查脚本
//  每一条都是"不改内容就一定会炸"的硬约束
// ============================================================================
import { SECTIONS, META, HASHTAGS } from './content.mjs'

const WINDOWS = [
  ['hook', 0, 23],
  ['why', 24, 96],
  ['how', 97, 134],
  ['close', 135, 150],
]

// 书面语黑名单：出现即代表台词"开始不像人话了"
const BOOKISH = ['因此', '然而', '从而', '综上', '首先，', '其次', '此外', '并且', '基于', '而言', '值得注意']

export function check(plan, segs) {
  const errs = []
  const err = (m) => errs.push(m)

  // 1) 时间节点必须卡死
  for (const [id, lo, hi] of WINDOWS) {
    const s = plan.secs.find((x) => x.id === id)
    if (!s) { err(`缺少段落 ${id}`); continue }
    if (lo === 0) {
      if (s.start !== 0) err(`${id} 应从0秒开始，实际 ${s.start}`)
      if (Math.abs(s.end - hi) > 0.05) err(`${id} 应结束于${hi}秒，实际 ${s.end}`)
    } else {
      if (Math.abs(s.start - lo) > 0.05) err(`${id} 应从${lo}秒开始，实际 ${s.start}`)
      if (Math.abs(s.end - hi) > 0.05) err(`${id} 应结束于${hi}秒，实际 ${s.end}`)
    }
  }

  // 2) 总时长
  if (Math.abs(plan.total - META.targetSeconds) > 0.5) {
    err(`总时长 ${plan.total.toFixed(2)}秒，应 ≈ ${META.targetSeconds}秒`)
  }

  // 3) 字幕时间必须单调、不重叠、不出界，且单屏字数合理
  let prevEnd = -1
  let count = 0
  for (const s of plan.secs) {
    for (const b of s.blocks) {
      for (const sub of b.subs) {
        if (sub.start < prevEnd - 1e-6) err(`字幕重叠：「${sub.text}」${sub.start} < ${prevEnd}`)
        if (sub.end <= sub.start) err(`字幕时长为负：「${sub.text}」`)
        if (sub.end > 150.01) err(`字幕超出150秒：「${sub.text}」${sub.end}`)
        const n = [...sub.text].length
        if (n > 20) err(`单屏字幕过长(${n}字)：${sub.text}`)
        if (sub.start < s.start - 1e-6 || sub.end > s.end + 1e-6) err(`字幕越段：${sub.text}`)
        prevEnd = sub.end
        count++
      }
    }
  }
  if (count < 30) err(`字幕条数太少(${count})，节奏会太闷`)

  // 4) 语速必须是真人范围（字/秒），且不能出现"空转块"
  for (const s of plan.secs) for (const b of s.blocks) {
    if (b.rate < 3.4 || b.rate > 7.2) err(`语速越界 ${b.id}：${b.rate}字/秒`)
    if (b.dur <= 0.5) err(`块太短 ${b.id}：${b.dur}s`)
    const fill = b.speech / b.dur
    if (fill < 0.25) err(`块内空转 ${b.id}：说话只占${(fill * 100).toFixed(0)}%`)
    if (b.tailPad > 3.6) err(`块尾留白过长 ${b.id}：${b.tailPad}s`)
  }

  // 5) 前快后慢：开场语速必须高于收尾语速
  const avg = (id) => {
    const s = plan.secs.find((x) => x.id === id)
    return s.blocks.reduce((a, b) => a + b.rate, 0) / s.blocks.length
  }
  if (!(avg('hook') > avg('why'))) err(`不是前快后慢：开场${avg('hook').toFixed(2)} vs 中段${avg('why').toFixed(2)}`)
  if (!(avg('why') >= avg('close') - 0.2)) err(`中段应不比结尾快太多`)

  // 6) 台词里不能有书面语、不能出现指令残留
  for (const s of plan.secs) for (const b of s.blocks) for (const sub of b.subs) {
    for (const w of BOOKISH) if (sub.text.includes(w)) err(`书面语「${w}」出现在：${sub.text}`)
    if (sub.text.includes('@s:')) err(`配音指令没被剥掉：${sub.text}`)
  }

  // 7) 必说台词一句都不能少（用户锁定的核心句子）
  const allText = plan.secs.flatMap((s) => s.blocks.flatMap((b) => b.subs.map((x) => x.text))).join('')
  const MUST = ['麻烦您啦', '没关系没关系', '辛苦啦', '永远笑脸相迎', '今天累不累', '烦不烦', '最爱你的人',
    '耐心', '最后一格电', '玻璃', '橡皮筋', '安全感', '许可证', '期待', '情绪', '现实',
    '面具', '演戏', '做自己', '三十年', '七天', '两百一十天', '十秒', '我累了', '我回来啦', '充电站', '温柔']
  for (const m of MUST) if (!allText.includes(m)) err(`必说内容缺失：${m}`)

  // 8) TTS 段必须覆盖所有块，语速/停顿都要在合理范围
  const segIds = segs.map((s) => s.id)
  for (const s of plan.secs) for (const b of s.blocks) if (!segIds.includes(b.id)) err(`TTS 缺段：${b.id}`)
  for (const g of segs) {
    if (!g.spd || g.spd < 60 || g.spd > 150) err(`TTS 语速异常 ${g.id}：${g.spd}`)
    if (!g.lines.length) err(`TTS 段落无台词：${g.id}`)
    if (!g.intensity) err(`TTS 缺情绪强度：${g.id}`)
    for (const l of g.lines) {
      // 停顿只能来自：标点 / 脚本书面 pauseAfter / 块尾留白，不能凭空生成
      if (l.toldPause > 0 && !l.fromPunct && !l.fromScript && !l.fromTail) {
        err(`TTS 凭空加停顿：${l.text} ${l.toldPause}s`)
      }
      // 句中停顿不能超过1.5秒；块尾留白允许长一些（那是压屏/让观众反应的时间）
      if (l.toldPause > (l.fromTail ? 3.0 : 1.5)) err(`TTS 停顿过长：${l.text} ${l.toldPause}s`)
    }
  }

  // 9) 话题标签正好3个
  if (HASHTAGS.length !== 3) err(`话题标签应为3个，实际 ${HASHTAGS.length}`)

  // 10) 四段顺序不能乱
  if (SECTIONS.length !== META.totalBeats) err(`叙事节点应为${META.totalBeats}个`)

  return errs
}
