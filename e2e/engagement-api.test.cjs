// API ของฟีเจอร์ใหม่: สารบัญคลิป, แบบทดสอบ, โน้ต, ไฟเรียนต่อเนื่อง, เหรียญ, เกียรติบัตร, สำรองข้อมูล
const { check, sql, sid, thDay, student, admin, api, run } = require('./lib.cjs');

run(async (b) => {
  const a = await admin(b);
  const s = await student(b, '0860000001'); const me = sid('0860000001');
  const s3 = await student(b, '0860000003'); // ม.4 (ไม่มีคลิป)

  // ---------- สารบัญคลิป ----------
  let c = (await api(a, '/admin/videos/3/marks', { positionSec: 320, title: 'ตัวอย่างข้อ 1' })).body;
  await api(a, '/admin/videos/3/marks', { positionSec: 0, title: 'นิยาม' });
  c = (await api(a, '/admin/content?course=m12')).body;
  const v3 = c.chapters.flatMap((x) => x.videos).find((v) => v.id === 3);
  check(`ครูเพิ่มสารบัญ เรียงตามเวลา (${JSON.stringify(v3.marks)})`, v3.marks.length === 2 && v3.marks[0].positionSec === 0 && v3.marks[1].title === 'ตัวอย่างข้อ 1');
  check('สารบัญเวลาไม่ถูกต้อง → 400', (await api(a, '/admin/videos/3/marks', { positionSec: -5, title: 'x' })).status === 400);
  check('สารบัญไม่มีชื่อ → 400', (await api(a, '/admin/videos/3/marks', { positionSec: 10, title: ' ' })).status === 400);
  let w = (await api(s, '/videos/3')).body;
  check(`นักเรียนเห็นสารบัญในข้อมูลคลิป (${JSON.stringify(w.marks)})`, w.marks.length === 2 && w.marks[1].positionSec === 320);
  await api(a, `/admin/marks/${v3.marks[0].id}/delete`, {});
  check('ครูลบสารบัญได้', (await api(s, '/videos/3')).body.marks.length === 1);

  // ---------- แบบทดสอบ ----------
  check('ยังไม่มีข้อสอบ → quiz.count = 0', w.quiz.count === 0 && w.quiz.best === null);
  const qa = { body: 'มวล 2 kg แรงลัพธ์ 10 N ความเร่งเท่าใด', choices: ['20', '0.2', '5', '12'], answer: 2, explain: 'a = F/m ดูที่ 5:20' };
  await api(a, '/admin/videos/3/quiz', qa);
  await api(a, '/admin/videos/3/quiz', { body: 'หน่วยของแรง', choices: ['N', 'J', 'W', 'Pa'], answer: 0, explain: '' });
  check('ข้อสอบต้องมี 4 ตัวเลือก', (await api(a, '/admin/videos/3/quiz', { body: 'x', choices: ['a', 'b'], answer: 0 })).status === 400);
  check('คำตอบต้องอยู่ 0–3', (await api(a, '/admin/videos/3/quiz', { body: 'x', choices: ['a', 'b', 'c', 'd'], answer: 4 })).status === 400);
  c = (await api(a, '/admin/content?course=m12')).body;
  let quiz = c.chapters.flatMap((x) => x.videos).find((v) => v.id === 3).quiz;
  check(`ครูเห็นข้อสอบ 2 ข้อ (${quiz.length})`, quiz.length === 2 && quiz[0].answer === 2);
  const edit = await api(a, '/admin/videos/3/quiz', { ...qa, id: quiz[1].id, body: 'หน่วยของแรงคือ' });
  check('ครูแก้ข้อสอบได้', edit.status === 200 && edit.body.chapters.flatMap((x) => x.videos).find((v) => v.id === 3).quiz[1].body === 'หน่วยของแรงคือ');
  // แก้กลับเป็นข้อเดิม
  await api(a, '/admin/videos/3/quiz', { id: quiz[1].id, body: 'หน่วยของแรง', choices: ['N', 'J', 'W', 'Pa'], answer: 0, explain: '' });
  w = (await api(s, '/videos/3')).body;
  check(`นักเรียนเห็นว่ามีข้อสอบ 2 ข้อ (${JSON.stringify(w.quiz)})`, w.quiz.count === 2 && w.quiz.best === null);
  const qz = (await api(s, '/videos/3/quiz')).body;
  check('ดึงข้อสอบ: คำถาม + ตัวเลือก + คำอธิบาย', qz.questions.length === 2 && qz.questions[0].choices.length === 4 && qz.questions[0].explain.includes('a = F/m'));
  const [q1, q2] = qz.questions.map((x) => x.id);
  let at = (await api(s, '/videos/3/quiz/attempts', { answers: { [q1]: 1, [q2]: 0 } })).body;
  check(`ส่งคำตอบ: คะแนนคิดที่เซิร์ฟเวอร์ 1/2 (${JSON.stringify(at)})`, at.score === 1 && at.total === 2 && at.best === 1);
  at = (await api(s, '/videos/3/quiz/attempts', { answers: { [q1]: 2, [q2]: 0 } })).body;
  check('ทำซ้ำได้ คะแนนสูงสุดเป็น 2', at.score === 2 && at.best === 2);
  at = (await api(s, '/videos/3/quiz/attempts', { answers: { [q1]: 0 } })).body;
  check('ตอบไม่ครบ = ข้อที่ไม่ตอบนับผิด, คะแนนสูงสุดยังเป็น 2', at.score === 0 && at.best === 2);
  check('ข้อมูลคลิปบอกคะแนนสูงสุด', (await api(s, '/videos/3')).body.quiz.best === 2);
  check('คลิปของคอร์สอื่น → 404', (await api(s3, '/videos/3/quiz')).status === 404 && (await api(s3, '/videos/3/quiz/attempts', { answers: {} })).status === 404);
  const s2 = await student(b, '0860000002');
  await api(s2, '/videos/3/quiz/attempts', { answers: { [q1]: 3, [q2]: 0 } });
  c = (await api(a, '/admin/content?course=m12')).body;
  const st = c.chapters.flatMap((x) => x.videos).find((v) => v.id === 3).quizStats;
  check(`สถิติครู: ทำแล้ว 2 คน, เฉลี่ยครั้งแรก 1/2, ข้อ 1 ผิดบ่อย 100% (${JSON.stringify(st)})`, st.students === 2 && st.avgFirst === 1 && st.total === 2 && st.hardest.questionId === q1 && st.hardest.wrongPct === 100);
  await api(a, `/admin/quiz/${q2}/delete`, {});
  check('ครูลบข้อสอบได้', (await api(s, '/videos/3')).body.quiz.count === 1);

  // ---------- โน้ต ----------
  let n = (await api(s, '/videos/3/notes', { body: 'ΣF = ma ใช้ได้เมื่อมวลคงที่', positionSec: 320 })).body;
  check(`จดโน้ตได้ (${JSON.stringify(n.notes)})`, n.notes.length === 1 && n.notes[0].positionSec === 320);
  check('โน้ตว่าง → 400', (await api(s, '/videos/3/notes', { body: '  ', positionSec: null })).status === 400);
  check('โน้ตยาวเกิน 1000 → 400', (await api(s, '/videos/3/notes', { body: 'ก'.repeat(1001), positionSec: null })).status === 400);
  check('เพื่อนไม่เห็นโน้ตของเรา', (await api(s2, '/videos/3/notes')).body.notes.length === 0);
  const nid = n.notes[0].id;
  check('เพื่อนลบโน้ตของเราไม่ได้', (await api(s2, `/notes/${nid}/delete`, {})).status === 404 && sql('SELECT COUNT(*) n FROM notes')[0].n === 1);

  // ---------- ไฟเรียนต่อเนื่อง ----------
  sql(`UPDATE students SET streak_days = 2, streak_last_day = '${thDay(1)}' WHERE id = ${me}`);
  await api(s, '/videos/1/progress', { position: 30, delta: 20, duration: 300 });
  await api(s, '/videos/1/progress', { position: 50, delta: 20, duration: 300 });
  let h = (await api(s, '/home')).body;
  check(`เรียนต่อจากเมื่อวาน → ไฟ 3 วัน (นับวันละครั้ง) (${JSON.stringify(h.streak)})`, h.streak.days === 3);
  check('จุด 7 วัน: วันนี้ติด', h.streak.week.length === 7 && h.streak.week[6].day === thDay(0) && h.streak.week[6].on === true);
  sql(`UPDATE students SET streak_days = 9, streak_last_day = '${thDay(3)}' WHERE id = ${me}`);
  check('ขาดเรียนเกิน 1 วัน → ไฟดับ (0)', (await api(s, '/home')).body.streak.days === 0);
  await api(s, '/videos/1/progress', { position: 60, delta: 10, duration: 300 });
  check('กลับมาเรียน → เริ่มนับใหม่ 1', (await api(s, '/home')).body.streak.days === 1);

  // ---------- เหรียญ / เกียรติบัตร ----------
  h = (await api(s, '/home')).body;
  const earned = h.badges.filter((x) => x.earned).map((x) => x.key);
  check(`มีเหรียญ 8 แบบ (${h.badges.length})`, h.badges.length === 8);
  check(`ได้เหรียญ ไฟลุก 3 วัน, นักจด (${earned})`, earned.includes('streak3') && earned.includes('noter') && !earned.includes('streak7'));
  check('ยังไม่ได้ ก้าวแรก (ยังไม่ดูจบคลิปไหน)', !earned.includes('first_clip'));
  sql(`INSERT INTO progress (student_id, video_id, last_position_sec, max_position_sec, watch_seconds, last_watched_at) VALUES (${me},2,295,295,300,unixepoch()) ON CONFLICT (student_id, video_id) DO UPDATE SET max_position_sec = 295`);
  sql(`UPDATE progress SET max_position_sec = 295 WHERE student_id = ${me} AND video_id = 1`);
  await api(s, '/videos/3/questions', { body: 'ถามหน่อยครับ', positionSec: null });
  h = (await api(s, '/home')).body;
  const e2 = h.badges.filter((x) => x.earned).map((x) => x.key);
  check(`ดูจบบทที่ 1 → ก้าวแรก + จบบทแรก + นักถาม (${e2})`, ['first_clip', 'first_chapter', 'asker'].every((k) => e2.includes(k)));
  check(`แถบเกียรติบัตรใหม่: บทที่ 1 (${JSON.stringify(h.newCert)})`, h.newCert && h.newCert.title === 'การเคลื่อนที่' && h.newCert.key === 'cert:chapter:1');
  let aw = (await api(s, '/awards')).body;
  const ch1 = aw.certificates.find((x) => x.key === 'cert:chapter:1'); const ch2 = aw.certificates.find((x) => x.key === 'cert:chapter:2'); const crs = aw.certificates.find((x) => x.kind === 'course');
  check(`รายการเกียรติบัตร: บท 1 ได้แล้ว, บท 2 ยัง (0/2), จบคอร์ส ยัง (2/4) (${JSON.stringify(aw.certificates)})`, ch1.earnedAt > 0 && ch2.earnedAt === null && ch2.done === 0 && ch2.total === 2 && crs.earnedAt === null && crs.done === 2 && crs.total === 4);
  check(`เกียรติบัตรบอกเลขบทตามลำดับในคอร์ส (บท 1 = 1, กฎของนิวตัน = 3) (${ch1.chapterNo}, ${ch2.chapterNo})`, ch1.chapterNo === 1 && ch2.chapterNo === 3);
  check('บทที่ไม่มีคลิปไม่มีเกียรติบัตร', !aw.certificates.some((x) => x.title === 'บทว่าง'));
  sql(`INSERT INTO quiz_attempts (student_id, video_id, score, total, answers) VALUES (${me}, 3, 1, 1, '{}')`);
  sql(`INSERT INTO progress (student_id, video_id, last_position_sec, max_position_sec, watch_seconds, last_watched_at) VALUES (${me},3,295,295,300,unixepoch()),(${me},4,295,295,300,unixepoch()) ON CONFLICT (student_id, video_id) DO UPDATE SET max_position_sec = 295`);
  aw = (await api(s, '/awards')).body;
  const e3 = aw.badges.filter((x) => x.earned).map((x) => x.key);
  check(`จบทั้งคอร์ส → เกียรติบัตรคอร์ส + เหรียญจบคอร์ส + คะแนนเต็ม (${e3})`, aw.certificates.find((x) => x.kind === 'course').earnedAt > 0 && e3.includes('course_done') && e3.includes('perfect'));
  sql('INSERT INTO videos (id, chapter_id, title, youtube_id, duration_sec, sort_order) VALUES (5,1,\'คลิปใหม่\',\'AAAAAAAAAA5\',300,9)');
  aw = (await api(s, '/awards')).body;
  check('ครูเพิ่มคลิปภายหลัง เกียรติบัตรที่ได้แล้วไม่หาย', aw.certificates.find((x) => x.key === 'cert:chapter:1').earnedAt > 0);
  check('นักเรียน ม.4 (ไม่มีคลิป) เรียก /awards ได้ ไม่มีเกียรติบัตร', (await api(s3, '/awards')).body.certificates.length === 0);

  // ---------- สำรองข้อมูล ----------
  const bk = (await api(a, '/admin/backup/json')).body;
  check(`ไฟล์สำรองเวอร์ชัน 7 มีตารางใหม่ครบ (${bk.version})`, bk.version === 7 && ['video_marks', 'quiz_questions', 'quiz_attempts', 'notes', 'student_awards'].every((t) => Array.isArray(bk.tables[t]) && bk.tables[t].length > 0));
  check('ไฟล์สำรองมีไฟเรียนต่อเนื่อง', 'streak_days' in bk.tables.students[0]);
  sql('DELETE FROM notes; DELETE FROM quiz_attempts; DELETE FROM student_awards; DELETE FROM quiz_questions; DELETE FROM video_marks');
  const rs = await api(a, '/admin/restore', bk);
  check(`กู้คืนแล้วข้อมูลใหม่กลับมาครบ (${rs.status})`, rs.status === 200 && sql('SELECT (SELECT COUNT(*) FROM notes)+(SELECT COUNT(*) FROM quiz_attempts)+(SELECT COUNT(*) FROM student_awards)+(SELECT COUNT(*) FROM quiz_questions)+(SELECT COUNT(*) FROM video_marks) n')[0].n === bk.tables.notes.length + bk.tables.quiz_attempts.length + bk.tables.student_awards.length + bk.tables.quiz_questions.length + bk.tables.video_marks.length);
  const v6 = JSON.parse(JSON.stringify(bk)); v6.version = 6;
  for (const t of ['video_marks', 'quiz_questions', 'quiz_attempts', 'notes', 'student_awards']) delete v6.tables[t];
  v6.tables.students.forEach((x) => { delete x.streak_days; delete x.streak_last_day; });
  check('ไฟล์สำรองเวอร์ชัน 6 ยังกู้คืนได้', (await api(a, '/admin/restore', v6)).status === 200 && sql('SELECT MAX(streak_days) m FROM students')[0].m === 0);
  // ลบนักเรียน → ข้อมูลของคนนั้นหาย
  await api(a, '/admin/restore', bk);
  sql("DELETE FROM students WHERE student_phone='0860000001'");
  check('ลบนักเรียน → โน้ต/ผลสอบ/เหรียญของคนนั้นหายตาม', sql(`SELECT (SELECT COUNT(*) FROM notes WHERE student_id=${me})+(SELECT COUNT(*) FROM quiz_attempts WHERE student_id=${me})+(SELECT COUNT(*) FROM student_awards WHERE student_id=${me}) n`)[0].n === 0);
});
