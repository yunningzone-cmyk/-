const mongoose = require('mongoose');

const platformDetailSchema = new mongoose.Schema({
  platform: String,
  rank: Number,
  hot_index: Number
}, { _id: false });

const rankingEntrySchema = new mongoose.Schema({
  keyword: { type: String, required: true },
  demand_score: { type: Number, required: true },
  appear_count: { type: Number, required: true },
  platforms: [platformDetailSchema],
  category: { type: String, default: '其他' }
}, { _id: false });

const rankingSchema = new mongoose.Schema({
  date: { type: String, required: true, unique: true, index: true },
  rankings: [rankingEntrySchema],
  total_keywords: { type: Number, default: 0 },
  generated_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Ranking', rankingSchema);
