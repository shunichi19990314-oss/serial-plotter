import test from "node:test";
import assert from "node:assert/strict";
import { parseLine, channelNames, channelValues } from "./parser.js";

test("plain comma-separated numbers", () => {
  const s = parseLine("1.23, 4.56");
  assert.deepEqual(channelValues(s), [1.23, 4.56]);
  assert.deepEqual(channelNames(s), ["ch1", "ch2"]);
});

test("single value", () => {
  assert.deepEqual(channelValues(parseLine("42")), [42]);
});

test("named channels with colon and equals", () => {
  const s = parseLine("temp:21.5,hum:63");
  assert.deepEqual(channelNames(s), ["temp", "hum"]);
  assert.deepEqual(channelValues(s), [21.5, 63]);
  assert.deepEqual(channelValues(parseLine("t=123,v=5.1")), [123, 5.1]);
});

test("ignores comments and blank lines", () => {
  assert.equal(parseLine("# hello"), null);
  assert.equal(parseLine("   "), null);
});

test("rejects garbage and mixed formats", () => {
  assert.equal(parseLine("hello world"), null);
  assert.equal(parseLine("a:1,2"), null);
});

test("handles negative and scientific notation", () => {
  assert.deepEqual(channelValues(parseLine("-3.5e2, 0.001")), [-350, 0.001]);
});
