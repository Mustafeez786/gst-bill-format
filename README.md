# GST bill format

A clean A4 GST bill from a small JSON file. It works out CGST + SGST, CGST + UTGST or IGST by itself, adds the HSN table and writes the amount in words. Black and white, so it prints well on any printer. No packages, nothing is sent anywhere.

![A GST bill made with this tool](docs/bill.png)

**Running a shop and only need the bill?** Make it on your phone at [gstbillformat.in](https://gstbillformat.in). The first 30 days are free, then 3 bills a month are free. This page is for people who write software.

## Use it from the command line

```
npx --yes github:Mustafeez786/gst-bill-format new           # writes bill.json
npx --yes github:Mustafeez786/gst-bill-format bill.json     # makes bill.html: open it and print, or save as PDF
```

## Use it in your code

```
npm install github:Mustafeez786/gst-bill-format
```

```js
import { calculate, toHTML, isGstin, inWords } from "gst-bill-format";

const bill = {
  number: "26-27/001",
  date: "26-Dec-2026",
  seller: { name: "Example Hardware Store", state: "20" },
  buyer: { name: "Example Constructions", state: "27" },
  items: [{ name: "Drill Machine", hsn: "8467", qty: 4, unit: "PCS", rate: 2200, gst: 18 }],
};

calculate(bill).kind;        // "IGST", because the states differ
calculate(bill).total;       // 10384
toHTML(bill);                // the whole page, ready to print
inWords(125000.5);           // "One Lakh Twenty Five Thousand Rupees and Fifty Paise Only"
isGstin("27AAPFU0939F1ZV");  // true: form, state and last character fit
```

| Field | What it does |
|---|---|
| `seller`, `buyer` | `name`, `address`, `gstin`, `state` (two digits), `phone`. Without `state`, it is read from the GSTIN. |
| `placeOfSupply` | State code, when it is not the buyer's state. It decides between IGST and CGST + SGST. |
| `items` | `name`, `hsn`, `qty`, `unit`, `rate` (before tax), `gst` (percent), `discount` (percent) |
| `details` | Any extra lines, for example `{ "Vehicle No.": "JH15 AB 1234" }` |
| `copies` | One page for each, for example Original, Duplicate, Triplicate |
| `shipTo`, `bank`, `terms`, `title`, `reverseCharge` | Printed when given |
| `roundOff` | `false` keeps the paise in the total |

## Good to know

- It does not send e-invoices (IRN) or e-way bills, and it does not calculate cess.
- `isGstin` checks the number itself. It cannot say whether the GSTIN is registered or active.
- Tax is worked out for each HSN code and rate together, then rounded to the paisa.
- Rates and HSN codes are yours to give. Ask your CA when you are not sure.

## Help is welcome

Good first pieces: a compact A5 bill, a bill of supply, a credit note, cess, labels in Hindi and other Indian languages. Open an issue first, so that two people do not do the same work. `npm test` runs all tests.

MIT licence. Written with [Claude Code](https://claude.ai/code).
