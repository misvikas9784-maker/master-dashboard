// ================= PAYMENT: IMPORT (Excel / CSV) + shared commit used by Google Sheet sync =================
let payImpHead = []
let payImpData = []
let payImpMap = {}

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

// guess which file column belongs to which field (by heading)
function payAutoMap(head) {
  const used = new Set(), map = {}
  PAY_FIELDS.forEach(f => {
    const names = [payNorm(f.label), ...f.alias]
    const i = head.findIndex((h, idx) => !used.has(idx) && names.includes(payNorm(h)))
    map[f.k] = i
    if (i >= 0) used.add(i)
  })
  return map
}

function payBuildRows(data, map) {
  const g = (r, k) => { const i = map[k]; return i >= 0 ? r[i] : '' }
  const num = v => { const n = Number(String(v).replace(/[₹,\s]/g, '')); return isNaN(n) ? 0 : n }
  return data.map((r, i) => {
    const amount = num(g(r, 'amount'))
    let received = num(g(r, 'received'))
    if (!received && String(g(r, 'status')).toLowerCase().startsWith('paid')) received = amount
    return {
      line: i + 2,
      invoice_no: String(g(r, 'invoice_no')).trim(),
      bill_date: payImpDate(g(r, 'bill_date')),
      party: String(g(r, 'party')).trim(),
      amount, received: Math.min(received, amount),
      credit_days: parseInt(g(r, 'credit_days'), 10) || null,
      due_date: payImpDate(g(r, 'due_date')),
      mode: String(g(r, 'mode')).trim() || null,
      note: String(g(r, 'note')).trim() || null
    }
  })
}

const payKey = r => [String(r.party || '').toLowerCase(), Number(r.amount), String(r.invoice_no || '').toLowerCase()].join('|')

// split n bills equally among the given users (next bill goes to whoever has the fewest)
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

// shared by Import and Google Sheet sync: de-duplicate, set due dates, assign, insert
async function payCommit(rows, o) {
  const today = payToday()
  const pl = payPipes.find(x => x.id === o.pipe)
  const days = o.days || (pl && pl.default_days) || null
  const exist = new Set(payRows.map(payKey))
  const fresh = []
  let dup = 0, bad = 0
  rows.forEach(r => {
    if (!(r.party && r.amount > 0)) { bad++; return }
    const k = payKey(r)
    if (exist.has(k)) { dup++; return }
    exist.add(k)
    const billDate = r.bill_date || today
    const cd = days || r.credit_days
    const due = days ? payAddDays(today, days) : (r.due_date || (cd ? payAddDays(billDate, cd) : null))
    const paid = r.received >= r.amount
    fresh.push({
      party: r.party, amount: r.amount, received: r.received,
      invoice_no: r.invoice_no || null, bill_date: billDate, credit_days: cd, due_date: due,
      pipeline_id: o.pipe || null, status: paid ? 'paid' : 'pending',
      mode: r.mode, note: r.note, paid_on: paid ? today : null
    })
  })
  if (!fresh.length) return { added: 0, dup, bad, split: '' }

  // assign: admin -> chosen users (or pipeline team); normal user -> themselves
  if (payIsAdmin()) {
    const chosen = o.chosen || []
    const picks = chosen.length ? payPickFrom(chosen, o.pipe, fresh.length) : payPick(o.pipe, fresh.length)
    fresh.forEach((r, i) => { if (picks[i]) r.assigned_to = picks[i] })
  } else {
    fresh.forEach(r => { r.assigned_to = payMe })
  }

  for (let i = 0; i < fresh.length; i += 200) {
    const { error } = await db.from('pay_payments').insert(fresh.slice(i, i + 200))
    if (error) throw error
  }
  const tally = {}
  fresh.forEach(r => { if (r.assigned_to) tally[r.assigned_to] = (tally[r.assigned_to] || 0) + 1 })
  const split = Object.keys(tally).map(u => (payUserName(u) || 'User') + ': ' + tally[u]).join(' · ')
  return { added: fresh.length, dup, bad, split, days }
}

// ---------- import popup ----------
const payImpChosen = () => [...document.querySelectorAll('.pi-user:checked')].map(x => x.value)

