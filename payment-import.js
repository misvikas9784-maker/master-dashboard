// ================= PAYMENT TRACKER: BILLING IMPORT (Excel / CSV) =================
let payImpHead = []
let payImpData = []
let payImpMap = {}

const payImpFields = [
  { key: 'party', label: 'Party / Customer *', alias: ['party', 'customer', 'name', 'client'] },
  { key: 'amount', label: 'Amount *', alias: ['amount', 'total', 'balance', 'due'] },
  { key: 'due_date', label: 'Due Date (if present in file)', alias: ['duedate', 'due', 'date'] },
  { key: 'invoice_no', label: 'Invoice / Bill No', alias: ['invoice', 'bill', 'billno'] },
  { key: 'status', label: 'Status', alias: ['status'] },
  { key: 'mode', label: 'Payment Mode', alias: ['mode'] },
  { key: 'note', label: 'Note', alias: ['note', 'remark', 'description'] }
]

function payImpDate(v) {
  if (v === '' || v == null) return null
  if (v instanceof Date) return new Date(v.getTime() + 43200000).toLocaleDateString('en-CA')
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/)
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return null
}

// split n bills equally among the chosen users (the next bill goes to whoever has the fewest)
function payPickFrom(users, pid, n) {
  if (!users.length) return Array(n).fill(null)
  const cnt = {}
  users.forEach(u => {
    cnt[u] = payRows.filter(r => r.assigned_to === u && (!pid || r.pipeline_id === pid) && payState(r) !== 'paid').length
  })
  const out = []
  for (let i = 0; i < n; i++) {
    let best = users[0]
    users.forEach(u => { if (cnt[u] < cnt[best]) best = u })
    cnt[best]++
    out.push(best)
  }
  return out
}

const payImpChosen = () => [...document.querySelectorAll('.pi-user:checked')].map(x => x.value)

// assignment note: how many users and roughly how many bills each
function payImpSel() {
  const note = document.getElementById('pi-team')
  if (!note) return
  const n = payImpChosen().length
  const rows = payImpData.length
  if (!payIsAdmin()) { note.innerHTML = 'All these bills will be assigned to you.'; return }
  if (!n) {
    note.innerHTML = 'No user selected: bills will be split among the pipeline team (they stay unassigned if the team is empty).'
    return
  }
  note.innerHTML = `<b>${n}</b> user${n === 1 ? '' : 's'} selected` + (rows ? ` · about <b>${Math.ceil(rows / n)}</b> bills each` : '') + '.'
}

// when a pipeline is chosen, fill its credit days and tick its team
function payImpPipe() {
  const el = document.getElementById('pi-pipe')
  const pid = el ? el.value : ''
  const p = payPipes.find(x => x.id === pid)
  document.getElementById('pi-days').value = p && p.default_days ? p.default_days : ''
  const team = pid ? payTeam(pid) : []
  document.querySelectorAll('.pi-user').forEach(c => { c.checked = team.includes(c.value) })
  payImpSel()
}

function payImportOpen() {
  payImpHead = []; payImpData = []; payImpMap = {}

  const pipeBox = payPipe === 'all'
    ? `<div><label>Pipeline</label><select id="pi-pipe" onchange="payImpPipe()"><option value="">-- No pipeline --</option>${payPipes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>`
    : `<div><label>Pipeline</label><input value="${esc(payPipeName(payPipe))}" disabled><input type="hidden" id="pi-pipe" value="${payPipe}"></div>`

  const assignBox = payIsAdmin() ? `
    <label>Assign To (select one or more users; bills are split equally)</label>
    <div class="pay-access" style="max-height:140px;overflow:auto;margin:6px 0 4px">
      ${payUsers.length ? payUsers.map(u => `<label class="chk"><input type="checkbox" class="pi-user" value="${u.id}" onchange="payImpSel()"> ${esc(u.full_name || u.email)}${u.role === 'admin' ? ' (Admin)' : ''}</label>`).join('')
        : '<small class="ins-sub">No users. Create them in the Users tab.</small>'}
    </div>` : ''

  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Billing Data Import (Excel / CSV)</h3>
    <p class="ins-note">The first row of the file must contain headings. Due date = <b>today (import date) + Credit Days</b>. Credit Days are filled in automatically from the pipeline.</p>
    <div class="ins-grid2">
      ${pipeBox}
      <div><label>Credit Days</label><input id="pi-days" type="number" placeholder="e.g. 30"></div>
    </div>
    ${assignBox}
    <div id="pi-team" class="ins-note"></div>
    <label>Choose a file (.xlsx, .xls or .csv)</label>
    <input type="file" id="pay-file" accept=".xlsx,.xls,.csv" onchange="payImportFile(this)">
    <div id="pay-map"></div>
    <div id="pay-prev" class="ins-impPrev"></div>
    <button class="btn" id="pay-run" onclick="payImportRun()" style="display:none">Import</button>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
  payImpPipe()
}

