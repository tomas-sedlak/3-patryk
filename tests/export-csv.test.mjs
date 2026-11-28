import test from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "../src/lib/organizer.ts";

const unquote = (cell) => {
  assert.ok(cell.startsWith('"') && cell.endsWith('"'), `expected a quoted cell: ${cell}`);
  return cell.slice(1, -1).replaceAll('""', '"');
};

test("csvCell wraps cells in double quotes and keeps embedded commas intact", () => {
  assert.equal(csvCell("Riverside Hall, Room 2"), '"Riverside Hall, Room 2"');
  assert.equal(unquote(csvCell("Riverside Hall, Room 2")), "Riverside Hall, Room 2");
});

test("csvCell doubles embedded double quotes so a parser recovers the original text", () => {
  const cell = csvCell('Panel: "Ask Me Anything"');
  assert.equal(cell, '"Panel: ""Ask Me Anything"""');
  assert.equal(unquote(cell), 'Panel: "Ask Me Anything"');
});

test("csvCell preserves line breaks and tabs inside a single quoted cell", () => {
  const title = "Opening\nNetworking\r\nSession\twith drinks";
  const cell = csvCell(title);
  // The whole value stays inside one quoted cell; no stray quote escapes it.
  assert.equal(unquote(cell), title);
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
});

test("csvCell neutralizes spreadsheet formula prefixes with a leading apostrophe", () => {
  for (const value of ["=1+1", "+SUM(A1)", "-1+1", "@SUM(A1)", '=HYPERLINK("http://x")']) {
    assert.equal(unquote(csvCell(value)), `'${value}`);
    assert.equal(csvCell(value), `"'${value.replaceAll('"', '""')}"`);
  }
});

test("csvCell neutralizes formulas behind leading whitespace and tab markers", () => {
  for (const value of ["  =1+1", "\t=1+1", " =SUM(A1)", "\n@cmd", "\tformula", "  -1"]) {
    assert.equal(unquote(csvCell(value)), `'${value}`);
  }
});

test("legitimate plain values stay plain text inside the quotes", () => {
  for (const value of ["Alex Guest", "alex@example.com", "guest", "2027-05-12T07:00:00.000Z",
    "Breakout: Testing", "Expected", ""]) {
    assert.equal(csvCell(value), `"${value}"`);
    assert.equal(unquote(csvCell(value)), value);
  }
});
