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
  const oldPublishedUi = exists('public/tuition-published-report-ui.js')
    ? read('public/tuition-published-report-ui.js')
    : '';
  const updatePublishedUi = !oldPublishedUi.includes('function activePortalRole()');
  const publishedUi = updatePublishedUi
    ? await fetchText('public/tuition-published-report-ui.js')
    : oldPublishedUi;

  // Append only the family report builder; retain all VPS-specific tuition code.
  const familyMarker = '// A student/parent can export only the report belonging to the authenticated family account.';
  const familyStart = upstreamReports.indexOf(familyMarker);
  if (familyStart < 0) fail('Không tìm thấy hàm báo cáo gia đình trong nguồn main.');
  const familyFunction = upstreamReports.slice(familyStart).trim();
  if (!familyFunction.includes('export function buildFamilyPortalReport') || !familyFunction.endsWith('}')) {
    fail('Đoạn hàm báo cáo gia đình từ GitHub không đầy đủ.');
  }
  const detailStart = upstreamReports.indexOf('export function buildTuitionDetailReport(');
  if (detailStart < 0 || detailStart >= familyStart) fail('Không tìm thấy hàm báo cáo học phí chi tiết trong nguồn main.');
  const detailFunction = upstreamReports.slice(detailStart, familyStart).trim();
  const importLines = reports.slice(0, 2500);
  for (const helper of ['collectible', 'received', 'outstanding', 'recalculateTuition', 'monthIndex', 'sessionsInMonth']) {
    if (!new RegExp('\\b' + helper + '\\b').test(importLines)) {
      fail('Module VPS thiếu import phụ thuộc ' + helper + '; dừng để tránh tạo module lỗi.');
    }
  }

  // Keep the VPS calculation/export body, but restore the authenticated family + published-month guard.
  const secureStart = upstreamReports.indexOf('export function buildClassReport(');
  const secureBody = upstreamReports.indexOf("if(!['fees','grades'].includes(kind)", secureStart);
  const localStart = reports.indexOf('export function buildClassReport(');
  const localBody = reports.indexOf("if(!['fees','grades'].includes(kind)", localStart);
  if (secureStart < 0 || secureBody < 0 || localStart < 0 || localBody < 0) {
    fail('Không xác định được phần kiểm soát quyền trong buildClassReport; dừng an toàn.');
  }
  if (!reports.slice(localStart, localBody).includes('familyFeeAccess') ||
      !reports.slice(localStart, localBody).includes('publishedMonths')) {
    const securePrefix = upstreamReports.slice(secureStart, secureBody);
    reports = reports.slice(0, localStart) + securePrefix + reports.slice(localBody);
  }

  if (!reports.includes('export function buildTuitionDetailReport(')) {
    reports = reports.trimEnd() + '\n\n' + detailFunction + '\n';
  }
  if (!reports.includes('export function buildFamilyPortalReport')) {
    reports = reports.trimEnd() + '\n\n' + familyFunction + '\n';
  }

  // Add the server import without removing any VPS-specific imports.
  const importMatch = server.match(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/class-reports\.mjs['"];?/);
  if (!importMatch) fail('Không xác định được import class-reports.mjs trong portal-server.mjs.');
  {
    const names = importMatch[1].split(',').map(x => x.trim()).filter(Boolean);
    let changed = false;
    for (const name of ['buildTuitionDetailReport', 'buildFamilyPortalReport']) {
      if (!names.includes(name)) { names.push(name); changed = true; }
    }
    if (changed) {
      const replacement = 'import {' + names.join(',') + "} from './class-reports.mjs';";
      server = server.replace(importMatch[0], replacement);
    }
  }

  // Add the family-only route; publicView(d,m) scopes the data to the authenticated child.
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

  // Preserve the existing generic report route, while restoring its detailed-fee branch.
  const reportRouteAnchor = "if(p==='/api/reports/export'&&req.method==='POST')";
  const oldReportCall = "const input=await jsonBody(req),report=buildClassReport(d,m,input);";
  const newReportCall = "const input=await jsonBody(req),report=input.kind==='fee-detail'?buildTuitionDetailReport(d,m,input):buildClassReport(d,m,input);";
  if (server.includes(reportRouteAnchor) && server.includes(oldReportCall)) {
    server = server.replace(oldReportCall, newReportCall);
  }

  // Restore published-tuition list/export endpoints only when either is missing.
  const getNeedle = "if(p==='/api/tuition/published-reports'&&req.method==='GET')";
  const postNeedle = "if(p==='/api/tuition/published-reports/export'&&req.method==='POST')";
  if (!server.includes(getNeedle) || !server.includes(postNeedle)) {
    if (!server.includes('tuitionPublicationStatus')) fail('Máy chủ VPS thiếu tuitionPublicationStatus; không thể thêm API công bố an toàn.');
    const feeGuardStart = reports.indexOf('export function buildClassReport(');
    const feeGuardEnd = reports.indexOf("if(!['fees','grades'].includes(kind)", feeGuardStart);
    const feeGuard = feeGuardStart >= 0 && feeGuardEnd > feeGuardStart
      ? reports.slice(feeGuardStart, feeGuardEnd)
      : '';
    if (!feeGuard.includes('familyFeeAccess') || !feeGuard.includes('publishedMonths')) {
      fail('buildClassReport chưa có đủ điều kiện xác thực tài khoản và tháng học phí đã công bố sau khi vá; dừng an toàn.');
    }
    const pubStart = upstreamServer.indexOf(getNeedle);
    const pubEnd = upstreamServer.indexOf("if(p==='/api/tuition/publications')", pubStart);
    if (pubStart < 0 || pubEnd < 0) fail('Không trích xuất được API học phí đã công bố từ GitHub.');
    const block = upstreamServer.slice(pubStart, pubEnd);
    const postStart = block.indexOf(postNeedle);
    const getCode = postStart >= 0 ? block.slice(0, postStart) : block;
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

  // Restore the admin detailed tuition report entry point in the monthly ledger.
  const financeButtonAnchor = '<button onclick="window.app.exportFinance()" class="bg-emerald-600 text-white px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"><i class="fa-solid fa-file-excel mr-1"></i>Xuất Excel</button>';
  const financeButton = '<button type="button" class="ts-btn" onclick="window.app.exportTuitionDetailReport()" style="background:#0f766e;color:#fff;border-color:#0f766e"><i class="fa-solid fa-file-excel mr-1"></i>Báo cáo chi tiết học phí</button>';
  if (!html.includes('window.app.exportTuitionDetailReport()')) {
    if (!html.includes(financeButtonAnchor)) fail('Không tìm thấy nút Xuất Excel trong Sổ Tiền Học Theo Tháng; không thể chèn nút báo cáo an toàn.');
    html = html.replace(financeButtonAnchor, financeButtonAnchor + financeButton);
  }

  const financeFunctionAnchor = "function exportFinance(){if(state.sessionRole!=='admin')return;const filter=$('admin-fee-class').value,classes=state.classes.filter(c=>filter==='ALL'||c.name===filter);return downloadClassReport({kind:'fees',classIds:classes.map(c=>c.id),month:$('admin-fee-month').value,status:$('admin-fee-status')?.value||'ALL',query:$('admin-fee-search')?.value||''});}";
  const financeFunction = "function exportTuitionDetailReport(){if(state.sessionRole!=='admin')return;const filter=$('admin-fee-class').value,classes=state.classes.filter(c=>filter==='ALL'||c.name===filter);if(!classes.length)return toast('Không có lớp phù hợp để xuất báo cáo.');return downloadClassReport({kind:'fee-detail',classIds:classes.map(c=>c.id),month:$('admin-fee-month').value});}";
  if (!html.includes('function exportTuitionDetailReport()')) {
    if (!html.includes(financeFunctionAnchor)) fail('Không tìm thấy hàm exportFinance để bổ sung báo cáo chi tiết; dừng an toàn.');
    html = html.replace(financeFunctionAnchor, financeFunctionAnchor + '\\n        ' + financeFunction);
  }

  if (!html.includes('exportTuitionDetailReport,')) {
    const exportAnchor = 'openTaxExport, exportFinance,';
    if (!html.includes(exportAnchor)) fail('Không tìm thấy danh sách window.app để công khai nút báo cáo chi tiết.');
    html = html.replace(exportAnchor, 'openTaxExport, exportFinance, exportTuitionDetailReport,');
  }

  // Add family dashboard button and handler without replacing the existing dashboard.
  if (!html.includes('window.app.exportMyPortalReport()')) {
    const oldHeader = '</select></label></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;margin-bottom:15px" class="portal-dashboard-stats">';
    const newHeader = '</select></label><button type="button" class="ts-btn" onclick="window.app.exportMyPortalReport()" style="background:#0f766e;color:#fff;border-color:#0f766e;white-space:nowrap"><i class="fa-solid fa-file-excel mr-1"></i>Tải Excel điểm danh & học phí</button></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;margin-bottom:15px" class="portal-dashboard-stats">';
    const count = html.split(oldHeader).length - 1;
    if (count !== 1) fail('Không xác định được duy nhất vị trí nút báo cáo dashboard (tìm thấy ' + count + '); dừng để tránh chèn nhầm.');
    html = html.replace(oldHeader, newHeader);
  }

  if (!html.includes('async function exportMyPortalReport()')) {
    const fnStart = upstreamHtml.indexOf('async function exportMyPortalReport(){');
    const fnEnd = upstreamHtml.indexOf('window.portalDashboardPeriodChanged=function', fnStart);
    if (fnStart < 0 || fnEnd < 0) fail('Không trích xuất được hàm tải báo cáo cá nhân từ GitHub.');
    const fn = upstreamHtml.slice(fnStart, fnEnd).trim();
    const anchor = 'window.portalDashboardPeriodChanged=function(value)';
    if (!html.includes(anchor)) fail('Không tìm thấy vị trí chèn hàm báo cáo cá nhân trong giao diện VPS.');
    html = html.replace(anchor, fn + '\n        ' + anchor);
  }

  if (!html.includes('exportMyPortalReport, handleAdminAuth')) {
    const appAnchor = 'switchGatewayTab, switchGatewayPortal, handleAdminAuth';
    if (!html.includes(appAnchor)) fail('Không tìm thấy danh sách hàm công khai window.app; dừng để tránh nút không hoạt động.');
    html = html.replace(appAnchor, 'switchGatewayTab, switchGatewayPortal, exportMyPortalReport, handleAdminAuth');
  }

  // Load the separate published-tuition UI module; preserve it if it already exists.
  if (!html.includes('tuition-published-report-ui.js')) {
    const bodyEnd = '</body>';
    if (!html.includes(bodyEnd)) fail('Không tìm thấy </body> để nạp giao diện báo cáo học phí.');
    html = html.replace(bodyEnd, '<script src="/tuition-published-report-ui.js?v=20261207-family-reports"></script>\n' + bodyEnd);
  }

  // Finish all assertions before writing. Keep a full backup and write atomically.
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
  if (updatePublishedUi) writes.push(['public/tuition-published-report-ui.js', publishedUi]);

  try {
    for (const [p, data] of writes) {
      const target = path.join(ROOT, p);
      const tmp = target + '.restore-tmp';
      fs.writeFileSync(tmp, data, 'utf8');
      fs.renameSync(tmp, target);
    }

    for (const p of ['class-reports.mjs', 'portal-server.mjs']) {
      const check = spawnSync(process.execPath, ['--check', path.join(ROOT, p)], { encoding: 'utf8' });
      if (check.status !== 0) fail('node --check thất bại với ' + p + ':\n' + (check.stderr || check.stdout));
    }
    const probe = spawnSync(process.execPath, ['--input-type=module', '-e',
      "import('./class-reports.mjs').then(m=>{if(typeof m.buildFamilyPortalReport!=='function')process.exit(2);console.log('buildFamilyPortalReport: OK')}).catch(e=>{console.error(e);process.exit(1)})"
    ], { cwd: ROOT, encoding: 'utf8' });
    if (probe.status !== 0) fail('Kiểm tra import/export class-reports thất bại:\n' + (probe.stderr || probe.stdout));
    const uiCheck = spawnSync(process.execPath, ['--check', path.join(ROOT, 'public/tuition-published-report-ui.js')], { encoding: 'utf8' });
    if (uiCheck.status !== 0) fail('node --check thất bại với tuition-published-report-ui.js:\n' + (uiCheck.stderr || uiCheck.stdout));
  } catch (error) {
    for (const p of paths) fs.copyFileSync(path.join(backupDir, p.replaceAll('/', '__')), path.join(ROOT, p));
    if (fs.existsSync(path.join(backupDir, 'tuition-published-report-ui.js'))) {
      fs.copyFileSync(path.join(backupDir, 'tuition-published-report-ui.js'), path.join(ROOT, 'public/tuition-published-report-ui.js'));
    } else if (exists('public/tuition-published-report-ui.js') && writes.some(row => row[0] === 'public/tuition-published-report-ui.js')) {
      fs.unlinkSync(path.join(ROOT, 'public/tuition-published-report-ui.js'));
    }
    throw error;
  }

  console.log('RESTORE_OK');
  console.log('Backup: ' + backupDir);
  console.log('Updated: class-reports.mjs, portal-server.mjs, public/index.html' +
    (writes.some(row => row[0] === 'public/tuition-published-report-ui.js') ? ', public/tuition-published-report-ui.js' : ''));
  console.log('Validated: syntax checks + class-reports import/export. Service was NOT restarted.');
} catch (error) {
  console.error('RESTORE_ABORTED: ' + (error?.stack || error));
  process.exitCode = 1;
}