function payImportFile(input) {
  const file = input.files[0]
  const prev = document.getElementById('pay-prev')
  document.getElementById('pay-run').style.display = 'none'
  document.getElementById('pay-map').innerHTML = ''
  prev.innerHTML = ''
  if (!file) return
  if (typeof XLSX === 'undefined') { prev.textContent = 'The Excel library did not load. Please refresh the page.'; return }
  const reader = new FileReader()
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true })
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true })
        .filter(r => r.some(c => String(c).trim() !== ''))
      if (rows.length < 2) { prev.innerHTML = '<span class="ins-red">No data found in the file.</span>'; return }
      payImpHead = rows[0].map((h, i) => String(h).trim() || ('Column ' + (i + 1)))
      payImpData = rows.slice(1)

      payImpMap = {}
      payImpFields.forEach(f => {
        payImpMap[f.key] = payImpHead.findIndex(h => f.alias.includes(h.toLowerCase().replace(/[^a-z]/g, '')))
      })

      document.getElementById('pay-map').innerHTML = `
        <p class="ins-note"><b>${payImpData.length}</b> rows found. Choose the file column for each field:</p>
        <div class="ins-grid2">${payImpFields.map(f => `
          <div><label>${f.label}</label>
            <select onchange="payImpMap['${f.key}']=Number(this.value);payImportPreview()">
              <option value="-1">-- Skip --</option>
              ${payImpHead.map((h, i) => `<option value="${i}" ${payImpMap[f.key] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}
            </select></div>`).join('')}
        </div>`
      payImportPreview()
      payImpSel()
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">Could not read the file: ' + esc(err.message) + '</span>'
    }
  }
  reader.readAsArrayBuffer(file)
}

function payImpBuild() {
  const g = (r, k) => { const i = payImpMap[k]; return i >= 0 ? r[i] : '' }
  return payImpData.map((r, i) => {
    const amt = Number(String(g(r, 'amount')).replace(/[₹,\s]/g, ''))
    const st = String(g(r, 'status')).toLowerCase()
    return {
      line: i + 2,
      party: String(g(r, 'party')).trim(),
      amount: isNaN(amt) ? 0 : amt,
      due_date: payImpDate(g(r, 'due_date')),
      invoice_no: String(g(r, 'invoice_no')).trim(),
      status: st.startsWith('paid') ? 'paid' : 'pending',
      mode: String(g(r, 'mode')).trim() || null,
      note: String(g(r, 'note')).trim() || null
    }
  })
}

function payImportPreview() {
  const rows = payImpBuild()
  const ok = rows.filter(r => r.party && r.amount > 0)
  const bad = rows.filter(r => !(r.party && r.amount > 0))
  document.getElementById('pay-prev').innerHTML = `
    <p><b>${rows.length}</b> rows · <span class="ins-old">${ok.length} valid</span> · <span class="ins-red">${bad.length} invalid</span></p>
    ${bad.length ? `<small class="ins-sub">Invalid rows (line no.): ${bad.slice(0, 15).map(r => r.line).join(', ')}${bad.length > 15 ? '...' : ''} (party or amount is empty or invalid)</small>` : ''}`
  document.getElementById('pay-run').style.display = ok.length ? '' : 'none'
}

async function payImportRun() {
  const btn = document.getElementById('pay-run')
  const prev = document.getElementById('pay-prev')
  btn.disabled = true; btn.textContent = 'Importing...'

  const pipe = (document.getElementById('pi-pipe') || {}).value || null
  const pl = payPipes.find(x => x.id === pipe)
  const days = parseInt(document.getElementById('pi-days').value, 10) || (pl && pl.default_days) || null
  const chosen = payImpChosen()
  const today = payToday()

  // duplicate check: party + amount + invoice no
  const key = r => [String(r.party).toLowerCase(), Number(r.amount), String(r.invoice_no || '').toLowerCase()].join('|')
  const exist = new Set(payRows.map(key))
  const seen = new Set()
  let dup = 0
  const fresh = []
  payImpBuild().forEach(r => {
    if (!(r.party && r.amount > 0)) return
    const k = key(r)
    if (exist.has(k) || seen.has(k)) { dup++; return }
    seen.add(k)
    fresh.push({
      party: r.party, amount: r.amount,
      received: r.status === 'paid' ? r.amount : 0,
      due_date: days ? payAddDays(today, days) : r.due_date,
      credit_days: days, bill_date: today, pipeline_id: pipe,
      invoice_no: r.invoice_no || null, status: r.status, mode: r.mode, note: r.note,
      paid_on: r.status === 'paid' ? today : null
    })
  })

  if (!fresh.length) {
    btn.disabled = false; btn.textContent = 'Import'
    prev.innerHTML = '<span class="ins-red">No new rows (all are duplicates).</span>'
    return
  }

  // assign: split among the chosen users; if none chosen, the pipeline team; a normal user's bills stay with them
  if (payIsAdmin()) {
    const picks = chosen.length ? payPickFrom(chosen, pipe, fresh.length) : payPick(pipe, fresh.length)
    fresh.forEach((r, i) => { if (picks[i]) r.assigned_to = picks[i] })
  } else {
    fresh.forEach(r => { r.assigned_to = payMe })
  }

  const { error } = await db.from('pay_payments').insert(fresh)
  if (error) {
    btn.disabled = false; btn.textContent = 'Import'
    prev.innerHTML = '<span class="ins-red">Error: ' + esc(error.message) + '</span>'
    return
  }

  const tally = {}
  fresh.forEach(r => { if (r.assigned_to) tally[r.assigned_to] = (tally[r.assigned_to] || 0) + 1 })
  const split = Object.keys(tally).map(u => (payUserName(u) || 'User') + ': ' + tally[u]).join(' · ')
  payModalClose()
  showPopup('Import complete',
    `${fresh.length} bill${fresh.length === 1 ? '' : 's'} added, ${dup} duplicate${dup === 1 ? '' : 's'} skipped.` + (days ? ` Due: today + ${days} days.` : '') + (split ? ' ' + split : ''), false)
  payInit()
}
