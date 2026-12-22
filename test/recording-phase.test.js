const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const display = { workArea: { x: 1352, y: -62, width: 1920, height: 1080 } };
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === "electron") {
    return { app: { isPackaged: true, getPath: () => "/tmp" }, screen: { getCursorScreenPoint: () => ({ x: 2000, y: 100 }), getDisplayNearestPoint: () => display } };
  }
  return load.call(this, request, ...rest);
};
const Exported = require("../src/helpers/windowManager");
const WindowManager = Exported.WindowManager || Exported;

function setup() {
  const pill = { visible: false, toast: null, position: null };
  const manager = Object.create(WindowManager.prototype);
  manager.typelessIndicatorWindow = {
    isDestroyed: () => false, isVisible: () => pill.visible,
    showInactive: () => { pill.visible = true; }, hide: () => { pill.visible = false; },
    getBounds: () => ({ width: 240, height: 72 }), setPosition: (x, y) => { pill.position = [x, y]; },
    setAlwaysOnTop() {}, moveTop() {},
    webContents: { send: (channel, data) => { if (channel === "indicator-toast") pill.toast = data.message; } },
  };
  return { manager, pill, done: () => { clearInterval(manager._indicatorTopTimer); clearTimeout(manager._indicatorToastTimer); } };
}

test("the pill shows recording, then processing, then goes away", () => {
  const { manager, pill, done } = setup();
  manager.setRecordingPhase("recording");
  assert.deepEqual([pill.visible, pill.toast], [true, null]);
  assert.deepEqual(pill.position, [2192, 922]);
  manager.hideTypelessIndicator();
  manager.setRecordingPhase("processing", "處理中…");
  assert.deepEqual([pill.visible, pill.toast], [true, "處理中…"]);
  manager.setRecordingPhase("idle");
  assert.equal(pill.visible, false);
  done();
});

test("a new recording replaces the processing message", () => {
  const { manager, pill, done } = setup();
  manager.setRecordingPhase("processing", "處理中…");
  manager.setRecordingPhase("recording");
  manager.setRecordingPhase("idle");
  assert.deepEqual([pill.visible, pill.toast], [true, null]);
  done();
});

test("the end of processing does not hide a different message", () => {
  const { manager, pill, done } = setup();
  manager.setRecordingPhase("processing", "處理中…");
  manager.flashTypelessIndicator("沒有收到聲音");
  manager.setRecordingPhase("idle");
  assert.deepEqual([pill.visible, pill.toast], [true, "沒有收到聲音"]);
  done();
});
