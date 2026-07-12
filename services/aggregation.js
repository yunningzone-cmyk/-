/**
 * 全平台聚合排名引擎
 *
 * 算法：
 *   demand_score = Σ (platform_weight × normalized_hot_index × rank_decay)
 *
 *   - platform_weight: 百度 0.25, 微博 0.25, 抖音 0.2, 知乎 0.1, 头条 0.1, Google 0.1
 *   - normalized_hot_index: Min-Max 归一化到 0-100
 *   - rank_decay: 1 / log2(rank + 1)
 */

const PLATFORM_WEIGHTS = {
  baidu: 0.25,
  weibo: 0.25,
  douyin: 0.20,
  zhihu: 0.10,
  toutiao: 0.10,
  google: 0.10
};

/**
 * Min-Max 归一化
 */
function normalize(scores) {
  if (scores.length === 0) return scores;
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  if (max === min) return scores.map(() => 50);
  return scores.map(s => ((s - min) / (max - min)) * 100);
}

/**
 * 排名衰减函数
 */
function rankDecay(rank) {
  return 1 / Math.log2(rank + 1);
}

/**
 * 判断两个关键词是否为同一关键词
 */
function isSameKeyword(a, b) {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (na === nb) return true;
  // 一个完全包含另一个（长度>=4的长关键词）
  if (na.length >= 4 && nb.length >= 4) {
    if (na.includes(nb) || nb.includes(na)) return true;
  }
  return false;
}

/**
 * 检查关键词是否有效（过滤纯数字、单字符等垃圾数据）
 */
function isValidKeyword(keyword) {
  if (!keyword || keyword.length < 2) return false;
  // 纯数字（包括带小数点和负号）
  if (/^-?\d+(\.\d+)?$/.test(keyword)) return false;
  // 纯符号或纯英文字母+数字组合（长度<=3，如 "a1", "ok" 等无意义短词）
  if (keyword.length <= 3 && /^[a-zA-Z0-9\s]+$/.test(keyword)) return false;
  // 纯符号/无意义字符
  if (/^[^\w一-鿿]+$/.test(keyword)) return false;
  return true;
}

/**
 * 对所有平台关键词进行聚合排名
 * @param {Array} platformResults - fetchAll() 的返回结果
 * @returns {Object} 聚合后的排名数据
 */
function aggregate(platformResults) {
  // Step 1: 每个平台内部归一化 hot_index
  const normalizedResults = platformResults.map(platform => {
    if (!platform.keywords || platform.keywords.length === 0) return platform;

    const rawScores = platform.keywords.map(k => k.hot_index);
    const normalizedScores = normalize(rawScores);

    const keywords = platform.keywords.map((k, i) => ({
      ...k,
      normalized_hot: Math.round(normalizedScores[i] * 100) / 100
    }));

    return { ...platform, keywords };
  });

  // Step 2: 跨平台合并同名关键词
  const keywordMap = new Map(); // key -> { keyword, platforms: [], totalDemand }

  for (const platform of normalizedResults) {
    if (!platform.keywords) continue;
    const weight = PLATFORM_WEIGHTS[platform.platform] || 0.1;

    for (const kw of platform.keywords) {
      // 查找是否已存在同名关键词
      let matchedKey = null;
      for (const [key] of keywordMap) {
        if (isSameKeyword(key, kw.keyword)) {
          matchedKey = key;
          break;
        }
      }

      const entryKey = matchedKey || kw.keyword;
      if (!keywordMap.has(entryKey)) {
        keywordMap.set(entryKey, {
          keyword: entryKey,
          platforms: [],
          _totalRawDemand: 0
        });
      }

      const entry = keywordMap.get(entryKey);
      const decay = rankDecay(kw.rank);
      const demandContribution = weight * (kw.normalized_hot || 0) * decay;

      entry.platforms.push({
        platform: platform.platform,
        rank: kw.rank,
        hot_index: kw.hot_index,
        normalized_hot: kw.normalized_hot || 0
      });
      entry._totalRawDemand += demandContribution;
    }
  }

  // Step 3: 过滤无效关键词（纯数字、单字符等垃圾数据）
  const validEntries = [...keywordMap.values()].filter(entry => isValidKeyword(entry.keyword));

  // Step 4: 计算最终 demand_score（再归一化到 0-100）
  const allEntries = validEntries;
  const rawDemands = allEntries.map(e => e._totalRawDemand);
  const normalizedDemands = normalize(rawDemands);

  const rankings = allEntries.map((entry, i) => ({
    keyword: entry.keyword,
    demand_score: Math.round(normalizedDemands[i] * 100) / 100,
    appear_count: entry.platforms.length,
    platforms: entry.platforms.sort((a, b) => a.rank - b.rank),
    category: categorizeKeyword(entry.keyword)
  }));

  // 按 demand_score 降序排列
  rankings.sort((a, b) => b.demand_score - a.demand_score);

  // 添加排名序号
  rankings.forEach((r, i) => { r.rank = i + 1; });

  return {
    total_keywords: rankings.length,
    rankings,
    generated_at: new Date().toISOString()
  };
}

/**
 * 简单关键词分类
 */
function categorizeKeyword(keyword) {
  const rules = [
    { pattern: /疫情|新冠|病毒|疫苗|核酸|口罩/, cat: '健康' },
    { pattern: /股票|基金|A股|港股|美股|比特币|房价|利率|GDP/, cat: '财经' },
    { pattern: /奥运|足球|篮球|NBA|世界杯|比赛|冠军|联赛/, cat: '体育' },
    { pattern: /电影|电视剧|综艺|演员|导演|上映|票房|音乐|歌曲/, cat: '娱乐' },
    { pattern: /手机|苹果|华为|小米|AI|人工智能|芯片|特斯拉|科技/, cat: '科技' },
    { pattern: /俄|乌|美国|中国|日本|韩国|总统|大选|外交|制裁/, cat: '时政' },
    { pattern: /天气|台风|地震|暴雨|高温/, cat: '天气' },
    { pattern: /高考|考研|大学|留学|学校|教育/, cat: '教育' },
    { pattern: /游戏|电竞|LOL|王者|原神|吃鸡|switch/, cat: '游戏' },
    { pattern: /旅游|景点|酒店|机票|假期/, cat: '旅游' }
  ];

  for (const rule of rules) {
    if (rule.pattern.test(keyword)) return rule.cat;
  }
  return '其他';
}

module.exports = { aggregate, PLATFORM_WEIGHTS };
