-- แบบทดสอบท้ายคลิป, สารบัญคลิป, โน้ตส่วนตัว, เหรียญ/เกียรติบัตร, ไฟเรียนต่อเนื่อง
CREATE TABLE video_marks (
  id            INTEGER PRIMARY KEY,
  video_id      INTEGER NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  position_sec  INTEGER NOT NULL CHECK (position_sec >= 0),
  title         TEXT NOT NULL,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX video_marks_video ON video_marks (video_id, position_sec);

CREATE TABLE quiz_questions (
  id          INTEGER PRIMARY KEY,
  video_id    INTEGER NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  body        TEXT NOT NULL,
  choices     TEXT NOT NULL,            -- JSON array ของตัวเลือก 4 ข้อ
  answer      INTEGER NOT NULL CHECK (answer BETWEEN 0 AND 3),
  explain     TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX quiz_questions_video ON quiz_questions (video_id, sort_order, id);

CREATE TABLE quiz_attempts (
  id          INTEGER PRIMARY KEY,
  student_id  INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  video_id    INTEGER NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  score       INTEGER NOT NULL,
  total       INTEGER NOT NULL,
  answers     TEXT NOT NULL,            -- JSON {"<questionId>": choice}
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX quiz_attempts_student ON quiz_attempts (student_id, video_id);
CREATE INDEX quiz_attempts_video ON quiz_attempts (video_id, student_id);

CREATE TABLE notes (
  id            INTEGER PRIMARY KEY,
  student_id    INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  video_id      INTEGER NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  position_sec  INTEGER,
  body          TEXT NOT NULL,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX notes_student_video ON notes (student_id, video_id, created_at);

CREATE TABLE student_awards (
  student_id  INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  key         TEXT NOT NULL,            -- badge:<ชื่อ> | cert:chapter:<id> | cert:course:<course>
  title       TEXT NOT NULL,
  earned_at   INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (student_id, key)
);

ALTER TABLE students ADD COLUMN streak_days INTEGER NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN streak_last_day TEXT;
