import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  COURSE_DOC_TARGETS,
  DOC_KINDS,
  DOC_TITLE_MAX,
  isOneDriveUrl,
  parseYouTubeId,
  type AdminChapter,
  type AdminContent,
  type AdminVideo,
  type CourseDocTarget,
  type DocKind,
} from "../../shared/content";
import { COURSES, type Course } from "../../shared/validate";
import { Sortable } from "../components/Sortable";
import { MarksPanel, QuizPanel } from "./ClipExtras";
import { api, ApiError } from "../lib/api";

const fmtDur = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "ยังไม่ทราบความยาว");

type Props = { onUnauthorized: () => void };

export function ContentPage({ onUnauthorized }: Props) {
  const [course, setCourse] = useState<Course>("m12");
  const [data, setData] = useState<AdminContent | null>(null);
  const [error, setError] = useState("");
  const [newChapter, setNewChapter] = useState("");

  const handle = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) onUnauthorized();
      else setError(err instanceof ApiError && err.body?.message ? err.body.message : "ระบบขัดข้อง กรุณาลองใหม่");
    },
    [onUnauthorized],
  );

  useEffect(() => {
    setData(null);
    api<AdminContent>(`/admin/content?course=${course}`).then(setData).catch(handle);
  }, [course, handle]);

  /** รอผลจาก API ที่คืนเนื้อหาทั้งคอร์สกลับมา แล้วอัปเดตหน้า (คืน true ถ้าสำเร็จ) */
  const apply = useCallback(
    async (req: Promise<AdminContent>): Promise<boolean> => {
      setError("");
      try {
        setData(await req);
        return true;
      } catch (err) {
        handle(err);
        return false;
      }
    },
    [handle],
  );
  const run = useCallback((path: string, body: unknown) => apply(api<AdminContent>(path, body)), [apply]);


  const addChapter = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChapter.trim()) return;
    if (await run("/admin/chapters", { course, title: newChapter })) setNewChapter("");
  };

  return (
    <section className="ph-admin">
      <div className="ph-tabs" role="tablist" aria-label="คอร์ส">
        {(Object.keys(COURSES) as Course[]).map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={course === c}
            className={`ph-tab${course === c ? " is-active" : ""}`}
            onClick={() => setCourse(c)}
          >
            {COURSES[c]}
          </button>
        ))}
      </div>

      {error ? (
        <p className="ph-error ph-error--box" role="alert">
          {error}
        </p>
      ) : null}

      {data ? <CourseDocsPanel key={course} course={course} data={data} run={run} /> : null}

      {data && data.chapters.length === 0 ? <p className="ph-empty">ยังไม่มีบทในคอร์สนี้ เริ่มจากเพิ่มบทด้านล่าง</p> : null}

      {data ? (
        <Sortable
          className="ph-chapters"
          items={data.chapters}
          getId={(c) => c.id}
          getLabel={(c) => c.title}
          onReorder={(ids) => run("/admin/chapters/reorder", { course, ids })}
          render={(ch, handleEl) => <ChapterCard ch={ch} handle={handleEl} run={run} />}
        />
      ) : null}

      <form className="ph-card ph-inline-form" onSubmit={addChapter}>
        <label htmlFor="new-chapter">เพิ่มบทใหม่ใน {COURSES[course]}</label>
        <div className="ph-reset__row">
          <input
            id="new-chapter"
            className="ph-input"
            placeholder="เช่น การเคลื่อนที่แนวตรง"
            value={newChapter}
            onChange={(e) => setNewChapter(e.target.value)}
          />
          <button type="submit" className="ph-btn ph-btn--sm">
            เพิ่มบท
          </button>
        </div>
      </form>
    </section>
  );
}

type Run = (path: string, body: unknown) => Promise<boolean>;

