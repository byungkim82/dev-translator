/// <reference types="@cloudflare/workers-types" />

declare global {
  interface CloudflareEnv {
    DB: D1Database;
    AI: Ai;
    GEMINI_API_KEY: string;
  }
}

export {};
