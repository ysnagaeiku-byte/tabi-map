-- 「試供・通常版」の招待リンク（1人に1つ）と、そのリンクを使った端末（端末がでたらめに作る番号だけ。名前や場所は持たない）
CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, name TEXT NOT NULL, max INTEGER NOT NULL, made INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS invdev (code TEXT NOT NULL, id TEXT NOT NULL, first INTEGER NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (code, id));
