// ============================================================
//  MediCore ER — script.js
//  Features: Register, Search, Update, Discharge (Delete)
// ============================================================

const TABLE_SIZE = 10;
let currentPatientId = null; // tracks which patient is currently shown

function getEl(id) { return document.getElementById(id); }

// ── Build ward rows on page load ──────────────────────────────
function initTableVis() {
  const container = getEl('table-vis');
  container.innerHTML = '';
  for (let i = 0; i < TABLE_SIZE; i++) {
    const div = document.createElement('div');
    div.className = 'slot';
    div.id = `slot-${i}`;
    div.innerHTML = `
      <div class="slot-index">W${i}</div>
      <div class="slot-data" id="slot-data-${i}">No patient assigned</div>
      <button class="slot-del" onclick="deleteFromRow(${i})" title="Discharge patient">✕</button>
    `;
    container.appendChild(div);
  }
}

// ── Refresh registry from server ──────────────────────────────
async function refreshTable(probes = [], hitSlot = -1, mode = 'none') {
  try {
    const res   = await fetch('/table');
    const data  = await res.json();
    const table = data.table;
    let total   = 0;

    for (let i = 0; i < TABLE_SIZE; i++) {
      const slotEl = getEl(`slot-${i}`);
      const dataEl = getEl(`slot-data-${i}`);
      slotEl.classList.remove('hl-found', 'hl-probe', 'hl-target', 'hl-delete', 'occupied');

      if (table[i]) {
        const p = table[i];
        dataEl.innerHTML = `<span class="slot-id">ID: ${p.id}</span>${p.name} · Age ${p.age} · ${p.condition}`;
        dataEl.classList.add('filled');
        slotEl.classList.add('occupied');
        total++;
      } else {
        dataEl.innerHTML = 'No patient assigned';
        dataEl.classList.remove('filled');
      }
    }

    // Update header counters
    getEl('stat-total').textContent = total;
    getEl('stat-free').textContent  = TABLE_SIZE - total;

    // Apply highlights
    if (mode !== 'none' && probes.length > 0) {
      probes.forEach(idx => getEl(`slot-${idx}`).classList.add('hl-probe'));
      if (hitSlot >= 0) {
        const el = getEl(`slot-${hitSlot}`);
        el.classList.remove('hl-probe');
        if (mode === 'search')  el.classList.add('hl-found');
        else if (mode === 'delete') el.classList.add('hl-delete');
        else el.classList.add('hl-target');
      }
      setTimeout(() => {
        probes.forEach(idx => getEl(`slot-${idx}`).classList.remove('hl-found','hl-probe','hl-target','hl-delete'));
        if (hitSlot >= 0) getEl(`slot-${hitSlot}`).classList.remove('hl-found','hl-probe','hl-target','hl-delete');
      }, 2500);
    }

  } catch (err) {
    console.error('Registry load error:', err);
  }
}

// ── Show result message ───────────────────────────────────────
function showMsg(boxId, text, type = 'ok') {
  const box = getEl(boxId);
  box.style.display = 'block';
  box.className = `result-box ${type}`;
  box.textContent = text;
}

function hideMsg(boxId) {
  const box = getEl(boxId);
  box.style.display = 'none';
}

// ── REGISTER / ADD PATIENT ────────────────────────────────────
async function addPatient() {
  const id        = getEl('p-id').value.trim();
  const name      = getEl('p-name').value.trim();
  const age       = getEl('p-age').value.trim();
  const condition = getEl('p-cond').value.trim();

  if (!id || !name || !age || !condition) {
    showMsg('add-result', '⚠  Please fill in all patient details before registering.', 'err');
    return;
  }
  if (parseInt(id) <= 0 || isNaN(parseInt(id))) {
    showMsg('add-result', '⚠  Patient ID must be a valid positive number.', 'err');
    return;
  }

  try {
    const res  = await fetch('/add', {
      method  : 'POST',
      headers : { 'Content-Type': 'application/json' },
      body    : JSON.stringify({ id: parseInt(id), name, age: parseInt(age), condition })
    });
    const data = await res.json();

    if (data.success) {
      showMsg('add-result', `✔  ${name} has been successfully admitted to Ward ${data.index}.`, 'ok');
      await refreshTable(data.probes, data.index, 'add');
      // Clear form
      ['p-id','p-name','p-age','p-cond'].forEach(f => getEl(f).value = '');
    } else if (data.exists) {
      showMsg('add-result', `⚠  Patient ID ${id} already exists. Use the Update feature to modify their record.`, 'warn');
    } else {
      showMsg('add-result', `✘  ${data.message}`, 'err');
    }
  } catch (err) {
    showMsg('add-result', '✘  Cannot connect to server. Is node server.js running?', 'err');
  }
}

