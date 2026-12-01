// ================= PAYMENT TRACKER: BILLING IMPORT (Excel / CSV) =================
// payment.js ke functions use karta hai (payInit, payMoney, esc, showPopup, db)

let payImpRows = []

const payImpAlias = {
  party: ['party', 'partyname', 'customer', 'customername', 'name', 'client'],
  amount: ['amount', 'billamount', 'total', 'totalamount', 'invoiceamount', 'balance'],
  due_date: ['duedate', 'due', 'paymentdue'],
  invoice_no: ['invoiceno', 'invoicenumber', 'invoice', 'billno', 'billnumber'],
  status: ['status', 'paymentstatus'],
  mode: ['mode', 'paymentmode'],
  note: ['note', 'notes', 'remark', 'remarks', 'description']
}

function payImpDate(v) {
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

function payModalClose() {
  document.getElementById('pay-modal').style.display = 'none'
}

function payImportOpen() {
  payImpRows = []
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Billing Data Import (Excel / CSV)</h3>
    <p class="ins-note">Columns: Party, Amount, Due Date, Invoice No, Status, Mode, Note. Party aur Amount zaroori hain. Status khali ho to Pending maana jayega (Paid likhein to Paid). Duplicate rows skip hongi.</p>
    <button class="btn light small" onclick="payImportTemplate()">⬇ Template Download</button>
    <br><br>
    <label>File chunein (.xlsx, .xls ya .csv)</label>
    <input type="file" id="pay-file" accept=".xlsx,.xls,.csv" onchange="payImportFile(this)">
    <div id="pay-prev" class="ins-impPrev"></div>
    <button class="btn" id="pay-run" onclick="payImportRun()" style="display:none">Import Karein</button>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}

function payImportTemplate() {
  const payImpAlias = {
  party: ['party', 'partyname', 'customer', 'customername', 'name', 'client'],
  amount: ['amount', 'billamount', 'total', 'totalamount', 'invoiceamount', 'balance'],
  due_date: ['duedate', 'due', 'paymentdue'],
  invoice_no: ['invoiceno', 'invoicenumber', 'invoice', 'billno', 'billnumber'],
  ...
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Billing')
  XLSX.writeFile(wb, 'billing-import-template.xlsx')
}

function payImportFile(input) {
  const file = input.files[0]
  const prev = document.getElementById('pay-prev')
  document.getElementById('pay-run').style.display = 'none'
  if (!file) return
  if (typeof XLSX === 'undefined') { prev.textContent = 'Excel library load nahi hui. Page refresh karein.'; return }
  const reader = new FileReader()
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true })
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
      payImpRows = raw.map((r, i) => {
        const n = {}
        Object.keys(r).forEach(k => { n[k.toLowerCase().replace(/[^a-z]/g, '')] = r[k] })
        const get = f => { for (const a of payImpAlias[f]) if (n[a] !== undefined && n[a] !== '') return n[a]; return '' }
        const amt = Number(String(get('amount')).replace(/[₹,\s]/g, ''))
        const st = String(get('status')).toLowerCase()
        return {
          line: i + 2,
          party: String(get('party')).trim(),
          amount: isNaN(amt) ? 0 : amt,
          due_date: payImpDate(get('due_date')) || null,
          invoice_no: String(get('invoice_no')).trim(),
          status: st.startsWith('paid') ? 'paid' : 'pending',
          mode: String(get('mode')).trim() || null,
          note: String(get('note')).trim() || null
        }
      })
      const ok = payImpRows.filter(r => r.party && r.amount > 0)
      const bad = payImpRows.filter(r => !(r.party && r.amount > 0))
      prev.innerHTML = `
        <p><b>${payImpRows.length}</b> rows mili · <span class="ins-old">${ok.length} sahi</span> ·
        <span class="ins-red">${bad.length} galat</span></p>
        ${bad.length ? `<small class="ins-sub">Galat rows (line no.): ${bad.slice(0, 15).map(r => r.line).join(', ')}${bad.length > 15 ? '...' : ''} (party ya amount check karein)</small>` : ''}`
      if (ok.length) document.getElementById('pay-run').style.display = ''
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">File padh nahi payi: ' + esc(err.message) + '</span>'
    }
  }
  reader.readAsArrayBuffer(file)
}

async function payImportRun() {
  const btn = document.getElementById('pay-run')
  const prev = document.getElementById('pay-prev')
  btn.disabled = true; btn.textContent = 'Import ho raha hai...'

  const key = r => [r.party.toLowerCase(), r.amount, r.due_date || '', r.invoice_no.toLowerCase()].join('|')
  const exist = new Set(payRows.map(r => key({
    party: r.party || '', amount: Number(r.amount), due_date: r.due_date, invoice_no: r.invoice_no || ''
  })))

  const seen = new Set()
  let dup = 0
  const fresh = []
  payImpRows.forEach(r => {
    if (!(r.party && r.amount > 0)) return
    const k = key(r)
    if (exist.has(k) || seen.has(k)) { dup++; return }
    seen.add(k)
    fresh.push({
      party: r.party, amount: r.amount, due_date: r.due_date,
      invoice_no: r.invoice_no || null, status: r.status, mode: r.mode, note: r.note,
      paid_on: r.status === 'paid' ? new Date().toLocaleDateString('en-CA') : null
    })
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
  showPopup('Import ho gaya', `${fresh.length} billing records judi, ${dup} duplicate skip hui.`, false)
  payInit()
}
