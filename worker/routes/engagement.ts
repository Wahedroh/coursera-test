import { Hono } from "hono";
import { NOTE_MAX, NOTES_PER_CLIP, type Note, type NoteList, type QuizData, type QuizQuestion, type QuizResult } from "../../shared/engagement";
import type { Course } from "../../shared/validate";
import { syncAwards } from "../lib/awards";
import { requireApproved, type Vars } from "./learn";

// ฝั่งนักเรียน: แบบทดสอบท้ายคลิป, โน้ตส่วนตัว, เหรียญ/เกียรติบัตร (ต้องเป็นนักเรียนที่ครูยืนยันแล้ว)
export const engagement = new Hono<{ Bindings: Env; Variables: Vars }>();

engagement.use("/videos/:id/quiz", requireApproved);
engagement.use("/videos/:id/quiz/*", requireApproved);
engagement.use("/videos/:id/notes", requireApproved);
engagement.use("/notes/*", requireApproved);
engagement.use("/awards", requireApproved);

const posInt = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
/** คลิปนี้อยู่ในคอร์สของนักเรียนไหม */
const ownsVideo = (db: D1Database, id: number, course: Course) =>
  db.prepare("SELECT v.id FROM videos v JOIN chapters c ON c.id = v.chapter_id WHERE v.id = ?1 AND c.course = ?2").bind(id, course).first();

type QRow = { id: number; body: string; choices: string; answer: number; explain: string };
export const toQuestion = (r: QRow): QuizQuestion => ({ id: r.id, body: r.body, choices: JSON.parse(r.choices) as string[], answer: r.answer, explain: r.explain });
export const QUIZ_COLUMNS = "id, body, choices, answer, explain";
export const QUIZ_ORDER = "sort_order, id";

// ---------- แบบทดสอบ ----------

// แบบฝึก ไม่ใช่สอบจริง: ส่งเฉลยมาด้วยเพื่อให้ตอบแล้วเห็นทันที แต่คะแนนที่บันทึกคิดที่เซิร์ฟเวอร์
engagement.get("/videos/:id/quiz", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id || !(await ownsVideo(c.env.DB, id, c.get("course")))) return c.json({ error: "not_found" }, 404);
  const [qs, best] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT ${QUIZ_COLUMNS} FROM quiz_questions WHERE video_id = ?1 ORDER BY ${QUIZ_ORDER}`).bind(id),
    c.env.DB.prepare("SELECT MAX(score) AS best FROM quiz_attempts WHERE video_id = ?1 AND student_id = ?2").bind(id, c.get("studentId")),
  ]);
  const body: QuizData = {
    questions: (qs.results as QRow[]).map(toQuestion),
    best: (best.results[0] as { best: number | null }).best,
  };
  return c.json(body);
});

engagement.post("/videos/:id/quiz/attempts", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id || !(await ownsVideo(c.env.DB, id, c.get("course")))) return c.json({ error: "not_found" }, 404);
  const b = ((await c.req.json().catch(() => null)) ?? {}) as { answers?: unknown };
  const given = b.answers && typeof b.answers === "object" && !Array.isArray(b.answers) ? (b.answers as Record<string, unknown>) : {};
  const { results } = await c.env.DB.prepare("SELECT id, answer FROM quiz_questions WHERE video_id = ?1").bind(id).all<{ id: number; answer: number }>();
  if (!results.length) return c.json({ error: "validation", message: "คลิปนี้ยังไม่มีแบบทดสอบ" }, 400);
  // เก็บเฉพาะคำตอบของข้อในคลิปนี้ ที่เป็นตัวเลือก 0–3
  const answers: Record<string, number> = {};
  for (const q of results) {
    const v = given[String(q.id)];
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3) answers[q.id] = v;
  }
  const score = results.filter((q) => answers[q.id] === q.answer).length;
  const me = c.get("studentId");
  const [, best] = await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO quiz_attempts (student_id, video_id, score, total, answers) VALUES (?1, ?2, ?3, ?4, ?5)").bind(
      me,
      id,
      score,
      results.length,
      JSON.stringify(answers),
    ),
    c.env.DB.prepare("SELECT MAX(score) AS best FROM quiz_attempts WHERE video_id = ?1 AND student_id = ?2").bind(id, me),
  ]);
  const body: QuizResult = { score, total: results.length, best: (best.results[0] as { best: number }).best };
  return c.json(body);
});

// ---------- โน้ตส่วนตัว (เห็นเฉพาะเจ้าของ) ----------

const listNotes = async (db: D1Database, studentId: number, videoId: number): Promise<NoteList> => {
  const { results } = await db
    .prepare("SELECT id, position_sec, body, created_at FROM notes WHERE student_id = ?1 AND video_id = ?2 ORDER BY created_at DESC, id DESC")
    .bind(studentId, videoId)
    .all<{ id: number; position_sec: number | null; body: string; created_at: number }>();
  return { notes: results.map((r): Note => ({ id: r.id, positionSec: r.position_sec, body: r.body, createdAt: r.created_at })) };
};

engagement.get("/videos/:id/notes", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id || !(await ownsVideo(c.env.DB, id, c.get("course")))) return c.json({ error: "not_found" }, 404);
  return c.json(await listNotes(c.env.DB, c.get("studentId"), id));
});

engagement.post("/videos/:id/notes", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id || !(await ownsVideo(c.env.DB, id, c.get("course")))) return c.json({ error: "not_found" }, 404);
  const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const text = typeof b.body === "string" ? b.body.trim().replace(/\r\n/g, "\n") : "";
  const pos = b.positionSec === null || b.positionSec === undefined ? null : Number(b.positionSec);
  if (!text) return c.json({ error: "validation", message: "กรุณาพิมพ์โน้ต" }, 400);
  if (text.length > NOTE_MAX) return c.json({ error: "validation", message: `โน้ตยาวเกิน ${NOTE_MAX} ตัวอักษร` }, 400);
  if (pos !== null && !(Number.isFinite(pos) && pos >= 0 && pos < 24 * 3600)) return c.json({ error: "validation" }, 400);
  const me = c.get("studentId");
  const r = await c.env.DB.prepare(
    `INSERT INTO notes (student_id, video_id, position_sec, body)
     SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM notes WHERE student_id = ?1 AND video_id = ?2) < ?5`,
  )
    .bind(me, id, pos === null ? null : Math.floor(pos), text, NOTES_PER_CLIP)
    .run();
  if (!r.meta.changes) return c.json({ error: "limit", message: `จดโน้ตได้ไม่เกิน ${NOTES_PER_CLIP} รายการต่อคลิป` }, 400);
  return c.json(await listNotes(c.env.DB, me, id));
});

engagement.post("/notes/:id/delete", async (c) => {
  const id = posInt(c.req.param("id"));
  if (!id) return c.json({ error: "not_found" }, 404);
  const row = await c.env.DB.prepare("DELETE FROM notes WHERE id = ?1 AND student_id = ?2 RETURNING video_id")
    .bind(id, c.get("studentId"))
    .first<{ video_id: number }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await listNotes(c.env.DB, c.get("studentId"), row.video_id));
});

// ---------- เหรียญ / เกียรติบัตร ----------

engagement.get("/awards", async (c) => c.json(await syncAwards(c.env.DB, c.get("studentId"), c.get("course"))));
