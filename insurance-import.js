// ================= INSURANCE: EXCEL / CSV IMPORT =================
// insurance.js ke functions use karta hai (insModal, insGenFollowups, insMobile...)

let insImpRows = []

const insImpAlias = {
  mobile: ['mobile', 'mobileno', 'mobilenumber', 'phone', 'phoneno', 'contact'],
  name: ['name', 'customername', 'customer'],
  email: ['email', 'emailid'],
  vehicle_no: ['vehicleno', 'vehiclenumber', 'regno', 'registrationno', 'vehicle'],
  vehicle_model: ['model', 'vehiclemodel', 'make', 'makemodel'],
  insurer: ['insurer', 'insurancecompany', 'company', 'currentinsurer'],
  expiry: ['expiry', 'policyexpiry', 'expirydate', 'policyexpirydate']
}

function insImpDate(v) {
  if (v === '' || v == null) return ''
  if (v instanceof Date) return new Date(v.getTime() + 43200000).toLocaleDateString('en-CA')
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return ''
}

function insImportOpen() {
  insImpRows = []
  insModal(`
    <h3>Excel / CSV se Import</h3>
    <p class="ins-note">Columns: Mobile, Name, Email, Vehicle No, Model, Insurer, Expiry. Mobile, Name, Vehicle No aur Expiry zaroori hain. Duplicate rows apne aap skip hongi.</p>
    <button class="btn light small" onclick="insImportTemplate()">⬇ Template Download</button>
    <br><br>
    <label>File chunein (.xlsx, .xls ya .csv)</label>
    <input type="file" id="im-file" accept=".xlsx,.xls,.csv" onchange="insImportFile(this)">
    <div id="im-prev" class="ins-impPrev"></div>
    <button class="btn" id="im-run" onclick="insImportRun()" style="display:none">Import Karein</button>
    <button class="btn light" onclick="insModalClose()">Close</button>`)
}

function insImportTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Mobile', 'Name', 'Email', 'Vehicle No', 'Model', 'Insurer', 'Expiry'],
    ['9876543210', 'Ramesh Kumar', 'ramesh@gmail.com', 'RJ19AB1234', 'Maruti Swift', 'ICICI Lombard', '25/12/2026']
  ])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Leads')
  XLSX.writeFile(wb, 'insurance-import-template.xlsx')
}

function insImportFile(input) {
  const file = input.files[0]
  const prev = document.getElementById('im-prev')
  document.getElementById('im-run').style.display = 'none'
  if (!file) return
  if (typeof XLSX === 'undefined') { prev.textContent = 'Excel library load nahi hui. Page refresh karein.'; return }
  const reader = new FileReader()
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true })
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
      const rows = raw.map((r, i) => {
        const n = {}
        Object.keys(r).forEach(k => { n[k.toLowerCase().replace(/[^a-z]/g, '')] = r[k] })
        const get = f => { for (const a of insImpAlias[f]) if (n[a] !== undefined && n[a] !== '') return n[a]; return '' }
        return {
          line: i + 2,
          mobile: insMobile(get('mobile')),
          name: String(get('name')).trim(),
          email: String(get('email')).trim(),
          vehicle_no: String(get('vehicle_no')).toUpperCase().replace(/\s+/g, ''),
          vehicle_model: String(get('vehicle_model')).trim(),
          insurer: String(get('insurer')).trim(),
          expiry: insImpDate(get('expiry'))
        }
      })
      insImpRows = rows
      const ok = rows.filter(r => r.mobile.length === 10 && r.name && r.vehicle_no && r.expiry)
      const bad = rows.filter(r => !(r.mobile.length === 10 && r.name && r.vehicle_no && r.expiry))
      prev.innerHTML = `
        <p><b>${rows.length}</b> rows mili · <span class="ins-old">${ok.length} sahi</span> ·
        <span class="ins-red">${bad.length} galat</span></p>
        ${bad.length ? `<small class="ins-sub">Galat rows (line no.): ${bad.slice(0, 15).map(r => r.line).join(', ')}${bad.length > 15 ? '...' : ''} (mobile 10 digit, naam, vehicle no ya expiry date check karein)</small>` : ''}`
      if (ok.length) document.getElementById('im-run').style.display = ''
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">File padh nahi payi: ' + esc(err.message) + '</span>'
    }
  }
  reader.readAsArrayBuffer(file)
}

async function insImportRun() {
  const btn = document.getElementById('im-run')
  const prev = document.getElementById('im-prev')
  btn.disabled = true; btn.textContent = 'Import ho raha hai...'

  // file ke andar ke duplicate hatao
  const seen = new Set()
  const rows = insImpRows.filter(r => {
    if (!(r.mobile.length === 10 && r.name && r.vehicle_no && r.expiry)) return false
    const k = r.mobile + '|' + r.vehicle_no + '|' + r.expiry
    if (seen.has(k)) return false
    seen.add(k); return true
  })

  try {
    // 1) customers
    const cmap = {}
    insCustomers.forEach(c => { cmap[c.mobile] = c.id })
    const newCust = []
    rows.forEach(r => {
      if (!cmap[r.mobile] && !newCust.find(x => x.mobile === r.mobile))
        newCust.push({ name: r.name, mobile: r.mobile, email: r.email || null })
    })
    if (newCust.length) {
      const { data, error } = await db.from('ins_customers').insert(newCust).select('id, mobile')
      if (error) throw error
      data.forEach(c => { cmap[c.mobile] = c.id })
    }

    // 2) leads (purane duplicate skip)
    const exist = new Set(insLeads.map(l => l.customer_id + '|' + l.vehicle_no + '|' + l.policy_expiry))
    let dup = 0
    const newLeads = []
    rows.forEach(r => {
      const cid = cmap[r.mobile]
      if (exist.has(cid + '|' + r.vehicle_no + '|' + r.expiry)) { dup++; return }
      newLeads.push({
        customer_id: cid, vehicle_no: r.vehicle_no, vehicle_model: r.vehicle_model || null,
        insurer: r.insurer || null, policy_expiry: r.expiry, status: 'open', cycle_no: 1
      })
    })
    let added = []
    if (newLeads.length) {
      const { data, error } = await db.from('ins_leads').insert(newLeads).select('id, policy_expiry')
      if (error) throw error
      added = data
    }

    // 3) follow-ups (60 / 30 / 4)
    const today = insToday()
    const fu = []
    added.forEach(l => {
      let f = [60, 30, 4].map(s => ({ lead_id: l.id, step: s, due_date: insAddDays(l.policy_expiry, -s) }))
        .filter(x => x.due_date >= today)
      if (!f.length) f = [{ lead_id: l.id, step: 4, due_date: today }]
      fu.push(...f)
    })
    if (fu.length) {
      const { error } = await db.from('ins_followups').insert(fu)
      if (error) throw error
    }

    insModalClose()
    showPopup('Import ho gaya', `${added.length} nayi leads judi, ${dup} duplicate skip hui.`, false)
    insView = 'follow'
    insInit()
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Import Karein'
    prev.innerHTML = '<span class="ins-red">Error: ' + esc(err.message) + '</span>'
  }
}