function payImpSel() {
  const note = document.getElementById('pi-team')
  if (!note) return
  const n = payImpChosen().length
  const rows = payImpData.length
  if (!payIsAdmin()) { note.innerHTML = 'All these bills will be assigned to you.'; return }
  if (!n) { note.innerHTML = 'No user selected: bills will be split among the pipeline team (they stay unassigned if the team is empty).'; return }
  note.innerHTML = `<b>${n}</b> user${n === 1 ? '' : 's'} selected` + (rows ? ` · about <b>${Math.ceil(rows / n)}</b> bills each` : '') + '.'
}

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
    <div class="pm-pick" style="max-height:130px;overflow:auto;margin:6px 0 4px">
      ${payUsers.length ? payUsers.map(u => `<label class="pm-pickItem"><input type="checkbox" class="pi-user" value="${u.id}" onchange="payImpSel()"> ${esc(u.full_name || u.email)}${u.role === 'admin' ? ' (Admin)' : ''}</label>`).join('')
        : '<small class="ins-sub">No users. Create them in the Users tab.</small>'}
    </div>` : ''

  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Import Billing Data</h3>
    <div class="pf-sec">1. Destination</div>
    <div class="ins-grid2">
      ${pipeBox}
      <div><label>Credit Days</label><input id="pi-days" type="number" placeholder="e.g. 30"></div>
    </div>
    ${assignBox}
    <div id="pi-team" class="ins-note"></div>
    <p class="ins-note">Due date = today (import date) + Credit Days. If Credit Days is empty, the file's Due Date (or Bill Date + file Credit Days) is used.</p>

    <div class="pf-sec">2. File</div>
    <button class="btn light small" onclick="payTemplate()">⬇ Download Template</button>
    <br><br>
    <label>Choose a file (.xlsx, .xls or .csv). The first row must contain headings.</label>
    <input type="file" id="pay-file" accept=".xlsx,.xls,.csv" onchange="payImportFile(this)">

    <div id="pay-map"></div>
    <div id="pay-prev" class="ins-impPrev"></div>
    <button class="btn" id="pay-run" onclick="payImportRun()" style="display:none">Import</button>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
  payImpPipe()
}

// template headings = the same field labels as the Add Payment form
function payTemplate() {
  const f = PAY_FIELDS.filter(x => x.form !== false)
  const ws = XLSX.utils.aoa_to_sheet([f.map(x => x.label), f.map(x => x.sample)])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Billing')
  XLSX.writeFile(wb, 'billing-import-template.xlsx')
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
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true, raw: true })
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true })
        .filter(r => r.some(c => String(c).trim() !== ''))
      if (rows.length < 2) { prev.innerHTML = '<span class="ins-red">No data found in the file.</span>'; return }
      payImpHead = rows[0].map((h, i) => String(h).trim() || ('Column ' + (i + 1)))
      payImpData = rows.slice(1)
      payImpMap = payAutoMap(payImpHead)

      const secs = ['Bill Details', 'Payment Terms', 'Notes']
      document.getElementById('pay-map').innerHTML = `
        <div class="pf-sec">3. Match the file columns</div>
        <p class="ins-note"><b>${payImpData.length}</b> rows found. Columns were matched automatically; change any that are wrong.</p>
        ${secs.map(sec => `
          <h4>${sec}</h4>
          <div class="ins-grid2">${PAY_FIELDS.filter(f => f.sec === sec).map(f => `
            <div><label>${f.label}${f.req ? ' *' : ''}</label>
              <select onchange="payImpMap['${f.k}']=Number(this.value);payImportPreview()">
                <option value="-1">-- Skip --</option>
                ${payImpHead.map((h, i) => `<option value="${i}" ${payImpMap[f.k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}
              </select></div>`).join('')}
          </div>`).join('')}`
      payImportPreview()
      payImpSel()
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">Could not read the file: ' + esc(err.message) + '</span>'
    }
  }
  reader.readAsArrayBuffer(file)
}

function payImportPreview() {
  const rows = payBuildRows(payImpData, payImpMap)
  const exist = new Set(payRows.map(payKey)), seen = new Set()
  let ok = 0, dup = 0
  const bad = []
  rows.forEach(r => {
    if (!(r.party && r.amount > 0)) { bad.push(r.line); return }
    const k = payKey(r)
    if (exist.has(k) || seen.has(k)) { dup++; return }
    seen.add(k); ok++
  })
  document.getElementById('pay-prev').innerHTML = `
    <p><b>${rows.length}</b> rows · <span class="ins-old">${ok} new</span> · ${dup} duplicate · <span class="ins-red">${bad.length} invalid</span></p>
    ${bad.length ? `<small class="ins-sub">Invalid rows (line no.): ${bad.slice(0, 15).join(', ')}${bad.length > 15 ? '...' : ''} (party or bill amount is empty or invalid)</small>` : ''}`
  document.getElementById('pay-run').style.display = ok ? '' : 'none'
}

async function payImportRun() {
  const btn = document.getElementById('pay-run')
  const prev = document.getElementById('pay-prev')
  btn.disabled = true; btn.textContent = 'Importing...'
  try {
    const res = await payCommit(payBuildRows(payImpData, payImpMap), {
      pipe: (document.getElementById('pi-pipe') || {}).value || null,
      days: parseInt(document.getElementById('pi-days').value, 10) || null,
      chosen: payImpChosen()
    })
    if (!res.added) {
      btn.disabled = false; btn.textContent = 'Import'
      prev.innerHTML = '<span class="ins-red">No new rows (all are duplicates or invalid).</span>'
      return
    }
    payModalClose()
    showPopup('Import complete',
      `${res.added} bill${res.added === 1 ? '' : 's'} added, ${res.dup} duplicate${res.dup === 1 ? '' : 's'} skipped.` +
      (res.days ? ` Due: today + ${res.days} days.` : '') + (res.split ? ' ' + res.split : ''), false)
    payInit()
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Import'
    prev.innerHTML = '<span class="ins-red">Error: ' + esc(err.message) + '</span>'
  }
}
