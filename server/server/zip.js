// 极简 ZIP 读取/解压（仅使用 Node 内置 zlib；支持 store / deflate，校验 CRC32 与路径穿越）
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function findEOCD(buf) {
  const min = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error('不是有效的 ZIP 文件（未找到 EOCD）');
}

/**
 * 解压 ZIP Buffer 到指定目录（覆盖同名文件），返回解压出的文件相对路径列表。
 * 不保留目录项之外的任何元数据（不创建符号链接）。
 */
export function extractZipBuffer(buf, destDir, { maxTotalUncompressed = 300 * 1024 * 1024 } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('ZIP 数据为空或过短');
  const eocd = findEOCD(buf);
  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (totalEntries === 0xFFFF || cdOffset === 0xFFFFFFFF) throw new Error('暂不支持 ZIP64 格式的更新包');
  const destFull = path.resolve(destDir);
  fs.mkdirSync(destFull, { recursive: true });
  const files = [];
  let totalUncompressed = 0;
  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== 0x02014b50) throw new Error('ZIP 中央目录损坏');
    const method = buf.readUInt16LE(offset + 10);
    const expectedCrc = buf.readUInt32LE(offset + 16);
    const compSize = buf.readUInt32LE(offset + 20);
    const uncompSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const rawName = buf.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    offset += 46 + nameLen + extraLen + commentLen;
    if (!rawName || rawName.includes('\0')) throw new Error('ZIP 包含非法文件名');
    const rel = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rel || rel.endsWith('/')) {
      if (rel) {
        const dir = path.resolve(destFull, rel.replace(/\/+$/, ''));
        if (dir !== destFull && !dir.startsWith(destFull + path.sep)) throw new Error('ZIP 包含非法路径');
        fs.mkdirSync(dir, { recursive: true });
      }
      continue;
    }
    if (rel.split('/').includes('..')) throw new Error('ZIP 包含非法路径（..）');
    const target = path.resolve(destFull, ...rel.split('/'));
    if (!target.startsWith(destFull + path.sep)) throw new Error('ZIP 包含非法路径');
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('ZIP 本地文件头损坏');
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) throw new Error('ZIP 数据区越界');
    const comp = buf.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) data = Buffer.from(comp);
    else if (method === 8) data = zlib.inflateRawSync(comp);
    else throw new Error(`ZIP 使用了不支持的压缩方式（${method}）`);
    if (uncompSize !== 0 && data.length !== uncompSize) throw new Error('ZIP 解压大小不一致');
    totalUncompressed += data.length;
    if (totalUncompressed > maxTotalUncompressed) throw new Error('ZIP 解压后体积超过限制');
    if (crc32(data) !== expectedCrc) throw new Error(`ZIP CRC32 校验失败：${rel}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
    files.push(rel);
  }
  return files;
}
