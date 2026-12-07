#!/usr/bin/env node
import { readFile, writeFile, copyFile, mkdir, rename, chmod, chown, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';

const sha = process.argv[2] || '';
if (!/^[0-9a-f]{40}$/i.test(sha)) {
  console.error('Usage: node repair-mathbridge-vps.mjs <full-git-commit-sha>');
  process.exit(2);
}

const app = '/opt/phanmemgiaoduc';
const indexPath = path.join(app, 'public/index.html');
const sourceUrl = 'https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/' + sha + '/public/index.html';
const marker = 'window.MathBridge=(()=>{';

function findMathBridge(html, label) {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)];
  const found = scripts.filter(match => match[1].includes(marker));
  if (found.length !== 1) {
    throw new Error(label + ': expected exactly one MathBridge inline script, found ' + found.length);
  }
  const body = found[0][1];
  new vm.Script(body, { filename: label + ':MathBridge' });
  return { match: found[0], body };
}

const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error('Cannot fetch reviewed source: HTTP ' + response.status);
const sourceHtml = await response.text();
const source = findMathBridge(sourceHtml, 'GitHub source');

const original = await readFile(indexPath, 'utf8');
const current = findMathBridge(original, 'VPS index');
if (current.body === source.body) {
  console.log('MATHBRIDGE_ALREADY_MATCHES_GITHUB');
  process.exit(0);
}

const meta = await stat(indexPath);
const backupDir = '/root/phanmemgiaoduc-mathbridge-backups';
await mkdir(backupDir, { recursive: true, mode: 0o700 });
await chmod(backupDir, 0o700);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.join(backupDir, 'index.html.' + stamp + '.bak');
await copyFile(indexPath, backupPath);
await chmod(backupPath, meta.mode & 0o777);

const start = current.match.index;
const openEnd = current.match[0].indexOf('>') + 1;
const closeStart = current.match[0].lastIndexOf('</script');
const repaired = original.slice(0, start)
  + current.match[0].slice(0, openEnd)
  + source.body
  + current.match[0].slice(closeStart)
  + original.slice(start + current.match[0].length);

findMathBridge(repaired, 'Repaired VPS index');
const tempPath = indexPath + '.mathbridge-' + randomUUID() + '.tmp';
try {
  await writeFile(tempPath, repaired, { encoding: 'utf8', mode: meta.mode & 0o777, flag: 'wx' });
  await chown(tempPath, meta.uid, meta.gid);
  await chmod(tempPath, meta.mode & 0o777);
  await rename(tempPath, indexPath);
  const written = await readFile(indexPath, 'utf8');
  const verified = findMathBridge(written, 'Written VPS index');
  if (verified.body !== source.body) throw new Error('Post-write MathBridge verification failed');
} catch (error) {
  try { await copyFile(backupPath, indexPath); } catch {}
  throw error;
}

console.log('MATHBRIDGE_REPAIR_SUCCESS');
console.log('Only the MathBridge inline script was replaced; all other index.html bytes were preserved.');
console.log('Validated with Node vm.Script before and after write.');
console.log('No database, portal-server, class-reports, or other frontend modules were changed.');
console.log('No service restart was requested; portal-server reads index.html for each homepage request.');
console.log('Backup: ' + backupPath);
console.log('Source commit: ' + sha);
