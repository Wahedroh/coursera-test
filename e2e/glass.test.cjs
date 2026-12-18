// ธีม Liquid Glass: กระจกเบลอบนการ์ด/เมนู, แสงสีใต้กระจก, หน้าไม่เลื่อนแนวนอน, ตัวหนังสือยังเข้ม
const { B, check, student, admin, shot, waitPlayer, run } = require('./lib.cjs');
const blur = (p, sel) => p.$eval(sel, (e) => { const c = getComputedStyle(e); return (c.backdropFilter || c.webkitBackdropFilter || '').includes('blur'); });
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

run(async (b) => {
  const s = await student(b, '0860000001');
  await s.waitForSelector('.ph-kpi');
  for (const sel of ['.ph-hero', '.ph-kpi', '.ph-streak', '.ph-tabbar']) check(`หน้าแรก: ${sel} เป็นกระจกเบลอ`, await blur(s, sel));
  const bg = await s.$eval('.ph-kpi', (e) => getComputedStyle(e).backgroundColor);
  check(`การ์ดโปร่งใส ไม่ใช่สีทึบ (${bg})`, /rgba\(255, 255, 255, 0\.[0-9]+\)/.test(bg));
  const glow = await s.evaluate(() => getComputedStyle(document.getElementById('root'), '::before').backgroundImage);
  check('มีแสงสีพร่าใต้กระจก', glow.includes('radial-gradient'));
  const ink = await s.$eval('.ph-kpi__v', (e) => getComputedStyle(e).color);
  check(`ตัวเลขบนการ์ดยังเป็นสีกรมเข้ม (${ink})`, ink === 'rgb(11, 42, 82)');
  check('iPhone หน้าแรก: ไม่เลื่อนแนวนอน', await noHScroll(s));
  await shot(s, 'glass-home');
  await s.goto(B + '/clips'); await s.waitForSelector('.ph-crow');
  check('คลิปทั้งหมด: แถวคลิปเป็นกระจก', await blur(s, '.ph-crow'));
  await s.goto(B + '/watch/3'); await waitPlayer(s);
  check('ดูคลิป: แถบควบคุมเป็นกระจก + ไม่เลื่อนแนวนอน', await blur(s, '.ph-player__bar') && await noHScroll(s));
  await shot(s, 'glass-watch');
  const a = await admin(b, 'iPhone 13'); await a.waitForSelector('.ph-hero');
  check('หลังบ้าน: การ์ดสรุป + เมนูเป็นกระจก', await blur(a, '.ph-hero') && await blur(a, '.ph-adminnav__link'));
  check('หลังบ้าน iPhone: ไม่เลื่อนแนวนอน', await noHScroll(a));
  await shot(a, 'glass-admin');
  const pad = await student(b, '0860000002', 'iPad (gen 7)');
  const bar = await pad.locator('.ph-tabbar').boundingBox();
  check('iPad: เมนูข้างยังอยู่ซ้าย และเป็นกระจก', bar.x < 40 && bar.height > bar.width && await blur(pad, '.ph-tabbar'));
  await shot(pad, 'glass-ipad');
  const login = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await login.goto(B + '/login'); await login.waitForSelector('#phone');
  check('หน้าเข้าสู่ระบบ: การ์ดเป็นกระจก', await blur(login, '.ph-card'));
});
