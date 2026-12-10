// ================= PAYMENT: IMPORT (Excel/CSV + Google Sheet Sync unified) =================
let payImpHead = []
let payImpData = []
let payImpMap = {}
let payImpMode = 'file' // 'file' | 'sheet'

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
  if (payIsAdmin() && o.pipe) {
    const assignedIds = [...new Set(fresh.map(r => r.assigned_to).filter(Boolean))]
    if (assignedIds.length) {
      await db.from('pay_pipeline_access')
        .upsert(assignedIds.map(u => ({ pipeline_id: o.pipe, user_id: u })), { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
      if (typeof payEnsureModule === 'function') {
        for (const u of assignedIds) await payEnsureModule(u)
      }
    }
  }
  const tally = {}
  fresh.forEach(r => { if (r.assigned_to) tally[r.assigned_to] = (tally[r.assigned_to] || 0) + 1 })
  const split = Object.keys(tally).map(u => (payUserName(u) || 'User') + ': ' + tally[u]).join(' · ')
  return { added: fresh.length, dup, bad, split, days }
}

// ---------- unified Import & Google Sheet Sync popup ----------
const payImpChosen = () => [...document.querySelectorAll('.pi-user:checked')].map(x => x.value)

function payImpSel() {
  const note = document.getElementById('pi-team')
  if (!note) return
  const n = payImpChosen().length
  const rows = payImpData.length
  if (!payIsAdmin()) { note.innerHTML = 'All these bills will be assigned to you.'; return }
  if (!n) { note.innerHTML = 'No user selected: bills will be split among the pipeline team.'; return }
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

function payImpSetMode(mode) {
  payImpMode = mode
  payImpHead = []; payImpData = []; payImpMap = {}
  document.getElementById('pay-map').innerHTML = ''
  document.getElementById('pay-prev').innerHTML = ''
  document.getElementById('pay-run').style.display = 'none'
  document.querySelectorAll('.pi-modeBtn').forEach(b => b.classList.toggle('active', b.dataset.m === mode))
  document.getElementById('pi-fileBox').style.display = mode === 'file' ? '' : 'none'
  document.getElementById('pi-sheetBox').style.display = mode === 'sheet' ? '' : 'none'
}

function payImportOpen(defaultMode) {
  payImpHead = []; payImpData = []; payImpMap = {}
  payImpMode = defaultMode === 'sheet' ? 'sheet' : 'file'
  const pipesList = typeof payVisiblePipes === 'function' ? payVisiblePipes() : payPipes
  const pipeBox = payPipe === 'all'
    ? `<div><label>Outlet / Pipeline *</label><select id="pi-pipe" onchange="payImpPipe()">
        ${payIsAdmin() ? '<option value="">-- No pipeline --</option>' : ''}
        ${pipesList.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}
      </select></div>`
    : `<div><label>Outlet / Pipeline</label><input value="${esc(payPipeName(payPipe))}" disabled><input type="hidden" id="pi-pipe" value="${payPipe}"></div>`

  const assignBox = payIsAdmin() ? `
    <label>Assign To (select one or more users; bills are split equally)</label>
    <div class="pm-pick" style="max-height:125px;overflow:auto;margin:6px 0 4px">
      ${payUsers.length ? payUsers.map(u => `<label class="pm-pickItem"><input type="checkbox" class="pi-user" value="${u.id}" onchange="payImpSel()"> ${esc(u.full_name || u.email)}${u.role === 'admin' ? ' (Admin)' : ''}</label>`).join('')
        : '<small class="ins-sub">No users. Create them in the Users tab.</small>'}
    </div>` : ''

  const savedSheets = (paySyncs || []).filter(s => payPipe === 'all' || s.pipeline_id === payPipe)
  const savedSheetsHtml = savedSheets.length ? `
    <div class="pi-saved">
      <div class="pm-sec" style="margin-bottom:8px">Saved Google Sheets (1-Click Sync)</div>
      <div class="pm-members">
        ${savedSheets.map(s => `
          <div class="pm-member">
            <div class="pm-mname">
              <b>${esc(s.name)}</b>
              <small class="ins-sub">${esc(payPipeName(s.pipeline_id))}${s.last_sync ? ' · Last sync: ' + new Date(s.last_sync).toLocaleDateString('en-IN') : ''}</small>
            </div>
            <button type="button" class="btn small" onclick="paySyncRun('${s.id}')">🔄 Sync Now</button>
          </div>`).join('')}
      </div>
    </div>` : ''

  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Import &amp; Sync Billing Data</h3>

    <div class="pay-impTabs">
      <button type="button" class="pay-chip pi-modeBtn ${payImpMode === 'file' ? 'active' : ''}" data-m="file" onclick="payImpSetMode('file')">📁 Excel / CSV Upload</button>
      <button type="button" class="pay-chip pi-modeBtn ${payImpMode === 'sheet' ? 'active' : ''}" data-m="sheet" onclick="payImpSetMode('sheet')">📊 Google Sheet Sync</button>
    </div>

    <div class="pf-sec">1. Destination Outlet &amp; Team</div>
    <div class="ins-grid2">
      ${pipeBox}
      <div><label>Credit Days</label><input id="pi-days" type="number" placeholder="e.g. 30"></div>
    </div>
    ${assignBox}
    <div id="pi-team" class="ins-note"></div>

    <div id="pi-fileBox" style="display:${payImpMode === 'file' ? '' : 'none'}">
      <div class="pf-sec">2. Choose Excel / CSV File</div>
      <button type="button" class="btn light small" onclick="payTemplate()">⬇ Download Template</button>
      <br><br>
      <label>Choose a file (.xlsx, .xls or .csv). The first row must contain headings.</label>
      <input type="file" id="pay-file" accept=".xlsx,.xls,.csv" onchange="payImportFile(this)">
    </div>

    <div id="pi-sheetBox" style="display:${payImpMode === 'sheet' ? '' : 'none'}">
      ${savedSheetsHtml}
      <div class="pf-sec">2. Load from Google Sheet Link</div>
      <p class="ins-note">Google Sheets mein: <b>File &gt; Share &gt; Publish to web &gt; Comma-separated values (.csv)</b> link yahan paste karein.</p>
      <div class="ins-grid2">
        <div><label>Published CSV Link *</label><input id="pi-syUrl" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"></div>
        <div><label>Sheet Name (for saving)</label><input id="pi-syName" placeholder="e.g. Outlet 1 Sheet"></div>
      </div>
      ${payIsAdmin() ? `<label class="chk"><input type="checkbox" id="pi-sySave" checked> Save this sheet link for future 1-click Sync</label>` : ''}
      <button type="button" class="btn light" onclick="payImpSheetFetch()">🔍 Fetch &amp; Preview Sheet</button>
    </div>

    <div id="pay-map"></div>
    <div id="pay-prev" class="ins-impPrev"></div>
    <div class="pay-acts" style="margin-top:12px">
      <button class="btn" id="pay-run" onclick="payImportRun()" style="display:none">Import Bills</button>
      <button class="btn light" onclick="payModalClose()">Close</button>
    </div>`
  document.getElementById('pay-modal').style.display = 'flex'
  payImpPipe()
}

function payTemplate() {
  const f = PAY_FIELDS.filter(x => x.form !== false)
  const ws = XLSX.utils.aoa_to_sheet([f.map(x => x.label), f.map(x => x.sample)])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Billing')
  XLSX.writeFile(wb, 'billing-import-template.xlsx')
}

function payImpRenderMapper() {
  const secs = ['Bill Details', 'Payment Terms', 'Notes']
  document.getElementById('pay-map').innerHTML = `
    <div class="pf-sec">3. Match Columns</div>
    <p class="ins-note"><b>${payImpData.length}</b> rows found. Columns matched automatically; change any if needed.</p>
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
      payImpRenderMapper()
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">Could not read the file: ' + esc(err.message) + '</span>'
    }
  }
  reader.readAsArrayBuffer(file)
}

