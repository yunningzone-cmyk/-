const axios = require('axios');
const cheerio = require('cheerio');

// 百度热搜 - 从 top.baidu.com 抓取
async function fetchBaidu() {
  console.log('[百度] 开始抓取热搜...');
  try {
    const res = await axios.get('https://top.baidu.com/board?tab=realtime', {
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml'
      }
    });

    const html = res.data;
    const $ = cheerio.load(html);
    const keywords = [];

    // 方法1: 从页面内嵌 JSON 提取
    const scripts = $('script').toArray();
    for (const script of scripts) {
      const text = $(script).html() || '';
      if (!text.includes('"word":"')) continue;

      // 提取所有 word 和 hotScore 字段
      const wordMatches = text.match(/"word"\s*:\s*"([^"]+)"/g) || [];
      const hotMatches = text.match(/"hotScore"\s*:\s*"([^"]*)"/g) || [];
      const urlMatches = text.match(/"url"\s*:\s*"([^"]+)"/g) || [];
      const descMatches = text.match(/"desc"\s*:\s*"([^"]+)"/g) || [];

      const words = wordMatches.map(m => {
        const v = m.match(/"word"\s*:\s*"([^"]+)"/)?.[1] || '';
        return v.replace(/\\"/g, '"').trim();
      });
      const hots = hotMatches.map(m => parseInt(m.match(/"hotScore"\s*:\s*"([^"]*)"/)?.[1]) || 0);
      const urls = urlMatches.map(m => m.match(/"url"\s*:\s*"([^"]+)"/)?.[1] || '');

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        // 严格过滤：跳过纯数字、单字符、空字符串、长度>100的
        if (!w || w.length < 2 || w.length > 100) continue;
        if (/^\d+(\.\d+)?$/.test(w)) continue;
        if (/^[^一-龥a-zA-Z]+$/.test(w)) continue; // 不含中文或英文

        keywords.push({
          keyword: w,
          rank: keywords.length + 1,
          hot_index: hots[i] || 500000 - keywords.length * 5000,
          url: urls[i] || `https://www.baidu.com/s?wd=${encodeURIComponent(w)}`
        });
        if (keywords.length >= 50) break;
      }

      if (keywords.length >= 5) break;
    }

    // 方法2: cheerio 直接解析热搜列表元素
    if (keywords.length === 0) {
      $('.content_1YWBm a, .title_dIF3B, .c-single-text-ellipsis, [class*="title"] a').each((i, el) => {
        const text = $(el).text().trim();
        if (text && text.length >= 2 && text.length < 100 && !/^\d+$/.test(text)) {
          keywords.push({
            keyword: text,
            rank: keywords.length + 1,
            hot_index: 500000 - keywords.length * 5000,
            url: `https://www.baidu.com/s?wd=${encodeURIComponent(text)}`
          });
        }
        return keywords.length < 50;
      });
    }

    // 去重
    const seen = new Set();
    const deduped = keywords.filter(k => {
      if (seen.has(k.keyword)) return false;
      seen.add(k.keyword);
      return true;
    });

    if (deduped.length === 0) throw new Error('未能提取到热搜数据');

    console.log(`[百度] ✅ 获取 ${deduped.length} 条热搜`);
    return { platform: 'baidu', keywords: deduped, count: deduped.length };
  } catch (err) {
    console.error(`[百度] ❌ 抓取失败: ${err.message}`);
    return { platform: 'baidu', keywords: [], count: 0, error: err.message };
  }
}

module.exports = { fetchBaidu };
