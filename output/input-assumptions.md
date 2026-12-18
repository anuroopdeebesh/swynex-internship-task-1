# Input Assumptions & Data Profiling Report (Pre-Design)

> **Synthetic Data Notice:** All data in `input/practice-data.csv`, `input/mock-input.json`, and `input/data-dictionary.csv` is synthetic/fictional practice data for Swynex Curriculum V2 ("Task 01 – Design data model").

## 1. Source Verification
- `input/practice-data.csv`: 24 data rows + 1 header row (`listing_id,provider,category,price,status`).
- `input/mock-input.json`: 24 JSON objects matching `practice-data.csv` identically (`jsonMatch: true` after numeric parsing of `price`).
- `input/data-dictionary.csv`: 5 field definitions (`field,example,meaning_or_unit`).
- `input/validation-template.csv`: 3 starter test cases (`T01`, `T02`, `T03`) with columns `test_id,test_case,expected,observed,pass_fail,evidence`.

## 2. Field-by-Field Data Profile

| Field | Data Dictionary Meaning / Unit | Observed Type | Distinct Values / Range | Missing / Null / Empty | Duplicates |
|---|---|---|---|---|---|
| `listing_id` | Synthetic identifier; preserve as text | String | 24 unique IDs (`LISTING-0001` to `LISTING-0024`), 100% match `^LISTING-\d{4}$` | 0 | 0 (24 unique) |
| `provider` | Provider; fictional practice value | String | 3 distinct values: `Provider C` (10), `Provider B` (10), `Provider A` (4) | 0 | N/A (categorical) |
| `category` | Category; fictional practice value | String | 4 distinct values: `Electronics` (13), `Home` (7), `Office` (3), `Accessories` (1) | 0 | N/A (categorical) |
| `price` | Price; fictional practice value *(no currency/unit stated)* | Integer (text in CSV, `number` in JSON) | Min `42`, Max `472`; 100% integers >= 0 | 0 | N/A (numeric) |
| `status` | Status; fictional practice value | String | 3 distinct values: `open` (11), `pending` (9), `closed` (4) | 0 | N/A (categorical) |

## 3. Recorded Input Assumptions (Before Schema Design)
1. **Exact Field Names:** Field names must remain strictly `listing_id`, `provider`, `category`, `price`, and `status` to match the source data and data dictionary.
2. **Identifier Preservation:** `listing_id` is a business/synthetic identifier preserved as text (`^LISTING-\d{4}$`), kept distinct from MongoDB's internal `_id` (`ObjectId`). It must be unique across all listings.
3. **Provider Representation:** Only 3 providers (`Provider A`, `Provider B`, `Provider C`) appear in the 24-row sample, and `provider` is provided inline as a string rather than a foreign key ID.
4. **Category Enum Scope:** The 4 observed categories (`Electronics`, `Office`, `Home`, `Accessories`) are derived solely from the 24 practice rows; additional categories may exist in a broader catalog.
5. **Price Unit & Currency Unknown:** `data-dictionary.csv` lists `Price; fictional practice value` without specifying a currency (e.g., USD, EUR) or subunit (e.g., cents vs whole dollars). Based on observed values (`42`–`472`, all integers), `price` is assumed to be a non-negative integer (`>= 0`) in unspecified whole pricing units.
6. **Status Lifecycle Enum:** Observed statuses are strictly `open`, `pending`, and `closed`.
7. **Strict Missing-Value Policy:** Although the 24 practice rows contain 0 missing or blank values, any missing, `null`, `undefined`, or whitespace-only values in future or test inputs must be rejected and reported—never silently coerced or defaulted.
8. **CSV Parsing Assumption:** In CSV inputs, numeric fields (`price`) arrive as text and must be explicitly parsed and verified as strict integers (rejecting empty strings, decimals, or non-numeric text rather than coercing `""` to `0`).
