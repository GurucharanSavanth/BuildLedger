# BuildLedger V8 — independent expense classification

> Historical document: retained for its original context and evidence. For current setup and maintenance, see [README](README.md); for deployment and recovery, see [SQLite deployment](SQLITE_DEPLOYMENT.md). Historical checks do not establish the status of the current revision.

- Added all 19 requested construction expense heads, 186 subheads and 31 construction material/service details with stable IDs and idempotent seeding.
- Preserved the independent Stage → Substage → Material → Original Bill hierarchy and the existing five navigation destinations.
- Added owner category creation, search, rename, ordering, deactivate/reactivate and compact immutable audit evidence. Referenced categories retain their identities.
- Classified individual invoice lines, simple expenses, contracts and instalments; historical records remain deliberately unclassified.
- Added optional units, explicit Sq Ft-to-SQ and kg/tonne conversion, and positive multipliers using BigInt intermediates with one half-up line rounding.
- Added optional area/rate agreement quotations and exact instalment splitting. Agreement edits propagate classification to linked plans; deleting an instalment retains commitment and audits that its schedule is incomplete.
- Added cost-head and cost-nature views, invoice tracing, linked upcoming instalments/agreements, source details, readable category/reclassification audits and formula-safe detailed CSV exports with distinct financial columns.
- Extended read APIs and frontend/offline asset allowlists. Retained schema 1 and existing database/backup formats and file integrity safeguards.
- Added targeted catalog, financial, analytics, storage, export and real-browser regressions. Updated CI to check new modules and run V8 browser scenarios.

No prices, statutory charges, density assumptions or automatic historical classifications were introduced. No live database, `.env`, credentials or deployment was changed. See the implementation report for exact verification and limitations.

## 8.1 — daily-use refinements

- Search expense categories and select a complete head/subhead/item path without traversing long dropdowns; archived ancestors are excluded from new search choices.
- Preview exact bill totals, applied multipliers, charges, cash paid now and remaining due while entering amounts. Supplier suggestions reduce repeated typing.
- Warn before saving a possible duplicate invoice; deliberate repeat expenses remain possible.
- Filter Activity by settlement status and cost head, search item descriptions/invoice/location/category, inspect distinct cost/cash/unpaid totals, clear filters and progressively reveal older records beyond 150.
- Surface unclassified costs on Home and open unpaid bills directly from the dashboard. Cost filters also find classified agreements and instalments.
- Remove the ineffective document-level selector from line-invoice edits, label completed calendar instalments correctly, and provide cost-search empty states.
- Improve readable type, touch targets, mobile filters and financial previews; refresh the offline asset cache.
- Keep zero-value invoice lines out of rounding remainder allocations. Original bill/payment amounts are unchanged; historical derived category allocations can shift by the rounding remainder where a free last line previously received it.
- Replace repeated financial-validation settlement scans with exact per-call indexed totals while retaining recipient, reference, overpayment and overflow checks.

## Visual refresh (unreleased)

- Monthly chart shows recorded cost and cash paid side by side on one scale, with a legend and a latest-month readout; a cost-over-time line against the budget appears on the budget card once there are two months of bills. Both use exact integer paise (`monthlyCostAndCash` in `finance.js`).
- New colour-vision-safe chart palette. Ranked bars use one colour; the donut keeps distinct colours with a neutral "Other".
- Navigation uses SVG icons (filled when active) instead of unicode glyphs; the logo now matches the native brick-roof mark, with a separate opaque maskable icon for installed apps.
- Focus outline raised to a 3:1 contrast colour.
- Fixed before release: the maskable icon is listed in the service worker precache, which would have failed to install if either server returned 404 for it. Both static allow-lists now include it, and `tests/precache-assets.test.mjs` guards every precached asset.
- Earlier local hardening is committed separately: defensive cookie and URL parsing, a ten-second health-probe cache, text-only record identifiers, a shared BroadcastChannel, and contract edits that refuse to rescale instalments silently.
- Verification: Node 24.21.0 `npm test` equivalent passed 186/186. The Selenium browser journeys were not run; they select navigation by `data-nav`, which is unchanged.
- Not changed, from the audit: orphan-upload cleanup selecting before its transaction begins, search cost in `activity_search`, drill-down by substring and the aggregated "Other" segment, per-month selectable bars, and focus loss when the explorer view changes.
