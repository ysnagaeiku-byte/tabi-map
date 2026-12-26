-- Google が請求する品目（SKU）ごとの、1か月の回数。mon は Google の請求の月（太平洋時間）、id は端末がでたらめに作った番号（中継サーバーが数えた分は srv）。場所や検索した言葉は持たない
CREATE TABLE IF NOT EXISTS gmlog (mon TEXT NOT NULL, id TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (mon, id, k));
