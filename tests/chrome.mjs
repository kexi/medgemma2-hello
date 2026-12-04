import assert from "node:assert/strict";

// ChromeDriver is supplied by the GitHub-hosted runner.
const driver = "http://127.0.0.1:9515";
async function command(method, path, payload) {
  const response = await fetch(driver + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const { value } = await response.json();
  assert.ok(response.ok, value?.message);
  return value;
}

const session = await command("POST", "/session", {
  capabilities: { alwaysMatch: {
    browserName: "chrome",
    "goog:chromeOptions": { args: ["--headless=new", "--enable-unsafe-swiftshader"] },
  } },
});
const base = "/session/" + session.sessionId;
try {
  await command("POST", base + "/url", { url: process.argv[2] });
  const result = await command("POST", base + "/execute/async", {
    script: `
      const done = arguments[arguments.length - 1];
      (async () => {
        const find = (id) => document.getElementById(id);
        const isUnanalyzed = () => find("provenance").textContent === "未解析"
          && find("notes").childElementCount === 0 && !find("source").querySelector("mark");
        const startsUnanalyzed = isUnanalyzed() && find("source").textContent.length > 0;
        const hasNoManualExample = !find("sample") && !Object.hasOwn(example, "quotes");
        find("analyze").click();
        const setup = find("setup").open && find("hf-login").type === "submit" && find("hf-token").type === "password" && isUnanalyzed();
        find("setup").close();

        const quote = "歩数を記録する習慣のない成人80人";
        const response = Promise.withResolvers();
        engine = { createConversation: async () => ({
          sendMessage: () => response.promise,
          delete: async () => {},
        }) };
        const analyzing = analyze();
        const noNotesWhileWaiting = isUnanalyzed();
        response.resolve({ content: JSON.stringify({ P: quote, I: null, C: null, O: null }) });
        await analyzing;
        const matched = find("provenance").textContent === "MedGemma 2 の抽出"
          && find("source").querySelector("mark")?.textContent === quote
          && find("notes").querySelector(".note-quote")?.textContent === quote;
        find("edit").click();
        find("input-body").value = "An abstract without an intervention.";
        find("editor-form").requestSubmit();
        return { startsUnanalyzed, hasNoManualExample, setup, noNotesWhileWaiting, matched, cleared: isUnanalyzed() };
      })().then(done, error => done(String(error)));
    `,
    args: [],
  });
  assert.deepEqual(result, {
    startsUnanalyzed: true,
    hasNoManualExample: true,
    setup: true,
    noNotesWhileWaiting: true,
    matched: true,
    cleared: true,
  });
  console.log("Chrome", session.capabilities.browserVersion, process.argv[2], "PICO highlights, editor and Hugging Face setup passed.");

  await command("POST", base + "/timeouts", { script: 120000 });
  const sdk = await command("POST", base + "/execute/async", {
    script: `
      const done = arguments[arguments.length - 1];
      (async () => {
        const { Engine, loadLiteRtLm } = await import(sdkBase + "/+esm");
        await loadLiteRtLm(sdkBase + "/wasm/");
        return typeof Engine.create;
      })().then(done, error => done(String(error)));
    `,
    args: [],
  });
  assert.equal(sdk, "function", "Chrome could not initialize the published LiteRT-LM Web SDK");
  console.log("LiteRT-LM JS and WASM initialized.");
} finally {
  await command("DELETE", base);
}
