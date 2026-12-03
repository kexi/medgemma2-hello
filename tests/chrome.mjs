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
  const result = await command("POST", base + "/execute/sync", {
    script: `
      const find = (id) => document.getElementById(id);
      const isUnanalyzed = () => find("provenance").textContent === "未解析"
        && find("notes").childElementCount === 0 && !find("source").querySelector("mark");
      const sample = find("sample");
      const startsUnanalyzed = isUnanalyzed() && !sample.hidden;
      sample.click();
      const showsManualExample = find("provenance").textContent === "手作業の見本"
        && sample.getAttribute("aria-pressed") === "true";
      const buttons = Array.from(find("notes").querySelectorAll("button"));
      const matched = buttons.every((button) => {
        button.click();
        return find("source").querySelector("mark")?.textContent === button.querySelector(".note-quote").textContent;
      });
      sample.click();
      const hidesManualExample = isUnanalyzed() && sample.getAttribute("aria-pressed") === "false";
      sample.click();
      find("edit").click();
      find("input-body").value = "An abstract without an intervention.";
      find("editor-form").requestSubmit();
      const cleared = isUnanalyzed() && sample.hidden;
      find("analyze").click();
      const setup = find("setup").open && find("hf-token").type === "password";
      return { startsUnanalyzed, showsManualExample, count: buttons.length, matched, hidesManualExample, cleared, setup };
    `,
    args: [],
  });
  assert.deepEqual(result, {
    startsUnanalyzed: true,
    showsManualExample: true,
    count: 4,
    matched: true,
    hidesManualExample: true,
    cleared: true,
    setup: true,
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
