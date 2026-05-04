# Shards 控制台分块查看器

这是一个基于 Web 的 Shards 日志面板，用来查看并控制 Shards 进程，同时接入一个可选的第二个 WebSocket 源。（通常为 Napcat ）

## 功能特性

- 实时显示主进程 stdout / stderr
- 支持启动、停止、重启、清空日志
- 自动显示运行状态、连接状态和重连信息
- 支持第二个 WebSocket 服务器的消息接入
- 将消息按「接收 / 模型请求 / 工具调用 / 记忆处理 / 系统」分区展示
- 保留终端风格界面，并支持静态资源引用

## 使用方法

1. 安装依赖

```bash
pnpm install
```

2. 修改配置

打开 `config.js`，按你的环境调整：

```js
module.exports = {
  port: 1314,
  projectPath: path.join(__dirname, 'shards'), 
  secondaryWs: {
    label: 'NapCat',
    url: 'ws://127.0.0.1:3001',
    token: 'your-token',
    tokenQueryKey: 'access_token', // 若是napcat的ws
    reconnectDelayMs: 5000,
    maxReconnectAttempts: 10,
  },
};
```

3. 启动服务

   运行 shards-web-ui.bat，或者直接控制台输入

```bash
node server.js
```

4. 打开浏览器访问

```text
http://localhost:1314
```

## 页面操作

- **启动**：在 `projectPath` 指向的项目目录中执行 `pnpm run start`
- **终止**：尝试结束进程，超时后会强制结束
- **Restart**：先停止再重新启动
- **Clean**：清空当前日志区域

## 说明

- `server.js` 会通过 WebSocket 向前端推送主进程输出和状态变化
- `public/index.html` 会从 `/config.json` 读取第二个 WS 配置
- `references/` 下的图片、字体等静态资源会通过 `/references/*` 访问

