import { percentOf } from "../../shared/content";
import { BADGES, type Awards, type BadgeKey, type Certificate, type Streak } from "../../shared/engagement";
import { COURSES, type Course } from "../../shared/validate";
import { TH_DAY_MINUS } from "./thaiDay";

// เหรียญและเกียรติบัตร: คำนวณจากข้อมูลการเรียน แล้วบันทึกที่ได้ใหม่ลง student_awards (ได้แล้วไม่หาย)

const BADGE_TITLE = Object.fromEntries(BADGES.map((b) => [b.key, b.title])) as Record<BadgeKey, string>;

/** ไฟยังติดถ้าเรียนวันนี้หรือเมื่อวาน (วันเวลาไทย) */
const STREAK_ALIVE = `streak_last_day >= ${TH_DAY_MINUS(1)}`;

export async function loadStreak(db: D1Database, studentId: number): Promise<Streak> {
  const [s, w] = await db.batch([
    db.prepare(`SELECT CASE WHEN ${STREAK_ALIVE} THEN streak_days ELSE 0 END AS days FROM students WHERE id = ?1`).bind(studentId),
    db
      .prepare(
        `WITH RECURSIVE d(n) AS (SELECT 6 UNION ALL SELECT n - 1 FROM d WHERE n > 0)
         SELECT date('now', '+7 hours', '-' || n || ' days') AS day,
                EXISTS (SELECT 1 FROM watch_daily w WHERE w.student_id = ?1 AND w.day = date('now', '+7 hours', '-' || n || ' days') AND w.seconds > 0) AS on_
         FROM d ORDER BY n DESC`,
      )
      .bind(studentId),
  ]);
  return {
    days: (s.results[0] as { days: number } | undefined)?.days ?? 0,
    week: (w.results as { day: string; on_: number }[]).map((r) => ({ day: r.day, on: r.on_ === 1 })),
  };
}

/** คำนวณเหรียญ/เกียรติบัตรของนักเรียน บันทึกที่ได้ใหม่ แล้วคืนรายการทั้งหมด */
export async function syncAwards(db: D1Database, studentId: number, course: Course): Promise<Awards> {
  const [ch, vi, counts, have] = await db.batch([
    db.prepare("SELECT id, title FROM chapters WHERE course = ?1 ORDER BY sort_order, id").bind(course),
    db
      .prepare(
        `SELECT v.chapter_id, v.duration_sec, p.max_position_sec FROM videos v JOIN chapters c ON c.id = v.chapter_id
         LEFT JOIN progress p ON p.video_id = v.id AND p.student_id = ?2 WHERE c.course = ?1`,
      )
      .bind(course, studentId),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM questions WHERE student_id = ?1) AS asked,
                (SELECT COUNT(*) FROM notes WHERE student_id = ?1) AS notes,
                EXISTS (SELECT 1 FROM quiz_attempts WHERE student_id = ?1 AND total > 0 AND score = total) AS perfect,
                (SELECT CASE WHEN ${STREAK_ALIVE} THEN streak_days ELSE 0 END FROM students WHERE id = ?1) AS streak,
                EXISTS (SELECT 1 FROM progress p JOIN videos v ON v.id = p.video_id
                        WHERE p.student_id = ?1 AND v.duration_sec > 0 AND p.max_position_sec >= v.duration_sec - 10) AS any_done`,
      )
      .bind(studentId),
    db.prepare("SELECT key, title, earned_at FROM student_awards WHERE student_id = ?1").bind(studentId),
  ]);
  const chapters = ch.results as { id: number; title: string }[];
  const per = new Map<number, { done: number; total: number }>(chapters.map((c) => [c.id, { done: 0, total: 0 }]));
  for (const v of vi.results as { chapter_id: number; duration_sec: number | null; max_position_sec: number | null }[]) {
    const x = per.get(v.chapter_id);
    if (!x) continue;
    x.total++;
    if (percentOf(v.max_position_sec ?? 0, v.duration_sec) >= 100) x.done++;
  }
  const n = counts.results[0] as { asked: number; notes: number; perfect: number; streak: number | null; any_done: number };
  const owned = new Map((have.results as { key: string; title: string; earned_at: number }[]).map((r) => [r.key, r]));

  const courseDone = [...per.values()].reduce((a, x) => ({ done: a.done + x.done, total: a.total + x.total }), { done: 0, total: 0 });
  const chapterDone = (id: number) => {
    const x = per.get(id)!;
    return x.total > 0 && x.done === x.total;
  };
  const certs: Certificate[] = [];
  const earnNow: { key: string; title: string }[] = [];
  const ensure = (key: string, title: string, now: boolean) => {
    if (now && !owned.has(key)) earnNow.push({ key, title });
  };
  for (const [i, c] of chapters.entries()) {
    const x = per.get(c.id)!;
    if (x.total === 0) continue; // บทที่ยังไม่มีคลิป ไม่มีเกียรติบัตร
    const key = `cert:chapter:${c.id}`;
    ensure(key, c.title, chapterDone(c.id));
    certs.push({ key, kind: "chapter", chapterNo: i + 1, title: c.title, earnedAt: null, done: x.done, total: x.total });
  }
  if (courseDone.total > 0) {
    const key = `cert:course:${course}`;
    ensure(key, COURSES[course], courseDone.done === courseDone.total);
    certs.push({ key, kind: "course", title: COURSES[course], earnedAt: null, done: courseDone.done, total: courseDone.total });
  }
  const badgeNow: Record<BadgeKey, boolean> = {
    first_clip: n.any_done === 1,
    first_chapter: chapters.some((c) => chapterDone(c.id)),
    asker: n.asked > 0,
    perfect: n.perfect === 1,
    streak3: (n.streak ?? 0) >= 3,
    streak7: (n.streak ?? 0) >= 7,
    noter: n.notes > 0,
    course_done: courseDone.total > 0 && courseDone.done === courseDone.total,
  };
  for (const b of BADGES) ensure(`badge:${b.key}`, BADGE_TITLE[b.key], badgeNow[b.key]);

  if (earnNow.length) {
    await db.batch(
      earnNow.map((e) =>
        db.prepare("INSERT OR IGNORE INTO student_awards (student_id, key, title) VALUES (?1, ?2, ?3)").bind(studentId, e.key, e.title),
      ),
    );
    const now = Math.floor(Date.now() / 1000);
    for (const e of earnNow) owned.set(e.key, { key: e.key, title: e.title, earned_at: now });
  }
  return {
    badges: BADGES.map((b) => {
      const o = owned.get(`badge:${b.key}`);
      return { ...b, earned: !!o, earnedAt: o?.earned_at ?? null };
    }),
    certificates: certs.map((c) => ({ ...c, earnedAt: owned.get(c.key)?.earned_at ?? null })),
  };
}
