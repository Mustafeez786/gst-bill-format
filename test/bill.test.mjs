import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calculate, toHTML, isGstin, inWords, money } from "../index.js";

const bill = (items, seller = "20", buyer = "20", more = {}) => ({ number: "1", date: "x", seller: { name: "S", state: seller }, buyer: { name: "B", state: buyer }, items, ...more });
const one = (rate, gst = 18, more = {}) => [{ name: "a", rate, gst, ...more }];

test("same state: half CGST, half SGST", () => {
  const c = calculate(bill(one(1000)));
  assert.deepEqual([c.kind, c.cgst, c.sgst, c.igst, c.total], ["CGST+SGST", 90, 90, 0, 1180]);
});
test("other state: IGST", () => {
  const c = calculate(bill(one(1000), "20", "27"));
  assert.deepEqual([c.kind, c.igst, c.cgst, c.total], ["IGST", 180, 0, 1180]);
});
test("UTGST in Chandigarh, SGST in Delhi and Puducherry", () => {
  assert.equal(calculate(bill(one(1), "04", "04")).kind, "CGST+UTGST");
  for (const s of ["07", "34", "01"]) assert.equal(calculate(bill(one(1), s, s)).kind, "CGST+SGST");
});
test("place of supply decides, not the buyer's address", () => {
  assert.equal(calculate(bill(one(1), "20", "20", { placeOfSupply: "27" })).kind, "IGST");
});
test("state comes from the GSTIN; a state code may be a number", () => {
  const b = bill(one(1)); b.seller = { name: "S", gstin: "27AAPFU0939F1ZV" }; b.buyer.state = 7;
  assert.deepEqual([calculate(b).from, calculate(b).to], ["27", "07"]);
});
test("discount, several rates, one line per HSN and rate", () => {
  const c = calculate(bill([{ name: "a", hsn: "1", qty: 2, rate: 100, gst: 5, discount: 10 }, { name: "b", hsn: "1", rate: 20, gst: 5 }, { name: "c", hsn: "1", rate: 50, gst: 18 }]));
  assert.deepEqual(c.taxes.map((t) => [t.gst, t.taxable, t.cgst]), [[5, 200, 5], [18, 50, 4.5]]);
  assert.equal(c.taxable, 250);
});
test("paise are not lost", () => {
  assert.equal(calculate(bill(one(1.005, 0), "20", "20", { roundOff: false })).total, 1.01);
  assert.equal(calculate(bill(one(0.1, 0, { qty: 3 }), "20", "20", { roundOff: false })).total, 0.3);
});
test("every total is the sum of what is printed", () => {
  let seed = 7; const r = (n) => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const items = Array.from({ length: 1 + r(6) }, () => ({ name: "x", hsn: String(r(3)), qty: (1 + r(9999)) / 100, rate: r(999999) / 100, gst: [0, 0.25, 3, 5, 18, 40][r(6)], discount: r(30) }));
    const c = calculate(bill(items, "20", r(2) ? "20" : "27")), p = (n) => Math.round(n * 100);
    assert.equal(c.items.reduce((s, x) => s + p(x.taxable), 0), p(c.taxable));
    assert.equal(p(c.taxable) + p(c.igst) + p(c.cgst) + p(c.sgst) + p(c.roundOff), p(c.total));
    assert(Math.abs(c.roundOff) <= 0.5 && Number.isInteger(c.total));
  }
});
test("GSTIN: form, state and last character", () => {
  assert(isGstin("27AAPFU0939F1ZV") && isGstin(" 27aapfu0939f1zv "));
  for (const bad of ["27AAPFU0939F1ZW", "99AAPFU0939F1ZV", "27AAPFU0939F1Z", "", null]) assert(!isGstin(bad), String(bad));
});
test("amount in words, the Indian way", () => {
  assert.equal(inWords(0), "Zero Rupees Only");
  assert.equal(inWords(1), "One Rupee Only");
  assert.equal(inWords(125000.5), "One Lakh Twenty Five Thousand Rupees and Fifty Paise Only");
  assert.equal(inWords(100200019), "Ten Crore Two Lakh Nineteen Rupees Only");
  assert.equal(money(1234567.5), "12,34,567.50");
});
test("wrong input says what is wrong", () => {
  assert.throws(() => calculate(bill([])), /at least one/);
  assert.throws(() => calculate(bill(one("abc"))), /items\[0\]\.rate/);
  assert.throws(() => calculate(bill(one(undefined))), /items\[0\]\.rate/);
  assert.throws(() => calculate(bill(one(-5))), /rate/);
  assert.throws(() => calculate(bill(one(1), "20", "99")), /buyer\.state/);
});
test("text from the bill cannot become code on the page", () => {
  const h = toHTML(bill([{ name: "<script>alert(1)</script>", rate: 1, unit: '"><img src=x>' }], "20", "20", { details: { "<b>": "<i>" }, copies: ["<u>"] }));
  assert(!/<script|<img|<i>|<u>/.test(h));
});
test("three copies give three pages", () => {
  const h = toHTML(JSON.parse(readFileSync(new URL("../examples/bill.json", import.meta.url), "utf8")));
  assert.equal(h.match(/class="bill"/g).length, 3);
  assert(h.includes("₹ 13,635.00"), "total is on the page");
});
test("the command writes a bill, keeps an old file and fails loudly", () => {
  const dir = mkdtempSync(join(tmpdir(), "gst-")), cli = fileURLToPath(new URL("../cli.js", import.meta.url));
  execFileSync(process.execPath, [cli, "new"], { cwd: dir });
  assert.match(String(execFileSync(process.execPath, [cli, "bill.json"], { cwd: dir })), /CGST\+SGST/);
  assert(existsSync(join(dir, "bill.html")));
  assert.equal(spawnSync(process.execPath, [cli, "new"], { cwd: dir }).status, 1);
  writeFileSync(join(dir, "bad.json"), "{");
  assert.equal(spawnSync(process.execPath, [cli, "bad.json"], { cwd: dir }).status, 1);
});
