// ============================================================================
//  内容层：只放"必须一字不改"的东西
//  —— 台词、核心顺序、字幕强调、话题标签都在这里。
//  —— 不做时间计算，时间全部交给 timing.mjs 现场推算。
//
//  写作纪律（照做就不会念得像稿子）：
//  1) 单句 ≤ 16 字，逗号就是换气口；
//  2) 不用"因此/然而/从而/综上所述"这类书面连接词；
//  3) 每块台词的字数 × 语速要能装进它分到的秒数（见 comment 里的预算）。
// ============================================================================

export const META = {
  title: '对最亲的人脾气最大，对外人永远客气',
  angle: '家庭情感 · 真实生活化 · 强共鸣',
  audience: '全年龄段普通用户',
  platform: '抖音',
  targetSeconds: 150, // 2分30秒
  tolerance: 12,      // 允许的浮差 ±12 秒
  totalBeats: 4,      // 四大叙事节点，顺序锁死
}

// 正常口播基准语速（字/秒）
export const DEFAULT_RATE = 5.0

// ---------------------------------------------------------------------------
//  四大节点。window 就是用户给死的秒表：0-23 / 24-96 / 97-134 / 135-150
//  block.rate  = 这块的计划语速（字/秒），相对基准，真正渲染时整体校准
//  block.pause = 这块念完之后留给观众的呼吸（秒）—— 慢的段落给大，快的段给小
// ---------------------------------------------------------------------------
export const SECTIONS = [
  {
    id: 'hook',
    label: '开篇 · 极致反差抓注意力',
    window: [0, 23],
    tone: '快',
    intent: '三句对外客气一口气甩出去，然后瞬间冷脸。反差在2秒内完成，不给观众反应时间。',
    blocks: [
      {
        id: 'hook-police',
        role: '对外客气三连',
        rate: 6.3, pause: 0.2,
        lines: [
          { text: '麻烦您啦！', hl: '麻烦您啦' },
          { text: '没关系没关系，', hl: '没关系没关系' },
          { text: '辛苦啦！', hl: '辛苦啦' },
        ],
        note: '三句连发，中间不换气，语速拉满，尾音上扬，像还挂在脸上的职业微笑。',
      },
      {
        id: 'hook-line',
        role: '一句定性',
        rate: 6.0, pause: 0.45,
        lines: [
          { text: '我们在外面，永远笑脸相迎。', hl: '永远笑脸相迎' },
        ],
        note: '突然收一点速，"永远"两个字咬重。这句是给后面的反差垫台阶。',
      },
      {
        id: 'hook-turn',
        role: '反差炸点',
        rate: 6.2, pause: 0.2,
        lines: [
          { text: '可一推开门——', hl: '一推开门', pauseAfter: 0.35 },
          { text: '家人笑着迎上来：', hl: '家人笑着迎上来', pauseAfter: 0.25 },
          { text: '"今天累不累？"', hl: '今天累不累', quote: true, pauseAfter: 0.6 },
          { text: '我头都不抬：', hl: '头都不抬', pauseAfter: 0.3 },
          { text: '"烦不烦，别管我。"', hl: '烦不烦，别管我', quote: true, pauseAfter: 1.2 },
        ],
        note: '整条片子的爆点。前半句还带着笑，破折号处硬停0.35秒，然后语气直接砸下来；"别管我"说完停满1.2秒，给观众一记闷棍。',
      },
      {
        id: 'hook-question',
        role: '灵魂拷问',
        rate: 5.2, pause: 0.5, transition: 'slow',
        lines: [
          { text: '你说怪不怪？', hl: '你说怪不怪', pauseAfter: 0.45 },
          { text: '明明她是最爱你的人，', hl: '最爱你的人', pauseAfter: 0.45 },
          { text: '为什么我们对最亲近的人发脾气，', hl: '对最亲近的人发脾气', pauseAfter: 0.45 },
          { text: '对外人却那么客气？', hl: '对外人却那么客气', pauseAfter: 0.6 },
        ],
        note: '第一个转折点：从"快"切"慢"。一句一停，语速降到5.2，把问号念成陈述句，像在问自己。',
        emphasis: { text: '这几乎是每个人都有过的时刻。', hl: '每个人都有过' },
        emphasisNote: '这句单独压屏，念的时候另起一口气（不算字幕）。落笔要轻，压完留半秒"黑场感"再进中段。',
      },
    ],
  },
  {
    id: 'why',
    label: '中段 · 拆解原因 + 情绪击穿',
    window: [24, 96],
    tone: '慢',
    intent: '两个原因像两根钉子，一颗比一颗深；最后用210天把人钉死。完播率和泪点都在这。',
    blocks: [
      // ---- 原因一 ----
      {
        id: 'r1-open',
        role: '原因一 · 标题',
        rate: 5.1, pause: 0.4,
        lines: [
          { text: '我后来想明白了，', hl: null, pauseAfter: 0.2 },
          { text: '就俩原因。', hl: null, pauseAfter: 0.35 },
          { text: '第一个，耐心是会被用完的。', hl: '耐心是会被用完的' },
        ],
        note: '"第一个"后面必须停一下，让观众知道要列点了。',
      },
      {
        id: 'r1-scene',
        role: '日常场景',
        rate: 5.5, pause: 0.5,
        lines: [
          { text: '早高峰挤成罐头的地铁，', hl: '挤成罐头的地铁', pauseAfter: 0.25 },
          { text: '客户一句"你再改一版"，', hl: '你再改一版', pauseAfter: 0.25 },
          { text: '一整天，你都在赔笑脸、', hl: '赔笑脸', pauseAfter: 0.15 },
          { text: '咽脾气、说没事。', hl: '咽脾气、说没事' },
        ],
        note: '三项列举一个比一个快，到"说没事"减速，带一点疲惫的沙音。',
      },
      {
        id: 'r1-battery',
        role: '电量比喻',
        rate: 5.0, pause: 0.55,
        lines: [
          { text: '等你推开家门，', hl: '推开家门', pauseAfter: 0.3 },
          { text: '身上只剩最后一格电了。', hl: '最后一格电' },
        ],
        note: '"最后一格电"是画面抓手，念完停半秒，让比喻落地。',
      },
      {
        id: 'r1-metaphor',
        role: '双比喻',
        rate: 5.4, pause: 0.45,
        lines: [
          { text: '外人像玻璃，', hl: '外人像玻璃', pauseAfter: 0.25 },
          { text: '你碰一下就碎，', hl: '碰一下就碎', pauseAfter: 0.2 },
          { text: '所以你小心翼翼。', hl: '小心翼翼', pauseAfter: 0.45 },
          { text: '家人像橡皮筋，', hl: '家人像橡皮筋', pauseAfter: 0.3 },
          { text: '你怎么拉都不断。', hl: '怎么拉都不断', pauseAfter: 0.35, transition: 'slow' },
          { text: '于是你就一直拉。', hl: '一直拉' },
        ],
        note: '两个比喻可以稍快，最后"于是你就一直拉"必须慢下来，这是下一句的助跑。',
      },
      {
        id: 'r1-punch',
        role: '扎心结论',
        rate: 4.6, pause: 0.7,
        lines: [
          { text: '可橡皮筋拉太多次，也会断。', hl: '拉太多次也会断', pauseAfter: 0.55 },
          { text: '安全感，从来不是伤害的许可证。', hl: '安全感从来不是伤害的许可证' },
        ],
        note: '全片第一记重拳。语速压到4.6，"许可证"三个字一字一顿。',
      },

      // ---- 原因二 ----
      {
        id: 'r2-title',
        role: '原因二 · 标题',
        rate: 5.0, pause: 0.4,
        lines: [
          { text: '第二个，越亲近，期待越高。', hl: '越亲近期待越高', pauseAfter: 0.4 },
          { text: '越是家里的人，你越觉得她应该懂你。', hl: '觉得她应该懂你' },
        ],
        note: '换个姿态念，语气从"控诉"转成"解释"，像在开解一个朋友。',
      },
      {
        id: 'r2-formula',
        role: '核心公式',
        rate: 4.4, pause: 0.6,
        lines: [
          { text: '有个公式：', hl: null, pauseAfter: 0.3 },
          { text: '情绪，等于现实，减期待。', hl: '情绪=现实-期待', formula: true, pauseAfter: 0.5 },
          { text: '现实不变，期待越高，失望越大。', hl: '期待越高，失望越大' },
        ],
        note: '公式必须逐词顿开、配公式动效。这是全片唯一的知识点：念得像人话，但节奏要工整。',
      },
      {
        id: 'r2-unspoken',
        role: '没说出口的期待',
        rate: 4.9, pause: 0.45,
        lines: [
          { text: '可我们对家人，', hl: null, pauseAfter: 0.2 },
          { text: '从来不把期待说出来。', hl: '从不把期待说出来', pauseAfter: 0.35 },
          { text: '你不说，她猜不到；', hl: '她猜不到', pauseAfter: 0.2 },
          { text: '你不说，她做不好。', hl: '她做不好', pauseAfter: 0.25 },
          { text: '最后全憋成了失望和火气。', hl: '失望和火气' },
        ],
        note: '两个"你不说"用同一个重音位置，节奏对称；最后一句掉速。',
      },
      {
        id: 'r2-mask',
        role: '面具',
        rate: 4.7, pause: 0.55,
        lines: [
          { text: '在外面，我们都戴着面具。', hl: '戴着面具', pauseAfter: 0.4 },
          { text: '回到家才敢摘下来。', hl: '才敢摘下来', pauseAfter: 0.4 },
          { text: '家，是唯一不用演戏的地方。', hl: '唯一不用演戏的地方', pauseAfter: 0.5 },
          { text: '但"做自己"，', hl: '做自己', pauseAfter: 0.3 },
          { text: '不等于把坏情绪都丢给家人。', hl: '把坏情绪丢给家人' },
        ],
        note: '前三句是共情，最后两句是翻转。翻转前停0.5秒——全片最重要的一个停顿。',
      },
      {
        id: 'r2-detail',
        role: '细节 · 她一个人难过',
        rate: 4.3, pause: 0.8,
        lines: [
          { text: '你凶完她之后，', hl: '你凶完她之后', pauseAfter: 0.4 },
          { text: '她一个人在厨房洗碗，', hl: '一个人在厨房', pauseAfter: 0.35 },
          { text: '想问你一句怎么了，', hl: '想问你一句', pauseAfter: 0.3 },
          { text: '又怕你嫌烦。', hl: '又怕你嫌烦' },
        ],
        note: '全片最催泪的一段。语速压到4.3，声音放低放软，几乎像自言自语。',
      },

      // ---- 数据击穿 ----
      {
        id: 'data-setup',
        role: '慢下来算账',
        rate: 4.0, pause: 0.55, transition: 'slow',
        lines: [
          { text: '我们慢下来，算笔账。', hl: '算笔账' },
        ],
        note: '全片最慢的一句。说完停半秒，让弹幕先停一停。',
      },
      {
        id: 'data-count',
        role: '210天',
        rate: 3.6, pause: 1.0,
        lines: [
          { text: '如果父母还能陪你三十年，', hl: '还能陪你三十年', pauseAfter: 0.45 },
          { text: '每年回家七天，', hl: '每年回家七天', pauseAfter: 0.4 },
          { text: '你们相处的日子，', hl: null, pauseAfter: 0.3 },
          { text: '只剩两百一十天。', hl: '只剩210天', counter: true, pauseAfter: 0.9 },
        ],
        note: '核心数字现场起跳。3.6字/秒，"两百一十天"一个字一个字砸出来，数字动效与读音同步。',
      },
      {
        id: 'data-punch',
        role: '情绪最高点',
        rate: 3.9, pause: 1.0,
        lines: [
          { text: '两百一十天啊，', hl: '210天', pauseAfter: 0.45 },
          { text: '比一年的假期多不了几天。', hl: '多不了几天', pauseAfter: 0.5 },
          { text: '你还要拿多少天，', hl: '多少天', pauseAfter: 0.35 },
          { text: '用来跟他们发脾气？', hl: '跟他们发脾气' },
        ],
        note: '全片情绪顶点。语速3.9，最后一句微微颤，"发脾气"三个字说完停满1秒。',
        emphasis: { text: '只剩 210 天', hl: '只剩 210 天', big: true },
        emphasisNote: '满屏压字 + 倒数计时器音效，从倒数第二句开始铺上来。',
      },
    ],
  },
  {
    id: 'how',
    label: '落地方法 · 3个零门槛动作',
    window: [97, 134],
    tone: '回升',
    intent: '不能让观众哭着划走。节奏回温、语气变轻快，三个方法必须是"今晚回家就能做"的动作。',
    blocks: [
      {
        id: 'how-open',
        role: '转场',
        rate: 6.0, pause: 0.25, transition: 'lift',
        lines: [
          { text: '那咋办？', hl: null, pauseAfter: 0.2 },
          { text: '不用改很多，三个小动作就够。', hl: '三个小动作' },
        ],
        note: '情绪落地句。尾音上扬，把观众从低谷托上来。',
      },
      {
        id: 'how-1',
        role: '方法一 · 十秒缓冲',
        rate: 6.0, pause: 0.2,
        lines: [
          { text: '第一，进门前先给自己十秒。', hl: '进门前先给自己十秒', pauseAfter: 0.3 },
          { text: '站门口别急，深吸一口气，', hl: '深吸一口气', pauseAfter: 0.2 },
          { text: '把外面的糟心事，全留在门外。', hl: '全留在门外', pauseAfter: 0.45 },
        ],
        note: '"十秒"咬重，可配倒计时音效。最后一句放慢一点，像真的站在门口做这件事；说完停半秒再进方法二。',
      },
      {
        id: 'how-2',
        role: '方法二 · 说感受',
        rate: 5.9, pause: 0.2,
        lines: [
          { text: '第二，说感受，不发脾气。', hl: '说感受不发脾气', pauseAfter: 0.25 },
          { text: '进门你就这么说：', hl: null, pauseAfter: 0.2 },
          { text: '"妈，我今天好累，想先歇会儿。"', hl: '妈，我今天好累', quote: true, pauseAfter: 0.6 },
          { text: '@s:好累又有点撒气|你看，说出"我累了"，', hl: '我累了', pauseAfter: 0.15 },
          { text: '@s:柔；语速+5%｜比摔门，有力量得多。', hl: '比摔门有力量', pauseAfter: 0.4 },
        ],
        note: '"妈，我今天好累"念完停半秒——这里是全片最该让观众"代入自己家门"的地方。',
      },
      {
        id: 'how-3',
        role: '方法三 · 分一点客气',
        rate: 5.8, pause: 0.3,
        lines: [
          { text: '第三，把对外人的客气，', hl: '对外人的客气', pauseAfter: 0.18 },
          { text: '分一点点给家里。', hl: '分一点点给家里', pauseAfter: 0.2 },
          { text: '说句"您"，道声"谢了"，', hl: '说句"您"，道声"谢了"', pauseAfter: 0.2 },
          { text: '@s:柔；语速+6%｜她们最值得被温柔对待。', hl: '最值得被温柔对待', pauseAfter: 0.15 },
          { text: '@s:带笑；语速+6%｜一句话的事，能高兴一整天。', hl: '高兴一整天' },
        ],
        note: '三个方法收尾要轻，别把刚托起来的情绪又压下去。"高兴一整天"稍微带笑。',
      },
    ],
  },
  {
    id: 'close',
    label: '结尾 · 情感闭环升华',
    window: [135, 150],
    tone: '慢',
    intent: '用一句"我回来啦"把开头那句重念一遍，完成闭环；最后一句要能被观众截图。',
    blocks: [
      {
        id: 'close-call',
        role: '闭环 · 回家',
        rate: 4.4, pause: 0.5, transition: 'slow',
        lines: [
          { text: '@s:暖一点|下次回家，你试着这么说：', hl: null, pauseAfter: 0.3 },
          { text: '@s:带笑，尾音往上|"妈，我回来啦——"', hl: '妈，我回来啦', quote: true, pauseAfter: 0.35 },
          { text: '@s:有点累但很乖|"今天有点累。"', hl: '今天有点累', quote: true },
        ],
        note: '"我回来啦"尾音往上拖，带笑。这是全片唯一一次笑着说话。',
      },
      {
        id: 'close-echo',
        role: '家人回应',
        rate: 4.0, pause: 0.7,
        lines: [
          { text: '"累了就歇会儿，先吃饭。"', hl: '累了就歇会儿，先吃饭', quote: true, speaker: '妈妈' },
        ],
        note: '换成家人的声音（或压得极轻的温柔语气）。这句要说得慢、说得平，留白比台词多。',
      },
      {
        id: 'close-final',
        role: '落点升华',
        rate: 4.2, pause: 1.5, transition: 'slow',
        lines: [
          { text: '原来家才是我们的充电站，', hl: '家才是充电站', pauseAfter: 0.55 },
          { text: '我们总把最坏的脾气，留给了最爱我们的人。', hl: '最坏的脾气留给最爱我们的人', pauseAfter: 0.55 },
          { text: '从今天起，把最好的温柔，', hl: '把最好的温柔', pauseAfter: 0.3 },
          { text: '也留给他们。', hl: '也留给他们' },
        ],
        note: '结尾金句。一字一顿，最后半句尾音不能掉，要停在这。说完停1.5秒再收画面，留给"想说点啥"。',
        emphasis: { text: '把最好的温柔，也留给他们', hl: '把最好的温柔也留给他们', big: true },
        emphasisNote: '最后一屏压字，停满3秒再结束，作为点赞/转发钩子。',
      },
    ],
  },
]

// 抖音话题标签：3个（用户要求）
export const HASHTAGS = [
  { tag: '#对最亲的人脾气最大', type: '主话题' },
  { tag: '#把最好的脾气留给家人', type: '金句话题' },
  { tag: '#父母还能陪你多少天', type: '泪点话题' },
]

// 发布辅助信息
export const PUBLISH = {
  cover: '最后一格电，别都用在家人身上',
  hookLine: '为什么我们对家人那么凶？',
  commentGuide: '评论区打个"1"，把这条发给那个你总冲他发火的人。',
  music: '前段无音乐或极轻鼓点，中段起钢琴单音，数据段只留人声，收尾加一点暖',
  shooting: '固定机位/手机竖拍，人物半身，光线暖，不做夸张表情，像跟朋友视频通话',
}
