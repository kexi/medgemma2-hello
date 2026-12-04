const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chatInstruction, createAbstractChat, ChatCancelledError } = require("../docs/chat.js");

// A conversation stand-in: each sent question takes the next turn, which streams its chunks,
// or stops after the first chunk and fails with "Task cancelled" once cancel() is called.
function fakeEngine(turns) {
  const queue = [...turns];
  const live = new Set();
  const created = [];
  function makeConversation(preface) {
    let cancelled = false;
    const conversation = {
      preface,
      sent: [],
      sendMessageStreaming(question) {
        conversation.sent.push(question);
        const { chunks, holdUntilCancel = false } = queue.shift();
        let index = 0;
        return new ReadableStream({
          async pull(controller) {
            if (holdUntilCancel && index === 1) {
              while (!cancelled) await new Promise((resolve) => setTimeout(resolve, 1));
              controller.error(new Error("Task cancelled"));
              return;
            }
            if (index >= chunks.length) {
              controller.close();
              return;
            }
            controller.enqueue({ content: [{ type: "text", text: chunks[index] }] });
            index += 1;
          },
        });
      },
      cancel() { cancelled = true; },
      async delete() { live.delete(conversation); },
    };
    live.add(conversation);
    created.push(conversation);
    return conversation;
  }
  return {
    live,
    created,
    async createConversation(config) { return makeConversation(config.preface); },
  };
}

const system = { role: "system", content: chatInstruction("抄録") };

test("抄録を system 指示に含め、抄録だけを根拠に答えるよう指示する", () => {
  const instruction = chatInstruction("ABSTRACT BODY");
  assert.match(instruction, /ABSTRACT BODY$/);
  assert.match(instruction, /only on the abstract/);
  assert.match(instruction, /not give personal medical advice/);
});

test("ストリーミングの断片をつないで途中経過と最終回答を返す", async () => {
  const engine = fakeEngine([{ chunks: ["主要評価項目は", "継続率です。"] }]);
  const chat = createAbstractChat(engine, "抄録");
  const partials = [];
  const answer = await chat.ask("主要評価項目は？", (text) => partials.push(text));
  assert.equal(answer, "主要評価項目は継続率です。");
  assert.deepEqual(partials, ["主要評価項目は", "主要評価項目は継続率です。"]);
  assert.deepEqual(engine.created[0].preface.messages, [system]);
});

test("完了した質問の後は同じ会話を使い続け、前の質問を踏まえて答えられる", async () => {
  const engine = fakeEngine([{ chunks: ["はい。"] }, { chunks: ["いいえ。"] }]);
  const chat = createAbstractChat(engine, "抄録");
  await chat.ask("一つ目", () => {});
  await chat.ask("二つ目", () => {});
  assert.equal(engine.created.length, 1);
  assert.deepEqual(engine.created[0].sent, ["一つ目", "二つ目"]);
});

test("回答を中止すると会話を捨て、次の質問は完了した質問と回答だけを引き継いで作り直す", async () => {
  const engine = fakeEngine([
    { chunks: ["完了した回答"] },
    { chunks: ["途中まで", "続き"], holdUntilCancel: true },
    { chunks: ["次の回答"] },
  ]);
  const chat = createAbstractChat(engine, "抄録");
  await chat.ask("完了する質問", () => {});
  await assert.rejects(chat.ask("中止する質問", () => chat.cancel()), ChatCancelledError);
  assert.equal(engine.live.size, 0);

  const answer = await chat.ask("次の質問", () => {});
  assert.equal(answer, "次の回答");
  assert.equal(engine.created.length, 2);
  assert.deepEqual(engine.created[1].preface.messages, [
    system,
    { role: "user", content: "完了する質問" },
    { role: "assistant", content: "完了した回答" },
  ]);
  assert.deepEqual(engine.created[1].sent, ["次の質問"]);
});

test("回答中でなければ中止しても何も起きない", async () => {
  const engine = fakeEngine([{ chunks: ["はい。"] }, { chunks: ["続けます。"] }]);
  const chat = createAbstractChat(engine, "抄録");
  await chat.ask("質問", () => {});
  chat.cancel();
  assert.equal(await chat.ask("次の質問", () => {}), "続けます。");
  assert.equal(engine.created.length, 1);
});

test("リセットすると会話を解放し、次の質問は履歴なしで始まる", async () => {
  const engine = fakeEngine([{ chunks: ["はい。"] }, { chunks: ["はい。"] }]);
  const chat = createAbstractChat(engine, "抄録");
  await chat.ask("質問", () => {});
  await chat.close();
  assert.equal(engine.live.size, 0);
  await chat.ask("新しい質問", () => {});
  assert.deepEqual(engine.created[1].preface.messages, [system]);
});