async function payImpSheetFetch() {
  const url = payNormUrl(document.getElementById('pi-syUrl').value)
  const prev = document.getElementById('pay-prev')
  document.getElementById('pay-run').style.display = 'none'
  document.getElementById('pay-map').innerHTML = ''
  if (!url || !/^https?:\/\//.test(url)) {
    prev.innerHTML = '<span class="ins-red">Enter a valid published Google Sheet CSV link (https://...).</span>'; return
  }
  if (typeof XLSX === 'undefined') { prev.textContent = 'The Excel library did not load. Refresh the page.'; return }
  prev.innerHTML = '<span class="ins-sub">Reading Google Sheet...</span>'
  try {
    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) throw new Error('Could not open sheet (HTTP ' + res.status + '). Make sure it is Published to web as CSV.')
    const text = await res.text()
    if (text.trim().startsWith('<')) throw new Error('Link is not a published CSV. Use File > Share > Publish to web > CSV.')
    const wb = XLSX.read(text, { type: 'string', raw: true })
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true })
      .filter(r => r.some(c => String(c).trim() !== ''))
    if (rows.length < 2) throw new Error('The sheet has no data rows.')
    payImpHead = rows[0].map((h, i) => String(h).trim() || ('Column ' + (i + 1)))
    payImpData = rows.slice(1)
    payImpMap = payAutoMap(payImpHead)
    payImpRenderMapper()
  } catch (err) {
    prev.innerHTML = '<span class="ins-red">' + esc(err.message) + '</span>'
  }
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
  const pipeId = (document.getElementById('pi-pipe') || {}).value || null
  const days = parseInt(document.getElementById('pi-days').value, 10) || null
  const chosen = payImpChosen()
  btn.disabled = true; btn.textContent = 'Importing...'
  try {
    const res = await payCommit(payBuildRows(payImpData, payImpMap), { pipe: pipeId, days, chosen })
    if (!res.added) {
      btn.disabled = false; btn.textContent = 'Import Bills'
      prev.innerHTML = '<span class="ins-red">No new rows (all are duplicates or invalid).</span>'
      return
    }
    if (payImpMode === 'sheet' && payIsAdmin() && pipeId) {
      const saveEl = document.getElementById('pi-sySave')
      const url = payNormUrl((document.getElementById('pi-syUrl') || {}).value)
      if (saveEl && saveEl.checked && url && !paySyncs.some(s => s.pipeline_id === pipeId && payNormUrl(s.url) === url)) {
        const syName = ((document.getElementById('pi-syName') || {}).value || '').trim() || (payPipeName(pipeId) + ' Sheet')
        const msg = `${res.added} added, ${res.dup} duplicate, ${res.bad} invalid` + (res.split ? ' · ' + res.split : '')
        await db.from('pay_sync').insert([{
          name: syName, url, pipeline_id: pipeId, credit_days: days, user_ids: chosen,
          auto: false, confirmed: true, last_sync: new Date().toISOString(), last_result: msg
        }])
      }
    }
    payModalClose()
    showPopup('Import complete',
      `${res.added} bill${res.added === 1 ? '' : 's'} added, ${res.dup} duplicate${res.dup === 1 ? '' : 's'} skipped.` +
      (res.days ? ` Due: today + ${res.days} days.` : '') + (res.split ? ' ' + res.split : ''), false)
    payInit()
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Import Bills'
    prev.innerHTML = '<span class="ins-red">Error: ' + esc(err.message) + '</span>'
  }
}
