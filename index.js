// GST bill format for India: works out the tax and draws the A4 bill. No packages.

export const STATES = { "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", 10: "Bihar", 11: "Sikkim", 12: "Arunachal Pradesh", 13: "Nagaland", 14: "Manipur", 15: "Mizoram", 16: "Tripura", 17: "Meghalaya", 18: "Assam", 19: "West Bengal", 20: "Jharkhand", 21: "Odisha", 22: "Chhattisgarh", 23: "Madhya Pradesh", 24: "Gujarat", 26: "Dadra and Nagar Haveli and Daman and Diu", 27: "Maharashtra", 29: "Karnataka", 30: "Goa", 31: "Lakshadweep", 32: "Kerala", 33: "Tamil Nadu", 34: "Puducherry", 35: "Andaman and Nicobar Islands", 36: "Telangana", 37: "Andhra Pradesh", 38: "Ladakh", 97: "Other Territory" };
const UT = new Set(["04", "26", "31", "35", "38", "97"]); // union territories without a legislature: UTGST in place of SGST

const ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** true when the 15 characters have the right form, a known state and the right last character. It does not say that the number is registered. */
export function isGstin(text) {
  const g = String(text ?? "").trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g) || !STATES[g.slice(0, 2)]) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const n = ABC.indexOf(g[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(n / 36) + (n % 36);
  }
  return ABC[(36 - (sum % 36)) % 36] === g[14];
}

