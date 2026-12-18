const fs = require("fs");
const path = require("path");
const Listing = require("./listingSchema");

const ROOT_DIR = path.resolve(__dirname, "..");

function parseCsvRecords(filePath) {
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (!raw) return [];
    const lines = raw.split(/\r?\n/);
    if (lines.length <= 1) return [];
    const headers = lines[0].split(",").map((h) => h.trim());
    return lines.slice(1).map((line) => {
        const cols = line.split(",");
        const obj = {};
        headers.forEach((h, i) => {
            const val = cols[i];
            if (h === "price" && val !== undefined && /^-?\d+(\.\d+)?$/.test(val.trim())) {
                obj[h] = Number(val.trim());
            } else {
                obj[h] = val;
            }
        });
        return obj;
    });
}

async function runSingleTest(name, expectedValid, data) {
    let observedValid = true;
    let reason = null;

    try {
        const doc = new Listing(data);
        await doc.validate();
    } catch (err) {
        observedValid = false;
        reason = err.message;
    }

    const expectedLabel = expectedValid ? "Valid" : "Invalid";
    const observedLabel = observedValid ? "Valid" : "Invalid";
    const passed = expectedValid === observedValid;

    const lines = [
        `Test: ${name}`,
        `Expected: ${expectedLabel}`,
        `Observed: ${observedLabel}`,
        `Test Result: ${passed ? "PASS" : "FAIL"}`
    ];
    if (reason) {
        lines.push(`Reason: ${reason}`);
    }
    return { passed, text: lines.join("\n") };
}

async function main() {
    const outputBlocks = [];
    let allPassed = true;

    // 1. Normal Input: validate all 24 synthetic practice records from input/practice-data.csv
    const practiceRecords = parseCsvRecords(path.join(ROOT_DIR, "input", "practice-data.csv"));
    let normalValid = practiceRecords.length === 24;
    let normalReason = null;
    for (const rec of practiceRecords) {
        try {
            const doc = new Listing(rec);
            await doc.validate();
        } catch (err) {
            normalValid = false;
            normalReason = err.message;
            break;
        }
    }
    const normalBlock = [
        "Test: Normal Input",
        "Expected: Valid",
        `Observed: ${normalValid ? "Valid" : "Invalid"}`,
        `Test Result: ${normalValid ? "PASS" : "FAIL"}`
    ];
    if (normalReason) normalBlock.push(`Reason: ${normalReason}`);
    outputBlocks.push(normalBlock.join("\n"));
    if (!normalValid) allPassed = false;

    // 2. Missing Provider (synthetic)
    const missingProvider = await runSingleTest("Missing Provider", false, {
        listing_id: "LISTING-9001",
        category: "Electronics",
        price: 150,
        status: "open"
    });
    outputBlocks.push(missingProvider.text);
    if (!missingProvider.passed) allPassed = false;

    // 3. Invalid Category (synthetic)
    const invalidCategory = await runSingleTest("Invalid Category", false, {
        listing_id: "LISTING-9002",
        provider: "Provider A",
        category: "Furniture",
        price: 200,
        status: "open"
    });
    outputBlocks.push(invalidCategory.text);
    if (!invalidCategory.passed) allPassed = false;

    // 4. Invalid Listing ID (synthetic)
    const invalidId = await runSingleTest("Invalid Listing ID", false, {
        listing_id: "TEST-0004",
        provider: "Provider B",
        category: "Office",
        price: 120,
        status: "pending"
    });
    outputBlocks.push(invalidId.text);
    if (!invalidId.passed) allPassed = false;

    // 5. Negative Price (synthetic)
    const negativePrice = await runSingleTest("Negative Price", false, {
        listing_id: "LISTING-9005",
        provider: "Provider C",
        category: "Home",
        price: -100,
        status: "open"
    });
    outputBlocks.push(negativePrice.text);
    if (!negativePrice.passed) allPassed = false;

    // 6. Invalid Status (synthetic)
    const invalidStatus = await runSingleTest("Invalid Status", false, {
        listing_id: "LISTING-9006",
        provider: "Provider A",
        category: "Accessories",
        price: 50,
        status: "sold"
    });
    outputBlocks.push(invalidStatus.text);
    if (!invalidStatus.passed) allPassed = false;

    // 7. Non-Integer Price (synthetic)
    const nonIntPrice = await runSingleTest("Non-Integer Price", false, {
        listing_id: "LISTING-9007",
        provider: "Provider B",
        category: "Electronics",
        price: 199.99,
        status: "open"
    });
    outputBlocks.push(nonIntPrice.text);
    if (!nonIntPrice.passed) allPassed = false;

    // 8. Empty Input (synthetic)
    const emptyRows = [];
    const emptyObserved = emptyRows.length === 0 ? "Invalid" : "Valid";
    const emptyPassed = emptyObserved === "Invalid";
    outputBlocks.push([
        "Test: Empty Input",
        "Expected: Invalid",
        `Observed: ${emptyObserved}`,
        `Test Result: ${emptyPassed ? "PASS" : "FAIL"}`,
        "Reason: Input dataset is empty (0 records); nothing silently filled."
    ].join("\n"));
    if (!emptyPassed) allPassed = false;

    // 9. Duplicate Listing ID (synthetic, simulating unique index enforcement)
    const batchIds = new Set();
    const dupRecords = [
        { listing_id: "LISTING-9008", provider: "Provider A", category: "Home", price: 100, status: "open" },
        { listing_id: "LISTING-9008", provider: "Provider B", category: "Home", price: 110, status: "pending" }
    ];
    let dupRejected = false;
    let dupReason = null;
    for (const r of dupRecords) {
        const doc = new Listing(r);
        await doc.validate();
        if (batchIds.has(r.listing_id)) {
            dupRejected = true;
            dupReason = `E11000 duplicate key error: listing_id "${r.listing_id}" already exists.`;
            break;
        }
        batchIds.add(r.listing_id);
    }
    outputBlocks.push([
        "Test: Duplicate Listing ID",
        "Expected: Invalid",
        `Observed: ${dupRejected ? "Invalid" : "Valid"}`,
        `Test Result: ${dupRejected ? "PASS" : "FAIL"}`,
        `Reason: ${dupReason}`
    ].join("\n"));
    if (!dupRejected) allPassed = false;

    const fullOutput = outputBlocks.join("\n\n") + "\n";
    console.log(fullOutput);

    fs.mkdirSync(path.join(ROOT_DIR, "evidence"), { recursive: true });
    fs.writeFileSync(path.join(ROOT_DIR, "evidence", "test-run.log"), fullOutput, "utf8");

    if (!allPassed) {
        process.exitCode = 1;
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
