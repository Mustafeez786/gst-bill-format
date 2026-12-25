#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { calculate, toHTML, money } from "./index.js";

const [from, to = from?.replace(/\.json$/i, "") + ".html"] = process.argv.slice(2);
const HELP = `gst-bill-format: a GST bill from a small JSON file

  npx --yes github:Mustafeez786/gst-bill-format new              write bill.json, a bill to start from
  npx --yes github:Mustafeez786/gst-bill-format bill.json        make bill.html: open it and print, or save as PDF
`;
try {
  if (!from || /^(-h|--help|help)$/.test(from)) console.log(HELP);
  else if (from === "new") {
    if (existsSync("bill.json")) throw new Error("bill.json is already here, nothing was changed");
    writeFileSync("bill.json", readFileSync(new URL("./examples/bill.json", import.meta.url)));
    console.log("Wrote bill.json. Put in your details, then: npx --yes github:Mustafeez786/gst-bill-format bill.json");
  } else {
    if (to === from) throw new Error("the bill would overwrite its own data file");
    const bill = JSON.parse(readFileSync(from, "utf8").replace(/^\uFEFF/, "")), c = calculate(bill);
    writeFileSync(to, toHTML(bill));
    console.log(`${to}: ${c.kind}, tax ${money(c.tax)}, total ${money(c.total)}`);
  }
} catch (e) { console.error(`Not done: ${e.message}`); process.exitCode = 1; }
