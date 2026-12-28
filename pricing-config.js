/* Valix list prices: the single source for the pricing table and the estimator.
   Copied from the app (Valix-compliance repo):
     src/lib/compliance-bands.ts  (bands decided 2026-11-24)
     src/lib/protect-pricing.ts   (list price decided 2026-12-05)
   If the app changes, change this file in the same week (brief section 5).
   Compliance is priced by billable headcount: the people on the organization's roster. */
window.VALIX_PRICING = Object.freeze({
  complianceBands: Object.freeze([
    Object.freeze({ min: 1, max: 50, price: 1000 }),
    Object.freeze({ min: 51, max: 100, price: 1500 }),
    Object.freeze({ min: 101, max: 150, price: 2000 }),
    Object.freeze({ min: 151, max: 200, price: 2500 }),
    Object.freeze({ min: 201, max: 250, price: 3000 })
  ]),
  /* Over the top band: not priced, contact sales. */
  protectPerDevice: 10
});
