-- 友人に渡している「試供・通常版」と管理者の端末が、1日にどのAPIを何回使ったか（どこへ行ったか・何を検索したかは持たない）
CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, dev TEXT NOT NULL, first INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS uselog (day TEXT NOT NULL, id TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, id, k));
