// แบบทดสอบท้ายคลิป, สารบัญคลิป, โน้ต, ไฟเรียนต่อเนื่อง, เหรียญ, เกียรติบัตร

export const MARK_TITLE_MAX = 120;
export const QUIZ_BODY_MAX = 1000;
export const QUIZ_CHOICE_MAX = 300;
export const QUIZ_EXPLAIN_MAX = 1000;
export const QUIZ_MAX_QUESTIONS = 20;
export const NOTE_MAX = 1000;
export const NOTES_PER_CLIP = 100;
/** ตัวอักษรนำหน้าตัวเลือก */
export const CHOICE_KEYS = ["ก", "ข", "ค", "ง"] as const;

/** ช่วงในคลิป (สารบัญ) */
export type ClipMark = { positionSec: number; title: string };
export type AdminMark = ClipMark & { id: number };

export type QuizQuestion = { id: number; body: string; choices: string[]; answer: number; explain: string };
export type QuizData = { questions: QuizQuestion[]; best: number | null };
export type QuizResult = { score: number; total: number; best: number };
/** สรุปผลแบบทดสอบของคลิปหนึ่ง สำหรับครู (ใช้คะแนนครั้งแรกของแต่ละคน) */
export type QuizStats = { students: number; avgFirst: number | null; total: number; hardest: { questionId: number; wrongPct: number } | null };

export type Note = { id: number; positionSec: number | null; body: string; createdAt: number };
export type NoteList = { notes: Note[] };

export type BadgeKey = "first_clip" | "first_chapter" | "asker" | "perfect" | "streak3" | "streak7" | "noter" | "course_done";
export const BADGES: { key: BadgeKey; title: string; icon: string; desc: string }[] = [
  { key: "first_clip", title: "ก้าวแรก", icon: "👣", desc: "ดูคลิปแรกจบ" },
  { key: "first_chapter", title: "จบบทแรก", icon: "🏁", desc: "ดูจบครบทุกคลิปในบทใดบทหนึ่ง" },
  { key: "asker", title: "นักถาม", icon: "🙋", desc: "ถามครูครั้งแรก" },
  { key: "perfect", title: "คะแนนเต็ม", icon: "💯", desc: "ทำแบบทดสอบได้คะแนนเต็ม" },
  { key: "streak3", title: "ไฟลุก 3 วัน", icon: "🔥", desc: "เรียนต่อเนื่อง 3 วัน" },
  { key: "streak7", title: "ไฟลุก 7 วัน", icon: "⚡", desc: "เรียนต่อเนื่อง 7 วัน" },
  { key: "noter", title: "นักจด", icon: "🗒", desc: "จดโน้ตครั้งแรก" },
  { key: "course_done", title: "จบคอร์ส", icon: "🎓", desc: "ดูจบทุกคลิปในคอร์ส" },
];
export type Badge = { key: BadgeKey; title: string; icon: string; desc: string; earned: boolean; earnedAt: number | null };

export type Certificate = {
  /** cert:chapter:<id> | cert:course:<course> */
  key: string;
  kind: "chapter" | "course";
  /** ลำดับบทในคอร์ส (เฉพาะเกียรติบัตรบท) */
  chapterNo?: number;
  /** ชื่อบท (หรือชื่อคอร์ส) */
  title: string;
  earnedAt: number | null;
  done: number;
  total: number;
};
export type Awards = { badges: Badge[]; certificates: Certificate[] };

export type Streak = { days: number; week: { day: string; on: boolean }[] };

/** "12:40" หรือ "1:02:03" → วินาที (ไม่ใช่รูปแบบเวลา → null) */
export function parseClock(input: string): number | null {
  const m = input.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const [h, mi, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (s >= 60 || (m[1] !== undefined && mi >= 60)) return null;
  return h * 3600 + mi * 60 + s;
}
