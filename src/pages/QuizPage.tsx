import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { WatchVideo } from "../../shared/content";
import { CHOICE_KEYS, parseClock, type QuizData, type QuizResult } from "../../shared/engagement";
import { api, ApiError } from "../lib/api";
import { navigate } from "../lib/router";

type Props = { videoId: number; onAuthError: (status: number) => void };

const go = (to: string) => {
  navigate(to);
  window.scrollTo(0, 0);
};

/** คำอธิบายเฉลย: เวลาแบบ 12:40 กดแล้วเปิดคลิปตรงนาทีนั้น */
function Explain({ text, videoId }: { text: string; videoId: number }) {
  const parts: ReactNode[] = [];
  const re = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const sec = parseClock(m[1]);
    if (sec === null) continue;
    parts.push(text.slice(last, m.index));
    parts.push(
      <button key={m.index} type="button" className="ph-chipt" onClick={() => go(`/watch/${videoId}?t=${sec}`)}>
        ⏱ {m[1]}
      </button>,
    );
    last = m.index! + m[0].length;
  }
  parts.push(text.slice(last));
  return (
    <div className="ph-explain">
      <b>อธิบาย:</b> {parts}
    </div>
  );
}

/** แบบทดสอบท้ายคลิป: ทีละข้อ ตอบแล้วเห็นเฉลย + คำอธิบาย จบแล้วเห็นคะแนน ทำซ้ำได้ */
export function QuizPage({ videoId, onAuthError }: Props) {
  const [video, setVideo] = useState<WatchVideo | null>(null);
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [error, setError] = useState("");
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onAuthError(err.status);
      else if (err instanceof ApiError && err.status === 404) setError("ไม่พบคลิปนี้");
      else setError("โหลดแบบทดสอบไม่ได้ กรุณาลองใหม่");
    },
    [onAuthError],
  );

  useEffect(() => {
    Promise.all([api<WatchVideo>(`/videos/${videoId}`), api<QuizData>(`/videos/${videoId}/quiz`)])
      .then(([v, q]) => {
        setVideo(v);
        setQuiz(q);
      })
      .catch(fail);
  }, [videoId, fail]);

  const restart = () => {
    setAnswers({});
    setResult(null);
    setI(0);
    window.scrollTo(0, 0);
  };

  const finish = async () => {
    setBusy(true);
    try {
      const r = await api<QuizResult>(`/videos/${videoId}/quiz/attempts`, { answers });
      setResult(r);
      setQuiz((q) => (q ? { ...q, best: r.best } : q));
      window.scrollTo(0, 0);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <div className="ph-watch__top">
      <button type="button" className="ph-btn ph-btn--sm ph-btn--light" onClick={() => go(`/watch/${videoId}`)}>
        ← กลับไปที่คลิป
      </button>
    </div>
  );

  if (error)
    return (
      <div className="ph-watch">
        {back}
        <p className="ph-empty">{error}</p>
      </div>
    );
  if (!quiz || !video) return <div className="ph-watch">{back}</div>;
  if (quiz.questions.length === 0)
    return (
      <div className="ph-watch">
        {back}
        <p className="ph-empty">คลิปนี้ยังไม่มีแบบทดสอบ</p>
      </div>
    );

  const total = quiz.questions.length;

  if (result)
    return (
      <div className="ph-watch">
        {back}
        <section className="ph-score" aria-live="polite">
          <span>📝 {video.title}</span>
          <b>
            {result.score}/{result.total}
          </b>
          <span>
            {result.score === result.total
              ? "เยี่ยมมาก! ได้คะแนนเต็ม 💯"
              : result.score >= result.total / 2
                ? "เก่งมาก! ทำอีกครั้งเพื่อให้ได้คะแนนเต็ม"
                : "ลองดูคลิปอีกครั้ง แล้วกลับมาทำใหม่นะ"}
          </span>
          <span className="ph-small">คะแนนสูงสุดของฉัน {result.best}/{result.total}</span>
        </section>
        <div className="ph-actions">
          <button type="button" className="ph-btn ph-btn--light" onClick={() => go(`/watch/${videoId}`)}>
            กลับไปที่คลิป
          </button>
          <button type="button" className="ph-btn" onClick={restart}>
            ทำอีกครั้ง
          </button>
        </div>
      </div>
    );

  const q = quiz.questions[i];
  const chosen = answers[q.id];
  const done = chosen !== undefined;
  const last = i === total - 1;

  return (
    <div className="ph-watch">
      {back}
      <section className="ph-card ph-quiz">
        <div className="ph-quiz__top">
          <span>
            📝 {video.title} · ข้อ {i + 1}/{total}
          </span>
          <span className="ph-quiz__dots" aria-hidden="true">
            {quiz.questions.map((x, j) => {
              const a = answers[x.id];
              const cls = a === undefined ? (j === i ? " now" : "") : a === x.answer ? " ok" : " ng";
              return <i key={x.id} className={`ph-quiz__dot${cls}`} />;
            })}
          </span>
        </div>
        <p className="ph-quiz__q">{q.body}</p>
        {q.choices.map((c, k) => {
          const cls = !done ? "" : k === q.answer ? " is-right" : k === chosen ? " is-wrong" : "";
          return (
            <button
              key={k}
              type="button"
              className={`ph-opt${cls}`}
              disabled={done}
              onClick={() => setAnswers({ ...answers, [q.id]: k })}
            >
              <span className="ph-opt__k">{CHOICE_KEYS[k]}</span>
              <span className="ph-opt__t">{c}</span>
              {done && k === q.answer ? <span className="ph-opt__tag">✓ คำตอบ</span> : null}
              {done && k === chosen && k !== q.answer ? <span className="ph-opt__tag">✗ คุณเลือก</span> : null}
            </button>
          );
        })}
        {done ? (
          <>
            <p className={`ph-m0 ph-bold ${chosen === q.answer ? "is-done-t" : "ph-hot"}`} role="status">
              {chosen === q.answer ? "✓ ถูกต้อง" : "✗ ยังไม่ถูก"}
            </p>
            {q.explain ? <Explain text={q.explain} videoId={videoId} /> : null}
            {last ? (
              <button type="button" className="ph-btn" onClick={finish} disabled={busy}>
                {busy ? "กำลังบันทึก…" : "ดูผลคะแนน"}
              </button>
            ) : (
              <button type="button" className="ph-btn" onClick={() => setI(i + 1)}>
                ข้อต่อไป →
              </button>
            )}
          </>
        ) : null}
      </section>
      {quiz.best !== null ? (
        <p className="ph-small ph-m0 ph-quiz-best">
          คะแนนสูงสุดที่เคยได้ {quiz.best}/{total}
        </p>
      ) : null}
    </div>
  );
}
