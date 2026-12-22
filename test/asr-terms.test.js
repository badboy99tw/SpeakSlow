const test = require("node:test");
const assert = require("node:assert/strict");
const SherpaExport = require("../src/helpers/sherpaManager");
const SherpaManager = SherpaExport.SherpaManager || SherpaExport;

function setup(getTerms) {
  const manager = Object.create(SherpaManager.prototype);
  const sent = [];
  Object.assign(manager, { serverReady: true, getTerms, _sendServerCommand: async (command) => { sent.push(command); return { success: true }; } });
  return { manager, sent };
}

test("dictionary spellings go to the server one time each", async () => {
  const { manager, sent } = setup(() => ["Ollama", "Ollama", "", "ExampleApp"]);
  await manager.precogStart("whisper-turbo-gpu");
  assert.deepEqual(sent[0].terms, ["Ollama", "ExampleApp"]);
});

test("a dictionary failure does not stop the recording", async () => {
  const { manager, sent } = setup(() => { throw new Error("locked"); });
  assert.equal((await manager.precogStart()).success, true);
  assert.deepEqual(sent[0].terms, []);
});

test("the GPU model wakes when recording starts, and other models do not", async () => {
  const { manager, sent } = setup(() => []);
  manager.asrModel = "standard";
  assert.equal(await manager.warmUp(), false);
  assert.equal(sent.length, 0);
  manager.asrModel = "whisper-turbo-gpu";
  assert.equal(await manager.warmUp(), true);
  assert.equal(sent[0].action, "warm_up");
});

test("a wake failure does not stop the recording", async () => {
  const { manager } = setup(() => []);
  Object.assign(manager, { asrModel: "whisper-turbo-gpu", _sendServerCommand: async () => { throw new Error("down"); } });
  assert.equal(await manager.warmUp(), false);
});