function ChapterCard({ ch, handle, run }: { ch: AdminChapter; handle: ReactNode; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(ch.title);
  const [vTitle, setVTitle] = useState("");
  const [vLink, setVLink] = useState("");
  const [vError, setVError] = useState("");

  const addVideo = async (e: FormEvent) => {
    e.preventDefault();
    if (!vTitle.trim()) return setVError("กรุณากรอกชื่อคลิป");
    if (!parseYouTubeId(vLink)) return setVError("ลิงก์ YouTube ไม่ถูกต้อง");
    setVError("");
    if (await run("/admin/videos", { chapterId: ch.id, title: vTitle, youtube: vLink })) {
      setVTitle("");
      setVLink("");
    }
  };

  return (
    <div className="ph-card ph-chapter">
      <div className="ph-row-head">
        {handle}
        {editing ? (
          <form
            className="ph-reset__row ph-grow"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(`/admin/chapters/${ch.id}`, { title })) setEditing(false);
            }}
          >
            <input className="ph-input" aria-label="ชื่อบท" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button type="submit" className="ph-btn ph-btn--sm">
              บันทึก
            </button>
          </form>
        ) : (
          <h2 className="ph-chapter-title ph-grow">{ch.title}</h2>
        )}
        <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" onClick={() => setEditing((v) => !v)}>
          {editing ? "ยกเลิก" : "แก้ชื่อ"}
        </button>
        <button
          type="button"
          className="ph-btn ph-btn--sm ph-btn--danger"
          onClick={() => {
            if (window.confirm(`ลบบท "${ch.title}"?\nคลิป ${ch.videos.length} คลิปในบทนี้ และความคืบหน้าของนักเรียนจะถูกลบด้วย`)) {
              run(`/admin/chapters/${ch.id}/delete`, {});
            }
          }}
        >
          ลบบท
        </button>
      </div>

      {ch.videos.length === 0 ? <p className="ph-note ph-small">ยังไม่มีคลิปในบทนี้</p> : null}
      <Sortable
        className="ph-vlist"
        items={ch.videos}
        getId={(v) => v.id}
        getLabel={(v) => v.title}
        onReorder={(ids) => run(`/admin/chapters/${ch.id}/videos/reorder`, { ids })}
        render={(v, h) => <VideoRow v={v} handle={h} run={run} />}
      />

      <form className="ph-inline-form ph-addvideo" onSubmit={addVideo}>
        <span className="ph-small ph-bold">เพิ่มคลิป</span>
        <input className="ph-input" placeholder="ชื่อคลิป" aria-label="ชื่อคลิป" value={vTitle} onChange={(e) => setVTitle(e.target.value)} />
        <input
          className="ph-input"
          placeholder="ลิงก์ YouTube เช่น https://youtu.be/…"
          aria-label="ลิงก์ YouTube"
          value={vLink}
          onChange={(e) => setVLink(e.target.value)}
        />
        <button type="submit" className="ph-btn ph-btn--sm">
          เพิ่มคลิป
        </button>
        {vError ? <p className="ph-error">{vError}</p> : null}
      </form>
    </div>
  );
}

