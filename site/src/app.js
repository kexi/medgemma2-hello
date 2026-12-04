import { createAbstractChat } from "./chat.js";
import { example, extractPico, fields } from "./pico.js";

const byId = (id) => document.getElementById(id);
const modelName = "medgemma-2-e4b-it.litertlm";
const modelUrl = "hf://litert-community/medgemma-2-e4b-it-litert-lm@main/" + modelName;
const sdkBase = "https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1";
// Hugging Face reads this Client ID Metadata Document, so no app has to be registered on the Hub.
const oauthClientId = "https://kexi.github.io/medgemma2-hello/oauth-client.json";
const oauthScope = "openid profile gated-repos";
const oauthStorageKey = "pico-oauth";
let article = example;
let results, selected;
let provenance = "未解析";
let engine, conversation;
let busy = false;
let cancelled = false;
let abstractChat = null;
let chatCancelled = false;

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

function setBusy(value) {
  busy = value;
  for (const id of ["analyze", "edit", "chat-reset"]) byId(id).disabled = value;
  updateChatControls();
}

function updateChatControls() {
  const isReady = Boolean(engine);
  const hasQuestion = byId("chat-input").value.trim().length > 0;
  byId("chat-input").disabled = !isReady;
  byId("chat-send").disabled = !isReady || busy || !hasQuestion;
  byId("chat-reset").hidden = byId("chat-log").childElementCount === 0;
  byId("chat-hint").textContent = isReady
    ? "抄録の内容について質問できます。回答は抄録だけを根拠にします。"
    : "「MedGemma 2 で解析」でモデルを読み込むと、この抄録について質問できます。";
}

async function resetChat() {
  const previous = abstractChat;
  abstractChat = null;
  byId("chat-log").replaceChildren();
  updateChatControls();
  try { await previous?.close(); } catch { /* The engine may already be gone. */ }
}

function appendChatMessage(role, text) {
  const item = document.createElement("li");
  item.dataset.role = role;
  const body = document.createElement("span");
  body.textContent = text;
  item.append(body);
  byId("chat-log").append(item);
  return item;
}

async function askQuestion(question) {
  if (busy || !engine) return;
  setBusy(true);
  chatCancelled = false;
  const log = byId("chat-log");
  appendChatMessage("Q", question);
  const answer = appendChatMessage("A", "考えています…");
  const answerText = answer.querySelector("span");
  log.setAttribute("aria-busy", "true");
  log.scrollTop = log.scrollHeight;
  byId("chat-input").value = "";
  byId("chat-cancel").hidden = false;
  byId("chat-cancel").disabled = false;
  abstractChat ??= createAbstractChat(engine, article.body);
  try {
    const text = await abstractChat.ask(question, (partial) => {
      answerText.textContent = partial;
      log.scrollTop = log.scrollHeight;
    });
    if (!text.trim()) answerText.textContent = "回答が空でした。質問を言い換えてください。";
  } catch (error) {
    if (chatCancelled) {
      const isEmpty = answerText.textContent === "考えています…";
      answerText.textContent = (isEmpty ? "" : answerText.textContent + "\n") + "（回答を中止しました）";
    } else {
      answer.classList.add("error");
      answerText.textContent = "回答できませんでした。" + String(error.message ?? error)
        + " 会話が長くなった場合は「会話をリセット」を押してください。";
    }
  } finally {
    log.removeAttribute("aria-busy");
    byId("chat-cancel").hidden = true;
    setBusy(false);
    byId("chat-input").focus();
  }
}

function formatGigabytes(bytes) {
  return (bytes / 1e9).toFixed(2);
}

function showDownloadProgress(loaded, total) {
  const bar = byId("progress");
  bar.hidden = false;
  if (!total) {
    bar.removeAttribute("value");
    byId("status").textContent = "Hugging Face からモデルを取得しています… " + formatGigabytes(loaded) + " GB";
    return;
  }
  bar.max = total;
  bar.value = loaded;
  const percent = Math.floor((loaded / total) * 100);
  byId("status").textContent = "Hugging Face からモデルを取得しています… "
    + formatGigabytes(loaded) + " / " + formatGigabytes(total) + " GB（" + percent + "%）。このタブを開いたままお待ちください。";
}

// Why not pass the hf:// source to Engine.create: SDK 0.20.1 reports no download progress, so the page
// downloads the resolved file itself and hands the counted stream to the engine. The SDK's SHA-256 check
// of a ModelSource is skipped for a stream; the file still comes over HTTPS from the commit-pinned URL.
async function downloadWithProgress(resolveModel, model) {
  const { model: resolved } = await resolveModel(model);
  const source = typeof resolved === "string" ? { url: resolved } : resolved;
  const response = await fetch(source.url, { headers: { Authorization: "Bearer " + model.accessToken } });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const total = source.size || Number(response.headers.get("Content-Length")) || 0;
  let loaded = 0;
  let shownPercent = -1;
  showDownloadProgress(0, total);
  const counter = new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      const percent = total ? Math.floor((loaded / total) * 100) : Math.floor(loaded / 1e8);
      const hasVisibleChange = percent !== shownPercent;
      if (hasVisibleChange) {
        shownPercent = percent;
        showDownloadProgress(loaded, total);
      }
      controller.enqueue(chunk);
    },
    flush() {
      byId("progress").hidden = true;
      byId("status").textContent = "モデルの取得が完了しました。GPU に読み込んでいます…";
    },
  });
  return response.body.pipeThrough(counter);
}

