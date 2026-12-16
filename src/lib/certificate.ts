// วาดเกียรติบัตรบนเครื่องนักเรียน (ไม่เก็บรูปบนเซิร์ฟเวอร์) ขนาด 1600×1131 (สัดส่วน A4 แนวนอน)

export const CERT_W = 1600;
export const CERT_H = 1131;
export type CertInfo = { name: string; heading: string; detail: string; date: string };

const NAVY = "#123b6e";
const NAVY_D = "#0b2a52";
const YELLOW = "#f7b81f";
const ORANGE = "#f26b1d";

/** รอฟอนต์ที่ใช้ให้โหลดครบก่อนวาด (ไม่งั้นตัวอักษรไทยจะเป็นฟอนต์สำรอง) */
export async function loadCertFonts(): Promise<void> {
  const sample = "เกียรติบัตรขอมอบให้ครูวาเฮด Physics Head 0123";
  await Promise.all(
    ["400 40px Kanit", "600 40px Kanit", "800 40px Kanit", "900 40px Kanit", "400 40px Itim"].map((f) =>
      document.fonts.load(f, sample).catch(() => undefined),
    ),
  );
}

function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number, family = "Kanit") {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > max && s > 20) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawCertificate(canvas: HTMLCanvasElement, c: CertInfo): void {
  canvas.width = CERT_W;
  canvas.height = CERT_H;
  const ctx = canvas.getContext("2d")!;
  // พื้นหลังไล่สีกรม → ส้ม แบบธีมเพจ
  const bg = ctx.createLinearGradient(0, 0, CERT_W, CERT_H);
  bg.addColorStop(0, NAVY_D);
  bg.addColorStop(0.55, "#1d4f8f");
  bg.addColorStop(1, ORANGE);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CERT_W, CERT_H);
  // การ์ดขาว ขอบเหลือง
  ctx.save();
  ctx.shadowColor = "rgba(5,20,45,.5)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, 50, 50, CERT_W - 100, CERT_H - 100, 44);
  ctx.fillStyle = "#f6f6f3";
  ctx.fill();
  ctx.restore();
  roundRect(ctx, 50, 50, CERT_W - 100, CERT_H - 100, 44);
  ctx.lineWidth = 10;
  ctx.strokeStyle = YELLOW;
  ctx.stroke();
  roundRect(ctx, 78, 78, CERT_W - 156, CERT_H - 156, 30);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(18,59,110,.25)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cx = CERT_W / 2;
  // หัวข้อแบบสติกเกอร์: ขอบกรม + ขอบขาว + ตัวเหลือง
  ctx.font = "900 150px Kanit";
  ctx.lineJoin = "round";
  ctx.lineWidth = 40;
  ctx.strokeStyle = NAVY_D;
  ctx.strokeText("เกียรติบัตร", cx, 300);
  ctx.lineWidth = 20;
  ctx.strokeStyle = "#fff";
  ctx.strokeText("เกียรติบัตร", cx, 300);
  ctx.fillStyle = YELLOW;
  ctx.fillText("เกียรติบัตร", cx, 300);

  ctx.fillStyle = NAVY_D;
  ctx.font = "600 38px Kanit";
  ctx.fillText("ขอมอบให้", cx, 400);
  fit(ctx, c.name, 900, 96, 1200);
  ctx.fillStyle = NAVY;
  ctx.fillText(c.name, cx, 520);

  fit(ctx, c.heading, 800, 44, 1300);
  ctx.fillStyle = ORANGE;
  ctx.fillText(c.heading, cx, 610);
  fit(ctx, c.detail, 400, 32, 1300);
  ctx.fillStyle = "#50607a";
  ctx.fillText(c.detail, cx, 670);

  // ลงชื่อ
  ctx.fillStyle = NAVY;
  ctx.font = "400 64px Itim";
  ctx.fillText("ครูวาเฮด", 520, 860);
  ctx.fillRect(390, 885, 260, 4);
  ctx.font = "600 30px Kanit";
  ctx.fillStyle = NAVY_D;
  ctx.fillText("ครูผู้สอน", 520, 930);
  ctx.font = "800 44px Kanit";
  const brand1 = "เรียนฟิสิกส์ ";
  const brand2 = ": ";
  const brand3 = "Physics Head";
  const w1 = ctx.measureText(brand1).width;
  const w2 = ctx.measureText(brand2).width;
  const w3 = ctx.measureText(brand3).width;
  let x = 1080 - (w1 + w2 + w3) / 2;
  ctx.textAlign = "left";
  ctx.fillStyle = NAVY_D;
  ctx.fillText(brand1, x, 880);
  x += w1;
  ctx.fillStyle = YELLOW;
  ctx.fillText(brand2, x, 880);
  x += w2;
  ctx.fillStyle = NAVY_D;
  ctx.fillText(brand3, x, 880);
  ctx.font = "400 30px Kanit";
  ctx.fillStyle = "#50607a";
  ctx.textAlign = "center";
  ctx.fillText(c.date, 1080, 930);

  // ตกแต่งมุม
  ctx.font = "120px serif";
  ctx.fillText("🏅", 190, 250);
  ctx.fillText("⚛️", CERT_W - 190, 250);
}

/** canvas → ไฟล์ PNG */
export const certBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/png"));
