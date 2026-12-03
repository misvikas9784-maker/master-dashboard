// ================= PAYMENT TRACKER: BILLING IMPORT (Excel / CSV) =================
let payImpHead = []
let payImpData = []
let payImpMap = {}

const payImpFields = [
  { key: 'party', label: 'Party / Customer *', alias: ['party', 'customer', 'name', 'client'] },
  { key: 'amount', label: 'Amount *', alias: ['amount', 'total', 'balance', 'due'] },
  { key: 'due_date', label: 'Due Date (agar file me ho)', alias: ['duedate', 'due', 'date'] },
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

function payImportOpen() {
  payImpHead = []; payImpData = []; payImpMap = {}

  // Upar koi ek pipeline chuni ho to dobara nahi puchhna
  const pipeBox = payPipe === 'all'
    ? `<div><label>Pipeline</label><select id="pi-pipe"><option value="">-- No pipeline --</option>${payPipes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>`
    : `<div><label>Pipeline</label><input value="${esc(payPipeName(payPipe))}" disabled><input type="hidden" id="pi-pipe" value="${payPipe}"></div>`

  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Billing Data Import (Excel / CSV)</h3>
    <p class="ins-note">File ki pehli row headings ho. Due date = <b>aaj (import ka din) + Credit Days</b>. Credit Days khali ho to file wali Due Date use hogi.</p>
    <div class="ins-grid2">
      <div><label>Credit Days</label><input id="pi-days" type="number" placeholder="jaise 30"></div>
      ${pipeBox}
      ${payIsAdmin() ? `<div><label>Assign To (sabhi rows)</label><select id="pi-assign">${payUserOptions('')}</select></div>` : ''}
    </div>
    <label>File chunein (.xlsx, .xls ya .csv)</label>
    <input type="file" id="pay-file" accept=".xlsx,.xls,.csv" onchange="payImportFile(this)">
    <div id="pay-map"></div>
    <div id="pay-prev" class="ins-impPrev"></div>
    <button class="btn" id="pay-run" onclick="payImportRun()" style="display:none">Import Karein</button>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}

function payImportFile(input) {
  const file = input.files[0]
  const prev = document.getElementById('pay-prev')
  document.getElementById('pay-run').style.display = 'none'
  document.getElementById('pay-map').innerHTML = ''
  prev.innerHTML = ''
  if (!file) return
  if (typeof XLSX === 'undefined') { prev.textContent = 'Excel library load nahi hui. Page refresh karein.'; return }
  const reader = new FileReader()
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true })
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true })
        .filter(r => r.some(c => String(c).trim() !== ''))
      if (rows.length < 2) { prev.innerHTML = '<span class="ins-red">File me data nahi mila.</span>'; return }
      payImpHead = rows[0].map((h, i) => String(h).trim() || ('Column ' + (i + 1)))
      payImpData = rows.slice(1)

      payImpMap = {}
      payImpFields.forEach(f => {
        payImpMap[f.key] = payImpHead.findIndex(h => f.alias.includes(h.toLowerCase().replace(/[^a-z]/g, '')))
      })

      document.getElementById('pay-map').innerHTML = `
        <p class="ins-note"><b>${payImpData.length}</b> rows mili. Har field ke liye file ka column chunein:</p>
        <div class="ins-grid2">${payImpFields.map(f => `
          <div><label>${f.label}</label>
            <select onchange="payImpMap['${f.key}']=Number(this.value);payImportPreview()">
              <option value="-1">-- Skip --</option>
              ${payImpHead.map((h, i) => `<option value="${i}" ${payImpMap[f.key] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}
            </select></div>`).join('')}
        </div>`
      payImportPreview()
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">File padh nahi payi: ' + esc(err.message) + '</span>'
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
    <p><b>${rows.length}</b> rows · <span class="ins-old">${ok.length} sahi</span> · <span class="ins-red">${bad.length} galat</span></p>
    ${bad.length ? `<small class="ins-sub">Galat rows (line no.): ${bad.slice(0, 15).map(r => r.line).join(', ')}${bad.length > 15 ? '...' : ''} (party ya amount khali/galat)</small>` : ''}`
  document.getElementById('pay-run').style.display = ok.length ? '' : 'none'
}

async function payImportRun() {
  const btn = document.getElementById('pay-run')
  const prev = document.getElementById('pay-prev')
  btn.disabled = true; btn.textContent = 'Import ho raha hai...'

  const days = parseInt(document.getElementById('pi-days').value, 10) || null
  const asg = document.getElementById('pi-assign') ? (document.getElementById('pi-assign').value || null) : null
  const pipe = (document.getElementById('pi-pipe') || {}).value || null
  const today = payToday()

  // duplicate: party + amount + invoice no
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
    const row = {
      party: r.party, amount: r.amount,
      received: r.status === 'paid' ? r.amount : 0,
      due_date: days ? payAddDays(today, days) : r.due_date,
      credit_days: days, bill_date: today, pipeline_id: pipe,
      invoice_no: r.invoice_no || null, status: r.status, mode: r.mode, note: r.note,
      paid_on: r.status === 'paid' ? today : null
    }
    if (asg) row.assigned_to = asg
    fresh.push(row)
  })

  if (!fresh.length) {
    btn.disabled = false; btn.textContent = 'Import Karein'
    prev.innerHTML = '<span class="ins-red">Koi nayi row nahi (sab duplicate hain).</span>'
    return
  }
  const { error } = await db.from('pay_payments').insert(fresh)
  if (error) {
    btn.disabled = false; btn.textContent = 'Import Karein'
    prev.innerHTML = '<span class="ins-red">Error: ' + esc(error.message) + '</span>'
    return
  }
  payModalClose()
  showPopup('Import ho gaya', `${fresh.length} bills judi, ${dup} duplicate skip hui.` + (days ? ` Due date: aaj + ${days} din.` : ''), false)
  payInit()
}
