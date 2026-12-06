#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = '/opt/phanmemgiaoduc';
const REPO = 'https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/main/';
const paths = ['class-reports.mjs', 'portal-server.mjs', 'public/index.html'];
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));
const fail = message => { throw new Error(message); };
const fetchText = async p => {
  const response = await fetch(REPO + p, { headers: { 'User-Agent': 'phanmemgiaoduc-safe-restore' } });
  if (!response.ok) fail('Không tải được nguồn GitHub: ' + p + ' (' + response.status + ')');
  return response.text();
};

try {
  if (!fs.existsSync(ROOT)) fail('Không tìm thấy thư mục ' + ROOT);
  const [upstreamReports, upstreamServer, upstreamHtml] = await Promise.all([
    fetchText('class-reports.mjs'),
    fetchText('portal-server.mjs'),
    fetchText('public/index.html')
  ]);

  let reports = read('class-reports.mjs');
  let server = read('portal-server.mjs');
  let html = read('public/index.html');
  let publishedUi = exists('public/tuition-published-report-ui.js')
    ? read('public/tuition-published-report-ui.js')
    : await fetchText('public/tuition-published-report-ui.js');

  // 1) Append only the family report builder; preserve the VPS tuition-detail implementation.
  const familyMarker = '// A student/parent can export only the report belonging to the authenticated family account.';
  const familyStart = upstreamReports.indexOf(familyMarker);
  if (familyStart < 0) fail('Không tìm thấy hàm báo cáo gia đình trong nguồn main.');
  const familyFunction = upstreamReports.slice(familyStart).trim();
  if (!familyFunction.includes('export function buildFamilyPortalReport') || !familyFunction.endsWith('}')) {
    fail('Đoạn hàm báo cáo gia đình từ GitHub không đầy đủ.');
  }
  if (!reports.includes('export function buildFamilyPortalReport')) {
    for (const helper of ['collectible', 'received', 'outstanding', 'recalculateTuition', 'monthIndex', 'sessionsInMonth']) {
      if (!new RegExp('\\b' + helper + '\\b').test(reports.split('\\n')[0] + reports.split('\\n')[1])) {
        fail('Module VPS thiếu import phụ thuộc ' + helper + '; dừng để tránh tạo module lỗi.');
      }
    }
    reports = reports.trimEnd() + '\\n\\n' + familyFunction + '\\n';
  }

  // 2) Add the server import without removing any VPS-specific report imports.
  const importMatch = server.match(/import\\s*\\{([^}]+)\\}\\s*from\\s*['"]\\.\\/class-reports\\.mjs['"];?/);
  if (!importMatch) fail('Không xác định được import class-reports.mjs trong portal-server.mjs.');
  if (!importMatch[1].split(',').map(x => x.trim()).includes('buildFamilyPortalReport')) {
    const names = importMatch[1].split(',').map(x => x.trim()).filter(Boolean);
    names.push('buildFamilyPortalReport');
    const replacement = 'import {' + names.join(',') + "} from './class-reports.mjs';";
    server = server.replace(importMatch[0], replacement);
  }

  // 3) Restore the family-only export API. publicView(d,m) scopes family data to the signed-in child.
  const familyRouteNeedle = "if(p==='/api/family/reports/export'&&req.method==='POST')";
  if (!server.includes(familyRouteNeedle)) {
    const anchor = "if(p==='/api/reports/export'&&req.method==='POST')";
    if (!server.includes(anchor)) fail('Không tìm thấy điểm chèn API báo cáo quản trị; dừng, không sửa file.');
    const familyRoute =
      "if(p==='/api/family/reports/export'&&req.method==='POST'){"+
      "if(!m||!['student','parent'].includes(m.role)||m.pendingAdmission)return send(res,403,{error:'Chỉ học sinh hoặc phụ huynh đã đăng nhập mới được xuất báo cáo cá nhân.'});"+
      "const input=await jsonBody(req),report=buildFamilyPortalReport(publicView(d,m),m,input);"+
      "res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Cache-Control':'private, no-store','Content-Disposition':\"attachment; filename*=UTF-8''\"+encodeURIComponent(report.filename)});"+
      "return res.end(report.bytes);}";
    server = server.replace(anchor, familyRoute + anchor);
  }

  // 4) Restore published-tuition list/export endpoints only if missing.
  const getNeedle = "if(p==='/api/tuition/published-reports'&&req.method==='GET')";
  const postNeedle = "if(p==='/api/tuition/published-reports/export'&&req.method==='POST')";
  if (!server.includes(getNeedle) || !server.includes(postNeedle)) {
    if (!server.includes('tuitionPublicationStatus')) fail('Máy chủ VPS thiếu tuitionPublicationStatus; không thể thêm API công bố an toàn.');
    if (!reports.includes('familyFeeAccess') || !reports.includes('publishedMonths')) {
      fail('buildClassReport trên VPS chưa có kiểm soát quyền tháng học phí đã công bố; dừng để tránh lộ dữ liệu.');
    }
    const pubStart = upstreamServer.indexOf(getNeedle);
    const pubEnd = upstreamServer.indexOf("if(p==='/api/tuition/publications')", pubStart);
    if (pubStart < 0 || pubEnd < 0) fail('Không trích xuất được API học phí đã công bố từ GitHub.');
    const block = upstreamServer.slice(pubStart, pubEnd);
    const getStart = block.indexOf(getNeedle);
    const postStart = block.indexOf(postNeedle);
    const getCode = postStart >= 0 ? block.slice(getStart, postStart) : block;
    const postCode = postStart >= 0 ? block.slice(postStart) : '';
    let additions = '';
    if (!server.includes(getNeedle)) additions += getCode;
    if (!server.includes(postNeedle)) {
      if (!postCode) fail('Không trích xuất được API tải báo cáo học phí đã công bố.');
      additions += postCode;
    }
    const pubAnchor = "if(p==='/api/tuition/publications')";
    if (!server.includes(pubAnchor)) fail('Không tìm thấy điểm chèn API công bố học phí; dừng, không sửa file.');
    server = server.replace(pubAnchor, additions + pubAnchor);
  }

  // 5) Add the family dashboard export button and handler without replacing the dashboard.
  if (!html.includes('window.app.exportMyPortalReport()')) {
    const oldHeader = '</select></label></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;margin-bottom:15px" class="portal-dashboard-stats">';
    const newHeader = '</select></label><button type="button" class="ts-btn" onclick="window.app.exportMyPortalReport()" style="background:#0f766e;color:#fff;border-color:#0f766e;white-space:nowrap"><i class="fa-solid fa-file-excel mr-1"></i>Tải Excel điểm danh & học phí</button></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;margin-bottom:15px" class="portal-dashboard-stats">';
    const count = html.split(oldHeader).length - 1;
    if (count !== 1) fail('Không xác định được duy nhất vị trí nút báo cáo trên dashboard (tìm thấy ' + count + '); dừng để tránh chèn nhầm.');
    html = html.replace(oldHeader, newHeader);
  }

  if (!html.includes('async function exportMyPortalReport()')) {
    const fnStart = upstreamHtml.indexOf('async function exportMyPortalReport(){');
    const fnEnd = upstreamHtml.indexOf('window.portalDashboardPeriodChanged=function', fnStart);
    if (fnStart < 0 || fnEnd < 0) fail('Không trích xuất được hàm tải báo cáo cá nhân từ GitHub.');
    const fn = upstreamHtml.slice(fnStart, fnEnd).trim();
    const anchor = 'window.portalDashboardPeriodChanged=function(value)';
    if (!html.includes(anchor)) fail('Không tìm thấy vị trí chèn hàm báo cáo cá nhân trong giao diện VPS.');
    html = html.replace(anchor, fn + '\\n        ' + anchor);
  }

  if (!html.includes('exportMyPortalReport, handleAdminAuth')) {
    const appAnchor = 'switchGatewayTab, switchGatewayPortal, handleAdminAuth';
    if (!html.includes(appAnchor)) fail('Không tìm thấy danh sách hàm công khai window.app; dừng để tránh nút không hoạt động.');
    html = html.replace(appAnchor, 'switchGatewayTab, switchGatewayPortal, exportMyPortalReport, handleAdminAuth');
  }

  // The published-report UI module already exists in some VPS copies; keep it if present.
  if (!html.includes('tuition-published-report-ui.js')) {
    const bodyEnd = '</body>';
    if (!html.includes(bodyEnd)) fail('Không tìm thấy </body> để nạp giao diện báo cáo học phí.');
    html = html.replace(bodyEnd, '<script src="/tuition-published-report-ui.js?v=20261207-family-reports"></script>\\n' + bodyEnd);
  }

  // All transformations and assertions have completed. Back up, then atomically write.
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const backupDir = '/root/phanmemgiaoduc-report-restore-' + stamp;
  fs.mkdirSync(backupDir, { recursive: true });
  for (const p of paths) fs.copyFileSync(path.join(ROOT, p), path.join(backupDir, p.replaceAll('/', '__')));
  if (exists('public/tuition-published-report-ui.js')) {
    fs.copyFileSync(path.join(ROOT, 'public/tuition-published-report-ui.js'), path.join(backupDir, 'tuition-published-report-ui.js'));
  }

  const writes = [
    ['class-reports.mjs', reports],
    ['portal-server.mjs', server],
    ['public/index.html', html]
  ];
  if (!exists('public/tuition-published-report-ui.js')) writes.push(['public/tuition-published-report-ui.js', publishedUi]);

  try {
    for (const [p, data] of writes) {
      const target = path.join(ROOT, p);
      const tmp = target + '.restore-tmp';
      fs.writeFileSync(tmp, data, 'utf8');
      fs.renameSync(tmp, target);
    }

    for (const p of ['class-reports.mjs', 'portal-server.mjs']) {
      const check = spawnSync(process.execPath, ['--check', path.join(ROOT, p)], { encoding: 'utf8' });
      if (check.status !== 0) fail('node --check thất bại với ' + p + ':\\n' + (check.stderr || check.stdout));
    }
    const probe = spawnSync(process.execPath, ['--input-type=module', '-e',
      "import('./class-reports.mjs').then(m=>{if(typeof m.buildFamilyPortalReport!=='function')process.exit(2);console.log('buildFamilyPortalReport: OK')}).catch(e=>{console.error(e);process.exit(1)})"
    ], { cwd: ROOT, encoding: 'utf8' });
    if (probe.status !== 0) fail('Kiểm tra import/export class-reports thất bại:\\n' + (probe.stderr || probe.stdout));
    if (exists('public/tuition-published-report-ui.js')) {
      const check = spawnSync(process.execPath, ['--check', path.join(ROOT, 'public/tuition-published-report-ui.js')], { encoding: 'utf8' });
      if (check.status !== 0) fail('node --check thất bại với tuition-published-report-ui.js:\\n' + (check.stderr || check.stdout));
    }
  } catch (error) {
    for (const p of paths) fs.copyFileSync(path.join(backupDir, p.replaceAll('/', '__')), path.join(ROOT, p));
    if (fs.existsSync(path.join(backupDir, 'tuition-published-report-ui.js'))) {
      fs.copyFileSync(path.join(backupDir, 'tuition-published-report-ui.js'), path.join(ROOT, 'public/tuition-published-report-ui.js'));
    } else if (exists('public/tuition-published-report-ui.js') && !writes.some(row => row[0] === 'public/tuition-published-report-ui.js')) {
      // Existing UI module was never modified.
    } else if (exists('public/tuition-published-report-ui.js')) {
      fs.unlinkSync(path.join(ROOT, 'public/tuition-published-report-ui.js'));
    }
    throw error;
  }

  console.log('RESTORE_OK');
  console.log('Backup: ' + backupDir);
  console.log('Files updated: class-reports.mjs, portal-server.mjs, public/index.html' +
    (writes.some(row => row[0] === 'public/tuition-published-report-ui.js') ? ', public/tuition-published-report-ui.js' : ''));
  console.log('Validated: node --check + class-reports import/export. Service was NOT restarted.');
} catch (error) {
  console.error('RESTORE_ABORTED: ' + (error?.stack || error));
  process.exitCode = 1;
}
