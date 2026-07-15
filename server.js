require('dotenv').config();

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件
app.use(express.static(path.join(__dirname, 'public')));

// 路由
app.use('/api', require('./routes/api'));
app.use('/', require('./routes/pages'));

// 404
app.use((req, res) => {
  if (req.path.startsWith('/api')) {
    res.status(404).json({ error: '接口不存在' });
  } else {
    res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ error: '服务器内部错误', message: err.message });
});

// 先启动 HTTP 服务
app.listen(PORT, () => {
  console.log(`\n🌐 仪表盘地址: http://localhost:${PORT}`);
  console.log(`📡 API 地址:   http://localhost:${PORT}/api`);
  console.log('✨ 系统已就绪\n');
});

// 异步初始化：数据库 + 定时任务 + 首次抓取
(async function init() {
  console.log('🔥 全网热搜关键词排名系统 v1.0.0\n');

  // 1. 尝试连接数据库（失败不影响服务）
  let dbConn = null;
  try {
    const { connectDB } = require('./config/db');
    dbConn = await connectDB();
  } catch (err) {
    console.warn('⚠️ 数据库连接跳过:', err.message);
  }

  // 2. 初始化存储层
  try {
    const store = require('./services/store');
    const mongoose = require('mongoose');
    const Keyword = dbConn ? require('./models/Keyword') : null;
    const Ranking = dbConn ? require('./models/Ranking') : null;
    store.init(mongoose, Keyword, Ranking);
  } catch (err) {
    console.warn('⚠️ 存储层初始化失败:', err.message);
  }

  // 3. 启动定时任务 + 首次抓取
  try {
    const { startScheduler } = require('./services/scheduler');
    const { fetchAll } = require('./fetchers/index');
    const { aggregate } = require('./services/aggregation');
    const store = require('./services/store');

    async function fullFetchAndStore() {
      const date = new Date().toISOString().slice(0, 10);
      const results = await fetchAll();
      for (const r of results) {
        if (r.keywords && r.keywords.length > 0) {
          await store.saveKeywords(r.platform, r.keywords, date);
        }
      }
      const rankingData = aggregate(results);
      await store.saveRanking(rankingData, date);
      console.log(`✅ 快照已生成: ${rankingData.total_keywords} 个聚合关键词`);
      return rankingData;
    }

    startScheduler(fullFetchAndStore, {
      cron: process.env.FETCH_CRON || '0 0,8,12,18 * * *',
      runImmediately: true
    });
  } catch (err) {
    console.warn('⚠️ 定时任务启动失败:', err.message);
  }
})();
