// 更新完成后由旧服务拉起：等待旧进程退出释放端口，再以同一 Node 运行时启动新版本服务
// 参数：[nodeExe, serverEntry, rootDir]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const nodeExe = process.argv[2];
const serverEntry = process.argv[3];
const rootDir = process.argv[4];
if (!nodeExe || !serverEntry || !rootDir) process.exit(2);

await new Promise((resolve) => setTimeout(resolve, 1200));
try {
  const dataDir = path.join(rootDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const outFd = fs.openSync(path.join(dataDir, 'server.out.log'), 'a');
  const errFd = fs.openSync(path.join(dataDir, 'server.err.log'), 'a');
  const child = spawn(nodeExe, ['--no-warnings', serverEntry], {
    cwd: rootDir,
    detached: true,
    stdio: ['ignore', outFd, errFd],
    env: process.env,
    windowsHide: true,
  });
  child.unref();
  process.exit(0);
} catch {
  process.exit(1);
}
