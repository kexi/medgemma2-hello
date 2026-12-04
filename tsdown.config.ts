import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { app: "site/src/app.js" },
  outDir: "dist",
  platform: "browser",
  format: "esm",
  target: "es2022",
  minify: true,
  dts: false,
  clean: true,
  copy: [
    { from: ["site/index.html", "site/style.css", "site/og.png", "site/oauth-client.json"], to: "dist" },
  ],
});
