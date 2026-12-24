// たびマップ 航空券検索：運賃APIへの中継（Cloudflare Workers + D1）の入口。処理は app.ts、運賃APIごとの違いは ignav.ts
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
