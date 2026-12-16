import { Hono } from "hono";
import {
  DOC_TITLE_MAX,
  isDocKind,
  isOneDriveUrl,
  isCourseDocTarget,
  type CourseDoc,
  parseYouTubeId,
  TITLE_MAX,
  type AdminChapter,
  type AdminContent,
  type AdminVideo,
} from "../../shared/content";
import { isCourse, type Course } from "../../shared/validate";
import { requireAdmin, type AdminVars } from "../lib/adminSession";
import { DOC_COLUMNS, DOC_ORDER, toDocInfo, type DocRow } from "../lib/documents";
import {
  MARK_TITLE_MAX,
  QUIZ_BODY_MAX,
  QUIZ_CHOICE_MAX,
  QUIZ_EXPLAIN_MAX,
  QUIZ_MAX_QUESTIONS,
  type QuizStats,
} from "../../shared/engagement";
import { QUIZ_COLUMNS, QUIZ_ORDER, toQuestion } from "./engagement";

// หลังบ้าน: บทและคลิป
export const adminContent = new Hono<{ Bindings: Env; Variables: AdminVars }>();

adminContent.use("/admin/content", requireAdmin);
adminContent.use("/admin/chapters", requireAdmin);
adminContent.use("/admin/chapters/*", requireAdmin);
adminContent.use("/admin/videos", requireAdmin);
adminContent.use("/admin/videos/*", requireAdmin);
adminContent.use("/admin/documents/*", requireAdmin);
adminContent.use("/admin/course-docs", requireAdmin);
adminContent.use("/admin/marks/*", requireAdmin);
adminContent.use("/admin/quiz/*", requireAdmin);
adminContent.use("/admin/course-docs/*", requireAdmin);

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const v = await req.json().catch(() => null);
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}
const posInt = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const cleanTitle = (v: unknown): string | null => {
  const t = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  return t && t.length <= TITLE_MAX ? t : null;
};
const bad = (message: string) => ({ error: "validation", message });
export const COURSE_DOC_COLUMNS = "id, target, title, url";

async function loadContent(db: D1Database, course: Course): Promise<AdminContent> {
  const inCourse = "JOIN videos v ON v.id = x.video_id JOIN chapters c ON c.id = v.chapter_id WHERE c.course = ?1";
  // ผลครั้งแรกของแต่ละคน ต่อคลิป (ใช้ทำสถิติให้ครู)
  const firstAttempts = `WITH f AS (SELECT * FROM quiz_attempts WHERE id IN (
      SELECT MIN(x.id) FROM quiz_attempts x ${inCourse} GROUP BY x.student_id, x.video_id))`;
  const [ch, vi, docs, cdocs, marks, quiz, qsum, qwrong] = await db.batch([
    db.prepare("SELECT id, title FROM chapters WHERE course = ?1 ORDER BY sort_order, id").bind(course),
    db
      .prepare(
        `SELECT v.id, v.chapter_id, v.title, v.youtube_id, v.duration_sec FROM videos v
         JOIN chapters c ON c.id = v.chapter_id WHERE c.course = ?1 ORDER BY v.sort_order, v.id`,
      )
      .bind(course),
    db
      .prepare(
        `SELECT ${DOC_COLUMNS} FROM documents d JOIN videos v ON v.id = d.video_id
         JOIN chapters c ON c.id = v.chapter_id WHERE c.course = ?1 ORDER BY ${DOC_ORDER}`,
      )
      .bind(course),
    db.prepare(`SELECT ${COURSE_DOC_COLUMNS} FROM course_docs WHERE target IN ('all', ?1) ORDER BY id`).bind(course),
    db.prepare(`SELECT x.id, x.video_id, x.position_sec, x.title FROM video_marks x ${inCourse} ORDER BY x.position_sec, x.id`).bind(course),
    db
      .prepare(`SELECT x.video_id, ${QUIZ_COLUMNS.split(", ").map((k) => `x.${k}`).join(", ")} FROM quiz_questions x ${inCourse} ORDER BY ${QUIZ_ORDER.split(", ").map((k) => `x.${k}`).join(", ")}`)
      .bind(course),
    db.prepare(`${firstAttempts} SELECT video_id, COUNT(*) AS students, AVG(score) AS avg FROM f GROUP BY video_id`).bind(course),
    db
      .prepare(
        `${firstAttempts}
         SELECT q.id AS qid, COUNT(*) AS n, SUM(CASE WHEN CAST(j.value AS INTEGER) = q.answer THEN 0 ELSE 1 END) AS wrong
         FROM f, json_each(f.answers) j JOIN quiz_questions q ON q.id = CAST(j.key AS INTEGER) GROUP BY q.id`,
      )
      .bind(course),
  ]);
  const chapters: AdminChapter[] = (ch.results as { id: number; title: string }[]).map((c) => ({ ...c, videos: [] }));
  const byId = new Map(chapters.map((c) => [c.id, c]));
  const videos = new Map<number, AdminVideo>();
  for (const v of vi.results as { id: number; chapter_id: number; title: string; youtube_id: string; duration_sec: number | null }[]) {
    const video: AdminVideo = {
      id: v.id,
      title: v.title,
      youtubeId: v.youtube_id,
      durationSec: v.duration_sec,
      documents: [],
      marks: [],
      quiz: [],
      quizStats: { students: 0, avgFirst: null, total: 0, hardest: null },
    };
    videos.set(v.id, video);
    byId.get(v.chapter_id)?.videos.push(video);
  }
  for (const d of docs.results as DocRow[]) videos.get(d.video_id)?.documents.push(toDocInfo(d));
  for (const m of marks.results as { id: number; video_id: number; position_sec: number; title: string }[]) {
    videos.get(m.video_id)?.marks.push({ id: m.id, positionSec: m.position_sec, title: m.title });
  }
  for (const q of quiz.results as ({ video_id: number } & Parameters<typeof toQuestion>[0])[]) videos.get(q.video_id)?.quiz.push(toQuestion(q));
  const wrong = new Map((qwrong.results as { qid: number; n: number; wrong: number }[]).map((r) => [r.qid, r]));
  for (const r of qsum.results as { video_id: number; students: number; avg: number }[]) {
    const v = videos.get(r.video_id);
    if (!v) continue;
    let hardest: QuizStats["hardest"] = null;
    for (const q of v.quiz) {
      const w = wrong.get(q.id);
      if (!w || !w.n || !w.wrong) continue;
      const pct = Math.round((w.wrong / w.n) * 100);
      if (!hardest || pct > hardest.wrongPct) hardest = { questionId: q.id, wrongPct: pct };
    }
    v.quizStats = { students: r.students, avgFirst: Math.round(r.avg * 10) / 10, total: v.quiz.length, hardest };
  }
  for (const v of videos.values()) v.quizStats.total = v.quiz.length;
  return { course, chapters, courseDocs: cdocs.results as CourseDoc[] };
}

