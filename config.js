const path = require('path');

module.exports = {
  port: 1314, // 这是输出端口
  projectPath: path.join(__dirname, 'shards'), // 查找同目录下名为xx的文件夹
  secondaryWs: {
    label: 'NapCat',
    url: 'ws://127.0.0.1:3001',
    token: 'Your token',
    tokenQueryKey: 'access_token',
    reconnectDelayMs: 5000,
    maxReconnectAttempts: 10,
  },
};
