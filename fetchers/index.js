const { fetchBaidu } = require('./baidu');
const { fetchWeibo } = require('./weibo');
const { fetchDouyin } = require('./douyin');
const { fetchZhihu } = require('./zhihu');
const { fetchToutiao } = require('./toutiao');
const { fetchGoogleTrends } = require('./googleTrends');

// 所有平台抓取器
const FETCHERS = [
  { name: 'baidu', fn: fetchBaidu },
  { name: 'weibo', fn: fetchWeibo },
  { name: 'douyin', fn: fetchDouyin },
  { name: 'zhihu', fn: fetchZhihu },
  { name: 'toutiao', fn: fetchToutiao },
  { name: 'google', fn: fetchGoogleTrends }
];

/**
 * 并行抓取所有平台热搜数据
 * @returns {Promise<Array>} 各平台抓取结果
 */
async function fetchAll() {
  console.log('\n📡 ========== 开始全平台数据抓取 ==========');
  console.log(`   时间: ${new Date().toLocaleString('zh-CN')}`);

  const results = await Promise.allSettled(
    FETCHERS.map(f => f.fn())
  );

  const output = [];
  let totalKeywords = 0;
  let successCount = 0;

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status === 'fulfilled') {
      output.push(r.value);
      totalKeywords += r.value.count;
      if (!r.value.error) successCount++;
    } else {
      console.error(`[${FETCHERS[i].name}] ❌ 抓取器异常:`, r.reason?.message);
      output.push({
        platform: FETCHERS[i].name,
        keywords: [],
        count: 0,
        error: r.reason?.message || '未知错误'
      });
    }
  }

  console.log(`📡 ========== 抓取完成: ${successCount}/${FETCHERS.length} 平台成功, 共 ${totalKeywords} 条关键词 ==========\n`);
  return output;
}

module.exports = { fetchAll, FETCHERS };
