// server.js
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { spawn } = require('child_process');
const config = require('./config');

const PROJECT_PATH = config.projectPath;
const PORT = config.port;

let currentProcess = null;      // 当前运行的子进程
let processStatus = 'stopped';  // 'stopped', 'running', 'error'
let wsClients = new Set();       // 所有连接的WebSocket客户端

// 创建Express应用和HTTP服务器
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// 提供静态文件（前端页面）
app.use(express.static('public'));
app.use('/references', express.static('references'));
app.get('/config.json', (_req, res) => {
    res.json({
        secondaryWs: config.secondaryWs,
    });
});

// 广播消息给所有连接的客户端
function broadcast(message) {
    const data = JSON.stringify(message);
    wsClients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(data);
        }
    });
}

// 广播状态变更
function broadcastStatus() {
    broadcast({ type: 'status', status: processStatus });
}

// 启动子进程
function startProcess() {
    if (currentProcess) {
        broadcast({ type: 'error', message: '进程已在运行中，请先停止' });
        return false;
    }

    // 检查项目路径是否存在（简单检查）
    const fs = require('fs');
    if (!fs.existsSync(PROJECT_PATH)) {
        broadcast({ type: 'error', message: `项目路径不存在: ${PROJECT_PATH}` });
        return false;
    }

    broadcast({ type: 'log', stream: 'system', data: `正在启动进程: pnpm run start (工作目录: ${PROJECT_PATH})` });

    try {
        // 启动子进程
        currentProcess = spawn('pnpm', ['run', 'start'], {
            cwd: PROJECT_PATH,
            env: process.env,
            shell: true  // 在Windows下需要shell来找到pnpm命令
        });

        processStatus = 'running';
        broadcastStatus();

        // 处理stdout输出
        currentProcess.stdout.on('data', (data) => {
            const output = data.toString();
            broadcast({ type: 'log', stream: 'stdout', data: output });
        });

        // 处理stderr输出
        currentProcess.stderr.on('data', (data) => {
            const output = data.toString();
            broadcast({ type: 'log', stream: 'stderr', data: output });
        });

        // 进程退出事件
        currentProcess.on('close', (code, signal) => {
            const exitMsg = `进程已退出，退出码: ${code}，信号: ${signal || 'none'}`;
            broadcast({ type: 'log', stream: 'system', data: exitMsg });
            currentProcess = null;
            processStatus = 'stopped';
            broadcastStatus();
        });

        // 进程错误事件（例如命令不存在）
        currentProcess.on('error', (err) => {
            const errMsg = `进程启动失败: ${err.message}`;
            broadcast({ type: 'error', message: errMsg });
            broadcast({ type: 'log', stream: 'system', data: errMsg });
            currentProcess = null;
            processStatus = 'error';
            broadcastStatus();
        });

        return true;
    } catch (err) {
        broadcast({ type: 'error', message: `启动异常: ${err.message}` });
        processStatus = 'error';
        broadcastStatus();
        return false;
    }
}

// 停止子进程
function stopProcess() {
    if (!currentProcess) {
        broadcast({ type: 'error', message: '没有正在运行的进程' });
        return false;
    }

    broadcast({ type: 'log', stream: 'system', data: '正在停止进程...' });
    // 发送SIGTERM信号，给进程优雅退出的机会
    currentProcess.kill('SIGTERM');
    
    // 设置一个后备强制杀死的定时器（如果5秒后还没退出）
    const forceKillTimeout = setTimeout(() => {
        if (currentProcess && !currentProcess.killed) {
            broadcast({ type: 'log', stream: 'system', data: '进程未响应，强制终止' });
            currentProcess.kill('SIGKILL');
        }
    }, 5000);
    
    // 进程退出后清除定时器
    const onClose = () => {
        clearTimeout(forceKillTimeout);
        if (currentProcess) {
            currentProcess.off('close', onClose);
        }
    };
    currentProcess.once('close', onClose);
    
    return true;
}

// 重启进程
async function restartProcess() {
    stopProcess();
    // 等待进程完全退出后再启动
    const waitForExit = () => {
        if (currentProcess) {
            setTimeout(waitForExit, 100);
        } else {
            startProcess();
        }
    };
    waitForExit();
}

// WebSocket 连接处理
wss.on('connection', (ws) => {
    wsClients.add(ws);
    
    // 发送当前状态
    ws.send(JSON.stringify({ type: 'status', status: processStatus }));
    ws.send(JSON.stringify({ type: 'info', message: '已连接到日志服务器' }));
    
    // 接收客户端消息（用于控制命令）
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            switch (data.command) {
                case 'start':
                    startProcess();
                    break;
                case 'stop':
                    stopProcess();
                    break;
                case 'restart':
                    restartProcess();
                    break;
                default:
                    ws.send(JSON.stringify({ type: 'error', message: '未知命令' }));
            }
        } catch (err) {
            ws.send(JSON.stringify({ type: 'error', message: '无效的命令格式' }));
        }
    });
    
    ws.on('close', () => {
        wsClients.delete(ws);
    });
});

// 优雅退出处理
function gracefulShutdown() {
    console.log('收到退出信号，正在清理...');
    if (currentProcess) {
        currentProcess.kill('SIGTERM');
    }
    server.close(() => {
        console.log('服务器已关闭');
        process.exit(0);
    });
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

// 启动HTTP服务器
server.listen(PORT, () => {
    console.log(`日志查看器服务已启动: http://localhost:${PORT}`);
    console.log(`项目路径: ${PROJECT_PATH}`);
    console.log('请在浏览器中打开上述地址');
});
