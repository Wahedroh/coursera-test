#!/bin/bash
# ล้างฐานข้อมูลในเครื่อง (local D1) แล้วใส่ข้อมูลตั้งต้นสำหรับทดสอบ — ต้องเปิด dev server ที่พอร์ต 5173 อยู่
cd "$(dirname "$0")/.."
q(){ npx wrangler d1 execute DB --local --command "$1" >/dev/null 2>&1 || { echo "SQL FAILED: $1"; exit 1; }; }
H=(-H content-type:application/json -H origin:http://localhost:5173)
reg(){ curl -s -o /dev/null "${H[@]}" -X POST localhost:5173/api/auth/register -d "{\"firstName\":\"$2\",\"lastName\":\"$3\",\"school\":\"โรงเรียนทดสอบ\",\"studentPhone\":\"$1\",\"parentPhone\":\"0899999999\",\"course\":\"$4\",\"password\":\"pass111\",\"consent\":true}"; }
TABLES=$(npx wrangler d1 execute DB --local --json --command "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations'" 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)[0].results.map(r=>r.name).join(' ')))")
q "PRAGMA defer_foreign_keys = ON; $(for t in $TABLES; do printf 'DELETE FROM %s; ' "$t"; done) DELETE FROM sqlite_sequence"
reg 0860000001 สมใจ ตั้งใจเรียน m12; reg 0860000002 มานะ ขยัน m12; reg 0860000003 ชูใจ ม.สี่ m4; reg 0860000004 รอ ยืนยัน m12
q "DELETE FROM sessions; UPDATE students SET status='approved' WHERE student_phone <> '0860000004';
INSERT INTO chapters (id, course, title, sort_order) VALUES (1,'m12','การเคลื่อนที่',0),(9,'m12','บทว่าง',1),(2,'m12','กฎของนิวตัน',2);
INSERT INTO videos (id, chapter_id, title, youtube_id, duration_sec, sort_order, created_at) VALUES
 (1,1,'ความเร็ว','AAAAAAAAAA1',300,0,unixepoch()-30*86400),(2,1,'ความเร่ง','AAAAAAAAAA2',300,1,unixepoch()-30*86400),
 (3,2,'กฎข้อที่ 1','AAAAAAAAAA3',300,0,unixepoch()-8*86400),(4,2,'กฎข้อที่ 2','AAAAAAAAAA4',300,1,unixepoch())"
