const assert = require("node:assert/strict");
const test = require("node:test");
const AITextProcessor = require("../src/helpers/aiTextProcessor");

const logger = { info() {}, warn() {}, error() {} };

function setup(settings, entries = [], reply = "結果") {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: reply } }] }) };
  };
  const database = {
    getSetting: (key, fallback = null) => settings[key] ?? fallback,
    getEnabledDictionaryEntries: () => entries,
  };
  return { calls, ai: new AITextProcessor(database, logger) };
}
const local = {
  enable_ai_optimization: true,
  ai_cleanup_style: "faithful",
  ai_api_key: "ollama",
  ai_base_url: "http://localhost:11434/v1",
  ai_model: "test-model",
};

test("local dictation uses the glossary and keeps the text out of the system message", async () => {
  const { calls, ai } = setup(local, [{ replacement: "Ghostty" }, { replacement: "Ghostty" }], "打開 Ghostty 終端機。");
  assert.equal((await ai.processTextWithAI("打開ghostty終端機")).text, "打開 Ghostty 終端機。");
  const { messages, temperature } = calls[0].body;
  assert.equal(messages[0].content.split("Ghostty").length, 2);
  assert.ok(!messages[0].content.includes("打開ghostty終端機"));
  assert.ok(messages.at(-1).content.includes("打開ghostty終端機"));
  assert.equal(temperature, 0);
});

test("the original style and a custom prompt keep the original messages", async () => {
  const original = setup({ ...local, ai_cleanup_style: undefined }, [{ replacement: "Ghostty" }]);
  await original.ai.processTextWithAI("打開ghostty");
  assert.equal(original.calls[0].body.messages.length, 2);
  assert.ok(!original.calls[0].body.messages[0].content.includes("Ghostty"));
  const custom = setup(local);
  await custom.ai.processTextWithAI("你好", "optimize", "翻譯：你好");
  assert.equal(custom.calls[0].body.messages[1].content, "翻譯：你好");
});

test("the original text stays when the model drops content", async () => {
  const text = "先不要改資料庫因為下週要上線而且還沒有通知客戶";
  assert.equal((await setup(local).ai.processTextWithAI(text)).text, text);
});

test("warm-up calls only a local server and only when AI is on", async () => {
  const on = setup(local);
  assert.equal(await on.ai.warmUp(), true);
  assert.equal(on.calls[0].url, "http://localhost:11434/api/generate");
  for (const change of [{ enable_ai_optimization: false }, { ai_base_url: "https://localhost.example.com/v1" }]) {
    const off = setup({ ...local, ...change });
    assert.equal(await off.ai.warmUp(), false);
    assert.equal(off.calls.length, 0);
  }
});
