const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri || uri.includes('<user>')) {
    console.warn('⚠️  MongoDB URI 未配置或仍为占位符，将使用本地内存模式运行');
    console.warn('   请编辑 .env 文件，填入你的 MongoDB Atlas 连接字符串');
    return null;
  }

  try {
    await mongoose.connect(uri);
    console.log('✅ MongoDB Atlas 连接成功');
    return mongoose.connection;
  } catch (err) {
    console.error('❌ MongoDB 连接失败:', err.message);
    console.warn('   将以无数据库模式运行（数据不持久化）');
    return null;
  }
}

module.exports = { connectDB };
