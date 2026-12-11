import { createHash } from "node:crypto";
import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { KEY_A, KEY_B, ORIGIN_PROD } from "./tests/fixtures.ts";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            ACCESS_KEYS_JSON: JSON.stringify({ 自分: sha(KEY_A), 家族: sha(KEY_B) }),
            ALLOWED_ORIGINS: ORIGIN_PROD,
            ANTHROPIC_API_KEY: "test-not-a-real-key",
          },
        },
      }),
    ],
    test: { setupFiles: ["./tests/apply-migrations.ts"] },
  };
});
