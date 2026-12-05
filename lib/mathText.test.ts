import assert from "node:assert/strict";
import { test } from "node:test";
import { wrapBareLatex } from "./mathText";

const B = "\\";

test("wraps a bare expression", () => {
  assert.equal(wrapBareLatex(`4${B}times6`), `${B}(4${B}times6${B})`);
});

test("wraps math inside a sentence, not the words", () => {
  assert.equal(
    wrapBareLatex(`Which situation best represents 7 ${B}times 5?`),
    `Which situation best represents ${B}(7 ${B}times 5${B})?`,
  );
  assert.equal(
    wrapBareLatex(`If you double a recipe that calls for ${B}frac{3}{4} cup of sugar`),
    `If you double a recipe that calls for ${B}(${B}frac{3}{4}${B}) cup of sugar`,
  );
});

test("leaves delimited math and plain text alone", () => {
  const ok = `The integral ${B}(${B}int_0^1 x${B},dx${B}) is 1/2 and costs $5.`;
  assert.equal(wrapBareLatex(ok), ok);
  assert.equal(wrapBareLatex("Both 1 and 3 (or neither)"), "Both 1 and 3 (or neither)");
});

test("fixes bare parts next to delimited ones", () => {
  assert.equal(
    wrapBareLatex(`${B}(a${B}) or 9${B}times7`),
    `${B}(a${B}) or ${B}(9${B}times7${B})`,
  );
});