const ONES = "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(" ");
const TENS = "_ _ Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(" ");
const spell = (n) => {
  for (const [size, name] of [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"], [100, "Hundred"]]) {
    if (n >= size) return `${spell(Math.floor(n / size))} ${name}${n % size ? " " + spell(n % size) : ""}`;
  }
  return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
};
/** 125000.5 -> "One Lakh Twenty Five Thousand Rupees and Fifty Paise Only" */
export function inWords(amount) {
  const p = paise(amount), r = Math.floor(p / 100), rest = p % 100;
  return `${spell(r)} ${r === 1 ? "Rupee" : "Rupees"}${rest ? ` and ${spell(rest)} Paise` : ""} Only`;
}

// Money is counted in whole paise. The text form keeps 1.005 from becoming 1.00.
const paise = (n) => Math.round(Number(`${Number(n)}e2`));
const need = (ok, what) => { if (!ok) throw new TypeError(what); };
const number = (v, what, { min = 0, max = Infinity } = {}) => {
  const n = Number(v);
  need(v !== "" && v !== null && Number.isFinite(n) && n >= min && n <= max, `${what}: "${v}" is not a number that fits here`);
  return n;
};
const stateOf = (who, name) => {
  const code = String(who.state ?? who.gstin?.slice(0, 2) ?? "").padStart(2, "0");
  need(STATES[code], `${name}.state: write the two-digit state code, for example "20", or a GSTIN`);
  return code;
};

/** Works out every amount on the bill. Amounts come back in rupees. */
export function calculate(bill) {
  need(bill?.seller?.name, "seller.name is missing");
  need(bill.buyer?.name, "buyer.name is missing");
  need(bill.items?.length, "items: at least one is needed");
  const from = stateOf(bill.seller, "seller");
  const to = bill.placeOfSupply ? stateOf({ state: bill.placeOfSupply }, "placeOfSupply") : stateOf(bill.buyer, "buyer");
  const kind = from !== to ? "IGST" : UT.has(to) ? "CGST+UTGST" : "CGST+SGST";

  const groups = new Map();
  const items = bill.items.map((it, i) => {
    const at = `items[${i}]`;
    need(it.name, `${at}.name is missing`);
    const qty = number(it.qty ?? 1, `${at}.qty`), rate = number(it.rate, `${at}.rate`);
    const gst = number(it.gst ?? 0, `${at}.gst`, { max: 100 }), discount = number(it.discount ?? 0, `${at}.discount`, { max: 100 });
    const taxable = paise(Number((qty * rate * (1 - discount / 100)).toFixed(6)));
    const key = `${it.hsn ?? ""}|${gst}`;
    const g = groups.get(key) ?? groups.set(key, { hsn: String(it.hsn ?? ""), gst, taxable: 0 }).get(key);
    g.taxable += taxable;
    return { ...it, qty, rate, gst, discount, taxable: taxable / 100 };
  });

  const sum = { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
  const taxes = [...groups.values()].map((g) => {
    const t = { igst: 0, cgst: 0, sgst: 0 };
    if (kind === "IGST") t.igst = Math.round((g.taxable * g.gst) / 100);
    else t.cgst = t.sgst = Math.round((g.taxable * g.gst) / 200);
    sum.taxable += g.taxable;
    for (const k in t) sum[k] += t[k];
    return { hsn: g.hsn, gst: g.gst, taxable: g.taxable / 100, igst: t.igst / 100, cgst: t.cgst / 100, sgst: t.sgst / 100 };
  });
  const tax = sum.igst + sum.cgst + sum.sgst, exact = sum.taxable + tax;
  const total = bill.roundOff === false ? exact : Math.round(exact / 100) * 100;
  return {
    kind, from, to, items, taxes,
    taxable: sum.taxable / 100, igst: sum.igst / 100, cgst: sum.cgst / 100, sgst: sum.sgst / 100, // sgst is UTGST when kind says so
    tax: tax / 100, roundOff: (total - exact) / 100, total: total / 100, words: inWords(total / 100),
  };
}

const safe = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lines = (t) => safe(Array.isArray(t) ? t.join("\n") : t).replace(/\n/g, "<br>");
/** 1234567.5 -> "12,34,567.50" */
export const money = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CSS = `@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font:12px/1.4 Arial,Helvetica,sans-serif}
.bill{width:190mm;margin:0 auto;padding:4mm 0;break-after:page}.bill:last-child{break-after:auto}h1{font-size:15px;text-align:center;margin:0}.copy{text-align:right;font-size:10px}
table{width:100%;border-collapse:collapse}td,th{border:1px solid #000;padding:4px 6px;vertical-align:top;text-align:left}table+table{margin-top:-1px}
th{font-size:11px}.n{text-align:right;white-space:nowrap}tr{break-inside:avoid}.big{font-size:14px;font-weight:700}.half{width:50%}.sign{height:24mm;text-align:right;vertical-align:bottom}`;

const party = (title, p, code) => `<b>${title}</b><br><span class="big">${safe(p.name)}</span><br>${p.address ? lines(p.address) + "<br>" : ""}${p.gstin ? `GSTIN: <b>${safe(p.gstin)}</b><br>` : ""}State: ${STATES[code]}, Code: ${code}${p.phone ? `<br>Phone: ${safe(p.phone)}` : ""}`;

/** The whole bill as one HTML page: open it, print it, or save it as PDF from the browser. */
export function toHTML(bill) {
  const c = calculate(bill), inter = c.kind === "IGST", second = c.kind === "CGST+UTGST" ? "UTGST" : "SGST";
  const buyerState = bill.buyer.state || bill.buyer.gstin ? stateOf(bill.buyer, "buyer") : c.to;
  const title = bill.title ?? "TAX INVOICE";
  const row = (name, n) => `<tr><td colspan="7" class="n">${name}</td><td class="n">${money(n)}</td></tr>`;
  const more = Object.entries(bill.details ?? {}).map(([k, v]) => `<br>${safe(k)}: <b>${safe(v)}</b>`).join("");
  const page = (copy) => `<section class="bill"><h1>${safe(title)}</h1><div class="copy">${safe(copy)}</div>
<table><tr><td class="half">${party("Seller", bill.seller, c.from)}</td><td>Invoice No.: <b>${safe(bill.number)}</b><br>Date: <b>${safe(bill.date)}</b><br>Place of Supply: <b>${STATES[c.to]} (${c.to})</b><br>Reverse Charge: <b>${bill.reverseCharge ? "Yes" : "No"}</b>${more}</td></tr>
<tr><td>${party("Buyer (Bill To)", bill.buyer, buyerState)}</td><td>${bill.shipTo ? `<b>Ship To</b><br>${lines(bill.shipTo)}` : ""}</td></tr></table>
<table><thead><tr><th>No.</th><th>Description</th><th>HSN/SAC</th><th class="n">GST %</th><th class="n">Quantity</th><th class="n">Rate</th><th class="n">Disc. %</th><th class="n">Amount</th></tr></thead><tbody>
${c.items.map((it, i) => `<tr><td>${i + 1}</td><td><b>${safe(it.name)}</b></td><td>${safe(it.hsn)}</td><td class="n">${it.gst}</td><td class="n">${it.qty} ${safe(it.unit)}</td><td class="n">${money(it.rate)}</td><td class="n">${it.discount || ""}</td><td class="n">${money(it.taxable)}</td></tr>`).join("\n")}
${row("Taxable Value", c.taxable)}${inter ? row("IGST", c.igst) : row("CGST", c.cgst) + row(second, c.sgst)}${c.roundOff ? row("Round Off", c.roundOff) : ""}
<tr class="big"><td colspan="7" class="n">Total</td><td class="n">₹ ${money(c.total)}</td></tr></tbody></table>
<table><tr><td>Amount in Words: <b>${c.words}</b></td></tr></table>
<table><tr><th>HSN/SAC</th><th class="n">Taxable Value</th>${inter ? '<th class="n">IGST %</th><th class="n">IGST</th>' : `<th class="n">CGST %</th><th class="n">CGST</th><th class="n">${second} %</th><th class="n">${second}</th>`}<th class="n">Total Tax</th></tr>
${c.taxes.map((t) => `<tr><td>${safe(t.hsn)}</td><td class="n">${money(t.taxable)}</td>${inter ? `<td class="n">${t.gst}</td><td class="n">${money(t.igst)}</td>` : `<td class="n">${t.gst / 2}</td><td class="n">${money(t.cgst)}</td><td class="n">${t.gst / 2}</td><td class="n">${money(t.sgst)}</td>`}<td class="n">${money(t.igst + t.cgst + t.sgst)}</td></tr>`).join("\n")}</table>
<table><tr><td class="half">${bill.bank ? `<b>Bank Details</b><br>${lines(bill.bank)}<br>` : ""}${bill.terms ? `<b>Terms</b><br>${lines(bill.terms)}` : ""}</td><td class="sign">For <b>${safe(bill.seller.name)}</b><br><br><br>Authorised Signatory</td></tr></table></section>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${safe(title)} ${safe(bill.number)}</title><style>${CSS}</style><body>${(bill.copies ?? ["Original for Recipient"]).map(page).join("\n")}</body></html>\n`;
}
