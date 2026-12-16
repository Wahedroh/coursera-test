import { useCallback, useEffect, useState, type FormEvent } from "react";
import { NOTE_MAX, type Note, type NoteList } from "../../shared/engagement";
import { fmtPos } from "../../shared/questions";
import { api, ApiError } from "../lib/api";
import { fmtDateTime } from "./AnnouncementList";
import type { PlayerControl } from "./ProtectedPlayer";

type Props = { videoId: number; player: { current: PlayerControl | null }; onAuthError: (status: number) => void };

/** โน้ตส่วนตัวใต้คลิป (เห็นคนเดียว) แนบนาทีที่ดูอยู่ได้ */
export function NotesPanel({ videoId, player, onAuthError }: Props) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [text, setText] = useState("");
  const [attach, setAttach] = useState(true);
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onAuthError(err.status);
      else setError(err instanceof ApiError && err.body?.message ? err.body.message : "บันทึกไม่ได้ กรุณาลองใหม่");
    },
    [onAuthError],
  );

  useEffect(() => {
    api<NoteList>(`/videos/${videoId}/notes`)
      .then((r) => setNotes(r.notes))
      .catch(fail);
  }, [videoId, fail]);
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(player.current?.getTime() ?? 0)), 1000);
    return () => clearInterval(t);
  }, [player]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!text.trim()) return setError("กรุณาพิมพ์โน้ต");
    setBusy(true);
    try {
      const pos = attach ? Math.floor(player.current?.getTime() ?? now) : null;
      const r = await api<NoteList>(`/videos/${videoId}/notes`, { body: text, positionSec: pos });
      setNotes(r.notes);
      setText("");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const remove = async (n: Note) => {
    if (!window.confirm("ลบโน้ตนี้?")) return;
    try {
      setNotes((await api<NoteList>(`/notes/${n.id}/delete`, {})).notes);
    } catch (err) {
      fail(err);
    }
  };

  return (
    <section className="ph-card ph-stack ph-notes" aria-labelledby="notes-h">
      <h2 id="notes-h" className="ph-sec-h">
        🗒 โน้ตของฉัน <span className="ph-lock">· เห็นคนเดียว</span>
      </h2>
      <form className="ph-qa__form" onSubmit={save} noValidate>
        <label htmlFor="note-text" className="ph-sr">
          โน้ต
        </label>
        <textarea
          id="note-text"
          className="ph-input ph-qa__text"
          placeholder="จดสิ่งที่อยากจำ…"
          maxLength={NOTE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="ph-qa__row">
          <label className="ph-chip">
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />⏱ แนบนาทีที่ {fmtPos(now)}
          </label>
          <button className="ph-btn ph-btn--sm ph-qa__send" type="submit" disabled={busy}>
            {busy ? "กำลังบันทึก…" : "บันทึกโน้ต"}
          </button>
        </div>
        {error ? (
          <p className="ph-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
      {notes?.length ? (
        <ul className="ph-qa__list">
          {notes.map((n) => (
            <li key={n.id} className="ph-note-item">
              <div className="meta">
                {n.positionSec !== null ? (
                  <button type="button" className="ph-chipt" onClick={() => player.current?.seek(n.positionSec!)} aria-label={`ไปที่นาที ${fmtPos(n.positionSec)}`}>
                    ⏱ {fmtPos(n.positionSec)}
                  </button>
                ) : null}
                <span>{fmtDateTime(n.createdAt)}</span>
                <button type="button" className="ph-link ph-note-del" onClick={() => remove(n)}>
                  ลบ
                </button>
              </div>
              <p className="ph-q__body">{n.body}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
