// ============================================================================
//  回归测试：node --test tests/
//  这些用例锁死"用户给死的秒表"和"台词一句不能少"，改内容时不会悄悄跑偏
// ============================================================================
import test from 'node:test'
import assert from 'node:assert/strict'

import { buildTimeline, chunkLine, weigh } from '../src/timing.mjs'
import { toTTS, toVoicePrompt, toSSML, parseLine } from '../src/tts.mjs'
import { renderMarkdown, renderSRT, renderCSV, renderHTML, hlt } from '../src/render.mjs'
import { check } from '../src/check.mjs'
import { META, HASHTAGS } from '../src/content.mjs'

const plan = buildTimeline()
const segs = toTTS(plan)
const subs = plan.secs.flatMap((s) => s.blocks.flatMap((b) => b.subs))
const allText = subs.map((s) => s.text).join('')

test('总时长正好2分30，误差不超过0.5秒', () => {
  assert.ok(Math.abs(plan.total - 150) <= 0.5, `实际 ${plan.total}`)
})

test('四个叙事节点卡在 0 / 23 / 24 / 96 / 97 / 134 / 135 / 150', () => {
  const at = (id, edge) => {
    const s = plan.secs.find((x) => x.id === id)
    return edge === 'start' ? s.start : s.end
  }
  assert.equal(at('hook', 'start'), 0)
  assert.ok(Math.abs(at('hook', 'end') - 23) < 0.05)
  assert.ok(Math.abs(at('why', 'start') - 24) < 0.05)
  assert.ok(Math.abs(at('why', 'end') - 96) < 0.05)
  assert.ok(Math.abs(at('how', 'start') - 97) < 0.05)
  assert.ok(Math.abs(at('how', 'end') - 134) < 0.05)
  assert.ok(Math.abs(at('close', 'start') - 135) < 0.05)
  assert.ok(Math.abs(at('close', 'end') - 150) < 0.05)
})

test('叙事顺序不能乱：开篇→中段→方法→结尾', () => {
  assert.deepEqual(plan.secs.map((s) => s.id), ['hook', 'why', 'how', 'close'])
  assert.equal(plan.secs.length, META.totalBeats)
})

test('用户锁定的核心台词一句都不能少', () => {
  const MUST = [
    '麻烦您啦', '没关系没关系', '辛苦啦', '永远笑脸相迎',
    '今天累不累', '烦不烦', '最爱你的人',
    '耐心', '最后一格电', '玻璃', '橡皮筋', '安全感', '许可证',
    '情绪', '现实', '期待', '面具', '演戏', '做自己',
    '三十年', '七天', '两百一十天', '十秒', '我累了',
    '我回来啦', '充电站', '温柔',
  ]
  for (const m of MUST) assert.ok(allText.includes(m), `缺：${m}`)
})

test('前快后慢：开场语速 > 中段 > 结尾', () => {
  const avg = (id) => {
    const s = plan.secs.find((x) => x.id === id)
    return s.blocks.reduce((a, b) => a + b.rate, 0) / s.blocks.length
  }
  assert.ok(avg('hook') > avg('why'))
  assert.ok(avg('why') > avg('close'))
})

test('每块语速都在真人区间，句子之间有空隙但不空转', () => {
  for (const s of plan.secs) for (const b of s.blocks) {
    assert.ok(b.rate >= 3.4 && b.rate <= 7.2, `${b.id} 语速 ${b.rate}`)
    const fill = b.speech / b.dur
    assert.ok(fill >= 0.25 && fill <= 1.05, `${b.id} fill ${fill}`)
    assert.ok(b.tailPad <= 3.6, `${b.id} 留白 ${b.tailPad}`)
  }
})

test('字幕不重叠、不越段、不超20字', () => {
  let prev = -1
  for (const s of plan.secs) for (const b of s.blocks) for (const x of b.subs) {
    assert.ok(x.start >= prev - 1e-6, `重叠：${x.text}`)
    assert.ok(x.end > x.start)
    assert.ok(x.start >= s.start - 1e-6 && x.end <= s.end + 1e-6, `越段：${x.text}`)
    assert.ok([...x.text].length <= 20, `太长：${x.text}`)
    prev = x.end
  }
})

test('切句不会把词切开（不出现单字碎片）', () => {
  for (const s of subs) {
    const frag = s.text.trim()
    // 允许"气，"这种标点碎片是不合格的；单字+标点且不是语气词，视为切坏了
    if ([...frag].length <= 2) {
      assert.ok(/^[，。！？、：；—]/.test(frag), `疑似切坏：${frag}`)
    }
  }
})

test('作者标注的重点词不会被切屏切断', () => {
  // 回归：曾经切成"发|脾气"、"最|爱我们的人"
  for (const s of subs) {
    for (const bad of ['人发脾气，', '爱我们的人。']) {
      if (!s.text.includes(bad)) continue
      const before = subs[subs.indexOf(s) - 1]?.text || ''
      assert.ok(!/发脾$|留给了最$/.test(before), `切坏了：${before} | ${s.text}`)
    }
  }
  // 关键句的重点词必须完整出现在同一屏里
  const mustWhole = ['对最亲近的人发脾气', '最爱你的人', '最后一格电', '把最好的温柔', '也留给他们']
  for (const w of mustWhole) {
    assert.ok(subs.some((s) => s.text.includes(w)), `重点词被切散：${w}`)
  }
})

