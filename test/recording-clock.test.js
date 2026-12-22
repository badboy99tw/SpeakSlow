const test = require("node:test");
const assert = require("node:assert/strict");

test("the pill counts down to the first division, then shows the total time", async () => {
  const { recordingClock, WHOLE_SECONDS } = await import("../src/utils/recordingClock.js");
  assert.deepEqual(recordingClock(0, WHOLE_SECONDS), { text: "28s", soon: false, divided: false });
  assert.deepEqual(recordingClock(24.2, WHOLE_SECONDS), { text: "4s", soon: true, divided: false });
  assert.deepEqual(recordingClock(28, WHOLE_SECONDS), { text: "0:28", soon: false, divided: true });
  assert.equal(recordingClock(75.9, WHOLE_SECONDS).text, "1:15");
});

test("an engine that has no window limit shows no clock", async () => {
  const { recordingClock } = await import("../src/utils/recordingClock.js");
  assert.equal(recordingClock(5, 0), null);
  assert.equal(recordingClock(undefined, 28), null);
});
