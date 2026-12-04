const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readQuotes, extractPico, example } = require("../docs/pico.js");

const modelQuotes = {
  P: "歩数を記録する習慣のない成人80人",
  I: "週に1回アプリで歩数を振り返る群",
  C: "月に1回アプリで歩数を振り返る群",
  O: "8週目に週5日以上記録した参加者の割合",
};

test("原文にある引用を各項目の付箋として返す", () => {
  const results = readQuotes(JSON.stringify(modelQuotes), example.body);
  for (const [key, quote] of Object.entries(modelQuotes)) {
    assert.deepEqual(results[key], { status: "found", quote });
  }
});

test("未抽出、改変された数値、空引用を区別し、不一致の文は返さない", () => {
  const json = { ...modelQuotes, P: "成人800人", C: null, O: " " };
  const results = readQuotes(JSON.stringify(json), example.body);
  assert.deepEqual(results.P, { status: "unmatched" });
  assert.deepEqual(results.C, { status: "missing" });
  assert.deepEqual(results.O, { status: "unmatched" });
});

test("項目が足りない応答や壊れた応答を成功扱いしない", () => {
  for (const output of ["{}", "{", "null"]) assert.throws(() => readQuotes(output, example.body));
});

test("各抄録を新しい会話で処理し、応答形式のエラー時にも会話を解放する", async () => {
  let released = 0;
  const engine = {
    async createConversation() {
      return {
        async sendMessage(input) {
          assert.equal(JSON.parse(input).abstract, example.body);
          return { content: [{ type: "text", text: "invalid" }] };
        },
        async delete() { released += 1; },
      };
    },
  };
  await assert.rejects(() => extractPico(engine, example.body, () => {}));
  assert.equal(released, 1);
});

test("LiteRT-LM のテキスト応答を結合し、原文照合まで実行する", async () => {
  const json = JSON.stringify(modelQuotes);
  const engine = { createConversation: async () => ({
    sendMessage: async () => ({ content: [
      { type: "text", text: json.slice(0, 7) },
      { type: "text", text: json.slice(7) },
    ] }),
    delete: async () => {},
  }) };
  const results = await extractPico(engine, example.body, () => {});
  assert.equal(results.O.quote, modelQuotes.O);
});
