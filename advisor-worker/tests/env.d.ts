declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    ACCESS_KEYS_JSON: string;
    ALLOWED_ORIGINS: string;
    ANTHROPIC_API_KEY: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}