async function analyze(model) {
  if (busy) return;
  setBusy(true);
  cancelled = false;
  try {
    if (!engine) {
      byId("status").textContent = model instanceof File
        ? "LiteRT-LM を起動し、モデルを GPU に読み込んでいます…"
        : "Hugging Face のモデルを読み込んでいます。初回は約4.69 GBを取得します。このタブを開いたままお待ちください。";
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) throw new Error("WebGPU を利用できません。Chrome のグラフィック アクセラレーションを確認してください。");
      const { Engine, loadLiteRtLm, resolveModel } = await import(sdkBase + "/+esm");
      await loadLiteRtLm(sdkBase + "/wasm/");
      const input = model instanceof File ? model : await downloadWithProgress(resolveModel, model);
      engine = await Engine.create({ model: input, mainExecutorSettings: { maxNumTokens: 8192 } });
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
      if (accessDenied) message = "公式ページでの利用条件への同意と、トークンの gated model 読み取り権限を確認してください。ダウンロードしたファイルを選んで解析することもできます。";
      byId("status").textContent = "解析できませんでした。" + message + " 抄録を保ったまま再試行できます。";
    }
    // GPU device loss also invalidates the engine for subsequent requests.
    await resetChat();
    const previous = engine;
    engine = null;
    try { await previous?.delete(); } catch { /* The device may already be gone. */ }
  } finally {
    if (cancelled) byId("status").textContent = "解析を中止しました。";
    byId("progress").hidden = true;
    setBusy(false);
    byId("cancel").hidden = true;
  }
}

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomBase64Url(length) {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(length)));
}

function oauthRedirectUri() {
  return location.origin + location.pathname;
}

async function startHuggingFaceLogin() {
  const verifier = randomBase64Url(32);
  const state = randomBase64Url(16);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  // Why not localStorage: the one-time verifier and the abstract only need to survive this tab's redirect.
  const editedArticle = article === example ? null : article;
  sessionStorage.setItem(oauthStorageKey, JSON.stringify({ verifier, state, article: editedArticle }));
  const params = new URLSearchParams({
    client_id: oauthClientId,
    redirect_uri: oauthRedirectUri(),
    response_type: "code",
    scope: oauthScope,
    state,
    code_challenge: toBase64Url(new Uint8Array(digest)),
    code_challenge_method: "S256",
  });
  location.assign("https://huggingface.co/oauth/authorize?" + params);
}

async function finishHuggingFaceLogin() {
  const params = new URLSearchParams(location.search);
  const isCallback = params.has("code") || params.has("error");
  if (!isCallback) return;
  history.replaceState(null, "", oauthRedirectUri() + location.hash);
  const saved = JSON.parse(sessionStorage.getItem(oauthStorageKey) ?? "null");
  sessionStorage.removeItem(oauthStorageKey);
  if (saved?.article) {
    article = saved.article;
    render();
  }
  const isOwnLogin = saved !== null && params.get("state") === saved.state;
  if (!isOwnLogin) {
    byId("status").textContent = "ログインを確認できませんでした。「MedGemma 2 で解析」からもう一度ログインしてください。";
    return;
  }
  if (params.has("error")) {
    byId("status").textContent = "Hugging Face のログインが完了しませんでした。「MedGemma 2 で解析」から再試行できます。";
    return;
  }
  byId("status").textContent = "Hugging Face のログインを確認しています…";
  const response = await fetch("https://huggingface.co/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: params.get("code"),
      redirect_uri: oauthRedirectUri(),
      client_id: oauthClientId,
      code_verifier: saved.verifier,
    }),
  });
  if (!response.ok) {
    byId("status").textContent = "Hugging Face のログインを確認できませんでした（" + response.status + "）。「MedGemma 2 で解析」から再試行できます。";
    return;
  }
  const { access_token: accessToken } = await response.json();
  await analyze({ url: modelUrl, accessToken });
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
byId("hf-login").addEventListener("click", () => {
  byId("hf-login").disabled = true;
  startHuggingFaceLogin().catch((error) => {
    byId("hf-login").disabled = false;
    byId("setup-error").textContent = "ログインを開始できませんでした。" + String(error.message ?? error);
  });
});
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
  void resetChat();
  byId("status").textContent = "";
  byId("editor").close();
  render();
});
byId("chat-input").addEventListener("input", updateChatControls);
byId("chat-input").addEventListener("keydown", (event) => {
  // IME composition also ends with Enter, so only an Enter outside composition sends the question.
  const isSendKey = event.key === "Enter" && !event.shiftKey && !event.isComposing;
  if (!isSendKey) return;
  event.preventDefault();
  byId("chat-form").requestSubmit();
});
byId("chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const question = byId("chat-input").value.trim();
  if (!question) return;
  void askQuestion(question);
});
byId("chat-cancel").addEventListener("click", () => {
  chatCancelled = true;
  byId("chat-cancel").disabled = true;
  abstractChat?.cancel();
});
byId("chat-reset").addEventListener("click", () => void resetChat());
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => byId(button.dataset.close).close());
}
render();
// Why not keep these as page globals: the bundle is minified, so the Chrome test drives the page through this handle.
globalThis.picoReadingRoom = {
  example,
  sdkBase,
  analyze,
  askQuestion,
  setEngine(value) { engine = value; },
};
finishHuggingFaceLogin().catch((error) => {
  byId("status").textContent = "Hugging Face のログインを確認できませんでした。" + String(error.message ?? error);
});
