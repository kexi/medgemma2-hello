"use strict";

function chatInstruction(abstract) {
  return [
    "You are a journal club assistant. Answer questions about the medical research abstract below.",
    "Base every answer only on the abstract. If the abstract does not state something, say so plainly instead of guessing.",
    "Do not give personal medical advice or diagnoses.",
    "Answer in the language of the question, concisely, in plain text without Markdown.",
    "Abstract:",
    abstract,
  ].join("\n");
}

function readMessageText(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  return (content ?? []).filter((part) => part.type === "text").map((part) => part.text).join("");
}

class ChatCancelledError extends Error {
  constructor() {
    super("回答を中止しました。");
    this.name = "ChatCancelledError";
  }
}

// Keeps one conversation per abstract so follow-up questions see earlier turns.
function createAbstractChat(engine, abstract) {
  const history = [];
  let conversation = null;
  let isAnswering = false;
  let isCancelRequested = false;

  async function ask(question, onText) {
    conversation ??= await engine.createConversation({
      preface: {
        messages: [{ role: "system", content: chatInstruction(abstract) }, ...history],
        extra_context: { enable_thinking: false },
      },
      sessionConfig: { maxOutputTokens: 1024 },
    });
    const current = conversation;
    isCancelRequested = false;
    isAnswering = true;
    let answer = "";
    try {
      const reader = current.sendMessageStreaming(question).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = readMessageText(value);
        if (!text) continue;
        answer += text;
        onText(answer);
      }
      if (isCancelRequested) throw new ChatCancelledError();
    } catch (error) {
      // Why not keep the conversation or answer on a clone(): after cancel() or a failed turn the
      // session is unusable, and in SDK 0.20.1 cancelling a clone also breaks the original with
      // "Dependency task N is invalid". The next question rebuilds it from the completed turns.
      conversation = null;
      await current.delete();
      throw isCancelRequested ? new ChatCancelledError() : error;
    } finally {
      isAnswering = false;
    }
    history.push({ role: "user", content: question }, { role: "assistant", content: answer });
    return answer;
  }

  function cancel() {
    if (!isAnswering) return;
    isCancelRequested = true;
    conversation?.cancel();
  }

  async function close() {
    const current = conversation;
    conversation = null;
    history.length = 0;
    await current?.delete();
  }

  return { ask, cancel, close };
}

if (typeof module !== "undefined") {
  module.exports = { chatInstruction, readMessageText, createAbstractChat, ChatCancelledError };
}
