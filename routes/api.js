const express = require('express');
const router = express.Router();
const store = require('../services/store');
const { fetchAll } = require('../fetchers/index');
const { aggregate } = require('../services/aggregation');
const { aggregate } = require('../services/aggregation');

// 获取当天日期字符串
function today() {
  return new Date().toISOString().slice(0, 10);
}

// ==================== 排名接口 ====================

/**
 * GET /api/rankings/latest
 * 获取最新全网排名
 */
router.get('/rankings/latest', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    let data = await store.getLatestRanking();
    if (!data) {
      return res.json({
        success: true,
        data: { total_keywords: 0, rankings: [], generated_at: null },
        message: '暂无数据，请等待首次抓取完成'
      });
    }
    res.json({
      success: true,
      data: {
        ...data,
        rankings: data.rankings.slice(0, limit)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/rankings/:date
 * 获取指定日期排名
 */
router.get('/rankings/:date', async (req, res) => {
  try {
    const data = await store.getRankingByDate(req.params.date);
    if (!data) {
      return res.status(404).json({
        success: false,
        error: `日期 ${req.params.date} 暂无数据`
      });
    }
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 平台接口 ====================

/**
 * GET /api/platform/:name
 * 获取单平台当前热榜
 */
router.get('/platform/:name', async (req, res) => {
  try {
    const { name } = req.params;
    const validPlatforms = ['baidu', 'weibo', 'douyin', 'zhihu', 'toutiao', 'google'];
    if (!validPlatforms.includes(name)) {
      return res.status(400).json({ success: false, error: '无效的平台名称' });
    }
    const date = req.query.date || today();
    const keywords = await store.getPlatformKeywords(name, date);
    res.json({ success: true, data: { platform: name, date, keywords, count: keywords.length } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 搜索接口 ====================

/**
 * GET /api/search?q=xxx
 * 搜索关键词
 */
router.get('/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, error: '请输入搜索关键词' });

    const results = await store.searchKeywords(q);
    res.json({ success: true, data: { query: q, results, count: results.length } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 统计接口 ====================

/**
 * GET /api/stats
 * 获取统计概览数据
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = await store.getStats();
    res.json({ success: true, data: stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/dates
 * 获取所有可用日期
 */
router.get('/dates', async (req, res) => {
  try {
    const dates = await store.getAvailableDates();
    res.json({ success: true, data: dates });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 趋势接口 ====================

/**
 * GET /api/trends/:keyword
 * 获取关键词历史趋势
 */
router.get('/trends/:keyword', async (req, res) => {
  try {
    const keyword = decodeURIComponent(req.params.keyword);
    const dates = await store.getAvailableDates();
    const trendData = [];

    for (const date of dates.slice(0, 14)) {
      const ranking = await store.getRankingByDate(date);
      if (!ranking) continue;
      const entry = ranking.rankings.find(r =>
        r.keyword === keyword || r.keyword.includes(keyword) || keyword.includes(r.keyword)
      );
      if (entry) {
        trendData.push({
          date,
          demand_score: entry.demand_score,
          rank: ranking.rankings.indexOf(entry) + 1,
          appear_count: entry.appear_count
        });
      }
    }

    res.json({
      success: true,
      data: {
        keyword,
        trend: trendData.reverse(),
        points: trendData.length
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 手动触发 ====================

/**
 * POST /api/fetch/trigger
 * 手动触发一次全量抓取（需 API key）
 */
router.post('/fetch/trigger', async (req, res) => {
  try {
    const adminKey = process.env.ADMIN_API_KEY;
    if (adminKey && adminKey !== 'change-me' && req.headers['x-api-key'] !== adminKey) {
      return res.status(403).json({ success: false, error: '无效的 API Key' });
    }

    res.json({ success: true, message: '抓取任务已触发，请稍后查看结果' });

    // 异步执行抓取
    const date = today();
    const results = await fetchAll();
    for (const r of results) {
      if (r.keywords && r.keywords.length > 0) {
        await store.saveKeywords(r.platform, r.keywords, date);
      }
    }
    const rankingData = aggregate(results);
    await store.saveRanking(rankingData, date);
    console.log(`✅ 手动触发的抓取和排名完成: ${rankingData.total_keywords} 条`);

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/status
 * 获取系统状态
 */
router.get('/status', (req, res) => {
  res.json({
    success: true,
    data: {
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      platform: process.env.VERCEL ? 'Vercel' : 'Local'
    }
  });
});

module.exports = router;
