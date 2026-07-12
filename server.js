require('dotenv').config();

const express = require('express');
const path = require('path');
const { connectDB } = require('./config/db');
const store = require('./services/store');
const { startScheduler } = require('./services/scheduler');
const { fetchAll } = require('./fetchers/index');
const { aggregate } = require('./services/aggregation');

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

/**
 * 执行完整的数据抓取+聚合+存储流程
 */
async function fullFetchAndStore() {
  const date = new Date().toISOString().slice(0, 10);

  // 1. 抓取所有平台
  const results = await fetchAll();

  // 2. 保存原始数据
  for (const r of results) {
    if (r.keywords && r.keywords.length > 0) {
      await store.saveKeywords(r.platform, r.keywords, date);
    }
  }

  // 3. 聚合排名
  const rankingData = aggregate(results);

  // 4. 保存排名快照
  await store.saveRanking(rankingData, date);

  console.log(`✅ 每日快照已生成: ${rankingData.total_keywords} 个聚合关键词`);
  return rankingData;
}

/**
 * 启动服务
 */
async function start() {
  console.log('🔥 =====================================');
  console.log('🔥  全网热搜关键词排名系统 v1.0.0');
  console.log('🔥 =====================================\n');

  // 1. 连接数据库
  const mongoose = require('mongoose');
  const dbConn = await connectDB();

  // 2. 初始化存储层
  const Keyword = dbConn ? require('./models/Keyword') : null;
  const Ranking = dbConn ? require('./models/Ranking') : null;
  store.init(mongoose, Keyword, Ranking);

  // 3. 启动定时任务
  startScheduler(fullFetchAndStore, {
    cron: process.env.FETCH_CRON || '0 0,8,12,18 * * *',
    runImmediately: true
  });

  // 4. 启动 HTTP 服务
  app.listen(PORT, () => {
    console.log(`\n🌐 仪表盘地址: http://localhost:${PORT}`);
    console.log(`📡 API 地址:   http://localhost:${PORT}/api`);
    console.log(`\n✨ 系统已就绪，等待首次数据抓取...\n`);
  });
}

start().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
