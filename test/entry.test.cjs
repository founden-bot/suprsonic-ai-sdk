// A CommonJS project loads the package with require (Node 20.19, 22.12 and later load an ES module that way). Its entry
// was for import alone, so require answered ERR_PACKAGE_PATH_NOT_EXPORTED.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { name, exports: entries } = require("../package.json");

test("require gives what import gives", async () => {
  for (const entry of Object.keys(entries)) {
    const id = name + entry.slice(1);
    assert.deepEqual(Object.keys(require(id)).sort(), Object.keys(await import(id)).sort());
  }
});
