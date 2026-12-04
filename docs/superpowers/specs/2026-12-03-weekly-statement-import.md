# Weekly company statement import

Approved December 3, 2026. Import pay and fuel PDFs or screenshots for unit 2008 on the phone. Compare each recognized row to the ledger and require the user's approval to add or fix it. Show Friday's estimate from the paired Sunday–Saturday block and Thursday–Wednesday fuel periods, applying the 12% company cut and $45 IFTA fee once. Keep source files and parsed statements in local browser storage, organized by Friday. Use synthetic fixtures only. Keep the existing design and unrelated flows. Open a draft PR after testing and await approval before merge or deployment.

## Clarified company formats

Pay sheets can omit the unit and dates. Assume unit 2008 and prompt for the paycheck Friday, defaulting to the first Friday after the upload date. A row without a block ID is a standalone trip. Fuel sheets can use written-out date ranges and three-line stops. Verify the gross, DEF, discounts, and net against the printed settlement before allowing review.
