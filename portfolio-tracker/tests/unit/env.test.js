import { test } from "node:test";
import assert from "node:assert/strict";
import { isDevHost } from "../../src/core/env.js";

test("本機位址視為開發環境", () => {
  assert.equal(isDevHost({ protocol: "http:", hostname: "localhost" }), true);
  assert.equal(isDevHost({ protocol: "http:", hostname: "127.0.0.1" }), true);
  assert.equal(isDevHost({ protocol: "http:", hostname: "[::1]" }), true);
  assert.equal(isDevHost({ protocol: "file:", hostname: "" }), true);
});

test("遠端網域視為正式環境", () => {
  assert.equal(isDevHost({ protocol: "https:", hostname: "portfolio.example.com" }), false);
});
