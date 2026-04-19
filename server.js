// ============================================================
//  MediCore ER  —  server.js
//  Features: Add, Search, Update, Delete patient records
//  Data Structure: Hash Table with Quadratic Probing
// ============================================================

const express    = require('express');
const bodyParser = require('body-parser');
const path       = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Hash Table Setup ─────────────────────────────────────────
const TABLE_SIZE = 10;
const hashTable  = new Array(TABLE_SIZE).fill(null);

// ── Hash Function ────────────────────────────────────────────
function hashFunction(id) {
  return id % TABLE_SIZE;
}

// ── INSERT (Add new patient) ──────────────────────────────────
function insert(patient) {
  const base   = hashFunction(patient.id);
  const probes = [];

  for (let i = 0; i < TABLE_SIZE; i++) {
    const index = (base + i * i) % TABLE_SIZE;
    probes.push(index);

    if (hashTable[index] === null) {
      hashTable[index] = patient;
      return { success: true, index, probes, message: `Patient stored at Ward ${index}.` };
    }

    if (hashTable[index].id === patient.id) {
      // ID already exists — block insert, suggest update
      return { success: false, exists: true, index, probes, message: `Patient ID ${patient.id} already exists. Use Update instead.` };
    }
  }

  return { success: false, full: true, probes, message: 'All wards are occupied. Please discharge a patient first.' };
}

// ── SEARCH ───────────────────────────────────────────────────
function search(patientId) {
  const id     = parseInt(patientId, 10);
  const base   = hashFunction(id);
  const probes = [];

  for (let i = 0; i < TABLE_SIZE; i++) {
    const index = (base + i * i) % TABLE_SIZE;
    probes.push(index);

    if (hashTable[index] === null) break;

    if (hashTable[index].id === id) {
      return { found: true, patient: hashTable[index], index, probes, message: `Patient found at Ward ${index}.` };
    }
  }

  return { found: false, probes, message: `No patient found with ID ${patientId}.` };
}

// ── UPDATE ───────────────────────────────────────────────────
function update(patientId, fields) {
  const id   = parseInt(patientId, 10);
  const base = hashFunction(id);

  for (let i = 0; i < TABLE_SIZE; i++) {
    const index = (base + i * i) % TABLE_SIZE;

    if (hashTable[index] === null) {
      return { success: false, message: `No patient found with ID ${id}. Cannot update.` };
    }

    if (hashTable[index].id === id) {
      // Update only the fields that were provided
      if (fields.name)      hashTable[index].name      = fields.name.trim();
      if (fields.age)       hashTable[index].age       = parseInt(fields.age, 10);
      if (fields.condition) hashTable[index].condition = fields.condition.trim();

      return { success: true, index, patient: hashTable[index], message: `Patient "${hashTable[index].name}" updated at Ward ${index}.` };
    }
  }

  return { success: false, message: `No patient found with ID ${id}.` };
}

// ── DELETE ───────────────────────────────────────────────────
function remove(patientId) {
  const id   = parseInt(patientId, 10);
  const base = hashFunction(id);

  for (let i = 0; i < TABLE_SIZE; i++) {
    const index = (base + i * i) % TABLE_SIZE;

    if (hashTable[index] === null) {
      return { success: false, message: `No patient found with ID ${id}.` };
    }

    if (hashTable[index].id === id) {
      const name = hashTable[index].name;
      hashTable[index] = null;
      console.log(`\n🗑  Discharged: ID ${id} — ${name} from Ward ${index}`);
      return { success: true, index, message: `Patient "${name}" discharged from Ward ${index}.` };
    }
  }

  return { success: false, message: `No patient found with ID ${id}.` };
}

// ── Middleware ───────────────────────────────────────────────
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── API: POST /add ───────────────────────────────────────────
app.post('/add', (req, res) => {
  const { id, name, age, condition } = req.body;

  if (!id || !name || !age || !condition) {
    return res.status(400).json({ success: false, message: '⚠ All fields are required.' });
  }

  const numericId = parseInt(id, 10);
  if (isNaN(numericId) || numericId <= 0) {
    return res.status(400).json({ success: false, message: '⚠ Patient ID must be a positive integer.' });
  }

  const patient = { id: numericId, name: name.trim(), age: parseInt(age, 10), condition: condition.trim() };
  const result  = insert(patient);

  console.log('\n📋 Hash Table:');
  hashTable.forEach((slot, i) => console.log(`  [${i}] ${slot ? `ID:${slot.id} ${slot.name}` : '— empty —'}`));

  return res.status(result.success ? 200 : 507).json(result);
});

// ── API: GET /search/:id ─────────────────────────────────────
app.get('/search/:id', (req, res) => {
  const result = search(req.params.id);
  return res.status(result.found ? 200 : 404).json(result);
});

// ── API: PUT /update/:id ─────────────────────────────────────
app.put('/update/:id', (req, res) => {
  const { name, age, condition } = req.body;

  if (!name && !age && !condition) {
    return res.status(400).json({ success: false, message: '⚠ Provide at least one field to update.' });
  }

  const result = update(req.params.id, { name, age, condition });
  return res.status(result.success ? 200 : 404).json(result);
});

// ── API: DELETE /delete/:id ──────────────────────────────────
app.delete('/delete/:id', (req, res) => {
  const result = remove(req.params.id);
  return res.status(result.success ? 200 : 404).json(result);
});

// ── API: GET /table ──────────────────────────────────────────
app.get('/table', (_req, res) => {
  res.json({ table: hashTable, size: TABLE_SIZE });
});

// ── Start Server ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('============================================');
  console.log(' 🚑  MediCore ER is running!');
  console.log(`     Open: http://localhost:${PORT}`);
  console.log('============================================\n');
});
