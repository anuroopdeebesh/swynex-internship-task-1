# Task 01 — Data Model Design

This project defines and validates a MongoDB `listings` collection for a simulated marketplace. It is built for the **Swynex MERN Stack Internship**, Curriculum V2, Task 01.

## Important

All datasets, test records, reports, and logs in this repository are **100% synthetic and fictional**. The project does not include real customer information, credentials, or API keys.

## Overview

The application data model describes marketplace listings using five fields:

- `listing_id`
- `provider`
- `category`
- `price`
- `status`

The project provides both a Mongoose schema and a MongoDB `$jsonSchema` validator. Validation can run completely offline, so a live MongoDB server is not required.

## Listing Schema

| Field        | Type    | Rules                                                               |
| ------------ | ------- | ------------------------------------------------------------------- |
| `listing_id` | String  | Required and unique. Must match `LISTING-` followed by four digits. |
| `provider`   | String  | Required. Must contain at least one non-whitespace character.       |
| `category`   | String  | Required. One of `Electronics`, `Office`, `Home`, or `Accessories`. |
| `price`      | Integer | Required and greater than or equal to zero.                         |
| `status`     | String  | Required. One of `open`, `pending`, or `closed`.                    |

The schema rejects missing fields, blank values, duplicate IDs, extra properties, invalid enum values, negative prices, and non-integer prices.

## MongoDB Indexes

The following indexes support unique lookups and common marketplace queries:

- `{ listing_id: 1 }` — unique listing ID
- `{ provider: 1 }`
- `{ category: 1 }`
- `{ status: 1 }`
- `{ provider: 1, category: 1, status: 1 }`

## Design Notes

### Provider Representation

For this version, `provider` is stored as a required string rather than as an ObjectId reference. This preserves the original CSV and JSON structure and avoids unnecessary transformations.

A separate `providers` collection with ObjectId references can be introduced in a future version as provider data grows.

### Strict Validation

The model uses strict mode and does not add default values. Missing, `null`, empty, or whitespace-only values are rejected and reported.

### Price Data

The data dictionary does not specify a currency or unit. The `price` field is therefore modeled as a non-negative integer.

## Project Structure

```text
.
├── input/
│   ├── data-dictionary.csv
│   ├── mock-input.json
│   ├── practice-data.csv
│   ├── validation-template.csv
│   └── synthetic-test-cases.json
├── src/
│   ├── listingSchema.js
│   └── test.js
├── schema/
│   ├── listing.schema.js
│   └── listing.jsonschema.json
├── scripts/
│   ├── package.json
│   └── validate.js
├── output/
│   ├── input-assumptions.md
│   ├── validation-report.json
│   └── validation-results.csv
├── evidence/
│   ├── test-run.log
│   └── validation-run.log
├── package.json
└── README.md
```

The original practice files in the repository root were preserved and copied into the [`input/`](input/) directory.

## Getting Started

### Requirements

- Node.js
- npm

### Installation

```bash
npm install
```

## Running the Tests

### Concise Mongoose Test Suite

```bash
npm test
```

This runs nine validation checks and saves the output to [`evidence/test-run.log`](evidence/test-run.log).

### Full Validation Suite

```bash
npm run validate
```

This suite validates records using:

- Mongoose document validation
- Ajv against the MongoDB `$jsonSchema`
- a simulated unique-ID index check

## Validation Coverage

The concise suite covers normal input and common invalid cases, including:

- Missing provider
- Invalid category
- Invalid listing ID
- Negative price
- Invalid status
- Non-integer price
- Empty input
- Duplicate listing ID

The detailed suite covers eight test groups:

| Test | Coverage                             |
| ---- | ------------------------------------ |
| T01  | 24 valid synthetic practice records  |
| T02  | Missing and blank input              |
| T03  | Negative prices and invalid statuses |
| T04  | Duplicate listing IDs                |
| T05  | Non-integer prices                   |
| T06  | Invalid categories                   |
| T07  | Invalid listing ID patterns          |
| T08  | Unexpected extra fields              |

Detailed results are available in:

- [`output/validation-results.csv`](output/validation-results.csv)
- [`output/validation-report.json`](output/validation-report.json)
- [`evidence/validation-run.log`](evidence/validation-run.log)

## Input Assumptions

The 24 practice records contain:

- IDs in the `LISTING-####` format
- Prices from 42 to 472
- No missing values
- No duplicate listing IDs
- Matching CSV and JSON content

Additional assumptions and limitations are documented in [`output/input-assumptions.md`](output/input-assumptions.md).

## Dependencies

- Mongoose
- Ajv

For the exact dependency versions, see [`package.json`](package.json).
