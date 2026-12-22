const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const childProcess = require("node:child_process");
const test = require("node:test");

// Replace the paste process and the clipboard before clipboard.js loads them.
const commands = [];
childProcess.spawn = (command, args) => {
  commands.push([command, ...args].join(" "));
  const child = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = () => {};
  setImmediate(() => child.emit("close", 0));
  return child;
};
const writes = [];
const textPath = require.resolve("../src/helpers/clipboardText");
require.cache[textPath] = {
  id: textPath,
  filename: textPath,
  loaded: true,
  exports: {
    readText: async () => "original",
    writeText: async (text) => { writes.push(text); return true; },
  },
};
const loaded = require("../src/helpers/clipboard");
const ClipboardManager = loaded.ClipboardManager || loaded;

for (const [platform, method] of [["darwin", "pasteMacOS"], ["linux", "pasteLinux"]]) {
  for (const keepDictation of [true, false]) {
    test(`${platform}: paste completes when keepDictation is ${keepDictation}`, async () => {
      writes.length = 0;
      const manager = Object.create(ClipboardManager.prototype);
      manager.safeLog = () => {};
      await manager[method]("original", keepDictation);
      await new Promise((resolve) => setTimeout(resolve, 150));
      assert.deepEqual(writes, keepDictation ? [] : ["original"]);
    });
  }
}

test("macOS paste uses the physical V key, so it works with the Zhuyin layout", async () => {
  commands.length = 0;
  const manager = Object.create(ClipboardManager.prototype);
  manager.safeLog = () => {};
  await manager.pasteMacOS("original", true);
  assert.match(commands[0], /key code 9 using command down/);
  assert.deepEqual(manager._sendKeysToOsascript("^c"), ["key code 8 using command down"]);
});
