// 使える提供元の一覧。どれを使うかは wrangler.jsonc の TRAIN_PROVIDER・BUS_PROVIDER で決める（プログラムは直さなくてよい）
import { navitime } from "./navitime";
import { transitLs8h } from "./transit-ls8h";
import type { Kind, Provider } from "./types";

export const PROVIDERS: Provider[] = [navitime, transitLs8h];
export const DEFAULT_PROVIDER: Record<Kind, string> = { train: "navitime", bus: "transit-ls8h" };

export function pickProvider(kind: Kind, name: string | undefined, list: Provider[] = PROVIDERS): Provider {
  const by = (n: string) => list.find((p) => p.name === n && p.kinds.includes(kind));
  const p = by(name ?? "") ?? by(DEFAULT_PROVIDER[kind]) ?? list.find((x) => x.kinds.includes(kind));
  if (!p) throw new Error("no provider: " + kind);
  return p;
}
