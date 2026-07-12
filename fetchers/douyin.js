const { fetchWithRetry } = require('./baseFetcher');

const BASE_URL = process.env.FETCHER_BASE_URL || 'https://60s.viki.moe/v2';

async function fetchDouyin() {
  console.log('[抖音] 开始抓取热榜...');
  try {
    const response = await fetchWithRetry(`${BASE_URL}/douyin`);
    if (!response || !response.data || !Array.isArray(response.data)) {
      throw new Error('返回数据为空或格式错误');
    }

    const keywords = response.data.slice(0, 50).map((item, idx) => ({
      keyword: String(item.title || item.word || '').trim(),
      rank: idx + 1,
      hot_index: parseInt(item.hot_value) || item.hot || 0,
      url: item.link || item.url || ''
    })).filter(k => k.keyword);

    console.log(`[抖音] ✅ 获取 ${keywords.length} 条热榜`);
    return { platform: 'douyin', keywords, count: keywords.length };
  } catch (err) {
    console.error(`[抖音] ❌ 抓取失败: ${err.message}`);
    return { platform: 'douyin', keywords: [], count: 0, error: err.message };
  }
}

module.exports = { fetchDouyin };
