/**
 * ============================================================
 *  QuickHash ER — server.js
 *  Fast Patient Record Retrieval using Quadratic Probing
 * ============================================================
 *
 *  WHAT IS HASHING?
 *  ----------------
 *  Hashing converts a key (e.g. patient ID) into an array index
 *  using a hash function.  Here: index = patientId % TABLE_SIZE
 *  This gives O(1) average-case insert and search — much faster
 *  than searching through an unsorted list.
 *
 *  WHAT IS QUADRATIC PROBING?
 *  ---------------------------
 *  When two keys map to the same index (a "collision"), we need
 *  a strategy to find the next free slot.
 *
 *  Quadratic probing uses:
 *    nextIndex = (originalIndex + i²) % TABLE_SIZE
 *  where i = 1, 2, 3, … on each collision attempt.
 *
 *  Example — inserting IDs 10, 20, 30 into a table of size 10:
 *    All hash to index 0.
 *    ID 10  → slot 0            (i=0,  0 + 0  = 0)
 *    ID 20  → slot 1            (i=1,  0 + 1  = 1)
 *    ID 30  → slot 4            (i=2,  0 + 4  = 4)
 *
 *  WHY IS QUADRATIC PROBING BETTER THAN LINEAR PROBING?
 *  ------------------------------------------------------
 *  Linear probing: nextIndex = (originalIndex + i) % SIZE
 *    → Causes "primary clustering": long runs of filled slots
 *      that make future inserts and searches slow.
 *
 *  Quadratic probing spreads keys further apart, breaking up
 *  clusters ("secondary clustering" is milder and rarer).
 *  Result: better average performance as the table fills up.
 * ============================================================
 */

const express    = require('express');
const bodyParser = require('body-parser');
const path       = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Table configuration ──────────────────────────────────────
const TABLE_SIZE = 10;   // Fixed hash-table size

// Each slot starts as null (empty).
// A deleted slot would be marked differently in a full
// implementation, but for this ER demo we skip true deletion.
const hashTable = new Array(TABLE_SIZE).fill(null);

// ── Hash function ────────────────────────────────────────────
// Maps a numeric patient ID to a slot index in [0, TABLE_SIZE).
function hash(patientId) {
  return patientId % TABLE_SIZE;
}

// ── Insert with quadratic probing ────────────────────────────
/**
 * Attempts to insert a patient record into the hash table.
 * Returns { success, index, probes, message }.
 *
 * Quadratic probe sequence for a collision at `base`:
 *   i=0 → base
 *   i=1 → (base + 1) % SIZE
 *   i=2 → (base + 4) % SIZE
 *   i=3 → (base + 9) % SIZE …
 */
function insert(patient) {
  const base   = hash(patient.id);
  let   probes = [];

  for (let i = 0; i < TABLE_SIZE; i++) {
    const index = (base + i * i) % TABLE_SIZE;
    probes.push(index);

    if (hashTable[index] === null) {
      // Empty slot found — store the record
      hashTable[index] = patient;
      return {
        success : true,
        index,
        probes,
        message : `Patient stored at slot ${index} after ${i + 1} probe(s).`
      };
    }

    if (hashTable[index].id === patient.id) {
      // Duplicate ID — update existing record
      hashTable[index] = patient;
      return {
        success : true,
        index,
        probes,
        message : `Patient ID ${patient.id} already existed — record updated at slot ${index}.`
      };
    }
    // Slot occupied by different key → collision, try next probe
  }

  // All TABLE_SIZE probes exhausted
  return {
    success : false,
    probes,
    message : 'Hash table is full. Cannot insert new patient.'
  };
}

// ── Search with quadratic probing ────────────────────────────
/**
 * Searches for a patient by ID using the same probe sequence.
 * Returns { found, patient, index, probes, message }.
 */
function search(patientId) {
  const id   = parseInt(patientId, 10);
  const base = hash(id);
  let probes = [];

  for (let i = 0; i < TABLE_SIZE; i++) {
    const index = (base + i * i) % TABLE_SIZE;
    probes.push(index);

    if (hashTable[index] === null) {
      // Empty slot means the key was never inserted
      break;
    }

    if (hashTable[index].id === id) {
      return {
        found   : true,
        patient : hashTable[index],
        index,
        probes,
        message : `Patient found at slot ${index} after ${i + 1} probe(s).`
      };
    }
    // Different key → follow same probe sequence
  }

  return {
    found   : false,
    probes,
    message : `No patient found with ID ${patientId}.`
  };
}

// ── Middleware ───────────────────────────────────────────────
app.use(bodyParser.json());

// Serve the public/ folder (HTML, CSS, JS) as static files
app.use(express.static(path.join(__dirname, 'public')));

// ── REST API: POST /add ──────────────────────────────────────
// Body: { id, name, age, condition }
app.post('/add', (req, res) => {
  const { id, name, age, condition } = req.body;

  // Basic validation
  if (!id || !name || !age || !condition) {
    return res.status(400).json({ success: false, message: 'All fields (id, name, age, condition) are required.' });
  }

  const numericId = parseInt(id, 10);
  if (isNaN(numericId) || numericId <= 0) {
    return res.status(400).json({ success: false, message: 'Patient ID must be a positive integer.' });
  }

  const patient = { id: numericId, name: name.trim(), age: parseInt(age, 10), condition: condition.trim() };
  const result  = insert(patient);

  // Log current table state to terminal for debugging
  console.log('\n📋 Hash Table State:');
  hashTable.forEach((slot, i) => {
    console.log(`  [${i}] ${slot ? `ID:${slot.id} ${slot.name}` : 'empty'}`);
  });

  return res.status(result.success ? 200 : 507).json(result);
});

// ── REST API: GET /search/:id ────────────────────────────────
app.get('/search/:id', (req, res) => {
  const result = search(req.params.id);
  return res.status(result.found ? 200 : 404).json(result);
});

// ── REST API: GET /table ─────────────────────────────────────
// Returns the full hash table so the UI can visualise it
app.get('/table', (_req, res) => {
  res.json({ table: hashTable, size: TABLE_SIZE });
});

// ── Start server ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚑 QuickHash ER running at http://localhost:${PORT}`);
  console.log(`   Hash table size: ${TABLE_SIZE} slots`);
  console.log(`   Hash function  : patientId % ${TABLE_SIZE}`);
  console.log(`   Collision res  : Quadratic Probing  (base + i²) % ${TABLE_SIZE}\n`);
});
