const mongoose = require('mongoose');

const keywordSchema = new mongoose.Schema({
  keyword: { type: String, required: true, index: true },
  platform: {
    type: String,
    required: true,
    enum: ['baidu', 'weibo', 'douyin', 'zhihu', 'toutiao', 'google'],
    index: true
  },
  rank: { type: Number, required: true },
  hot_index: { type: Number, default: 0 },
  url: { type: String, default: '' },
  fetched_at: { type: Date, default: Date.now },
  date: { type: String, required: true, index: true } // YYYY-MM-DD
});

// 复合索引：按日期+平台查询
keywordSchema.index({ date: 1, platform: 1 });
// 文本索引：支持关键词搜索
keywordSchema.index({ keyword: 'text' });

module.exports = mongoose.model('Keyword', keywordSchema);
