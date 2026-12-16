import { useCallback, useEffect, useRef, useState } from "react";
import { DOC_KINDS, type WatchVideo } from "../../shared/content";
import type { Me } from "../../shared/validate";
import { ProtectedPlayer, type PlayerControl, type ProgressReport } from "../components/ProtectedPlayer";
import { QuestionPanel } from "../components/QuestionPanel";
import { ClipToc } from "../components/ClipToc";
import { NotesPanel } from "../components/NotesPanel";
import { api, ApiError } from "../lib/api";
import { navigate } from "../lib/router";

type Props = { me: Me; videoId: number; jumpTo?: number; backTo: string; onAuthError: (status: number) => void };

export function WatchPage({ me, videoId, jumpTo, backTo, onAuthError }: Props) {
  const [video, setVideo] = useState<WatchVideo | null>(null);
  const [error, setError] = useState("");
  const player = useRef<PlayerControl | null>(null);

  useEffect(() => {
    setVideo(null);
    setError("");
    api<WatchVideo>(`/videos/${videoId}`)
      .then(setVideo)
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onAuthError(err.status);
        else if (err instanceof ApiError && err.status === 404) setError("ไม่พบคลิปนี้");
        else setError("โหลดคลิปไม่ได้ กรุณาลองใหม่");
      });
  }, [videoId, onAuthError]);

  const save = useCallback(
    (r: ProgressReport) => {
      api(`/videos/${videoId}/progress`, { position: r.position, delta: r.delta, duration: r.duration }, { keepalive: r.keepalive }).catch(
        (err) => {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onAuthError(err.status);
        },
      );
    },
    [videoId, onAuthError],
  );

  // ขอเปิดตรงนาที (ต้องอยู่ในความยาวคลิป) / ดูจบเกือบทั้งคลิปแล้ว → เริ่มใหม่จากต้น / ไม่งั้นเล่นต่อจากจุดค้าง
  const jumpOk = jumpTo !== undefined && video !== null && (!video.durationSec || jumpTo < video.durationSec);
  const startAt = jumpOk
    ? jumpTo!
    : video && video.durationSec && video.lastPositionSec >= video.durationSec - 10
      ? 0
      : (video?.lastPositionSec ?? 0);

  return (
    <div className="ph-watch">
      <div className="ph-watch__top">
        <button type="button" className="ph-btn ph-btn--sm ph-btn--light" onClick={() => navigate(backTo)}>
          ← กลับ
        </button>
      </div>

      {error ? <p className="ph-empty">{error}</p> : null}

      {video ? (
        <>
          <ProtectedPlayer
            key={video.id}
            youtubeId={video.youtubeId}
            startAt={startAt}
            watermark={`${me.firstName} ${me.lastName} ${me.studentPhone}`}
            onProgress={save}
            controlRef={player}
            marks={video.marks.map((m) => m.positionSec)}
          />
          <section className="ph-card ph-watch__info">
            <p className="ph-watch__chapter">{video.chapterTitle}</p>
            <h1 className="ph-watch__title">{video.title}</h1>
            {jumpOk ? null : startAt > 0 ? <p className="ph-small ph-m0">เล่นต่อจากจุดที่ดูค้างไว้</p> : null}
            {video.documents.length ? (
              <div className="ph-dl">
                {video.documents.map((d) => (
                  <a key={d.id} className="ph-dl__btn" href={d.url} target="_blank" rel="noopener noreferrer">
                    <span className="ph-dl__icon" aria-hidden="true">
                      ↗
                    </span>
                    <span className="ph-dl__text">
                      <span className="ph-bold">เปิด{DOC_KINDS[d.kind]}</span>
                      <span className="ph-small">{d.title}</span>
                    </span>
                  </a>
                ))}
              </div>
            ) : null}
            <div className="ph-actions">
              <button
                type="button"
                className="ph-btn ph-btn--sm ph-btn--ghost"
                disabled={!video.prevId}
                onClick={() => video.prevId && navigate(`/watch/${video.prevId}`)}
              >
                ← คลิปก่อนหน้า
              </button>
              <button
                type="button"
                className="ph-btn ph-btn--sm"
                disabled={!video.nextId}
                onClick={() => video.nextId && navigate(`/watch/${video.nextId}`)}
              >
                คลิปถัดไป →
              </button>
            </div>
          </section>
          <ClipToc key={`toc${video.id}`} marks={video.marks} player={player} />
          {video.quiz.count > 0 ? (
            <button
              type="button"
              className="ph-quiz-cta"
              onClick={() => {
                navigate(`/watch/${video.id}/quiz`);
                window.scrollTo(0, 0);
              }}
            >
              <span className="ph-quiz-cta__i" aria-hidden="true">
                📝
              </span>
              <span className="ph-quiz-cta__b">
                <span className="ph-quiz-cta__t">แบบทดสอบท้ายคลิป · {video.quiz.count} ข้อ</span>
                <span className="ph-quiz-cta__s">
                  {video.quiz.best === null ? "ยังไม่เคยทำ · ทำซ้ำได้" : `คะแนนสูงสุด ${video.quiz.best}/${video.quiz.count} · ทำซ้ำได้`}
                </span>
              </span>
              <span className="ph-quiz-cta__go">{video.quiz.best === null ? "เริ่มทำ" : "ทำอีกครั้ง"}</span>
            </button>
          ) : null}
          <NotesPanel key={`n${video.id}`} videoId={video.id} player={player} onAuthError={onAuthError} />
          <QuestionPanel key={`q${video.id}`} videoId={video.id} player={player} onAuthError={onAuthError} />
        </>
      ) : null}
    </div>
  );
}
