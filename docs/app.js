"use strict";

const byId = (id) => document.getElementById(id);
const modelName = "medgemma-2-e4b-it.litertlm";
const modelUrl = "hf://litert-community/medgemma-2-e4b-it-litert-lm@main/" + modelName;
const sdkBase = "https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1";
let article = example;
let results, selected;
let provenance = "未解析";
let engine, conversation;
let busy = false;
let cancelled = false;

function renderSource() {
  const source = byId("source");
  source.replaceChildren();
  const quote = results?.[selected]?.quote;
  if (!quote) {
    source.textContent = article.body;
    return;
  }
  const parts = article.body.split(quote);
  source.append(parts[0]);
  for (const after of parts.slice(1)) {
    const mark = document.createElement("mark");
    mark.textContent = quote;
    source.append(mark, after);
  }
}

function selectNote(key) {
  selected = key;
  for (const button of byId("notes").children) {
    button.setAttribute("aria-pressed", String(button.dataset.key === selected));
  }
  renderSource();
  const mark = byId("source").querySelector("mark");
  mark?.scrollIntoView({ block: "nearest" });
}

function render() {
  byId("source-title").textContent = article.title;
  byId("source-kind").textContent = article === example ? "架空の研究抄録" : "入力した抄録";
  byId("provenance").textContent = provenance;
  const isManualExample = provenance === "手作業の見本";
  const hasModelResult = provenance === "MedGemma 2 の抽出";
  byId("sample").hidden = article !== example || hasModelResult;
  byId("sample").setAttribute("aria-pressed", String(isManualExample));
  byId("notes-hint").textContent = results
    ? "付箋を選ぶと原文の該当箇所に印がつきます。"
    : "「MedGemma 2 で解析」を押すと、ここに結果が表示されます。";
  renderSource();
  byId("notes").replaceChildren();
  if (!results) return;
  for (const field of fields) {
    const result = results[field.key];
    const button = document.createElement("button");
    button.className = "note";
    button.dataset.key = field.key;
    button.disabled = result.status !== "found";
    button.setAttribute("aria-pressed", String(selected === field.key));
    button.style.setProperty("--swatch", field.color);
    const letter = document.createElement("span");
    letter.className = "note-letter";
    letter.textContent = field.key;
    const detail = document.createElement("span");
    const name = document.createElement("span");
    name.className = "note-name";
    name.textContent = field.name;
    const english = document.createElement("small");
    english.lang = "en";
    english.textContent = field.english;
    const quote = document.createElement("span");
    quote.className = "note-quote";
    const labels = { missing: "該当する記載を抽出できませんでした", unmatched: "引用が原文と一致しませんでした" };
    quote.textContent = result.quote ?? labels[result.status];
    name.append(english);
    detail.append(name, quote);
    button.append(letter, detail);
    button.addEventListener("click", () => selectNote(field.key));
    byId("notes").append(button);
  }
}

function clearResults() {
  results = null;
  selected = null;
  provenance = "未解析";
}

function toggleExample() {
  const isManualExample = provenance === "手作業の見本";
  if (isManualExample) {
    clearResults();
  } else {
    results = readQuotes(JSON.stringify(example.quotes), example.body);
    selected = "P";
    provenance = "手作業の見本";
  }
  byId("status").textContent = "";
  render();
}

function setBusy(value) {
  busy = value;
  for (const id of ["analyze", "edit", "sample"]) byId(id).disabled = value;
}

async function analyze(model) {
  if (busy) return;
  setBusy(true);
  cancelled = false;
  if (provenance === "手作業の見本") {
    clearResults();
    render();
  }
  try {
    if (!engine) {
      byId("status").textContent = model instanceof File
        ? "LiteRT-LM を起動し、モデルを GPU に読み込んでいます…"
        : "Hugging Face のモデルを読み込んでいます。初回は約4.69 GBを取得します。このタブを開いたままお待ちください。";
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) throw new Error("WebGPU を利用できません。Chrome のグラフィック アクセラレーションを確認してください。");
      const { Engine, loadLiteRtLm } = await import(sdkBase + "/+esm");
      await loadLiteRtLm(sdkBase + "/wasm/");
      engine = await Engine.create({ model, mainExecutorSettings: { maxNumTokens: 8192 } });
    }
    byId("status").textContent = "MedGemma 2 が抄録から引用を選んでいます…";
    const answer = await extractPico(engine, article.body, (chat) => {
      conversation = chat;
      byId("cancel").hidden = !chat;
      byId("cancel").disabled = false;
    });
    if (cancelled) return;
    results = answer;
    selected = fields.find(({ key }) => answer[key].status === "found")?.key;
    provenance = "MedGemma 2 の抽出";
    render();
    byId("status").textContent = "解析が完了しました。各付箋の引用を原文で確認できます。";
  } catch (error) {
    if (!cancelled) {
      let message = String(error.message ?? error).replace(/hf_[a-zA-Z0-9]+/g, "•••");
      if (error instanceof SyntaxError) message = "応答を JSON として読めませんでした。";
      const accessDenied = /\b(401|403)\b|unauth|forbidden|gated/i.test(message);
      if (accessDenied) message = "公式モデルの利用条件への同意と、トークンの gated model 読み取り権限を確認してください。";
      byId("status").textContent = "解析できませんでした。" + message + " 抄録を保ったまま再試行できます。";
    }
    // GPU device loss also invalidates the engine for subsequent requests.
    const previous = engine;
    engine = null;
    try { await previous?.delete(); } catch { /* The device may already be gone. */ }
  } finally {
    if (cancelled) byId("status").textContent = "解析を中止しました。";
    setBusy(false);
    byId("cancel").hidden = true;
  }
}

byId("analyze").addEventListener("click", () => {
  if (engine) return void analyze();
  if (!globalThis.isSecureContext || !navigator.gpu) {
    byId("status").textContent = "HTTPS または localhost から WebGPU 対応の Chrome で開いてください。";
    return;
  }
  byId("setup").showModal();
});
byId("download-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = byId("hf-token");
  const accessToken = input.value.trim();
  if (!accessToken) return;
  byId("setup").close();
  void analyze({ url: modelUrl, accessToken });
});
byId("setup").addEventListener("close", () => { byId("hf-token").value = ""; });
byId("model").addEventListener("change", () => {
  const file = byId("model").files[0];
  const isStandardBundle = file?.name.replace(/ \(\d+\)(?=\.litertlm$)/, "") === modelName;
  byId("load").disabled = !isStandardBundle;
  byId("setup-error").textContent = file && !isStandardBundle ? modelName + " を選択してください。" : "";
});
byId("load").addEventListener("click", () => {
  byId("setup").close();
  void analyze(byId("model").files[0]);
});
byId("cancel").addEventListener("click", () => {
  cancelled = true;
  byId("cancel").disabled = true;
  conversation?.cancel();
});
byId("sample").addEventListener("click", toggleExample);
byId("edit").addEventListener("click", () => {
  byId("input-title").value = article.title;
  byId("input-body").value = article.body;
  byId("editor").showModal();
});
byId("input-body").addEventListener("input", () => byId("input-body").setCustomValidity(""));
byId("editor-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = byId("input-body");
  const body = input.value.trim();
  if (!body) {
    input.setCustomValidity("抄録を入力してください。");
    input.reportValidity();
    return;
  }
  article = { title: byId("input-title").value.trim() || "無題の抄録", body };
  clearResults();
  byId("status").textContent = "";
  byId("editor").close();
  render();
});
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => byId(button.dataset.close).close());
}
render();
