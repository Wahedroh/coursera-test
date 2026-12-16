import type { Badge, Streak } from "../../shared/engagement";
import type { HomeData } from "../../shared/home";
import { navigate } from "../lib/router";

const DOW = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const dow = (day: string) => DOW[new Date(`${day}T00:00:00Z`).getUTCDay()];

/** ไฟเรียนต่อเนื่อง + จุด 7 วันล่าสุด (วันนี้อยู่ขวาสุด) */
export function StreakCard({ streak }: { streak: Streak }) {
  return (
    <div className="ph-streak">
      <span className="ph-streak__fire" aria-hidden="true">
        {streak.days > 0 ? "🔥" : "🌱"}
      </span>
      <span className="ph-streak__b">
        <span className="ph-streak__t">
          {streak.days > 0 ? (
            <>
              เรียนต่อเนื่อง <b>{streak.days}</b> วัน
            </>
          ) : (
            "ดูคลิปวันนี้ เพื่อจุดไฟเรียนต่อเนื่อง"
          )}
        </span>
        <span className="ph-streak__days" aria-label="7 วันล่าสุด">
          {streak.week.map((d, i) => (
            <span
              key={d.day}
              className={`ph-streak__d${d.on ? " is-on" : ""}${i === streak.week.length - 1 ? " is-today" : ""}`}
              title={d.on ? "ได้เรียน" : "ไม่ได้เรียน"}
            >
              {dow(d.day)}
            </span>
          ))}
        </span>
      </span>
    </div>
  );
}

export function CertBanner({ cert }: { cert: NonNullable<HomeData["newCert"]> }) {
  return (
    <div className="ph-cert-banner">
      <span aria-hidden="true">🎓</span>
      <span>
        ได้เกียรติบัตร {cert.kind === "course" ? `จบ${cert.title}` : `บทที่ ${cert.chapterNo} ${cert.title}`}
      </span>
      <button
        type="button"
        className="ph-btn ph-btn--sm"
        onClick={() => {
          navigate(`/certificates/${encodeURIComponent(cert.key)}`);
          window.scrollTo(0, 0);
        }}
      >
        ดู / แชร์
      </button>
    </div>
  );
}

export function BadgesCard({ badges }: { badges: Badge[] }) {
  const got = badges.filter((b) => b.earned).length;
  return (
    <section className="ph-card ph-badges" aria-labelledby="badges-h">
      <h2 id="badges-h" className="ph-sec-h">
        🏅 เหรียญของฉัน {got}/{badges.length}
      </h2>
      <div className="ph-badges__row">
        {badges.map((b) => (
          <div key={b.key} className={`ph-medal${b.earned ? "" : " is-locked"}`} title={b.desc}>
            <span className="ph-medal__i" aria-hidden="true">
              {b.icon}
            </span>
            {b.title}
            <span className="ph-sr">{b.earned ? "ได้แล้ว" : `ยังไม่ได้: ${b.desc}`}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
