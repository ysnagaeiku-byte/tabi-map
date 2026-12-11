-- 1日ごとの利用量（キーまたは接続元ごと）。会話の中身は保存しない
CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,              -- 日本時間の日付 YYYY-MM-DD
  subject TEXT NOT NULL,          -- key:<ラベル> または ip:<接続元のハッシュ>
  requests INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_micro_usd INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, subject)
);
