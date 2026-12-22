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
