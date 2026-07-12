const axios = require('axios');
const { parseStringPromise } = require('xml2js');

// Google Trends 每日趋势 - 通过 RSS feed 获取
async function fetchGoogleTrends() {
  console.log('[Google] 开始抓取每日趋势...');
  try {
    // Google Trends 每日趋势 RSS
    const geo = process.env.TRENDS_GEO || 'CN';
    const url = `https://trends.google.com/trending/rss?geo=${geo}`;

    const res = await axios.get(url, {
      timeout: 15000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HotRankBot/1.0)' },
      responseType: 'text'
    });

    let keywords = [];

    // 解析 RSS XML
    try {
      const parsed = await parseStringPromise(res.data);
      const items = parsed?.rss?.channel?.[0]?.item || [];
      keywords = items.slice(0, 50).map((item, idx) => ({
        keyword: String(item.title?.[0] || '').trim(),
        rank: idx + 1,
        hot_index: parseInt(item['ht:approx_traffic']?.[0]) || 100000 - idx * 1000,
        url: item.link?.[0] || ''
      })).filter(k => k.keyword);
    } catch (parseErr) {
      console.warn('[Google] ⚠️ RSS XML 解析失败，尝试备用解析...');
      // 备用：简单正则提取 title
      const titleMatches = res.data.match(/<title>([^<]+)<\/title>/g) || [];
      keywords = titleMatches.slice(1, 51).map((m, idx) => {
        const text = m.replace(/<\/?title>/g, '').trim();
        return {
          keyword: text,
          rank: idx + 1,
          hot_index: 100000 - idx * 1000,
          url: `https://trends.google.com/trends/explore?q=${encodeURIComponent(text)}`
        };
      }).filter(k => k.keyword && !k.keyword.includes('Daily Trends'));
    }

    if (keywords.length === 0) throw new Error('未获取到趋势数据');

    console.log(`[Google] ✅ 获取 ${keywords.length} 条趋势`);
    return { platform: 'google', keywords, count: keywords.length };
  } catch (err) {
    console.error(`[Google] ❌ 抓取失败: ${err.message}`);
    // 返回空数据，不阻塞其他平台
    return { platform: 'google', keywords: [], count: 0, error: err.message };
  }
}

module.exports = { fetchGoogleTrends };
