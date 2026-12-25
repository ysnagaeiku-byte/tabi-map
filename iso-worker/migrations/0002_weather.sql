-- 天気の予報を短い間だけ残す（Google の規約で許された時間より短く）。k は d:緯度,経度（1日ごと）／h:緯度,経度（1時間ごと）／off（認証で断られた印）。exp を過ぎた行は、15分ごとの定期の処理で消す
CREATE TABLE IF NOT EXISTS wx (k TEXT PRIMARY KEY, exp INTEGER NOT NULL, v TEXT NOT NULL);