async function chapterCourse(db: D1Database, chapterId: number): Promise<Course | null> {
  const r = await db.prepare("SELECT course FROM chapters WHERE id = ?1").bind(chapterId).first<{ course: Course }>();
  return r?.course ?? null;
}

adminContent.get("/admin/content", async (c) => {
  const course = c.req.query("course") ?? "";
  if (!isCourse(course)) return c.json(bad("คอร์สไม่ถูกต้อง"), 400);
  return c.json(await loadContent(c.env.DB, course));
});

// ---------- บท ----------

adminContent.post("/admin/chapters", async (c) => {
  const b = await readJson(c.req.raw);
  const title = cleanTitle(b.title);
  if (typeof b.course !== "string" || !isCourse(b.course)) return c.json(bad("คอร์สไม่ถูกต้อง"), 400);
  if (!title) return c.json(bad("กรุณากรอกชื่อบท"), 400);
  await c.env.DB.prepare(
    `INSERT INTO chapters (course, title, sort_order)
     VALUES (?1, ?2, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM chapters WHERE course = ?1))`,
  )
    .bind(b.course, title)
    .run();
  return c.json(await loadContent(c.env.DB, b.course), 201);
});

// เรียงบทใหม่: ids = ลำดับใหม่ของบททั้งหมดในคอร์ส
adminContent.post("/admin/chapters/reorder", async (c) => {
  const b = await readJson(c.req.raw);
  if (typeof b.course !== "string" || !isCourse(b.course)) return c.json(bad("คอร์สไม่ถูกต้อง"), 400);
  const ids = Array.isArray(b.ids) ? b.ids.map(posInt) : [];
  if (!ids.length || ids.some((x) => x === null)) return c.json(bad("ลำดับไม่ถูกต้อง"), 400);
  await c.env.DB.batch(
    ids.map((id, i) => c.env.DB.prepare("UPDATE chapters SET sort_order = ?1 WHERE id = ?2 AND course = ?3").bind(i, id, b.course)),
  );
  return c.json(await loadContent(c.env.DB, b.course));
});