// ── SEARCH PATIENT ────────────────────────────────────────────
async function searchPatient() {
  const id = getEl('s-id').value.trim();
  if (!id || parseInt(id) <= 0 || isNaN(parseInt(id))) {
    showMsg('search-result', '⚠  Please enter a valid Patient ID.', 'err');
    hidePatientCard();
    return;
  }

  try {
    const res  = await fetch(`/search/${id}`);
    const data = await res.json();

    if (data.found) {
      const p = data.patient;
      showMsg('search-result', `✔  Patient record retrieved from Ward ${data.index}.`, 'ok');
      showPatientCard(p, data.index);
      currentPatientId = p.id;
      await refreshTable(data.probes, data.index, 'search');
    } else {
      showMsg('search-result', `✘  No patient found with ID ${id}. Please verify and try again.`, 'warn');
      hidePatientCard();
      await refreshTable(data.probes, -1, 'none');
    }
  } catch (err) {
    showMsg('search-result', '✘  Cannot connect to server.', 'err');
  }
}

// ── SHOW / HIDE PATIENT CARD ──────────────────────────────────
function showPatientCard(p, wardIndex) {
  getEl('pc-id').textContent   = `Patient ID: ${p.id}`;
  getEl('pc-name').textContent = p.name;
  getEl('pc-age').textContent  = `${p.age} yrs`;
  getEl('pc-cond').textContent = p.condition;
  getEl('pc-slot').textContent = `Ward ${wardIndex}`;
  getEl('patient-card').style.display = 'block';
  closeUpdate();
}

function hidePatientCard() {
  getEl('patient-card').style.display = 'none';
  closeUpdate();
  currentPatientId = null;
}

// ── OPEN / CLOSE UPDATE FORM ──────────────────────────────────
function openUpdate() {
  // Pre-fill with current values
  getEl('u-name').value = getEl('pc-name').textContent;
  getEl('u-age').value  = getEl('pc-age').textContent.replace(' yrs', '');
  getEl('u-cond').value = getEl('pc-cond').textContent;
  getEl('update-form').style.display = 'flex';
  hideMsg('update-result');
}

function closeUpdate() {
  getEl('update-form').style.display = 'none';
  ['u-name','u-age','u-cond'].forEach(f => getEl(f).value = '');
}

// ── UPDATE PATIENT ────────────────────────────────────────────
async function updatePatient() {
  if (!currentPatientId) {
    showMsg('update-result', '⚠  No patient selected. Search for a patient first.', 'err');
    return;
  }

  const name      = getEl('u-name').value.trim();
  const age       = getEl('u-age').value.trim();
  const condition = getEl('u-cond').value.trim();

  if (!name && !age && !condition) {
    showMsg('update-result', '⚠  Please fill in at least one field to update.', 'err');
    return;
  }

  try {
    const res  = await fetch(`/update/${currentPatientId}`, {
      method  : 'PUT',
      headers : { 'Content-Type': 'application/json' },
      body    : JSON.stringify({ name, age, condition })
    });
    const data = await res.json();

    if (data.success) {
      showMsg('update-result', `✔  ${data.message}`, 'ok');
      // Refresh the patient card with new data
      showPatientCard(data.patient, data.index);
      await refreshTable([], data.index, 'search');
      // Keep update form open so user can see confirmation
    } else {
      showMsg('update-result', `✘  ${data.message}`, 'err');
    }
  } catch (err) {
    showMsg('update-result', '✘  Cannot connect to server.', 'err');
  }
}

// ── DELETE / DISCHARGE from search panel ─────────────────────
async function deletePatient() {
  if (!currentPatientId) return;

  const name = getEl('pc-name').textContent;
  if (!confirm(`Discharge "${name}" (ID: ${currentPatientId}) from the hospital?`)) return;

  try {
    const res  = await fetch(`/delete/${currentPatientId}`, { method: 'DELETE' });
    const data = await res.json();

    if (data.success) {
      showMsg('search-result', `✔  ${data.message}`, 'ok');
      hidePatientCard();
      getEl('s-id').value = '';
      await refreshTable([], data.index, 'delete');
    } else {
      showMsg('search-result', `✘  ${data.message}`, 'err');
    }
  } catch (err) {
    showMsg('search-result', '✘  Cannot connect to server.', 'err');
  }
}

// ── DELETE from ward row (✕ button on registry) ──────────────
async function deleteFromRow(wardIndex) {
  // First find what patient is in that ward
  try {
    const res   = await fetch('/table');
    const data  = await res.json();
    const patient = data.table[wardIndex];

    if (!patient) return;
    if (!confirm(`Discharge "${patient.name}" (ID: ${patient.id}) from Ward ${wardIndex}?`)) return;

    const delRes  = await fetch(`/delete/${patient.id}`, { method: 'DELETE' });
    const delData = await delRes.json();

    if (delData.success) {
      // If this patient was showing in the search panel, hide it
      if (currentPatientId === patient.id) {
        hidePatientCard();
        showMsg('search-result', `✔  ${delData.message}`, 'ok');
        getEl('s-id').value = '';
      }
      await refreshTable([], wardIndex, 'delete');
    }
  } catch (err) {
    console.error('Delete from row error:', err);
  }
}

// ── Enter key support for add form ───────────────────────────
['p-id','p-name','p-age','p-cond'].forEach(id => {
  getEl(id).addEventListener('keydown', e => { if (e.key === 'Enter') addPatient(); });
});

// ── Boot ──────────────────────────────────────────────────────
initTableVis();
refreshTable();
