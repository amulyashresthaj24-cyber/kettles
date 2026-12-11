import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Pure helpers shared by the edge functions run under node too; anything
    // that imports from a URL (Deno-only) stays out of these tests.
    include: ["src/**/*.test.ts", "supabase/functions/_shared/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
