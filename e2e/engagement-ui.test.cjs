// หน้าจอของฟีเจอร์ใหม่: ครูใส่สารบัญ/ข้อสอบ, นักเรียนใช้สารบัญ/แบบทดสอบ/โน้ต, ไฟ/เหรียญ/เกียรติบัตร
const { B, check, sql, sid, thDay, student, admin, api, shot, waitPlayer, run } = require('./lib.cjs');
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

run(async (b) => {
  // ---------- ครู: สารบัญ + แบบทดสอบ ----------
  const a = await admin(b);
  await a.goto(B + '/admin/content'); await a.waitForSelector('.ph-vrow:has-text("กฎข้อที่ 1")');
  const row = a.locator('.ph-vrow:has-text("กฎข้อที่ 1")');
  await row.locator('button:has-text("สารบัญ")').click(); await row.locator('.ph-marks-edit').waitFor();
  const addMark = async (t, title) => { await row.locator('[aria-label="เวลา"]').fill(t); await row.locator('[aria-label="ชื่อช่วง"]').fill(title); await row.locator('.ph-marks-edit button:has-text("เพิ่ม")').click(); };
  await addMark('0:00', 'นิยามแรงลัพธ์'); await row.locator('.ph-marks-edit li:has-text("นิยามแรงลัพธ์")').waitFor();
  await addMark('2:00', 'ตัวอย่างข้อ 1'); await row.locator('.ph-marks-edit li:has-text("ตัวอย่างข้อ 1")').waitFor();
  await addMark('12x', 'ผิด'); await row.locator('.ph-marks-edit .ph-error').waitFor();
  check(`เวลาผิดรูปแบบ → แจ้งเตือน (${await row.locator('.ph-marks-edit .ph-error').textContent()})`, (await row.locator('.ph-marks-edit .ph-error').textContent()).includes('เวลา'));
  check('ครูเพิ่มสารบัญ 2 ช่วง', (await row.locator('.ph-marks-edit li').count()) === 2);
  check('ปุ่มบอกจำนวนสารบัญ', (await row.locator('button:has-text("สารบัญ")').textContent()).includes('2'));
  await row.locator('button:has-text("แบบทดสอบ")').click(); await row.locator('.ph-quiz-edit').waitFor();
  const addQ = async (q, ch, ans, ex) => {
    await row.locator('.ph-quiz-edit [aria-label="คำถาม"]').fill(q);
    for (let i = 0; i < 4; i++) await row.locator(`.ph-quiz-edit [aria-label="ตัวเลือก ${i + 1}"]`).fill(ch[i]);
    await row.locator(`.ph-quiz-edit [aria-label="ข้อถูก ${ans + 1}"]`).check();
    await row.locator('.ph-quiz-edit [aria-label="คำอธิบาย"]').fill(ex);
    await row.locator('.ph-quiz-edit button:has-text("บันทึกข้อ")').click();
  };
  await addQ('มวล 2 kg แรงลัพธ์ 10 N ความเร่งเท่าใด', ['20 m/s²', '0.2 m/s²', '5 m/s²', '12 m/s²'], 2, 'a = ΣF/m = 5 m/s² ดูอีกครั้งที่ 2:00');
  await row.locator('.ph-quiz-edit li:has-text("มวล 2 kg")').waitFor();
  await addQ('หน่วยของแรงคือ', ['นิวตัน', 'จูล', 'วัตต์', 'ปาสคาล'], 0, '');
  await row.locator('.ph-quiz-edit li:has-text("หน่วยของแรง")').waitFor();
  check('ครูเพิ่มข้อสอบ 2 ข้อ', (await row.locator('.ph-quiz-edit li').count()) === 2 && (await row.locator('button:has-text("แบบทดสอบ")').textContent()).includes('2'));
  await row.locator('.ph-quiz-edit [aria-label="คำถาม"]').fill('ไม่มีตัวเลือก'); await row.locator('.ph-quiz-edit [aria-label="ตัวเลือก 1"]').fill('');
  await row.locator('.ph-quiz-edit button:has-text("บันทึกข้อ")').click(); await row.locator('.ph-quiz-edit .ph-error').waitFor();
  check('ตัวเลือกไม่ครบ → แจ้งเตือน', (await row.locator('.ph-quiz-edit .ph-error').textContent()).includes('ตัวเลือก'));
  await row.locator('.ph-quiz-edit li:has-text("หน่วยของแรง") button:has-text("แก้")').click();
  check('กดแก้ → ข้อมูลข้อเดิมขึ้นในฟอร์ม', (await row.locator('.ph-quiz-edit [aria-label="คำถาม"]').inputValue()) === 'หน่วยของแรงคือ' && await row.locator('.ph-quiz-edit [aria-label="ข้อถูก 1"]').isChecked());
  await row.locator('.ph-quiz-edit button:has-text("ยกเลิก")').click();
  await a.evaluate(() => document.fonts.ready); await row.screenshot({ path: require('path').join(require('./lib.cjs').OUT, 'ui-admin-row.png') });

  // ---------- นักเรียน: หน้าดูคลิป ----------
  const me = sid('0860000001');
  const s = await student(b, '0860000001');
  await s.goto(B + '/watch/3'); await waitPlayer(s);
  check(`แถบเวลามีขีดสารบัญ 2 ขีด (${await s.locator('.ph-mark').count()})`, (await s.locator('.ph-mark').count()) === 2);
  check('สารบัญคลิปแสดง 2 ช่วง', (await s.locator('.ph-toc__item').count()) === 2);
  await s.click('.ph-toc__item:has-text("ตัวอย่างข้อ 1")'); await s.waitForTimeout(800);
  check(`กดช่วง "ตัวอย่างข้อ 1" → คลิปไปที่ 2:00 (${await s.textContent('.ph-player__time')})`, (await s.textContent('.ph-player__time')).startsWith('2:00'));
  await s.waitForTimeout(1300);
  check('ช่วงที่กำลังดูถูกไฮไลต์', (await s.getAttribute('.ph-toc__item:has-text("ตัวอย่างข้อ 1")', 'class')).includes('is-now'));
  check('การ์ดแบบทดสอบบอก 2 ข้อ ยังไม่เคยทำ', (await s.textContent('.ph-quiz-cta')).includes('2 ข้อ') && (await s.textContent('.ph-quiz-cta')).includes('เริ่มทำ'));
  // โน้ต
  await s.fill('#note-text', 'ΣF = ma ใช้ได้เมื่อมวลคงที่'); await s.click('button:has-text("บันทึกโน้ต")');
  await s.waitForSelector('.ph-note-item');
  check('จดโน้ตพร้อมนาทีที่ดูอยู่ (2:0x)', (await s.textContent('.ph-note-item')).includes('2:0'));
  await s.uncheck('.ph-notes .ph-chip input'); await s.fill('#note-text', 'โน้ตไม่มีนาที'); await s.click('button:has-text("บันทึกโน้ต")');
  await s.waitForFunction(() => document.querySelectorAll('.ph-note-item').length === 2);
  check('จดโน้ตไม่แนบนาทีได้', sql(`SELECT COUNT(*) n FROM notes WHERE student_id=${me} AND position_sec IS NULL`)[0].n === 1);
  await s.locator('.ph-player__seek').fill('10'); await s.waitForTimeout(300);
  await s.click('.ph-note-item .ph-chipt'); await s.waitForTimeout(800);
  check(`กดนาทีในโน้ต → คลิปกระโดดไป (${await s.textContent('.ph-player__time')})`, (await s.textContent('.ph-player__time')).startsWith('2:0'));
  s.once('dialog', (d) => d.accept());
  await s.click('.ph-note-item:has-text("โน้ตไม่มีนาที") button:has-text("ลบ")');
  await s.waitForFunction(() => document.querySelectorAll('.ph-note-item').length === 1);
  check('ลบโน้ตได้', sql(`SELECT COUNT(*) n FROM notes WHERE student_id=${me}`)[0].n === 1);
  check('iPhone: หน้าดูคลิปไม่เลื่อนแนวนอน', await noHScroll(s));
  await shot(s, 'ui-watch', { fullPage: true });

  // ---------- แบบทดสอบ ----------
  await s.click('.ph-quiz-cta'); await s.waitForSelector('.ph-quiz');
  check(`เปิดหน้าแบบทดสอบ (${await s.evaluate(() => location.pathname)})`, await s.evaluate(() => location.pathname) === '/watch/3/quiz');
  check('ข้อ 1/2', (await s.textContent('.ph-quiz__top')).includes('1/2'));
  await s.click('.ph-opt:has-text("0.2 m/s²")');
  check('ตอบผิด: ข้อที่เลือกเป็นสีแดง ข้อถูกเป็นสีเขียว', (await s.getAttribute('.ph-opt:has-text("0.2 m/s²")', 'class')).includes('is-wrong') && (await s.getAttribute('.ph-opt:has-text("5 m/s²")', 'class')).includes('is-right'));
  check('เห็นคำอธิบาย', (await s.textContent('.ph-explain')).includes('a = ΣF/m'));
  check('ตอบแล้วเปลี่ยนคำตอบไม่ได้', await s.isDisabled('.ph-opt:has-text("20 m/s²")'));
  check('คำอธิบายมีนาที 2:00 กดได้', (await s.locator('.ph-explain .ph-chipt').count()) === 1);
  await shot(s, 'ui-quiz', { fullPage: true });
  await s.click('button:has-text("ข้อต่อไป")'); await s.click('.ph-opt:has-text("นิวตัน")');
  check('ตอบถูก: สีเขียว', (await s.getAttribute('.ph-opt:has-text("นิวตัน")', 'class')).includes('is-right'));
  await s.click('button:has-text("ดูผลคะแนน")'); await s.waitForSelector('.ph-score');
  check(`ผลคะแนน 1/2 (${await s.textContent('.ph-score')})`, (await s.textContent('.ph-score')).includes('1/2'));
  check('บันทึกผลที่เซิร์ฟเวอร์', sql(`SELECT score, total FROM quiz_attempts WHERE student_id=${me}`)[0].score === 1);
  await s.click('button:has-text("ทำอีกครั้ง")'); await s.waitForSelector('.ph-opt');
  await s.click('.ph-opt:has-text("5 m/s²")'); await s.click('button:has-text("ข้อต่อไป")'); await s.click('.ph-opt:has-text("นิวตัน")'); await s.click('button:has-text("ดูผลคะแนน")');
  await s.waitForSelector('.ph-score');
  check('ทำซ้ำได้คะแนนเต็ม 2/2', (await s.textContent('.ph-score')).includes('2/2'));
  await s.click('button:has-text("กลับไปที่คลิป")'); await waitPlayer(s);
  check('การ์ดแบบทดสอบบอกคะแนนสูงสุด 2/2', (await s.textContent('.ph-quiz-cta')).includes('2/2'));
  await s.goto(B + '/watch/3/quiz'); await s.waitForSelector('.ph-opt'); await s.click('.ph-opt >> nth=0');
  await s.click('.ph-explain .ph-chipt'); await waitPlayer(s); await s.waitForTimeout(400);
  check(`กดนาทีในคำอธิบาย → เปิดคลิปที่ 2:00 (${await s.evaluate(() => location.pathname + location.search)})`, (await s.evaluate(() => location.search)) === '?t=120' && (await s.textContent('.ph-player__time')).startsWith('2:00'));
  await s.goto(B + '/watch/1'); await waitPlayer(s);
  check('คลิปที่ไม่มีข้อสอบ ไม่มีการ์ดแบบทดสอบ และไม่มีสารบัญ', (await s.locator('.ph-quiz-cta').count()) === 0 && (await s.locator('.ph-toc').count()) === 0);
  await s.goto(B + '/watch/1/quiz'); await s.waitForSelector('.ph-empty, .ph-quiz');
  check('เปิดแบบทดสอบของคลิปที่ไม่มีข้อสอบ → แจ้งว่ายังไม่มี', (await s.textContent('main')).includes('ยังไม่มีแบบทดสอบ'));

  // ---------- หน้าแรก: ไฟ + เหรียญ + เกียรติบัตร ----------
  sql(`UPDATE students SET streak_days = 4, streak_last_day = '${thDay(0)}' WHERE id = ${me}; INSERT OR REPLACE INTO watch_daily (student_id, day, seconds) VALUES (${me}, '${thDay(0)}', 60), (${me}, '${thDay(1)}', 60), (${me}, '${thDay(2)}', 60), (${me}, '${thDay(3)}', 60)`);
  sql(`INSERT INTO progress (student_id, video_id, last_position_sec, max_position_sec, watch_seconds, last_watched_at) VALUES (${me},1,295,295,300,unixepoch()),(${me},2,295,295,300,unixepoch()) ON CONFLICT (student_id, video_id) DO UPDATE SET max_position_sec = 295`);
  await s.goto(B + '/'); await s.waitForSelector('.ph-streak');
  check(`ไฟเรียนต่อเนื่อง 4 วัน (${await s.textContent('.ph-streak')})`, (await s.textContent('.ph-streak')).includes('4'));
  check(`จุด 7 วัน ติด 4 จุด (${await s.locator('.ph-streak__d.is-on').count()})`, (await s.locator('.ph-streak__d').count()) === 7 && (await s.locator('.ph-streak__d.is-on').count()) === 4);
  check('เหรียญ 8 แบบ', (await s.locator('.ph-badges .ph-medal').count()) === 8);
  const earned = await s.locator('.ph-badges .ph-medal:not(.is-locked)').allTextContents();
  check(`ได้เหรียญ ก้าวแรก จบบทแรก คะแนนเต็ม ไฟลุก 3 วัน นักจด (${earned})`, ['ก้าวแรก', 'จบบทแรก', 'คะแนนเต็ม', 'ไฟลุก 3 วัน', 'นักจด'].every((t) => earned.some((e) => e.includes(t))));
  check(`มีแถบเกียรติบัตร "บทที่ 1 การเคลื่อนที่" (${await s.textContent('.ph-cert-banner')})`, (await s.textContent('.ph-cert-banner')).includes('บทที่ 1 การเคลื่อนที่'));
  check('iPhone: หน้าแรกไม่เลื่อนแนวนอน', await noHScroll(s));
  await shot(s, 'ui-home', { fullPage: true });
  await s.click('.ph-cert-banner button'); await s.waitForSelector('canvas.ph-cert-canvas');
  check(`เปิดเกียรติบัตร (${await s.evaluate(() => decodeURIComponent(location.pathname))})`, (await s.evaluate(() => decodeURIComponent(location.pathname))) === '/certificates/cert:chapter:1');
  await s.waitForFunction(() => document.querySelector('canvas.ph-cert-canvas').dataset.ready === '1');
  const cv = await s.evaluate(() => { const c = document.querySelector('canvas.ph-cert-canvas'); const d = c.getContext('2d').getImageData(800, 400, 1, 1).data; return { w: c.width, h: c.height, drawn: d[3] > 0 }; });
  check(`วาดเกียรติบัตร 1600×1131 (${JSON.stringify(cv)})`, cv.w === 1600 && cv.h === 1131 && cv.drawn);
  const btn = await s.$$eval('.ph-cert-actions button', (bs) => bs.map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.right, r.height]; }));
  check(`ปุ่มบันทึก/แชร์อยู่ในจอ สูงเท่ากัน (${JSON.stringify(btn)})`, btn.length === 2 && btn.every((x) => x[0] >= 0 && x[1] <= 390) && Math.abs(btn[0][2] - btn[1][2]) < 2);
  const dl = s.waitForEvent('download'); await s.click('button:has-text("บันทึกรูป")'); const file = await dl;
  check(`บันทึกเป็นรูป PNG (${file.suggestedFilename()})`, file.suggestedFilename().endsWith('.png'));
  await shot(s, 'ui-cert', { fullPage: true });
  await s.goto(B + '/account'); await s.click('button:has-text("เกียรติบัตรของฉัน")'); await s.waitForSelector('.ph-certs');
  const list = await s.locator('.ph-certs li').allTextContents();
  check(`รายการเกียรติบัตร: บท 1 ได้แล้ว, บท 2 + จบคอร์ส ยังล็อก (${list})`, list.length === 3 && list[0].includes('การเคลื่อนที่') && list.filter((t) => t.includes('🔒')).length === 2);
  await s.goto(B + '/certificates/cert:chapter:2'); await s.waitForSelector('main');
  await s.waitForFunction(() => /ยังไม่ได้รับ|ไม่พบ/.test(document.querySelector('main').textContent));
  check('เปิดเกียรติบัตรที่ยังไม่ได้ → แจ้งว่ายังไม่ได้รับ ไม่มีรูป', (await s.locator('canvas.ph-cert-canvas').count()) === 0);

  // ---------- ครู: สถิติแบบทดสอบ ----------
  await a.goto(B + '/admin/content'); await a.waitForSelector('.ph-vrow:has-text("กฎข้อที่ 1")');
  const r2 = a.locator('.ph-vrow:has-text("กฎข้อที่ 1")');
  await r2.locator('button:has-text("แบบทดสอบ")').click(); await r2.locator('.ph-quiz-stats').waitFor();
  check(`ครูเห็นสถิติ: ทำแล้ว 1 คน เฉลี่ยครั้งแรก 1/2 ข้อ 1 ผิดบ่อย (${await r2.locator('.ph-quiz-stats').textContent()})`, (await r2.locator('.ph-quiz-stats').textContent()).includes('1 คน') && (await r2.locator('.ph-quiz-stats').textContent()).includes('1/2') && (await r2.locator('.ph-quiz-stats').textContent()).includes('ข้อ 1'));

  // ---------- iPad ----------
  const pad = await student(b, '0860000002', 'iPad (gen 7)');
  await pad.goto(B + '/watch/3'); await waitPlayer(pad);
  check('iPad: หน้าดูคลิปไม่เลื่อนแนวนอน + มีสารบัญ', await noHScroll(pad) && (await pad.locator('.ph-toc__item').count()) === 2);
});
