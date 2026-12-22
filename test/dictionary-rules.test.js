const test = require("node:test");
const assert = require("node:assert/strict");
const { applyEntries, spaceChineseEnglish } = require("../src/helpers/dictionaryRules");

const entry = (original, replacement) => ({ original, replacement });

test("an entry does not change a word that is already correct", () => {
  const entries = [entry("聲慢", "聲聲慢")];
  assert.equal(applyEntries("聲慢接上聲聲慢", entries), "聲聲慢接上聲聲慢");
});

test("an entry matches with or without a space between Chinese and English", () => {
  const entries = [entry("下個Spring", "下個 sprint")];
  assert.equal(applyEntries("等下個Spring，下個 spring", entries), "等下個 sprint，下個 sprint");
  assert.equal(applyEntries("Spring Boot", entries), "Spring Boot");
});

test("an English entry changes only a full word", () => {
  const entries = [entry("Ann", "Anne"), entry("foo", "Foo")];
  assert.equal(applyEntries("找ann看Annual和food，ANN，foo.", entries), "找Anne看Annual和food，Anne，Foo.");
});

test("usual entries and special characters still work", () => {
  assert.equal(applyEntries("olama 和 C++", [entry("Olama", "Ollama"), entry("C++", "$& cpp")]), "Ollama 和 $& cpp");
  assert.equal(applyEntries("ollama", [entry("Ollama", "Ollama")]), "Ollama");
});

test("spaces go between Chinese and English only", () => {
  assert.equal(spaceChineseEnglish("這個API為什麼Timeout,是C++的v2版"), "這個 API 為什麼 Timeout,是 C++ 的 v2 版");
  assert.equal(spaceChineseEnglish("下午3點 開會 hello world"), "下午3點 開會 hello world");
  assert.equal(spaceChineseEnglish("這個 API 可以"), "這個 API 可以");
});

test("the dictation path adds spaces only when the setting is on", () => {
  const handlers = {};
  const Module = require("node:module");
  const load = Module._load;
  Module._load = (name, ...rest) => (name === "electron"
    ? { ipcMain: { handle: (channel, run) => { handlers[channel] = run; } }, dialog: {} } : load(name, ...rest));
  let on = false;
  try {
    const databaseManager = { applyDictionary: (text) => text, getSetting: () => on };
    require("../src/helpers/ipc/dictionary")({ databaseManager, logger: console, ipcMain: { handle: (c, r) => { handlers[c] = r; } } });
  } finally {
    Module._load = load;
  }
  assert.equal(handlers["apply-dictionary"]({}, "用API"), "用API");
  on = true;
  assert.equal(handlers["apply-dictionary"]({}, "用API"), "用 API");
});
