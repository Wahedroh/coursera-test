import { useState, type FormEvent } from "react";
import type { AdminVideo } from "../../shared/content";
import { CHOICE_KEYS, MARK_TITLE_MAX, parseClock, QUIZ_BODY_MAX, QUIZ_CHOICE_MAX, QUIZ_EXPLAIN_MAX, type QuizQuestion } from "../../shared/engagement";
import { fmtPos } from "../../shared/questions";

type Run = (path: string, body: unknown) => Promise<boolean>;

/** สารบัญคลิป: ครูใส่เวลา + ชื่อช่วง นักเรียนกดกระโดดไปช่วงนั้นได้ */
export function MarksPanel({ v, run }: { v: AdminVideo; run: Run }) {
  const [time, setTime] = useState("");
  const [title, setTitle] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const pos = parseClock(time);
    if (pos === null) return setErr("เวลาไม่ถูกต้อง ใส่แบบ 12:40 หรือ 1:02:03");
    if (v.durationSec && pos >= v.durationSec) return setErr("เวลาเกินความยาวคลิป");
    if (!title.trim()) return setErr("กรุณาตั้งชื่อช่วง");
    setErr("");
    setBusy(true);
    const ok = await run(`/admin/videos/${v.id}/marks`, { positionSec: pos, title });
    setBusy(false);
    if (ok) {
      setTime("");
      setTitle("");
    }
  };

  return (
    <div className="ph-docs ph-marks-edit">
      {v.marks.length === 0 ? <p className="ph-small ph-m0">ยังไม่มีสารบัญ</p> : null}
      <ul className="ph-docs__list">
        {v.marks.map((m) => (
          <li key={m.id} className="ph-docs__item">
            <span className="ph-chipt">{fmtPos(m.positionSec)}</span>
            <span className="ph-docs__name">{m.title}</span>
            <button
              type="button"
              className="ph-btn ph-btn--sm ph-btn--danger"
              onClick={() => {
                if (window.confirm(`ลบช่วง "${m.title}"?`)) run(`/admin/marks/${m.id}/delete`, {});
              }}
            >
              ลบ
            </button>
          </li>
        ))}
      </ul>
      <form className="ph-docs__form" onSubmit={add}>
        <input className="ph-input ph-mark-time" aria-label="เวลา" placeholder="12:40" value={time} onChange={(e) => setTime(e.target.value)} />
        <input
          className="ph-input ph-docs__title"
          aria-label="ชื่อช่วง"
          placeholder="ชื่อช่วง เช่น ตัวอย่างข้อ 1"
          maxLength={MARK_TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="submit" className="ph-btn ph-btn--sm" disabled={busy}>
          เพิ่ม
        </button>
        {err ? <p className="ph-error">{err}</p> : null}
        <p className="ph-small ph-m0">นักเรียนเห็นเป็นขีดบนแถบเวลา และรายการ "สารบัญคลิป" ใต้คลิป</p>
      </form>
    </div>
  );
}

const EMPTY = { id: null as number | null, body: "", choices: ["", "", "", ""], answer: -1, explain: "" };

