const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const handlers = {};
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === "electron") {
    const ipcMain = { handle: (channel, run) => { handlers[channel] = run; }, on: (channel, run) => { handlers[channel] = run; } };
    return { ipcMain, app: { isPackaged: true, getPath: () => "/tmp" }, BrowserWindow: { getAllWindows: () => [] }, screen: {} };
  }
  return load.call(this, request, ...rest);
};
const Exported = require("../src/helpers/windowManager");
const WindowManager = Exported.WindowManager || Exported;
const TypelessExport = require("../src/helpers/typelessManager");
const TypelessManager = TypelessExport.TypelessManager || TypelessExport;

function setup() {
  const recorder = { id: 1 };
  const windowManager = Object.create(WindowManager.prototype);
  const calls = [];
  Object.assign(windowManager, {
    mainWindow: { isDestroyed: () => false, webContents: recorder },
    hideTypelessIndicator: () => calls.push("hide"),
    setRecordingPhase: (phase) => calls.push(phase),
  });
  const typelessManager = Object.create(TypelessManager.prototype);
  typelessManager.isActive = true;
  const ctx = { windowManager, typelessManager, logger: { info() {}, warn() {}, error() {}, debug() {} } };
  require("../src/helpers/ipc/hotkeys")(ctx);
  require("../src/helpers/ipc/window")(ctx);
  return { recorder, typelessManager, calls };
}

test("a window that does not record cannot stop the recording state", () => {
  const { typelessManager, calls } = setup();
  const controlPanel = { sender: { id: 2 } };
  handlers["sync-typeless-state"](controlPanel, false);
  handlers["recording-phase"](controlPanel, { phase: "idle" });
  assert.equal(typelessManager.isActive, true);
  assert.deepEqual(calls, []);
});

test("the recorder window sets the recording state", () => {
  const { recorder, typelessManager, calls } = setup();
  handlers["sync-typeless-state"]({ sender: recorder }, false);
  handlers["recording-phase"]({ sender: recorder }, { phase: "processing" });
  assert.equal(typelessManager.isActive, false);
  assert.deepEqual(calls, ["hide", "processing"]);
});
