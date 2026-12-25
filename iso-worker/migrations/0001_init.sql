-- Google に問い合わせた回数（日本時間の日ごと）。subject は all（全体）または ip:<その日だけの塩を混ぜたハッシュ>
CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  subject TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, subject)
);
-- 接続元のハッシュに混ぜる値。日ごとに作り直し、古い日の分は消す（あとから接続元をたどれないようにする）
CREATE TABLE IF NOT EXISTS salt (day TEXT PRIMARY KEY, v TEXT NOT NULL);
