/**
 * Chart.js 图表配置
 */

// 平台颜色映射
const PLATFORM_COLORS = {
  baidu: '#ef4444',
  weibo: '#f59e0b',
  douyin: '#ec4899',
  zhihu: '#3b82f6',
  toutiao: '#ef4444',
  google: '#10b981'
};

const PLATFORM_NAMES = {
  baidu: '百度',
  weibo: '微博',
  douyin: '抖音',
  zhihu: '知乎',
  toutiao: '头条',
  google: 'Google'
};

// Chart.js 全局配置
Chart.defaults.color = '#94a3b8';
Chart.defaults.borderColor = 'rgba(148, 163, 184, 0.1)';
Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";

let platformChartInst = null;
let trendChartInst = null;

/**
 * 更新平台分布饼图
 */
function updatePlatformChart(rankings) {
  const ctx = document.getElementById('platformChart');
  if (!ctx) return;

  // 统计各平台出现次数
  const platformCounts = {};
  for (const item of rankings) {
    for (const p of item.platforms) {
      platformCounts[p.platform] = (platformCounts[p.platform] || 0) + 1;
    }
  }

  const labels = Object.keys(platformCounts).map(k => PLATFORM_NAMES[k] || k);
  const data = Object.values(platformCounts);
  const colors = Object.keys(platformCounts).map(k => PLATFORM_COLORS[k] || '#64748b');

  if (platformChartInst) platformChartInst.destroy();

  platformChartInst = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: getComputedStyle(document.body).getPropertyValue('--bg-card').trim() || '#1e293b'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { padding: 16, usePointStyle: true, pointStyleWidth: 8, font: { size: 11 } }
        }
      }
    }
  });
}

/**
 * 更新趋势图
 */
function updateTrendChart(rankings, historyData) {
  const ctx = document.getElementById('trendChart');
  if (!ctx) return;

  if (trendChartInst) trendChartInst.destroy();

  // 如果有历史数据，绘制趋势线
  if (historyData && historyData.length > 1) {
    trendChartInst = new Chart(ctx, {
      type: 'line',
      data: {
        labels: historyData.map(d => d.date.slice(5)), // MM-DD
        datasets: [{
          label: '关键词总数',
          data: historyData.map(d => d.count),
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          fill: true, tension: 0.4,
          pointRadius: 4, pointBackgroundColor: '#3b82f6'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: { legend: { display: true, labels: { font: { size: 10 } } } },
        scales: {
          y: { beginAtZero: false, grid: { color: 'rgba(148,163,184,0.08)' } },
          x: { grid: { display: false } }
        }
      }
    });
  } else {
    // 无历史数据时显示 Top 10 需求量柱状图
    const top10 = rankings.slice(0, 10);
    trendChartInst = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: top10.map(r => r.keyword.length > 6 ? r.keyword.slice(0, 6) + '...' : r.keyword),
        datasets: [{
          label: '需求量',
          data: top10.map(r => r.demand_score),
          backgroundColor: top10.map((_, i) => {
            const colors = ['#f59e0b', '#94a3b8', '#d97706', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];
            return colors[i] || '#64748b';
          }),
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, grid: { color: 'rgba(148,163,184,0.08)' }, ticks: { font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { font: { size: 10 } } }
        }
      }
    });
  }
}

/**
 * 获取历史数据用于趋势图
 */
async function fetchHistoryForChart() {
  try {
    const res = await fetch('/api/dates');
    const json = await res.json();
    const dates = (json.data || []).slice(0, 7);

    const historyData = [];
    for (const date of dates.reverse()) {
      const rankingRes = await fetch(`/api/rankings/${date}`);
      const rankingJson = await rankingRes.json();
      if (rankingJson.success) {
        historyData.push({
          date,
          count: rankingJson.data.total_keywords || rankingJson.data.rankings?.length || 0
        });
      }
    }
    return historyData;
  } catch {
    return [];
  }
}
