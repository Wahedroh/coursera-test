// ชุดทดสอบของเดิม: กันไม่ให้ฟีเจอร์ที่มีอยู่แล้วพังเมื่อเพิ่มของใหม่
const { B, check, sql, sid, thDay, student, admin, api, shot, waitPlayer, run, context } = require('./lib.cjs');

run(async (b) => {
  // ---------- เข้าสู่ระบบ / สมัคร ----------
  const g = await (await context(b)).newPage();
  await g.goto(B + '/login'); await g.waitForSelector('#phone');
  check('หน้าเข้าสู่ระบบไม่มี Facebook', !/facebook/i.test(await g.textContent('main')));
  await g.fill('#phone', '0860000001'); await g.fill('#password', 'wrong'); await g.click('button[type=submit]');
  await g.waitForSelector('.ph-error');
  check('รหัสผิด → "เบอร์หรือรหัสผ่านไม่ถูกต้อง"', (await g.textContent('.ph-error')).includes('ไม่ถูกต้อง'));
  for (const u of ['/api/auth/facebook', '/api/admin/auth/facebook']) check(`${u} → 404`, (await g.request.get(B + u, { maxRedirects: 0 })).status() === 404);
  check('/api/home ต้องเข้าสู่ระบบ (401)', (await g.request.get(B + '/api/home')).status() === 401);

  const pend = await student(b, '0860000004');
  check('นักเรียนรอยืนยันเห็นหน้าสถานะ ไม่มีแถบเมนู', await pend.isVisible('.ph-status') && (await pend.locator('.ph-tabbar').count()) === 0);
  check('นักเรียนรอยืนยันเรียก /course ไม่ได้ (403)', (await api(pend, '/course')).status === 403);

  // ---------- หน้าแรก / คลิปทั้งหมด / ดูคลิป ----------
  const me = sid('0860000001');
  sql(`INSERT INTO progress (student_id, video_id, last_position_sec, max_position_sec, watch_seconds, last_watched_at) VALUES (${me},1,295,295,300,unixepoch()-300),(${me},2,295,295,300,unixepoch()-200),(${me},3,150,150,150,unixepoch()-100)`);
  const s = await student(b, '0860000001');
  await s.waitForSelector('.ph-hero');
  check('การ์ดเรียนต่อชี้คลิปที่ค้าง (กฎข้อที่ 1 50%)', (await s.textContent('.ph-hero')).includes('กฎข้อที่ 1') && (await s.textContent('.ph-hero')).includes('50%'));
  const kpi = await s.locator('.ph-kpi').allTextContents();
  check(`การ์ดตัวเลข ดูจบ 2/4 (${kpi[0]})`, kpi[0].includes('2') && kpi[0].includes('/4'));
  check('แถบเมนู 4 แท็บ', (await s.locator('.ph-tabbar a').count()) === 4);
  check('มีส่วน "คลิปใหม่"', (await s.textContent('main')).includes('คลิปใหม่'));
  await s.click('.ph-tabbar a:has-text("คลิปทั้งหมด")'); await s.waitForSelector('.ph-crow, .ph-chap-done');
  check('บทที่ดูจบครบย่อเป็นแถวเดียว', (await s.locator('.ph-chap-done').count()) === 1);
  check('คลิปค้างแสดง 50%', (await s.textContent('.ph-crow:has-text("กฎข้อที่ 1")')).includes('50%'));
  await s.click('.ph-crow:has-text("กฎข้อที่ 1")'); await waitPlayer(s);
  check('หน้าดูคลิปไม่มีแถบเมนู', (await s.locator('.ph-tabbar').count()) === 0);
  check('เล่นต่อจากจุดค้าง 2:30', (await s.textContent('.ph-player__time')).startsWith('2:30'));
  const pr = await api(s, '/videos/3/progress', { position: 200, delta: 30, duration: 300 });
  check(`บันทึกความคืบหน้าได้ (${pr.status})`, pr.status === 200 && sql(`SELECT last_position_sec p FROM progress WHERE student_id=${me} AND video_id=3`)[0].p === 200);
  check('บันทึกเวลาเรียนรายวัน', sql(`SELECT seconds FROM watch_daily WHERE student_id=${me} AND day='${thDay(0)}'`)[0].seconds === 30);
  await s.click('button:has-text("← กลับ")'); await s.waitForFunction(() => location.pathname === '/clips');
  check('ปุ่ม ← กลับ กลับหน้าคลิปทั้งหมด', true);
  check('คลิปของคอร์สอื่นเปิดไม่ได้ (404)', (await api(s, '/videos/999')).status === 404);

  // ---------- ถามครู ----------
  const q = await api(s, '/videos/3/questions', { body: 'ทำไมแรงลัพธ์เป็นศูนย์', positionSec: 154 });
  check(`ถามครูได้ (${q.status})`, q.status === 200);
  const a = await admin(b); await a.waitForSelector('.ph-adminnav__link:has-text("คำถาม") .ph-adminnav__count');
  check('เมนู "คำถาม" มีตัวเลข 1', (await a.textContent('.ph-adminnav__link:has-text("คำถาม")')).includes('1'));
  check('หน้าแรกหลังบ้าน = สรุป', (await a.textContent('.ph-adminbar')).includes('สรุป') && (await a.textContent('.ph-hero')).includes('ทำไมแรงลัพธ์เป็นศูนย์'));
  const qid = sql('SELECT id FROM questions')[0].id;
  await api(a, `/admin/questions/${qid}/answer`, { answer: 'เพราะกฎข้อที่ 1' });
  check('ครูตอบ → นักเรียนมีคำตอบใหม่', (await api(s, '/home')).body.alerts.newAnswers === 1);
  const mq = (await api(s, '/my-questions')).body.questions;
  check('คำถามของฉันเห็นคำตอบ', mq.length === 1 && mq[0].answer === 'เพราะกฎข้อที่ 1');

  // ---------- เอกสาร ----------
  const cd = await api(a, '/admin/course-docs', { course: 'm12', target: 'all', title: 'ตารางเรียน', url: 'https://1drv.ms/b/s!x' });
  check(`ครูเพิ่มเอกสารคอร์ส (${cd.status})`, cd.status === 200);
  const crs = (await api(s, '/course')).body;
  check('นักเรียนเห็นเอกสารคอร์ส', crs.courseDocs.length === 1);
  check('ลิงก์ที่ไม่ใช่ OneDrive ถูกปฏิเสธ', (await api(a, '/admin/course-docs', { course: 'm12', target: 'm12', title: 'x', url: 'https://example.com/a' })).status === 400);

  // ---------- สำรอง / กู้คืน ----------
  const bk = (await api(a, '/admin/backup/json')).body;
  check(`ไฟล์สำรองมีตารางครบ (เวอร์ชัน ${bk.version})`, bk.version >= 6 && bk.tables.students.length === 4 && bk.tables.questions.length === 1 && bk.tables.course_docs.length === 1);
  sql('DELETE FROM course_docs; DELETE FROM questions');
  const rs = await api(a, '/admin/restore', bk);
  check(`กู้คืนได้ข้อมูลกลับมา (${rs.status})`, rs.status === 200 && sql('SELECT COUNT(*) n FROM questions')[0].n === 1 && sql('SELECT COUNT(*) n FROM course_docs')[0].n === 1);
  const csv = await a.evaluate(async () => (await fetch('/api/admin/backup/students.csv')).text());
  check('CSV รายชื่อมีนักเรียนครบ', csv.split('\r\n').filter(Boolean).length === 5);

  // ---------- หน้าจอ ----------
  await a.goto(B + '/admin/login'); await a.waitForSelector('.ph-adminnav, #admin-password');
  const pad = await student(b, '0860000002', 'iPad (gen 7)');
  const bar = await pad.locator('.ph-tabbar').boundingBox();
  check('iPad: เมนูเป็นรายการด้านซ้าย', bar.x < 40 && bar.height > bar.width);
  await pad.goto(B + '/admin/login'); await pad.waitForSelector('.ph-footer__links');
  check('หน้าหลังบ้านมีลิงก์ "สำหรับนักเรียน"', (await pad.locator('.ph-footer__links a').allTextContents()).includes('สำหรับนักเรียน'));
  await shot(s, 'regression-student');
});
