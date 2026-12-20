// ดีไซน์ "สว่าง เรียบ": พื้นสว่าง, การ์ดทึบไม่เบลอ, ตัวหนังสืออ่านได้ (contrast), ไม่เลื่อนแนวนอน
const { B, check, student, admin, shot, waitPlayer, run, api } = require('./lib.cjs');

/** ความต่างสีตัวหนังสือกับพื้นหลังจริงที่อยู่ใต้ (ไล่หาบรรพบุรุษที่มีพื้นทึบ) ตามสูตร WCAG */
const contrast = (p, sel) => p.$eval(sel, (el) => {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const fg = rgb(getComputedStyle(el).color);
  let bg = null;
  for (let e = el; e; e = e.parentElement) {
    const c = rgb(getComputedStyle(e).backgroundColor);
    if (c.length >= 3 && (c[3] === undefined || c[3] > 0.6)) { bg = c; break; }
  }
  if (!bg) bg = rgb(getComputedStyle(document.body).backgroundColor);
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10;
});
const noBlur = (p, sel) => p.$eval(sel, (e) => { const c = getComputedStyle(e); return !(c.backdropFilter || '').includes('blur') && !(c.webkitBackdropFilter || '').includes('blur'); });
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const ok = async (p, sel, min, label) => { const r = await contrast(p, sel); check(`${label}: ตัวหนังสืออ่านได้ (${r}:1 ≥ ${min})`, r >= min); };

run(async (b) => {
  const s = await student(b, '0860000001');
  await s.waitForSelector('.ph-kpi');
  const page = await s.evaluate(() => { const c = getComputedStyle(document.body, '::before').backgroundImage + getComputedStyle(document.body, '::before').backgroundColor; return c; });
  check(`พื้นหลังเป็นสีเทาอ่อน ไม่ใช่ไล่สีกรม (${page.slice(0, 40)})`, page.includes('244, 245, 247') && !page.includes('gradient'));
  check('ไม่มีคลื่น/จุดลายที่มุมจอ', await s.$eval('.ph-wave', (e) => getComputedStyle(e).display === 'none'));
  check('ไม่มีแสงสีใต้กระจก', await s.evaluate(() => { const c = getComputedStyle(document.getElementById('root'), '::before'); return c.content === 'none' || c.display === 'none' || !c.backgroundImage.includes('radial'); }));
  const card = await s.$eval('.ph-kpi', (e) => getComputedStyle(e).backgroundColor);
  check(`การ์ดเป็นสีขาวทึบ (${card})`, card === 'rgb(255, 255, 255)');
  for (const sel of ['.ph-kpi', '.ph-streak', '.ph-hero', '.ph-tabbar']) check(`${sel} ไม่เบลอ`, await noBlur(s, sel));
  check('หัวข้อไม่ใช่สติกเกอร์ (ไม่มีขอบตัวอักษร)', await s.$eval('.ph-stk--bottom', (e) => getComputedStyle(e, '::before').display === 'none'));
  await ok(s, '.ph-stk--bottom', 3, 'หัวข้อ "ฟิสิกส์"');
  await ok(s, '.ph-stk--top', 3, 'หัวข้อ "เรียนย้อนหลัง"');
  await ok(s, '.ph-kpi__v', 4.5, 'ตัวเลขบนการ์ด');
  await ok(s, '.ph-group-h h2', 3, 'หัวข้อ "คลิปใหม่"');
  await ok(s, '.ph-footer__links a', 4.5, 'ลิงก์ท้ายเว็บ');
  await ok(s, '.ph-tabbar a:not(.is-active)', 4.5, 'เมนูล่าง');
  check('iPhone หน้าแรก: ไม่เลื่อนแนวนอน', await noHScroll(s));
  await shot(s, 'min-home', { fullPage: true });

  await s.goto(B + '/clips'); await s.waitForSelector('.ph-crow');
  await ok(s, '.ph-group-h h2', 3, 'หัวข้อบท');
  await ok(s, '.ph-group-h p', 4.5, 'จำนวนคลิปในบท');
  await shot(s, 'min-clips', { fullPage: true });
  await s.goto(B + '/watch/3'); await waitPlayer(s);
  check('ดูคลิป: ไม่เลื่อนแนวนอน', await noHScroll(s));
  await shot(s, 'min-watch', { fullPage: true });
  await s.goto(B + '/questions'); await s.waitForSelector('.ph-tab');
  await ok(s, '.ph-tab:not(.is-active)', 4.5, 'แท็บคำถาม (ที่ไม่ได้เลือก)');

  const a = await admin(b, 'iPhone 13'); await a.waitForSelector('.ph-hero');
  await ok(a, '.ph-adminnav__link:not(.is-active)', 4.5, 'เมนูหลังบ้าน');
  await ok(a, '.ph-adminbar .ph-stk--bottom', 3, 'หัวข้อหลังบ้าน');
  check('หลังบ้าน iPhone: ไม่เลื่อนแนวนอน', await noHScroll(a));
  await shot(a, 'min-admin', { fullPage: true });
  await a.goto(B + '/admin/overview'); await a.waitForSelector('.ph-tab');
  await ok(a, '.ph-tabs .ph-tab:not(.is-active)', 4.5, 'แท็บภาพรวม');
  await a.goto(B + '/admin/students?status=approved'); await a.waitForSelector('.ph-tab');
  const pager = await a.$('.ph-pager');
  if (pager) await ok(a, '.ph-pager', 4.5, 'ตัวเลขหน้า');
  await a.goto(B + '/admin/content'); await a.waitForSelector('.ph-cdocs');
  check('หลังบ้าน บทและคลิป: ไม่เลื่อนแนวนอน', await noHScroll(a));

  const pad = await student(b, '0860000002', 'iPad (gen 7)');
  const bar = await pad.locator('.ph-tabbar').boundingBox();
  check('iPad: เมนูข้างยังอยู่ซ้าย', bar.x < 40 && bar.height > bar.width);
  await ok(pad, '.ph-tabbar a:not(.is-active)', 4.5, 'iPad เมนูข้าง');
  await shot(pad, 'min-ipad');
  const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await g.goto(B + '/login'); await g.waitForSelector('#phone');
  await ok(g, '.ph-actions .ph-link', 4.5, 'หน้าเข้าสู่ระบบ ลิงก์สมัคร');
  await shot(g, 'min-login');
});
