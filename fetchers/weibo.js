const { fetchWithRetry } = require('./baseFetcher');

const BASE_URL = process.env.FETCHER_BASE_URL || 'https://60s.viki.moe/v2';

async function fetchWeibo() {
  console.log('[微博] 开始抓取热搜...');
  try {
    const response = await fetchWithRetry(`${BASE_URL}/weibo`);
    // API 返回 { code: 200, data: [{ title, hot_value, link }] }
    if (!response || !response.data || !Array.isArray(response.data)) {
      throw new Error('返回数据为空或格式错误');
    }

    const keywords = response.data.slice(0, 50).map((item, idx) => ({
      keyword: String(item.title || item.word || '').trim(),
      rank: idx + 1,
      hot_index: parseInt(item.hot_value) || item.hot || 0,
      url: item.link || item.url || `https://s.weibo.com/weibo?q=${encodeURIComponent(item.title || '')}`
    })).filter(k => k.keyword);

    console.log(`[微博] ✅ 获取 ${keywords.length} 条热搜`);
    return { platform: 'weibo', keywords, count: keywords.length };
  } catch (err) {
    console.error(`[微博] ❌ 抓取失败: ${err.message}`);
    return { platform: 'weibo', keywords: [], count: 0, error: err.message };
  }
}

module.exports = { fetchWeibo };
