// ============================================================
//  MediCore ER — script.js
//  Frontend logic: form handling, API calls, registry display
// ============================================================

const TABLE_SIZE = 10;

// Shorthand for document.getElementById
function getEl(id) {
  return document.getElementById(id);
}

// ── Build the ward registry rows ─────────────────────────────
// Creates 10 empty ward rows (Ward 0 to Ward 9) on page load
function initTableVis() {
  const container = getEl('table-vis');
  container.innerHTML = '';

  for (let i = 0; i < TABLE_SIZE; i++) {
    const slotDiv = document.createElement('div');
    slotDiv.className = 'slot';
    slotDiv.id = `slot-${i}`;
    slotDiv.innerHTML = `
      <div class="slot-index">W${i}</div>
      <div class="slot-data" id="slot-data-${i}">No patient assigned</div>
    `;
    container.appendChild(slotDiv);
  }
}

// ── Refresh registry from server ──────────────────────────────
// Fetches current data and updates each ward row.
// Highlights the wards involved in the last operation.
async function refreshTable(probes = [], hitSlot = -1, mode = 'none') {
  try {
    const response = await fetch('/table');
    const data     = await response.json();
    const table    = data.table;

    let totalAdmitted = 0;

    for (let i = 0; i < TABLE_SIZE; i++) {
      const slotEl = getEl(`slot-${i}`);
      const dataEl = getEl(`slot-data-${i}`);

      // Clear all highlight classes
      slotEl.classList.remove('hl-found', 'hl-probe', 'hl-target');

      if (table[i] !== null) {
        const p = table[i];
        dataEl.innerHTML = `<span class="slot-id">ID: ${p.id}</span>${p.name} &nbsp;·&nbsp; Age ${p.age} &nbsp;·&nbsp; ${p.condition}`;
        dataEl.classList.add('filled');
        totalAdmitted++;
      } else {
        dataEl.innerHTML = 'No patient assigned';
        dataEl.classList.remove('filled');
      }
    }

    // Update header stats
    getEl('stat-total').textContent = totalAdmitted;
    getEl('stat-free').textContent  = TABLE_SIZE - totalAdmitted;

    // Apply highlights after an operation
    if (mode !== 'none' && probes.length > 0) {
      probes.forEach(idx => {
        getEl(`slot-${idx}`).classList.add('hl-probe');
      });

      if (hitSlot >= 0) {
        const finalSlot = getEl(`slot-${hitSlot}`);
        finalSlot.classList.remove('hl-probe');
        finalSlot.classList.add(mode === 'search' ? 'hl-found' : 'hl-target');
      }

      // Clear highlights after 2.5 seconds
      setTimeout(() => {
        probes.forEach(idx => {
          getEl(`slot-${idx}`).classList.remove('hl-found', 'hl-probe', 'hl-target');
        });
        if (hitSlot >= 0) {
          getEl(`slot-${hitSlot}`).classList.remove('hl-found', 'hl-probe', 'hl-target');
        }
      }, 2500);
    }

  } catch (err) {
    console.error('Could not load registry from server:', err);
  }
}

// ── Display a status message ──────────────────────────────────
// type: 'ok' = green, 'error' = red, 'warn' = orange
function showResult(boxId, msg, type = 'ok') {
  const box = getEl(boxId);
  box.style.display = 'block';
  box.className = `result-box ${type}`;
  box.textContent = msg;
}

// ── Register / Admit Patient ──────────────────────────────────
// Called when the user clicks "Register & Admit Patient"
async function addPatient() {
  const id        = getEl('p-id').value.trim();
  const name      = getEl('p-name').value.trim();
  const age       = getEl('p-age').value.trim();
  const condition = getEl('p-cond').value.trim();

  // Validate all fields
  if (!id || !name || !age || !condition) {
    showResult('add-result', '⚠  Please fill in all patient details before registering.', 'error');
    return;
  }
  if (parseInt(id) <= 0 || isNaN(parseInt(id))) {
    showResult('add-result', '⚠  Patient ID must be a valid positive number.', 'error');
    return;
  }

  try {
    const response = await fetch('/add', {
      method  : 'POST',
      headers : { 'Content-Type': 'application/json' },
      body    : JSON.stringify({
        id        : parseInt(id),
        name      : name,
        age       : parseInt(age),
        condition : condition
      })
    });

    const data = await response.json();

    if (data.success) {
      // Replace technical message with professional one
      showResult(
        'add-result',
        `✔  Patient "${name}" has been successfully registered and admitted to Ward ${data.index}.`,
        'ok'
      );
      await refreshTable(data.probes, data.index, 'add');
      clearAddForm();
    } else {
      // Table full — professional message
      showResult(
        'add-result',
        '✘  All wards are currently occupied. Please discharge a patient before admitting a new one.',
        'error'
      );
      await refreshTable([], -1, 'none');
    }

  } catch (err) {
    showResult('add-result', '✘  Unable to connect to the system. Please ensure the server is running.', 'error');
    console.error('Connection error:', err);
  }
}

// ── Find / Retrieve Patient ───────────────────────────────────
// Called when the user clicks "Retrieve Patient Record"
async function searchPatient() {
  const id = getEl('s-id').value.trim();

  if (!id || parseInt(id) <= 0 || isNaN(parseInt(id))) {
    showResult('search-result', '⚠  Please enter a valid Patient ID to search.', 'error');
    getEl('patient-card').style.display = 'none';
    return;
  }

  try {
    const response = await fetch(`/search/${id}`);
    const data     = await response.json();

    if (data.found) {
      const p = data.patient;

      showResult(
        'search-result',
        `✔  Patient record retrieved successfully from Ward ${data.index}.`,
        'ok'
      );

      // Fill in the patient detail card
      getEl('pc-id').textContent   = `Patient ID: ${p.id}`;
      getEl('pc-name').textContent = p.name;
      getEl('pc-age').textContent  = `${p.age} yrs`;
      getEl('pc-cond').textContent = p.condition;
      getEl('pc-slot').textContent = `Ward ${data.index}`;

      getEl('patient-card').style.display = 'block';

      await refreshTable(data.probes, data.index, 'search');

    } else {
      showResult(
        'search-result',
        `✘  No patient record found for ID ${id}. Please verify the ID and try again.`,
        'warn'
      );
      getEl('patient-card').style.display = 'none';
      await refreshTable(data.probes, -1, 'none');
    }

  } catch (err) {
    showResult('search-result', '✘  Unable to connect to the system. Please ensure the server is running.', 'error');
    console.error('Connection error:', err);
  }
}

// ── Clear the registration form ───────────────────────────────
function clearAddForm() {
  getEl('p-id').value    = '';
  getEl('p-name').value  = '';
  getEl('p-age').value   = '';
  getEl('p-cond').value  = '';
}

// ── Allow Enter key to submit the registration form ───────────
['p-id', 'p-name', 'p-age', 'p-cond'].forEach(function(fieldId) {
  getEl(fieldId).addEventListener('keydown', function(e) {
    if (e.key === 'Enter') addPatient();
  });
});

// ── Initialise on page load ───────────────────────────────────
initTableVis();
refreshTable();
