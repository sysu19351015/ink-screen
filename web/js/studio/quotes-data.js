/**
 * Curated Chinese poetry and literary quotes designed for minimalist e-paper frames.
 */

export const QUOTES = [
  {
    id: 'sushi-1',
    lines: ['竹杖芒鞋轻胜马，谁怕？', '一蓑烟雨任平生。'],
    author: '苏轼',
    source: '定风波',
    seal: '东坡'
  },
  {
    id: 'wangwei-1',
    lines: ['行到水穷处，', '坐看云起时。'],
    author: '王维',
    source: '终南别业',
    seal: '摩诘'
  },
  {
    id: 'sushi-2',
    lines: ['人间有味是清欢。'],
    author: '苏轼',
    source: '浣溪沙',
    seal: '清欢'
  },
  {
    id: 'libai-1',
    lines: ['仰天大笑出门去，', '我辈岂是蓬蒿人。'],
    author: '李白',
    source: '南陵别儿童入京',
    seal: '青莲'
  },
  {
    id: 'taoyuanming-1',
    lines: ['采菊东篱下，', '悠然见南山。'],
    author: '陶渊明',
    source: '饮酒·其五',
    seal: '五柳'
  },
  {
    id: 'baijuyi-1',
    lines: ['绿蚁新醅酒，红泥小火炉。', '晚来天欲雪，能饮一杯无？'],
    author: '白居易',
    source: '问刘十九',
    seal: '香山'
  },
  {
    id: 'xinqiji-1',
    lines: ['众里寻他千百度，', '蓦然回首，那人却在灯火阑珊处。'],
    author: '辛弃疾',
    source: '青玉案·元夕',
    seal: '稼轩'
  },
  {
    id: 'liuyuxi-1',
    lines: ['沉舟侧畔千帆过，', '病树前头万木春。'],
    author: '刘禹锡',
    source: '酬乐天扬州初逢席上见赠',
    seal: '梦得'
  },
  {
    id: 'luxun-1',
    lines: ['愿中国青年都摆脱冷气，', '只是向上走，不必听自暴自弃者流的话。'],
    author: '鲁迅',
    source: '热风',
    seal: '自省'
  },
  {
    id: 'wangxiaobo-1',
    lines: ['一个人只拥有此生此世是不够的，', '他还应该拥有诗意的世界。'],
    author: '王小波',
    source: '万寿寺',
    seal: '诗意'
  },
  {
    id: 'borges-1',
    lines: ['我心里一直都在暗暗设想，', '天堂应该是图书馆的模样。'],
    author: '博尔赫斯',
    source: '关于天赐的诗',
    seal: '书斋'
  },
  {
    id: 'maker-1',
    lines: ['慢下来，像纸张一样呼吸。', 'Keep calm, stay focused.'],
    author: 'InkFrame',
    source: '墨水屏桌面哲学',
    seal: '静思'
  }
];

/**
 * Deterministic daily quote based on calendar date (YYYY-MM-DD).
 */
export function getDailyQuote(date = new Date()) {
  const dayKey =
    date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return QUOTES[dayKey % QUOTES.length];
}

/**
 * Pick a random quote different from excludeId when possible.
 */
export function getRandomQuote(excludeId = null) {
  const pool = QUOTES.filter((q) => q.id !== excludeId);
  const src = pool.length ? pool : QUOTES;
  return src[Math.floor(Math.random() * src.length)];
}
