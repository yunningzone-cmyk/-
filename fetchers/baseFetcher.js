const axios = require('axios');

// 共享的 axios 实例，带重试和超时
const client = axios.create({
  timeout: 30000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json'
  }
});

// 重试逻辑
async function fetchWithRetry(url, retries = 3, delay = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await client.get(url);
      return res.data;
    } catch (err) {
      if (i === retries - 1) throw err;
      console.warn(`   ⚠️ 请求失败，${delay/1000}s 后重试 (${i+1}/${retries}): ${url}`);
      await new Promise(r => setTimeout(r, delay));
      delay *= 2;
    }
  }
}

module.exports = { client, fetchWithRetry };