adminContent.post("/admin/chapters/:id", async (c) => {
  const id = posInt(c.req.param("id"));
  const title = cleanTitle((await readJson(c.req.raw)).title);
  if (!id || !title) return c.json(bad("กรุณากรอกชื่อบท"), 400);
  const course = await chapterCourse(c.env.DB, id);
  if (!course) return c.json({ error: "not_found" }, 404);
  await c.env.DB.prepare("UPDATE chapters SET title = ?1 WHERE id = ?2").bind(title, id).run();
  return c.json(await loadContent(c.env.DB, course));
});

// ลบบท = ลบคลิป ลิงก์เอกสาร และความคืบหน้าในบทนั้นด้วย (ON DELETE CASCADE)
adminContent.post("/admin/chapters/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id) return c.json(bad("ไม่พบบท"), 400);
  const course = await chapterCourse(c.env.DB, id);
  if (!course) return c.json({ error: "not_found" }, 404);
  await c.env.DB.prepare("DELETE FROM chapters WHERE id = ?1").bind(id).run();
  return c.json(await loadContent(c.env.DB, course));
});

// เรียงคลิปในบทใหม่
adminContent.post("/admin/chapters/:id/videos/reorder", async (c) => {
  const id = posInt(c.req.param("id"));
  const b = await readJson(c.req.raw);
  const ids = Array.isArray(b.ids) ? b.ids.map(posInt) : [];
  if (!id || !ids.length || ids.some((x) => x === null)) return c.json(bad("ลำดับไม่ถูกต้อง"), 400);
  const course = await chapterCourse(c.env.DB, id);
  if (!course) return c.json({ error: "not_found" }, 404);
  await c.env.DB.batch(
    ids.map((vid, i) => c.env.DB.prepare("UPDATE videos SET sort_order = ?1 WHERE id = ?2 AND chapter_id = ?3").bind(i, vid, id)),
  );
  return c.json(await loadContent(c.env.DB, course));
});

// ---------- คลิป ----------

adminContent.post("/admin/videos", async (c) => {
  const b = await readJson(c.req.raw);
  const chapterId = posInt(b.chapterId);
  const title = cleanTitle(b.title);
  const youtubeId = typeof b.youtube === "string" ? parseYouTubeId(b.youtube) : null;
  if (!chapterId) return c.json(bad("ไม่พบบท"), 400);
  if (!title) return c.json(bad("กรุณากรอกชื่อคลิป"), 400);
  if (!youtubeId) return c.json(bad("ลิงก์ YouTube ไม่ถูกต้อง"), 400);
  const course = await chapterCourse(c.env.DB, chapterId);
  if (!course) return c.json({ error: "not_found" }, 404);
  await c.env.DB.prepare(
    `INSERT INTO videos (chapter_id, title, youtube_id, created_at, sort_order)
     VALUES (?1, ?2, ?3, unixepoch(), (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM videos WHERE chapter_id = ?1))`,
  )
    .bind(chapterId, title, youtubeId)
    .run();
  return c.json(await loadContent(c.env.DB, course), 201);
});

adminContent.post("/admin/videos/:id", async (c) => {
  const id = posInt(c.req.param("id"));
  const b = await readJson(c.req.raw);
  const title = cleanTitle(b.title);
  const youtubeId = typeof b.youtube === "string" ? parseYouTubeId(b.youtube) : null;
  if (!id) return c.json(bad("ไม่พบคลิป"), 400);
  if (!title) return c.json(bad("กรุณากรอกชื่อคลิป"), 400);
  if (!youtubeId) return c.json(bad("ลิงก์ YouTube ไม่ถูกต้อง"), 400);
  const row = await c.env.DB.prepare(
    `UPDATE videos SET title = ?1,
       duration_sec = CASE WHEN youtube_id = ?2 THEN duration_sec ELSE NULL END,
       youtube_id = ?2
     WHERE id = ?3 RETURNING chapter_id`,
  )
    .bind(title, youtubeId, id)
    .first<{ chapter_id: number }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await loadContent(c.env.DB, (await chapterCourse(c.env.DB, row.chapter_id))!));
});

adminContent.post("/admin/videos/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id) return c.json(bad("ไม่พบคลิป"), 400);
  const row = await c.env.DB.prepare("DELETE FROM videos WHERE id = ?1 RETURNING chapter_id").bind(id).first<{ chapter_id: number }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await loadContent(c.env.DB, (await chapterCourse(c.env.DB, row.chapter_id))!));
});

// ---------- เอกสาร (ลิงก์ OneDrive) ----------

