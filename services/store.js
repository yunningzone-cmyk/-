/**
 * 数据存储服务 - 支持 MongoDB 和内存回退两种模式
 */

let mongoose = null;
let Keyword = null;
let Ranking = null;
let dbConnected = false;

// 内存回退存储
const memoryStore = {
  keywords: [],      // 原始热词数据
  rankings: null,    // 最新聚合排名
  history: new Map() // date -> ranking data
};

function init(mongooseInstance, keywordModel, rankingModel) {
  mongoose = mongooseInstance;
  Keyword = keywordModel;
  Ranking = rankingModel;
  dbConnected = mongoose.connection.readyState === 1;
  console.log(`💾 存储模式: ${dbConnected ? 'MongoDB Atlas' : '内存 (数据不持久化)'}`);
}

/**
 * 保存一天的关键词数据
 */
async function saveKeywords(platform, keywords, date) {
  if (dbConnected && Keyword) {
    try {
      // 删除该平台当天的旧数据
      await Keyword.deleteMany({ date, platform });
      // 批量插入
      const docs = keywords.map(k => ({
        keyword: k.keyword,
        platform,
        rank: k.rank,
        hot_index: k.hot_index,
        url: k.url || '',
        date,
        fetched_at: new Date()
      }));
      if (docs.length > 0) {
        await Keyword.insertMany(docs);
      }
    } catch (err) {
      console.error(`[存储] MongoDB 写入失败 (${platform}):`, err.message);
    }
  }

  // 同时存内存
  memoryStore.keywords = memoryStore.keywords
    .filter(k => !(k.platform === platform && k.date === date))
    .concat(keywords.map(k => ({ ...k, platform, date })));
}

/**
 * 保存聚合排名快照
 */
async function saveRanking(rankingData, date) {
  if (dbConnected && Ranking) {
    try {
      await Ranking.findOneAndUpdate(
        { date },
        {
          date,
          rankings: rankingData.rankings,
          total_keywords: rankingData.total_keywords,
          generated_at: new Date()
        },
        { upsert: true, new: true }
      );
    } catch (err) {
      console.error('[存储] 排名快照写入失败:', err.message);
    }
  }

  // 内存存储
  memoryStore.rankings = rankingData;
  memoryStore.history.set(date, rankingData);
}

/**
 * 获取最新排名
 */
async function getLatestRanking() {
  if (dbConnected && Ranking) {
    try {
      const doc = await Ranking.findOne().sort({ date: -1 }).lean();
      if (doc) return doc;
    } catch (err) {
      console.error('[存储] 查询最新排名失败:', err.message);
    }
  }
  return memoryStore.rankings;
}

/**
 * 获取指定日期的排名
 */
async function getRankingByDate(date) {
  if (dbConnected && Ranking) {
    try {
      const doc = await Ranking.findOne({ date }).lean();
      if (doc) return doc;
    } catch (err) {
      console.error('[存储] 查询日期排名失败:', err.message);
    }
  }
  return memoryStore.history.get(date) || null;
}

/**
 * 获取平台当日热搜
 */
async function getPlatformKeywords(platform, date) {
  if (dbConnected && Keyword) {
    try {
      const docs = await Keyword.find({ platform, date })
        .sort({ rank: 1 })
        .lean();
      if (docs.length > 0) return docs;
    } catch (err) {
      console.error('[存储] 查询平台数据失败:', err.message);
    }
  }
  return memoryStore.keywords.filter(k => k.platform === platform && k.date === date);
}

/**
 * 获取所有可用日期
 */
async function getAvailableDates() {
  if (dbConnected && Ranking) {
    try {
      const docs = await Ranking.find({}, { date: 1, _id: 0 })
        .sort({ date: -1 })
        .limit(30)
        .lean();
      return docs.map(d => d.date);
    } catch (err) {
      console.error('[存储] 查询日期列表失败:', err.message);
    }
  }
  return [...memoryStore.history.keys()].sort().reverse();
}

/**
 * 搜索关键词
 */
async function searchKeywords(query) {
  const results = [];
  const latest = await getLatestRanking();
  if (!latest || !latest.rankings) return results;

  const q = query.toLowerCase();
  for (const item of latest.rankings) {
    if (item.keyword.toLowerCase().includes(q)) {
      results.push(item);
    }
    if (results.length >= 20) break;
  }
  return results;
}

/**
 * 获取统计数据
 */
async function getStats() {
  const latest = await getLatestRanking();
  const dates = await getAvailableDates();

  let platformCounts = {};
  if (latest && latest.rankings) {
    for (const item of latest.rankings) {
      for (const p of item.platforms) {
        platformCounts[p.platform] = (platformCounts[p.platform] || 0) + 1;
      }
    }
  }

  return {
    total_keywords: latest?.total_keywords || 0,
    total_platforms: Object.keys(platformCounts).length,
    platform_breakdown: platformCounts,
    available_dates: dates.length,
    latest_date: latest?.date || null,
    generated_at: latest?.generated_at || null
  };
}

module.exports = {
  init, saveKeywords, saveRanking,
  getLatestRanking, getRankingByDate, getPlatformKeywords,
  getAvailableDates, searchKeywords, getStats
};
