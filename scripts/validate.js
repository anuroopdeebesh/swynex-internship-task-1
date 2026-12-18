const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');
const { Listing, listingSchema } = require('../schema/listing.schema');

const ROOT_DIR = path.resolve(__dirname, '..');
const INPUT_DIR = path.join(ROOT_DIR, 'input');
const SCHEMA_DIR = path.join(ROOT_DIR, 'schema');
const OUTPUT_DIR = path.join(ROOT_DIR, 'output');
const EVIDENCE_DIR = path.join(ROOT_DIR, 'evidence');

/**
 * Converts a MongoDB $jsonSchema object into a standard JSON Schema Draft-07
 * object so Ajv can execute the exact same constraints without a live DB.
 */
function mongoJsonSchemaToAjvSchema(mongoWrapper) {
  const src = mongoWrapper.$jsonSchema;
  const properties = {};

  for (const [key, prop] of Object.entries(src.properties || {})) {
    const mapped = { ...prop };
    if (Array.isArray(prop.bsonType)) {
      if (prop.bsonType.includes('int') || prop.bsonType.includes('long')) {
        mapped.type = 'integer';
      } else {
        mapped.type = prop.bsonType;
      }
    } else if (prop.bsonType === 'objectId') {
      mapped.type = 'string';
      mapped.pattern = '^[0-9a-fA-F]{24}$';
    } else if (prop.bsonType) {
      mapped.type = prop.bsonType;
    }
    delete mapped.bsonType;
    properties[key] = mapped;
  }

  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: src.title,
    type: 'object',
    required: src.required,
    additionalProperties: src.additionalProperties,
    properties,
  };
}

/**
 * Parses CSV text strictly: preserves empty strings and never coerces "" to 0.
 * Only converts price to a JS number when it is a clean numeric literal.
 */
function parseListingsCsv(csvContent) {
  const trimmed = csvContent.trim();
  if (!trimmed) {
    return { empty: true, headers: [], records: [] };
  }

  const lines = trimmed.split(/\r?\n/);
  const headers = lines[0].split(',').map((h) => h.trim());
  if (lines.length === 1) {
    return { empty: true, headers, records: [] };
  }

  const records = lines.slice(1).map((line) => {
    const cols = line.split(',');
    const record = {};
    headers.forEach((header, idx) => {
      const raw = cols[idx] !== undefined ? cols[idx] : undefined;
      if (header === 'price') {
        if (raw !== undefined && /^-?\d+(\.\d+)?$/.test(raw.trim())) {
          record[header] = Number(raw.trim());
        } else {
          record[header] = raw;
        }
      } else {
        record[header] = raw;
      }
    });
    return record;
  });

  return { empty: false, headers, records };
}

/**
 * Validates a single listing record with BOTH:
 * 1) Mongoose document.validate() (schema/listing.schema.js)
 * 2) Ajv against MongoDB $jsonSchema (schema/listing.jsonschema.json)
 */
