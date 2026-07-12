/**
 * 全网热搜排行榜 - 仪表盘主逻辑
 */

// ==================== 全局状态 ====================
let currentData = null;
let isLoading = false;
let autoRefreshTimer = null;
const REFRESH_INTERVAL = 5 * 60 * 1000; // 5分钟自动刷新

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initDateDisplay();
  loadDashboard();
  initEventListeners();
  startAutoRefresh();
});

// ==================== 主题切换 ====================
function initTheme() {
  const saved = localStorage.getItem('hot-search-theme');
  if (saved === 'light') {
    document.body.setAttribute('data-theme', 'light');
  }
}

function toggleTheme() {
  const current = document.body.getAttribute('data-theme');
  const next = current === 'light' ? null : 'light';
  if (next) {
    document.body.setAttribute('data-theme', next);
    localStorage.setItem('hot-search-theme', next);
  } else {
    document.body.removeAttribute('data-theme');
    localStorage.removeItem('hot-search-theme');
  }
  // 刷新图表以适应新主题
  if (currentData) renderAll(currentData);
}

// ==================== 日期显示 ====================
function initDateDisplay() {
  updateDateTime();
  setInterval(updateDateTime, 30000);
}

function updateDateTime() {
  const now = new Date();
  const str = now.toLocaleDateString('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });
  document.getElementById('currentDate').textContent = str;
}

// ==================== 事件监听 ====================
function initEventListeners() {
  document.getElementById('btnRefresh').addEventListener('click', () => {
    if (!isLoading) loadDashboard();
  });

  document.getElementById('btnTheme').addEventListener('click', toggleTheme);

  document.getElementById('searchInput').addEventListener('input', debounce(() => {
    renderTable(currentData);
  }, 300));

  document.getElementById('platformFilter').addEventListener('change', () => {
    renderTable(currentData);
  });

  document.getElementById('dateSelect').addEventListener('change', async (e) => {
    const date = e.target.value;
    if (date === 'latest') {
      loadDashboard();
    } else {
      await loadDate(date);
    }
  });
}

// ==================== 数据加载 ====================
async function loadDashboard() {
  if (isLoading) return;
  isLoading = true;
  setLoadingState(true);

  try {
    // 并行加载数据
    const [rankingRes, statsRes, datesRes] = await Promise.all([
      fetch('/api/rankings/latest'),
      fetch('/api/stats'),
      fetch('/api/dates')
    ]);

    const ranking = await rankingRes.json();
    const stats = await statsRes.json();
    const dates = await datesRes.json();

    if (ranking.success && ranking.data) {
      currentData = ranking.data;
      updateStats(stats.data);
      updateDateSelector(dates.data || []);
      renderAll(currentData);
      updateUpdateBadge(true);
    } else {
      showEmpty();
      updateUpdateBadge(false, ranking.message || '暂无数据');
    }
  } catch (err) {
    console.error('加载失败:', err);
    updateUpdateBadge(false, '加载失败');
  } finally {
    isLoading = false;
    setLoadingState(false);
  }
}

async function loadDate(date) {
  if (isLoading) return;
  isLoading = true;
  setLoadingState(true);

  try {
    const res = await fetch(`/api/rankings/${date}`);
    const json = await res.json();
    if (json.success && json.data) {
      currentData = json.data;
      renderAll(currentData);
      updateUpdateBadge(true);
    }
  } catch (err) {
    console.error('加载历史数据失败:', err);
  } finally {
    isLoading = false;
    setLoadingState(false);
  }
}

// ==================== UI 渲染 ====================
function renderAll(data) {
  renderTable(data);
  updatePlatformChart(data.rankings);
  renderPlatformTopList(data.rankings);
  fetchHistoryForChart().then(historyData => {
    updateTrendChart(data.rankings, historyData);
  });
}

function renderTable(data) {
  const tbody = document.getElementById('rankingBody');
  if (!data || !data.rankings || data.rankings.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">📭 暂无数据，请等待首次抓取完成</td></tr>';
    return;
  }

  const filter = document.getElementById('platformFilter').value;
  const search = document.getElementById('searchInput').value.trim().toLowerCase();

  let rankings = data.rankings;

  // 平台筛选
  if (filter !== 'all') {
    rankings = rankings.filter(r => r.platforms.some(p => p.platform === filter));
  }

  // 搜索筛选
  if (search) {
    rankings = rankings.filter(r => r.keyword.toLowerCase().includes(search));
  }

  if (rankings.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">🔍 没有匹配的结果</td></tr>';
    return;
  }

  const PLATFORM_NAMES = { baidu: '百度', weibo: '微博', douyin: '抖音', zhihu: '知乎', toutiao: '头条', google: 'Google' };

  tbody.innerHTML = rankings.slice(0, 100).map((item, idx) => {
    // 排名样式
    const rank = filter === 'all' ? (idx + 1) : idx + 1;
    let rankClass = '';
    if (rank === 1) rankClass = 'rank-1';
    else if (rank === 2) rankClass = 'rank-2';
    else if (rank === 3) rankClass = 'rank-3';

    // 需求量样式
    let demandClass = 'demand-low';
    if (item.demand_score >= 70) demandClass = 'demand-high';
    else if (item.demand_score >= 40) demandClass = 'demand-mid';

    // 平台标签
    const platformTags = item.platforms.map(p =>
      `<span class="platform-tag ${p.platform}">${PLATFORM_NAMES[p.platform] || p.platform} #${p.rank}</span>`
    ).join('');

    return `
      <tr class="${rankClass}">
        <td class="col-rank"><span class="rank-badge">${rank}</span></td>
        <td class="col-keyword">
          <span class="keyword-link" title="${escapeHtml(item.keyword)}">${escapeHtml(item.keyword)}</span>
        </td>
        <td class="col-demand">
          <div class="demand-bar-wrap ${demandClass}">
            <div class="demand-bar"><div class="demand-bar-fill" style="width:${item.demand_score}%"></div></div>
            <span class="demand-score">${item.demand_score.toFixed(1)}</span>
          </div>
        </td>
        <td class="col-platforms"><span class="platform-count">${item.appear_count} 平台</span></td>
        <td class="col-platforms-detail"><div class="platform-tags">${platformTags}</div></td>
        <td class="col-category"><span class="category-badge">${escapeHtml(item.category || '其他')}</span></td>
      </tr>
    `;
  }).join('');
}

function updateStats(stats) {
  if (!stats) return;
  document.getElementById('statTotal').textContent = stats.total_keywords || '--';
  document.getElementById('statPlatforms').textContent = stats.total_platforms || '--';

  // 今日榜首
  if (currentData && currentData.rankings && currentData.rankings.length > 0) {
    const top = currentData.rankings[0].keyword;
    document.getElementById('statTop').textContent = top.length > 8 ? top.slice(0, 8) + '...' : top;
    document.getElementById('statTop').title = top;
  }

  // 更新时间
  if (stats.generated_at) {
    const time = new Date(stats.generated_at);
    document.getElementById('statUpdated').textContent = timeAgo(time);
  }
}

function updateDateSelector(dates) {
  const select = document.getElementById('dateSelect');
  select.innerHTML = '<option value="latest">📅 最新</option>';
  for (const date of dates) {
    select.innerHTML += `<option value="${date}">${date}</option>`;
  }
}

function renderPlatformTopList(rankings) {
  const container = document.getElementById('platformTopList');
  if (!rankings || rankings.length === 0) {
    container.innerHTML = '<div class="loading-cell">暂无数据</div>';
    return;
  }

  const PLATFORM_NAMES = { baidu: '百度', weibo: '微博', douyin: '抖音', zhihu: '知乎', toutiao: '头条', google: 'Google' };
  const PLATFORM_ICONS = { baidu: '🔴', weibo: '🟠', douyin: '🩷', zhihu: '🔵', toutiao: '📰', google: '🟢' };

  // 每个平台取排名最高的3个关键词
  const platformKeywords = {};
  for (const item of rankings) {
    for (const p of item.platforms) {
      if (!platformKeywords[p.platform]) platformKeywords[p.platform] = [];
      if (platformKeywords[p.platform].length < 3) {
        platformKeywords[p.platform].push({ keyword: item.keyword, rank: p.rank });
      }
    }
  }

  container.innerHTML = Object.entries(platformKeywords).map(([platform, kws]) => `
    <div class="platform-top-item">
      <div class="platform-top-header">
        <span>${PLATFORM_ICONS[platform] || '📌'}</span>
        <span class="platform-top-name">${PLATFORM_NAMES[platform] || platform}</span>
      </div>
      <div class="platform-top-keywords">
        ${kws.map(k => `<span>#${k.rank} ${escapeHtml(k.keyword)}</span>`).join('')}
      </div>
    </div>
  `).join('');
}

function updateUpdateBadge(success, msg) {
  const badge = document.getElementById('updateBadge');
  if (success) {
    const time = new Date();
    badge.innerHTML = `<span class="pulse"></span> 已更新 · ${time.toLocaleTimeString('zh-CN')}`;
    badge.className = 'update-badge';
  } else {
    badge.innerHTML = `⚠️ ${msg || '更新失败'}`;
    badge.className = 'update-badge error';
  }
}

// ==================== 辅助函数 ====================
function setLoadingState(loading) {
  const btn = document.getElementById('btnRefresh');
  if (loading) {
    btn.textContent = '⏳ 加载中...';
    btn.disabled = true;
  } else {
    btn.textContent = '🔄 刷新';
    btn.disabled = false;
  }
}

function showEmpty() {
  document.getElementById('rankingBody').innerHTML =
    '<tr><td colspan="6" class="empty-cell">📡 正在获取热搜数据，请稍候...</td></tr>';
}

function timeAgo(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return '刚刚';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`;
  return `${Math.floor(seconds / 86400)} 天前`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    if (!isLoading) loadDashboard();
  }, REFRESH_INTERVAL);
}

// ==================== 手动触发抓取 ====================
// 可在控制台调用: triggerFetch()
async function triggerFetch() {
  try {
    const res = await fetch('/api/fetch/trigger', { method: 'POST' });
    const json = await res.json();
    console.log('抓取触发结果:', json);
    // 等待3秒后刷新数据
    setTimeout(() => loadDashboard(), 3000);
    return json;
  } catch (err) {
    console.error('触发抓取失败:', err);
  }
}
