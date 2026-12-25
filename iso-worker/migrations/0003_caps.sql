-- アプリ全体の設定（いまは caps＝「Google の1日の上限」の全員の値だけ）
CREATE TABLE IF NOT EXISTS conf (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL);
