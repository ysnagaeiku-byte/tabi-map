// たびマップ アイソクロンマップと、その先の天気・利用回数の記録：Google Isochrones API・Weather API への中継（Cloudflare Workers + D1）の入口。処理は app.ts
import { handle, json, logResult, type Env } from "./app";
import { billCron, purgeBill } from "./bill";
import { bqCron } from "./gcp";
import { purge } from "./weather";
import { purgeInvites } from "./pass";
import { purgePeople } from "./people";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env, Date.now());
    } catch {
      logResult("any", "internal_error"); // 例外の内容はログに出さない
      return json(500, { error: "internal_error" });
    }
  },
  // 期限の切れた予報と、古い利用回数の記録を消し、月の初めの為替などを控える（wrangler.jsonc の triggers）
  async scheduled(_c: ScheduledController, env: Env): Promise<void> {
    await purge(env, Date.now());
    await env.DB.batch([...purgePeople(env, Date.now()), ...purgeInvites(env, Date.now()), ...purgeBill(env, Date.now())]);
    await billCron(env, Date.now());
    await bqCron(env, Date.now());
  },
} satisfies ExportedHandler<Env>;