/** แบบทดสอบท้ายคลิป: รายการข้อ + ฟอร์มเพิ่ม/แก้ + สถิติจากผลครั้งแรกของนักเรียน */
export function QuizPanel({ v, run }: { v: AdminVideo; run: Run }) {
  const [form, setForm] = useState(EMPTY);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const st = v.quizStats;
  const hardestNo = st.hardest ? v.quiz.findIndex((q) => q.id === st.hardest!.questionId) + 1 : 0;

  const edit = (q: QuizQuestion) => {
    setErr("");
    setForm({ id: q.id, body: q.body, choices: [...q.choices], answer: q.answer, explain: q.explain });
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.body.trim()) return setErr("กรุณาพิมพ์คำถาม");
    if (form.choices.some((c) => !c.trim())) return setErr("กรุณาใส่ตัวเลือกให้ครบ 4 ข้อ");
    if (form.answer < 0) return setErr("กรุณาเลือกข้อที่ถูก");
    setErr("");
    setBusy(true);
    const ok = await run(`/admin/videos/${v.id}/quiz`, form);
    setBusy(false);
    if (ok) setForm(EMPTY);
  };

  return (
    <div className="ph-docs ph-quiz-edit">
      {st.students > 0 ? (
        <p className="ph-small ph-m0 ph-quiz-stats">
          ทำแล้ว <b>{st.students} คน</b> · เฉลี่ยครั้งแรก{" "}
          <b>
            {st.avgFirst}/{st.total}
          </b>
          {st.hardest && hardestNo > 0 ? (
            <span className="ph-hot">
              {" "}
              · ข้อ {hardestNo} ผิดบ่อย {st.hardest.wrongPct}%
            </span>
          ) : null}
        </p>
      ) : v.quiz.length ? (
        <p className="ph-small ph-m0 ph-quiz-stats">ยังไม่มีนักเรียนทำ</p>
      ) : null}
      {v.quiz.length === 0 ? <p className="ph-small ph-m0">ยังไม่มีข้อสอบ (นักเรียนจะไม่เห็นแบบทดสอบจนกว่าจะมีอย่างน้อย 1 ข้อ)</p> : null}
      <ol className="ph-docs__list ph-quiz-list">
        {v.quiz.map((q, i) => (
          <li key={q.id} className="ph-docs__item">
            <span className="ph-chipt">ข้อ {i + 1}</span>
            <span className="ph-docs__name">
              {q.body} <span className="ph-small">✓ {CHOICE_KEYS[q.answer]}. {q.choices[q.answer]}</span>
            </span>
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" onClick={() => edit(q)}>
              แก้
            </button>
            <button
              type="button"
              className="ph-btn ph-btn--sm ph-btn--danger"
              onClick={() => {
                if (window.confirm(`ลบข้อ ${i + 1}?`)) run(`/admin/quiz/${q.id}/delete`, {});
              }}
            >
              ลบ
            </button>
          </li>
        ))}
      </ol>
      <form className="ph-quiz-form" onSubmit={save}>
        <p className="ph-bold ph-m0">{form.id ? "แก้ข้อสอบ" : "เพิ่มข้อสอบ"}</p>
        <textarea
          className="ph-input"
          aria-label="คำถาม"
          placeholder="คำถาม"
          maxLength={QUIZ_BODY_MAX}
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
        />
        {form.choices.map((c, i) => (
          <label key={i} className="ph-quiz-choice">
            <input
              type="radio"
              name={`ans-${v.id}`}
              aria-label={`ข้อถูก ${i + 1}`}
              checked={form.answer === i}
              onChange={() => setForm({ ...form, answer: i })}
            />
            <span className="ph-opt__k">{CHOICE_KEYS[i]}</span>
            <input
              className="ph-input"
              aria-label={`ตัวเลือก ${i + 1}`}
              maxLength={QUIZ_CHOICE_MAX}
              value={c}
              onChange={(e) => setForm({ ...form, choices: form.choices.map((x, j) => (j === i ? e.target.value : x)) })}
            />
          </label>
        ))}
        <input
          className="ph-input"
          aria-label="คำอธิบาย"
          placeholder="คำอธิบายเฉลย (ใส่เวลา เช่น 12:40 นักเรียนกดกลับไปดูคลิปตรงนั้นได้)"
          maxLength={QUIZ_EXPLAIN_MAX}
          value={form.explain}
          onChange={(e) => setForm({ ...form, explain: e.target.value })}
        />
        {err ? <p className="ph-error">{err}</p> : null}
        <div className="ph-actions">
          {form.id ? (
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" onClick={() => setForm(EMPTY)}>
              ยกเลิก
            </button>
          ) : null}
          <button type="submit" className="ph-btn ph-btn--sm" disabled={busy}>
            บันทึกข้อ
          </button>
        </div>
        <p className="ph-small ph-m0">กดวงกลมหน้าตัวเลือกเพื่อเลือกข้อที่ถูก</p>
      </form>
    </div>
  );
}
