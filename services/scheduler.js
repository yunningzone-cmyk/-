const cron = require('node-cron');

let fetchTask = null;
let cronJob = null;
let lastFetchTime = null;
let lastFetchResults = null;

/**
 * 启动定时任务
 * @param {Function} fetchFn - 抓取函数
 * @param {Object} options - 配置选项
 */
function startScheduler(fetchFn, options = {}) {
  const cronExpr = options.cron || '0 0,8,12,18 * * *';
  fetchTask = fetchFn;

  console.log(`⏰ 定时任务已配置: ${cronExpr} (每天 0:00, 8:00, 12:00, 18:00)`);

  // 使用 node-cron 定时执行
  if (cron.validate(cronExpr)) {
    cronJob = cron.schedule(cronExpr, async () => {
      console.log(`\n⏰ [${new Date().toLocaleString('zh-CN')}] 定时抓取触发`);
      await runFetch();
    });
    console.log('✅ 定时任务已启动');
  } else {
    console.error('❌ 无效的 cron 表达式:', cronExpr);

    // 回退方案：每 6 小时执行一次
    console.log('⚠️  使用回退方案：每 6 小时执行一次');
    cronJob = cron.schedule('0 */6 * * *', async () => {
      await runFetch();
    });
  }

  // 如果选项要求立即执行一次
  if (options.runImmediately !== false) {
    console.log('🚀 首次启动，立即执行一次抓取...');
    // 延迟 5 秒等待数据库连接
    setTimeout(() => runFetch(), 5000);
  }

  return { cronJob };
}

/**
 * 执行抓取任务
 */
async function runFetch() {
  if (!fetchTask) {
    console.warn('⚠️  未设置抓取任务');
    return null;
  }
  try {
    lastFetchResults = await fetchTask();
    lastFetchTime = new Date().toISOString();
    return lastFetchResults;
  } catch (err) {
    console.error('❌ 定时抓取失败:', err.message);
    return null;
  }
}

/**
 * 停止定时任务
 */
function stopScheduler() {
  if (cronJob) {
    cronJob.stop();
    console.log('⏰ 定时任务已停止');
  }
}

/**
 * 获取抓取状态
 */
function getStatus() {
  return {
    lastFetchTime,
    lastFetchResults,
    cronActive: cronJob ? true : false
  };
}

module.exports = { startScheduler, stopScheduler, getStatus, runFetch };