// เพิ่มลิงก์เอกสารให้คลิป: { kind, title, url }
adminContent.post("/admin/videos/:id/documents", async (c) => {
  const id = posInt(c.req.param("id"));
  const b = await readJson(c.req.raw);
  const title = typeof b.title === "string" ? b.title.trim().replace(/\s+/g, " ") : "";
  const url = typeof b.url === "string" ? b.url.trim() : "";
  if (!id) return c.json(bad("ไม่พบคลิป"), 400);
  if (!isDocKind(b.kind)) return c.json(bad("กรุณาเลือกประเภทเอกสาร"), 400);
  if (!title) return c.json(bad("กรุณาตั้งชื่อเอกสาร"), 400);
  if (title.length > DOC_TITLE_MAX) return c.json(bad("ชื่อเอกสารยาวเกินไป"), 400);
  if (!isOneDriveUrl(url) || url.length > 2000) return c.json(bad("ต้องเป็นลิงก์ OneDrive (https://1drv.ms/… หรือ onedrive.live.com)"), 400);
  const v = await c.env.DB.prepare("SELECT chapter_id FROM videos WHERE id = ?1").bind(id).first<{ chapter_id: number }>();
  if (!v) return c.json({ error: "not_found" }, 404);
  await c.env.DB.prepare("INSERT INTO documents (video_id, kind, title, url) VALUES (?1, ?2, ?3, ?4)")
    .bind(id, b.kind, title, url)
    .run();
  return c.json(await loadContent(c.env.DB, (await chapterCourse(c.env.DB, v.chapter_id))!), 201);
});

adminContent.post("/admin/documents/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id) return c.json(bad("ไม่พบเอกสาร"), 400);
  const row = await c.env.DB.prepare(
    "DELETE FROM documents WHERE id = ?1 RETURNING (SELECT chapter_id FROM videos WHERE videos.id = documents.video_id) AS chapter_id",
  )
    .bind(id)
    .first<{ chapter_id: number }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await loadContent(c.env.DB, (await chapterCourse(c.env.DB, row.chapter_id))!));
});

// ---------- เอกสารเรียนของคอร์ส (ไม่ผูกกับคลิป) ----------
// body.course = แท็บคอร์สที่ครูเปิดอยู่ (คืนเนื้อหาของคอร์สนั้นกลับไป)

adminContent.post("/admin/course-docs", async (c) => {
  const b = await readJson(c.req.raw);
  const title = typeof b.title === "string" ? b.title.trim().replace(/\s+/g, " ") : "";
  const url = typeof b.url === "string" ? b.url.trim() : "";
  if (!isCourse(String(b.course ?? "")) || !isCourseDocTarget(b.target)) return c.json(bad("ข้อมูลไม่ถูกต้อง"), 400);
  if (!title) return c.json(bad("กรุณาตั้งชื่อเอกสาร"), 400);
  if (title.length > DOC_TITLE_MAX) return c.json(bad("ชื่อเอกสารยาวเกินไป"), 400);
  if (!isOneDriveUrl(url) || url.length > 2000) return c.json(bad("ต้องเป็นลิงก์ OneDrive (https://1drv.ms/… หรือ onedrive.live.com)"), 400);
  await c.env.DB.prepare("INSERT INTO course_docs (target, title, url) VALUES (?1, ?2, ?3)").bind(b.target, title, url).run();
  return c.json(await loadContent(c.env.DB, b.course as Course));
});

adminContent.post("/admin/course-docs/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  const b = await readJson(c.req.raw);
  if (!id || !isCourse(String(b.course ?? ""))) return c.json(bad("ข้อมูลไม่ถูกต้อง"), 400);
  await c.env.DB.prepare("DELETE FROM course_docs WHERE id = ?1").bind(id).run();
  return c.json(await loadContent(c.env.DB, b.course as Course));
});

// ---------- สารบัญคลิป ----------

const MARKS_PER_VIDEO = 50;
async function videoCourse(db: D1Database, videoId: number): Promise<Course | null> {
  const r = await db
    .prepare("SELECT c.course FROM videos v JOIN chapters c ON c.id = v.chapter_id WHERE v.id = ?1")
    .bind(videoId)
    .first<{ course: Course }>();
  return r?.course ?? null;
}

