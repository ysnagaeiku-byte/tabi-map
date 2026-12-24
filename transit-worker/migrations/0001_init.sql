-- 提供元への問い合わせの回数（日本時間の日ごと）。subject は train｜bus｜suggest のあとに :all（全体）または :ip:<その日だけの塩を混ぜたハッシュ>
CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  subject TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, subject)
);
-- 同じ条件の検索結果の使い回し（使い回しを認めている提供元の分だけ。だれが調べたかは残さない）
CREATE TABLE IF NOT EXISTS cache (
  k TEXT PRIMARY KEY,
  exp INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cache_exp ON cache (exp);
-- 接続元のハッシュに混ぜる値。日ごとに作り直し、古い日の分は消す（あとから接続元をたどれないようにする）
CREATE TABLE IF NOT EXISTS salt (day TEXT PRIMARY KEY, v TEXT NOT NULL);