function VideoRow({ v, handle, run }: { v: AdminVideo; handle: ReactNode; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(v.title);
  const [link, setLink] = useState(`https://youtu.be/${v.youtubeId}`);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<"" | "docs" | "marks" | "quiz">("");
  const toggle = (k: "docs" | "marks" | "quiz") => setOpen((o) => (o === k ? "" : k));

  return (
    <div className="ph-vrow">
      {handle}
      <img
        className="ph-thumb"
        src={`https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg`}
        alt=""
        loading="lazy"
        width={96}
        height={54}
      />
      {editing ? (
        <form
          className="ph-vrow__edit"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!parseYouTubeId(link)) return setErr("ลิงก์ YouTube ไม่ถูกต้อง");
            if (await run(`/admin/videos/${v.id}`, { title, youtube: link })) setEditing(false);
          }}
        >
          <input className="ph-input" aria-label="ชื่อคลิป" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="ph-input" aria-label="ลิงก์ YouTube" value={link} onChange={(e) => setLink(e.target.value)} />
          {err ? <p className="ph-error">{err}</p> : null}
          <div className="ph-student__actions">
            <button type="submit" className="ph-btn ph-btn--sm">
              บันทึก
            </button>
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" onClick={() => setEditing(false)}>
              ยกเลิก
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="ph-vrow__body">
            <span className="ph-bold">{v.title}</span>
            <span className="ph-small">
              {v.youtubeId} · {fmtDur(v.durationSec)}
            </span>
          </div>
          <div className="ph-vrow__actions">
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" aria-expanded={open === "docs"} onClick={() => toggle("docs")}>
              เอกสาร ({v.documents.length})
            </button>
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" aria-expanded={open === "marks"} onClick={() => toggle("marks")}>
              สารบัญ ({v.marks.length})
            </button>
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" aria-expanded={open === "quiz"} onClick={() => toggle("quiz")}>
              แบบทดสอบ ({v.quiz.length})
            </button>
            <button type="button" className="ph-btn ph-btn--sm ph-btn--ghost" onClick={() => setEditing(true)}>
              แก้ไข
            </button>
            <button
              type="button"
              className="ph-btn ph-btn--sm ph-btn--danger"
              onClick={() => {
                if (window.confirm(`ลบคลิป "${v.title}"?\nความคืบหน้าของนักเรียนในคลิปนี้จะถูกลบด้วย`)) {
                  run(`/admin/videos/${v.id}/delete`, {});
                }
              }}
            >
              ลบ
            </button>
          </div>
        </>
      )}
      {open === "docs" ? <DocsPanel v={v} run={run} /> : null}
      {open === "marks" ? <MarksPanel v={v} run={run} /> : null}
      {open === "quiz" ? <QuizPanel v={v} run={run} /> : null}
    </div>
  );
}

function DocsPanel({ v, run }: { v: AdminVideo; run: Run }) {
  const [kind, setKind] = useState<DocKind>("handout");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("กรุณาตั้งชื่อเอกสาร");
    if (!isOneDriveUrl(url)) return setErr("ต้องเป็นลิงก์ OneDrive (https://1drv.ms/… หรือ onedrive.live.com)");
    setErr("");
    setBusy(true);
    const ok = await run(`/admin/videos/${v.id}/documents`, { kind, title, url: url.trim() });
    setBusy(false);
    if (ok) {
      setTitle("");
      setUrl("");
    }
  };

  return (
    <div className="ph-docs">
      {v.documents.length === 0 ? <p className="ph-small ph-m0">ยังไม่มีเอกสาร</p> : null}
      <ul className="ph-docs__list">
        {v.documents.map((d) => (
          <li key={d.id} className="ph-docs__item">
            <span className="ph-badge ph-badge--pending">{DOC_KINDS[d.kind]}</span>
            <a href={d.url} target="_blank" rel="noopener noreferrer" className="ph-docs__name">
              {d.title}
            </a>
            <button
              type="button"
              className="ph-btn ph-btn--sm ph-btn--danger"
              onClick={() => {
                if (window.confirm(`ลบลิงก์เอกสาร "${d.title}"?`)) run(`/admin/documents/${d.id}/delete`, {});
              }}
            >
              ลบ
            </button>
          </li>
        ))}
      </ul>
      <form className="ph-docs__form" onSubmit={add}>
        <select
          className="ph-input ph-select ph-select--sm"
          aria-label="ประเภทเอกสาร"
          value={kind}
          onChange={(e) => setKind(e.target.value as DocKind)}
        >
          {(Object.keys(DOC_KINDS) as DocKind[]).map((k) => (
            <option key={k} value={k}>
              {DOC_KINDS[k]}
            </option>
          ))}
        </select>
        <input
          className="ph-input ph-docs__title"
          aria-label="ชื่อเอกสาร"
          placeholder="ชื่อเอกสาร เช่น ใบงาน บทที่ 1"
          maxLength={DOC_TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className="ph-input ph-docs__url"
          aria-label="ลิงก์ OneDrive"
          placeholder="ลิงก์ OneDrive เช่น https://1drv.ms/b/…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="ph-btn ph-btn--sm" disabled={busy}>
          เพิ่มเอกสาร
        </button>
        {err ? <p className="ph-error">{err}</p> : null}
        <p className="ph-small ph-m0">ใน OneDrive กด "แชร์" แล้วตั้งเป็น "ทุกคนที่มีลิงก์ดูได้" ก่อนคัดลอกลิงก์มาวาง</p>
      </form>
    </div>
  );
}