test('每一屏都有可放大的字，且都真的包出【】', () => {
  assert.equal(subs.length, 82)
  for (const s of subs) {
    assert.ok(s.hl, `没重点：${s.text}`)
    assert.ok(hlt(s.text, s.hl).includes('【'), `没渲染：${s.text}`)
  }
})

test('台词里没有书面语和指令残留', () => {
  for (const w of ['因此', '然而', '从而', '综上', '此外', '而言']) {
    assert.ok(!allText.includes(w), `书面语：${w}`)
  }
  assert.ok(!allText.includes('@s:'))
})

test('行内配音指令能正确剥离（半角竖线和全角竖线都认）', () => {
  const a = parseLine('@s:柔；语速+5%|比摔门，有力量得多。')
  assert.equal(a.clean, '比摔门，有力量得多。')
  assert.equal(a.ratePct, 5)
  assert.equal(a.tone, '柔')
  const b = parseLine('@s:带笑|一句话的事')
  assert.equal(b.clean, '一句话的事')
  assert.equal(b.tone, '带笑')
  assert.equal(parseLine('正常台词').clean, '正常台词')
})

test('字幕高亮包在词上，不会只包一个字', () => {
  assert.equal(hlt('可橡皮筋拉太多次，也会断。', '拉太多次也会断'), '可橡皮筋【拉太多次，也会断】。')
  assert.equal(hlt('安全感，从来不是伤害的许可证。', '安全感从来不是伤害的许可证'), '【安全感，从来不是伤害的许可证】。')
  assert.equal(hlt('没有高亮', null), '没有高亮')
  assert.equal(hlt('找不到的词', '不存在的'), '找不到的词')
})

test('每一屏高亮都真的渲染出来了（不会出现"标了但没亮"）', () => {
  for (const s of subs) {
    if (!s.hl) continue
    const out = hlt(s.text, s.hl)
    assert.ok(out.includes('【'), `高亮没生效：${s.text} / ${s.hl}`)
  }
})

test('TTS：24段、语速60-150%、每段有台词和情绪', () => {
  assert.equal(segs.length, 24)
  for (const g of segs) {
    assert.ok(g.spd >= 60 && g.spd <= 150)
    assert.ok(g.lines.length > 0)
    assert.ok(g.intensity >= 1 && g.intensity <= 5)
    assert.ok(g.emotion.length > 0)
  }
})

test('TTS 停顿必须有出处（标点/脚本书面/块尾留白）', () => {
  for (const g of segs) for (const l of g.lines) {
    if (l.toldPause > 0) assert.ok(l.fromPunct || l.fromScript || l.fromTail, `凭空停顿：${l.text}`)
  }
})

test('校验器本身对好脚本返回空，对坏脚本能报错', () => {
  assert.deepEqual(check(plan, segs), [])
  // 人为把最后一段拉长，应该被抓出来
  const broken = {
    ...plan,
    total: 200,
    secs: plan.secs.map((s, i) => (i === plan.secs.length - 1 ? { ...s, end: 200 } : s)),
  }
  assert.ok(check(broken, segs).length > 0)
})

test('所有渲染器都能跑通并产出非空内容', () => {
  const md = renderMarkdown(plan, segs)
  const srt = renderSRT(plan)
  const csv = renderCSV(plan, segs)
  const html = renderHTML(plan, segs)
  const prompt = toVoicePrompt(plan, segs, META)
  const ssml = toSSML(segs)

  assert.ok(md.includes('抖音话题标签'))
  for (const h of HASHTAGS) assert.ok(md.includes(h.tag))
  assert.equal(HASHTAGS.length, 3)

  assert.ok(srt.startsWith('1\r\n'.trim()) || srt.startsWith('1\n'))
  assert.ok(srt.includes('-->'))
  assert.ok(csv.split(/\r?\n/).length > 20)
  assert.ok(html.includes('<table>'))
  assert.ok(!html.includes('undefined'))
  assert.ok(!md.includes('undefined'))
  assert.ok(prompt.includes('分段配音指令'))
  assert.ok(ssml.includes('<speak') && ssml.includes('</speak>'))
  assert.ok(!ssml.includes('undefined'))
})

test('chunkLine 对短句不切、对长句切成合理块', () => {
  assert.deepEqual(chunkLine('就俩原因。'), ['就俩原因。'])
  const parts = chunkLine('为什么我们对最亲近的人发脾气，对外人却那么客气？')
  assert.ok(parts.length >= 2)
  assert.equal(parts.join(''), '为什么我们对最亲近的人发脾气，对外人却那么客气？')
  for (const p of parts) assert.ok(weigh(p).units <= 16)
})
