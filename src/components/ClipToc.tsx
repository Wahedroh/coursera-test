import { useEffect, useState } from "react";
import type { ClipMark } from "../../shared/engagement";
import { fmtPos } from "../../shared/questions";
import type { PlayerControl } from "./ProtectedPlayer";

/** สารบัญคลิป: กดเพื่อกระโดดไปช่วงนั้น ช่วงที่กำลังดูถูกไฮไลต์ */
export function ClipToc({ marks, player }: { marks: ClipMark[]; player: { current: PlayerControl | null } }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(player.current?.getTime() ?? 0), 1000);
    return () => clearInterval(t);
  }, [player]);
  if (!marks.length) return null;
  // ช่วงปัจจุบัน = ช่วงสุดท้ายที่เริ่มก่อนเวลาที่ดูอยู่
  const cur = marks.reduce((acc, m, i) => (m.positionSec <= now + 0.5 ? i : acc), -1);

  return (
    <section className="ph-card ph-stack ph-toc-card" aria-labelledby="toc-h">
      <h2 id="toc-h" className="ph-sec-h">
        📑 สารบัญคลิป
      </h2>
      <div className="ph-toc">
        {marks.map((m, i) => (
          <button
            key={`${m.positionSec}-${i}`}
            type="button"
            className={`ph-toc__item${i === cur ? " is-now" : ""}`}
            aria-current={i === cur ? "true" : undefined}
            onClick={() => {
              player.current?.seek(m.positionSec);
              setNow(m.positionSec);
            }}
          >
            <span className="ph-toc__t">{fmtPos(m.positionSec)}</span>
            {m.title}
          </button>
        ))}
      </div>
    </section>
  );
}