adminContent.post("/admin/videos/:id/marks", async (c) => {
  const id = posInt(c.req.param("id"));
  const b = await readJson(c.req.raw);
  const pos = Number(b.positionSec);
  const title = typeof b.title === "string" ? b.title.trim().replace(/\s+/g, " ") : "";
  if (!id) return c.json(bad("ไม่พบคลิป"), 400);
  if (!Number.isInteger(pos) || pos < 0 || pos >= 24 * 3600) return c.json(bad("เวลาไม่ถูกต้อง (เช่น 12:40)"), 400);
  if (!title) return c.json(bad("กรุณาตั้งชื่อช่วง"), 400);
  if (title.length > MARK_TITLE_MAX) return c.json(bad("ชื่อช่วงยาวเกินไป"), 400);
  const course = await videoCourse(c.env.DB, id);
  if (!course) return c.json({ error: "not_found" }, 404);
  const r = await c.env.DB.prepare(
    "INSERT INTO video_marks (video_id, position_sec, title) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM video_marks WHERE video_id = ?1) < ?4",
  )
    .bind(id, pos, title, MARKS_PER_VIDEO)
    .run();
  if (!r.meta.changes) return c.json(bad(`ใส่สารบัญได้ไม่เกิน ${MARKS_PER_VIDEO} ช่วงต่อคลิป`), 400);
  return c.json(await loadContent(c.env.DB, course));
});

adminContent.post("/admin/marks/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id) return c.json(bad("ไม่พบสารบัญ"), 400);
  const row = await c.env.DB.prepare("DELETE FROM video_marks WHERE id = ?1 RETURNING video_id").bind(id).first<{ video_id: number }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await loadContent(c.env.DB, (await videoCourse(c.env.DB, row.video_id))!));
});

// ---------- แบบทดสอบท้ายคลิป ----------

/** เพิ่มข้อใหม่ (ไม่มี id) หรือแก้ข้อเดิม (มี id) */
adminContent.post("/admin/videos/:id/quiz", async (c) => {
  const id = posInt(c.req.param("id"));
  const b = await readJson(c.req.raw);
  const body = typeof b.body === "string" ? b.body.trim().replace(/\r\n/g, "\n") : "";
  const explain = typeof b.explain === "string" ? b.explain.trim().replace(/\r\n/g, "\n") : "";
  const choices = Array.isArray(b.choices) ? b.choices.map((x) => (typeof x === "string" ? x.trim() : "")) : [];
  const answer = Number(b.answer);
  const qid = b.id === undefined || b.id === null ? null : posInt(b.id);
  if (!id) return c.json(bad("ไม่พบคลิป"), 400);
  if (!body) return c.json(bad("กรุณาพิมพ์คำถาม"), 400);
  if (body.length > QUIZ_BODY_MAX) return c.json(bad("คำถามยาวเกินไป"), 400);
  if (choices.length !== 4 || choices.some((x) => !x)) return c.json(bad("กรุณาใส่ตัวเลือกให้ครบ 4 ข้อ"), 400);
  if (choices.some((x) => x.length > QUIZ_CHOICE_MAX)) return c.json(bad("ตัวเลือกยาวเกินไป"), 400);
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return c.json(bad("กรุณาเลือกข้อที่ถูก"), 400);
  if (explain.length > QUIZ_EXPLAIN_MAX) return c.json(bad("คำอธิบายยาวเกินไป"), 400);
  if (b.id !== undefined && b.id !== null && !qid) return c.json(bad("ไม่พบข้อสอบ"), 400);
  const course = await videoCourse(c.env.DB, id);
  if (!course) return c.json({ error: "not_found" }, 404);
  const db = c.env.DB;
  const r = qid
    ? await db
        .prepare("UPDATE quiz_questions SET body = ?1, choices = ?2, answer = ?3, explain = ?4 WHERE id = ?5 AND video_id = ?6")
        .bind(body, JSON.stringify(choices), answer, explain, qid, id)
        .run()
    : await db
        .prepare(
          `INSERT INTO quiz_questions (video_id, sort_order, body, choices, answer, explain)
           SELECT ?1, COALESCE((SELECT MAX(sort_order) FROM quiz_questions WHERE video_id = ?1), -1) + 1, ?2, ?3, ?4, ?5
           WHERE (SELECT COUNT(*) FROM quiz_questions WHERE video_id = ?1) < ?6`,
        )
        .bind(id, body, JSON.stringify(choices), answer, explain, QUIZ_MAX_QUESTIONS)
        .run();
  if (!r.meta.changes) return c.json(bad(qid ? "ไม่พบข้อสอบ" : `ใส่ข้อสอบได้ไม่เกิน ${QUIZ_MAX_QUESTIONS} ข้อต่อคลิป`), qid ? 404 : 400);
  return c.json(await loadContent(db, course));
});

adminContent.post("/admin/quiz/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id) return c.json(bad("ไม่พบข้อสอบ"), 400);
  const row = await c.env.DB.prepare("DELETE FROM quiz_questions WHERE id = ?1 RETURNING video_id").bind(id).first<{ video_id: number }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await loadContent(c.env.DB, (await videoCourse(c.env.DB, row.video_id))!));
});