async function validateSingleRecord(record, ajvValidate, seenIds) {
  const mongooseErrors = [];
  const ajvErrors = [];
  const uniquenessErrors = [];

  // 1. Mongoose validation (without DB connection)
  try {
    const doc = new Listing(record);
    await doc.validate();
  } catch (err) {
    if (err && err.errors) {
      for (const [field, fieldErr] of Object.entries(err.errors)) {
        mongooseErrors.push(`${field}: ${fieldErr.message}`);
      }
    } else if (err) {
      mongooseErrors.push(err.message);
    }
  }

  // 2. Ajv ($jsonSchema) validation
  const ajvValid = ajvValidate(record);
  if (!ajvValid && ajvValidate.errors) {
    for (const err of ajvValidate.errors) {
      const target = err.instancePath || err.params.missingProperty || err.params.additionalProperty || '(root)';
      ajvErrors.push(`${target}: ${err.message}`);
    }
  }

  // 3. Batch uniqueness check simulating MongoDB unique index idx_listing_id_unique
  if (typeof record.listing_id === 'string' && record.listing_id.length > 0) {
    if (seenIds.has(record.listing_id)) {
      uniquenessErrors.push(`listing_id: duplicate value "${record.listing_id}" violates unique index idx_listing_id_unique`);
    } else {
      seenIds.add(record.listing_id);
    }
  }

  const valid =
    mongooseErrors.length === 0 &&
    ajvErrors.length === 0 &&
    uniquenessErrors.length === 0;

  return {
    listing_id: record.listing_id ?? null,
    valid,
    mongoose_valid: mongooseErrors.length === 0,
    ajv_valid: ajvErrors.length === 0,
    unique_valid: uniquenessErrors.length === 0,
    mongoose_errors: mongooseErrors,
    ajv_errors: ajvErrors,
    uniqueness_errors: uniquenessErrors,
  };
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  const mongoSchemaRaw = JSON.parse(
    fs.readFileSync(path.join(SCHEMA_DIR, 'listing.jsonschema.json'), 'utf8')
  );
  const ajvSchema = mongoJsonSchemaToAjvSchema(mongoSchemaRaw);
  const ajv = new Ajv({ allErrors: true, strict: false });
  const ajvValidate = ajv.compile(ajvSchema);

  const practiceCsvPath = path.join(INPUT_DIR, 'practice-data.csv');
  const mockJsonPath = path.join(INPUT_DIR, 'mock-input.json');
  const syntheticPath = path.join(INPUT_DIR, 'synthetic-test-cases.json');

  const practiceCsvParsed = parseListingsCsv(fs.readFileSync(practiceCsvPath, 'utf8'));
  const mockJsonData = JSON.parse(fs.readFileSync(mockJsonPath, 'utf8'));
  const syntheticSuite = JSON.parse(fs.readFileSync(syntheticPath, 'utf8'));

  const csvMatchesJson =
    JSON.stringify(practiceCsvParsed.records) === JSON.stringify(mockJsonData);

  const logLines = [];
  const log = (msg = '') => {
    console.log(msg);
    logLines.push(msg);
  };

  log('========================================================================');
  log('SWYNEX TASK 01 - LISTINGS SCHEMA VALIDATION RUN');
  log(`Timestamp (UTC): ${new Date().toISOString()}`);
  log(`Node.js: ${process.version}`);
  log(`Mongoose schema collection: ${listingSchema.get('collection')}`);
  log(`Mongoose indexes defined: ${listingSchema.indexes().map(([fields, opts]) => `${opts.name || JSON.stringify(fields)}`).join(', ')}`);
  log(`CSV/JSON input parity check: ${csvMatchesJson ? 'MATCH (24/24)' : 'MISMATCH'}`);
  log('NOTE: All practice and test records are SYNTHETIC / FICTIONAL.');
  log('========================================================================\n');

  const testResults = [];

  // T01: Normal input (24 rows from practice-data.csv)
  {
    const seenIds = new Set();
    const recordResults = [];
    for (let i = 0; i < practiceCsvParsed.records.length; i++) {
      const res = await validateSingleRecord(practiceCsvParsed.records[i], ajvValidate, seenIds);
      recordResults.push({ row: i + 1, ...res });
    }
    const validCount = recordResults.filter((r) => r.valid).length;
    const invalidCount = recordResults.length - validCount;
    const passed = recordResults.length === 24 && validCount === 24 && invalidCount === 0;

    log(`[T01] Normal input (input/practice-data.csv - ${recordResults.length} records)`);
    log(`  Expected: All 24 practice records pass Mongoose + Ajv ($jsonSchema) + uniqueness validation`);
    log(`  Observed: ${validCount}/${recordResults.length} valid, ${invalidCount} rejected`);
    log(`  Result  : ${passed ? 'PASS' : 'FAIL'}\n`);

    testResults.push({
      test_id: 'T01',
      test_case: 'Normal input (24 synthetic practice records)',
      source: 'input/practice-data.csv',
      expected: 'All 24 records validate with 0 errors',
      observed: `${validCount}/${recordResults.length} records validated; ${invalidCount} rejected (CSV/JSON parity=${csvMatchesJson})`,
      pass_fail: passed ? 'PASS' : 'FAIL',
      evidence: 'evidence/validation-run.log',
      summary: { total: recordResults.length, valid: validCount, invalid: invalidCount },
      records: recordResults,
    });
  }

  // T02..T08: Synthetic test cases
  for (const tc of syntheticSuite.test_cases) {
    const seenIds = new Set();
    const recordResults = [];
    let emptyInputRejected = false;
    let emptyInputReason = null;

    if (tc.include_empty_csv_check) {
      const emptyParsed = parseListingsCsv('');
      if (emptyParsed.empty) {
        emptyInputRejected = true;
        emptyInputReason = 'Empty input rejected: 0 records found; no defaults applied';
      }
    }

    for (let i = 0; i < tc.records.length; i++) {
      const res = await validateSingleRecord(tc.records[i], ajvValidate, seenIds);
      recordResults.push({ row: i + 1, ...res });
    }

    const validCount = recordResults.filter((r) => r.valid).length;
    const invalidCount = recordResults.length - validCount;

    let passed = false;
    if (tc.expected === 'REJECT') {
      passed =
        invalidCount === recordResults.length &&
        (!tc.include_empty_csv_check || emptyInputRejected);
    } else if (tc.expected === 'REJECT_DUPLICATE') {
      passed = validCount === 1 && invalidCount === 1 && recordResults[1].uniqueness_errors.length > 0;
    }

    log(`[${tc.test_id}] ${tc.test_case}`);
    if (tc.include_empty_csv_check) {
      log(`  Empty input check: ${emptyInputReason}`);
    }
    for (const r of recordResults) {
      const errs = [...r.mongoose_errors, ...r.ajv_errors, ...r.uniqueness_errors];
      log(
        `  Row ${r.row} (${r.listing_id ?? 'null'}): ${r.valid ? 'VALID' : 'REJECTED'} -> ${
          errs.length ? errs.join(' | ') : 'OK'
        }`
      );
    }
    log(`  Result  : ${passed ? 'PASS' : 'FAIL'}\n`);

    const errorDigest = recordResults
      .map((r) => {
        const errs = r.mongoose_errors.length ? r.mongoose_errors : r.uniqueness_errors.length ? r.uniqueness_errors : r.ajv_errors;
        return `row ${r.row}: ${r.valid ? 'VALID' : errs.join('; ')}`;
      })
      .join(' | ');

    const observedText = tc.include_empty_csv_check
      ? `Empty CSV rejected (0 records); ${invalidCount}/${recordResults.length} invalid rows rejected (${errorDigest})`
      : `${validCount}/${recordResults.length} valid, ${invalidCount} rejected (${errorDigest})`;

    testResults.push({
      test_id: tc.test_id,
      test_case: tc.test_case,
      source: 'input/synthetic-test-cases.json',
      expected:
        tc.expected === 'REJECT_DUPLICATE'
          ? '1st record valid; 2nd duplicate listing_id rejected'
          : `All ${recordResults.length} invalid records${tc.include_empty_csv_check ? ' and empty input' : ''} rejected without silent filling`,
      observed: observedText,
      pass_fail: passed ? 'PASS' : 'FAIL',
      evidence: 'evidence/validation-run.log',
      summary: { total: recordResults.length, valid: validCount, invalid: invalidCount },
      records: recordResults,
    });
  }

  const allPassed = testResults.every((t) => t.pass_fail === 'PASS');
  log('========================================================================');
  log(
    `SUMMARY: ${testResults.filter((t) => t.pass_fail === 'PASS').length}/${testResults.length} test cases PASSED`
  );
  log('========================================================================');

  // Write output/validation-report.json
  const report = {
    generated_at_utc: new Date().toISOString(),
    node_version: process.version,
    synthetic_data_only: true,
    csv_json_parity: csvMatchesJson,
    schemas_verified: ['schema/listing.schema.js', 'schema/listing.jsonschema.json'],
    overall_status: allPassed ? 'PASS' : 'FAIL',
    test_cases: testResults,
  };
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'validation-report.json'),
    JSON.stringify(report, null, 2),
    'utf8'
  );

  // Write output/validation-results.csv (matching validation-template.csv columns)
  const csvHeader = 'test_id,test_case,expected,observed,pass_fail,evidence';
  const csvRows = testResults.map((t) =>
    [
      csvEscape(t.test_id),
      csvEscape(t.test_case),
      csvEscape(t.expected),
      csvEscape(t.observed),
      csvEscape(t.pass_fail),
      csvEscape(t.evidence),
    ].join(',')
  );
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'validation-results.csv'),
    [csvHeader, ...csvRows].join('\n') + '\n',
    'utf8'
  );

  // Write evidence/validation-run.log
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, 'validation-run.log'),
    logLines.join('\n') + '\n',
    'utf8'
  );

  if (!allPassed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Validation runner failed:', err);
  process.exit(1);
});
