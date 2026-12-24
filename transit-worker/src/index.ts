// たびマップ 列車・バスの検索：提供元への中継（Cloudflare Workers + D1）の入口。処理は app.ts、提供元ごとの違いは navitime.ts・transit-ls8h.ts
import { handle, json, logResult, type Env } from "./app";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env, Date.now());
    } catch {
      logResult("any", "internal_error"); // 例外の内容はログに出さない
      return json(500, { error: "internal_error" });
    }
  },
} satisfies ExportedHandler<Env>;