/** เอกสารเรียนของคอร์ส (ลิงก์ OneDrive ไม่ผูกกับคลิป): ม.1&2 / ม.4 / ทุกคอร์ส */
function CourseDocsPanel({ course, data, run }: { course: Course; data: AdminContent; run: Run }) {
  const [target, setTarget] = useState<CourseDocTarget>(course);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("กรุณาตั้งชื่อเอกสาร");
    if (!isOneDriveUrl(url)) return setErr("ต้องเป็นลิงก์ OneDrive (https://1drv.ms/… หรือ onedrive.live.com)");
    setErr("");
    setBusy(true);
    const ok = await run("/admin/course-docs", { course, target, title, url: url.trim() });
    setBusy(false);
    if (ok) {
      setTitle("");
      setUrl("");
    }
  };

  return (
    <section className="ph-card ph-cdocs" aria-labelledby="cdocs-h">
      <h2 id="cdocs-h" className="ph-cdocs__h">
        📄 เอกสารเรียนของคอร์ส
      </h2>
      <p className="ph-small ph-m0">นักเรียนเห็นบนสุดของหน้า "คลิปทั้งหมด" (ไม่ผูกกับคลิปใดคลิปหนึ่ง)</p>
      <div className="ph-docs">
        {data.courseDocs.length === 0 ? <p className="ph-small ph-m0">ยังไม่มีเอกสารของ{COURSES[course]}</p> : null}
        <ul className="ph-docs__list">
          {data.courseDocs.map((d) => (
            <li key={d.id} className="ph-docs__item">
              <span className={`ph-badge ${d.target === "all" ? "ph-badge--approved" : "ph-badge--pending"}`}>
                {COURSE_DOC_TARGETS[d.target]}
              </span>
              <a href={d.url} target="_blank" rel="noopener noreferrer" className="ph-docs__name">
                {d.title}
              </a>
              <button
                type="button"
                className="ph-btn ph-btn--sm ph-btn--danger"
                onClick={() => {
                  const who = d.target === "all" ? " (ทุกคอร์สจะไม่เห็นแล้ว)" : "";
                  if (window.confirm(`ลบลิงก์เอกสาร "${d.title}"?${who}`)) run(`/admin/course-docs/${d.id}/delete`, { course });
                }}
              >
                ลบ
              </button>
            </li>
          ))}
        </ul>
        <form className="ph-docs__form" onSubmit={add}>
          <select
            className="ph-input ph-select ph-select--sm"
            aria-label="ให้คอร์สไหนเห็น"
            value={target}
            onChange={(e) => setTarget(e.target.value as CourseDocTarget)}
          >
            {(["m12", "m4", "all"] as CourseDocTarget[]).map((t) => (
              <option key={t} value={t}>
                {COURSE_DOC_TARGETS[t]}
              </option>
            ))}
          </select>
          <input
            className="ph-input ph-docs__title"
            aria-label="ชื่อเอกสาร"
            placeholder="ชื่อเอกสาร เช่น ชีทสรุปสูตรทั้งเทอม"
            maxLength={DOC_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="ph-input ph-docs__url"
            aria-label="ลิงก์ OneDrive"
            placeholder="ลิงก์ OneDrive เช่น https://1drv.ms/b/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" className="ph-btn ph-btn--sm" disabled={busy}>
            เพิ่มเอกสาร
          </button>
          {err ? <p className="ph-error">{err}</p> : null}
          <p className="ph-small ph-m0">ใน OneDrive กด "แชร์" แล้วตั้งเป็น "ทุกคนที่มีลิงก์ดูได้" ก่อนคัดลอกลิงก์มาวาง</p>
        </form>
      </div>
    </section>
  );
}
