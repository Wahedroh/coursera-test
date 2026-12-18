import { useEffect, useRef, useState } from "react";
import type { Awards, Certificate } from "../../shared/engagement";
import type { Me } from "../../shared/validate";
import { COURSES } from "../../shared/validate";
import { StickerTitle } from "../components/StickerTitle";
import { StudentShell } from "../components/StudentShell";
import { api, ApiError } from "../lib/api";
import { certBlob, drawCertificate, loadCertFonts } from "../lib/certificate";
import { navigate } from "../lib/router";

type Props = { me: Me; certKey?: string; onAuthError: (status: number) => void };

const fmtDate = (sec: number) => new Date(sec * 1000).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" });
const go = (to: string) => {
  navigate(to);
  window.scrollTo(0, 0);
};

/** เกียรติบัตรของฉัน: รายการ (certKey ว่าง) หรือดูใบเดียว */
export function CertificatesPage({ me, certKey, onAuthError }: Props) {
  const [data, setData] = useState<Awards | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Awards>("/awards")
      .then(setData)
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) onAuthError(err.status);
        else setError("โหลดเกียรติบัตรไม่ได้ กรุณาลองใหม่");
      });
  }, [onAuthError]);

  const cert = certKey ? data?.certificates.find((c) => c.key === certKey) : undefined;

  return (
    <StudentShell active="account">
      <StickerTitle top="เรียนย้อนหลัง" bottom="ฟิสิกส์" subtitle="เกียรติบัตร" />
      <div className="ph-stack">
        {error ? (
          <p className="ph-error" role="alert">
            {error}
          </p>
        ) : null}
        {certKey && data ? (
          cert && cert.earnedAt ? (
            <CertView me={me} cert={cert} />
          ) : (
            <p className="ph-empty">{cert ? `ยังไม่ได้รับเกียรติบัตรนี้ (ดูแล้ว ${cert.done}/${cert.total} คลิป)` : "ไม่พบเกียรติบัตรนี้"}</p>
          )
        ) : null}
        {data ? (
          <section className="ph-card ph-stack">
            <h2 className="ph-sec-h">🎓 เกียรติบัตรของฉัน</h2>
            {data.certificates.length === 0 ? <p className="ph-note ph-m0">ยังไม่มีคลิปในคอร์สนี้</p> : null}
            <ul className="ph-certs">
              {data.certificates.map((c) => (
                <li key={c.key}>
                  {c.earnedAt ? (
                    <button type="button" className="ph-alert-row" onClick={() => go(`/certificates/${encodeURIComponent(c.key)}`)}>
                      <span className="ph-alert-row__i" aria-hidden="true">
                        ✅
                      </span>
                      <span className="ph-alert-row__t">
                        {c.kind === "course" ? `จบ${c.title} (ใบใหญ่)` : `บทที่ ${c.chapterNo} ${c.title}`}
                      </span>
                      <span className="ph-small">{fmtDate(c.earnedAt)}</span>
                      <span className="ph-alert-row__go" aria-hidden="true">
                        ›
                      </span>
                    </button>
                  ) : (
                    <div className="ph-alert-row is-locked">
                      <span className="ph-alert-row__i" aria-hidden="true">
                        🔒
                      </span>
                      <span className="ph-alert-row__t">{c.kind === "course" ? `จบ${c.title} (ใบใหญ่)` : `บทที่ ${c.chapterNo} ${c.title}`}</span>
                      <span className="ph-small">
                        ดูแล้ว {c.done}/{c.total} คลิป
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <p className="ph-small ph-m0">ได้เกียรติบัตรอัตโนมัติเมื่อดูจบทุกคลิปในบท และใบใหญ่เมื่อดูจบทั้งคอร์ส</p>
          </section>
        ) : null}
      </div>
    </StudentShell>
  );
}

function CertView({ me, cert }: { me: Me; cert: Certificate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");
  const name = `${me.firstName} ${me.lastName}`;
  const heading =
    cert.kind === "course"
      ? `เรียนจบ${COURSES[me.course]} ครบทุกคลิป`
      : `เรียนจบ บทที่ ${cert.chapterNo ?? ""} ${cert.title} · ${COURSES[me.course]}`.replace("  ", " ");
  const fileName = `เกียรติบัตร-${cert.kind === "course" ? COURSES[me.course] : cert.title}.png`.replace(/[\\/:*?"<>|]/g, "-");

  useEffect(() => {
    let off = false;
    loadCertFonts().then(() => {
      if (off || !ref.current) return;
      drawCertificate(ref.current, { name, heading, detail: `ดูครบ ${cert.total} คลิป`, date: fmtDate(cert.earnedAt!) });
      ref.current.dataset.ready = "1";
      setReady(true);
    });
    return () => {
      off = true;
    };
  }, [name, heading, cert.total, cert.earnedAt]);

  const save = async () => {
    const blob = await certBlob(ref.current!);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const share = async () => {
    setMsg("");
    try {
      const file = new File([await certBlob(ref.current!)], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "เกียรติบัตร" });
      else {
        await save();
        setMsg("เครื่องนี้แชร์ตรงไม่ได้ บันทึกรูปให้แล้ว นำไปโพสต์ได้เลย");
      }
    } catch {
      /* ผู้ใช้กดยกเลิกการแชร์ */
    }
  };

  return (
    <section className="ph-stack ph-cert-view">
      <canvas ref={ref} className="ph-cert-canvas" aria-label={`เกียรติบัตรของ ${name}: ${heading}`} />
      <div className="ph-cert-actions">
        <button type="button" className="ph-btn" onClick={save} disabled={!ready}>
          ⬇ บันทึกรูป
        </button>
        <button type="button" className="ph-btn ph-btn--light" onClick={share} disabled={!ready}>
          แชร์
        </button>
      </div>
      {msg ? <p className="ph-note ph-m0">{msg}</p> : null}
    </section>
  );
}
