// ตัวช่วยทดสอบ end-to-end (Playwright + local D1 ผ่าน wrangler)
const { chromium, devices } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path'); const os = require('os');

const B = 'http://localhost:5173';
const ROOT = path.join(__dirname, '..');
const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), 'physicshead-e2e');
fs.mkdirSync(OUT, { recursive: true });
const ADMIN_PASSWORD = 'Teacher-Pass-2569';
const FAKEYT = fs.readFileSync(path.join(__dirname, 'fakeyt.js'), 'utf8');

let failed = 0;
const check = (label, ok) => { console.log(ok ? 'PASS' : 'FAIL', label); if (!ok) { failed++; process.exitCode = 1; } };

/** รันคำสั่ง SQL บน local D1 แล้วคืนแถวของคำสั่งสุดท้าย */
function sql(q) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  const r = JSON.parse(out); return r[r.length - 1].results;
}
const sid = (phone) => sql(`SELECT id FROM students WHERE student_phone='${phone}'`)[0].id;
/** วันที่ไทยย้อนหลัง n วัน 'YYYY-MM-DD' */
const thDay = (n) => new Date(Date.now() + 7 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);

async function context(b, device = 'iPhone 13') {
  const ctx = await b.newContext(typeof device === 'string' ? { ...devices[device] } : device);
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKEYT }));
  return ctx;
}
/** เข้าสู่ระบบนักเรียน (รหัส pass111) แล้วรอหน้าแรก */
async function student(b, phone, device) {
  const p = await (await context(b, device)).newPage();
  await p.goto(B + '/login'); await p.fill('#phone', phone); await p.fill('#password', 'pass111'); await p.click('button[type=submit]');
  await p.waitForFunction(() => location.pathname === '/' && document.querySelector('.ph-title'));
  return p;
}
async function admin(b, device = { viewport: { width: 1280, height: 900 } }) {
  const p = await (await context(b, device)).newPage();
  await p.goto(B + '/admin/login'); await p.fill('#admin-password', ADMIN_PASSWORD); await p.click('button[type=submit]');
  await p.waitForSelector('.ph-adminnav');
  return p;
}
/** เรียก API จากในหน้า (ใช้ cookie ของหน้านั้น) */
const api = (p, apiPath, body) => p.evaluate(async ([u, body]) => {
  const r = await fetch('/api' + u, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  return { status: r.status, body: await r.json().catch(() => null) };
}, [apiPath, body]);
const shot = async (p, name, opts = {}) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, name + '.png'), ...opts }); };
const waitPlayer = (p) => p.waitForSelector('.ph-pbtn[aria-label="เล่น"]:not([disabled])');

/** โครงชุดทดสอบ: run(async (b) => {...}) */
function run(fn) {
  (async () => { const b = await chromium.launch(); try { await fn(b); } finally { await b.close(); } })()
    .catch((e) => { console.error(e); process.exit(1); });
}
module.exports = { B, OUT, ADMIN_PASSWORD, check, sql, sid, thDay, context, student, admin, api, shot, waitPlayer, run, devices };
