// ================= PAYMENT TRACKER =================
let payRows = []
let payEntries = []
let payUsers = []
let payEditId = null

appInit.push(() => payInit())
sectionReset.push(() => { payToggle(false); payModalClose() })

const payNum = n => Number(n || 0)
function payMoney(n) { return '₹' + payNum(n).toLocaleString('en-IN') }
function payToday() { return new Date().toLocaleDateString('en-CA') }
function payAddDays(d, n) {
  const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n)
  return x.toLocaleDateString('en-CA')
}
function payModalClose() { const m = document.getElementById('pay-modal'); if (m) m.style.display = 'none' }
const payIsAdmin = () => typeof myRole !== 'undefined' && myRole === 'admin'

const payKinds = {
  receipt: { label: 'Customer' },
  insurance_receipt: { label: 'Insurance' },
  tds: { label: 'TDS' },
  tcs: { label: 'TCS' },
  credit_note: { label: 'Credit Note' }
}
const payIsReceipt = k => k === 'receipt' || k === 'insurance_receipt'

// ---------- calculations ----------
const payEnt = id => payEntries.filter(e => e.payment_id === id)
const payEntSum = (id, kinds) => payEnt(id).filter(e => kinds.includes(e.kind)).reduce((s, e) => s + payNum(e.amount), 0)
const payRecv = r => payNum(r.received) + payEntSum(r.id, ['receipt', 'insurance_receipt'])
const payAdj = r => payEntSum(r.id, ['tds', 'tcs', 'credit_note'])
const payBal = r => Math.max(payNum(r.amount) - payRecv(r) - payAdj(r), 0)

// due date ke BAAD overdue
function payState(r) {
  const bal = payBal(r)
  if (bal <= 0) return 'paid'
  if (r.due_date && r.due_date < payToday()) return 'overdue'
  return (payRecv(r) + payAdj(r)) > 0 ? 'partial' : 'pending'
}
const payLabel = { paid: 'Paid', partial: 'Partial', pending: 'Pending', overdue: 'Overdue' }

// ---------- users ----------
const payUserName = id => {
  const u = payUsers.find(x => x.id === id)
  return u ? (u.full_name || u.email) : ''
}
function payUserOptions(sel) {
  return '<option value="">-- Koi nahi --</option>' +
    payUsers.map(u => `<option value="${u.id}" ${u.id === sel ? 'selected' : ''}>${esc(u.full_name || u.email)}</option>`).join('')
}
function payFillAssign() {
  const box = document.getElementById('pay-assignBox')
  if (box) box.style.display = payIsAdmin() ? '' : 'none'
  const s = document.getElementById('pay-assign')
  if (s) s.innerHTML = payUserOptions('')
}

// ---------- load ----------
async function payInit() {
  const [p, e, u] = await Promise.all([
    db.from('pay_payments').select('*').order('created_at', { ascending: false }),
    db.from('pay_entries').select('*').order('created_at'),
    db.from('app_users').select('id, full_name, email').order('full_name')
  ])
  const err = p.error || e.error
  if (err) {
    document.getElementById('pay-list').innerHTML =
      '<tr><td colspan="10">Error: ' + esc(err.message) + '<br>Supabase me Payment ka SQL chalayein.</td></tr>'
    return
  }
  payRows = p.data; payEntries = e.data; payUsers = u.data || []
  payFillAssign()
  payRender()
}

// ---------- add / edit payment (bill) ----------
function payToggle(open) {
  const box = document.getElementById('pay-formBox')
  const want = open === undefined ? box.style.display !== 'block' : open
  box.style.display = want ? 'block' : 'none'
  if (want && !payEditId) payClearForm()
  if (!want) payEditId = null
}

function payClearForm() {
  document.getElementById('pay-formTitle').textContent = 'Naya Payment'
  ;['pay-party', 'pay-amount', 'pay-due', 'pay-note', 'pay-received', 'pay-days'].forEach(id => document.getElementById(id).value = '')
  document.getElementById('pay-mode').value = ''
  document.getElementById('pay-assign').value = ''
}

function payEdit(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  payEditId = id
  document.getElementById('pay-formTitle').textContent = 'Payment Edit Karein'
  document.getElementById('pay-party').value = r.party || ''
  document.getElementById('pay-amount').value = r.amount || ''
  document.getElementById('pay-received').value = r.received || ''
  document.getElementById('pay-days').value = r.credit_days || ''
  document.getElementById('pay-due').value = r.due_date || ''
  document.getElementById('pay-mode').value = r.mode || ''
  document.getElementById('pay-note').value = r.note || ''
  document.getElementById('pay-assign').value = r.assigned_to || ''
  document.getElementById('pay-formBox').style.display = 'block'
  window.scrollTo(0, 0)
}

async function paySave() {
  const party = document.getElementById('pay-party').value.trim()
  const amount = Number(document.getElementById('pay-amount').value)
  const received = Number(document.getElementById('pay-received').value) || 0
  const days = parseInt(document.getElementById('pay-days').value, 10) || null
  if (!party || !amount) { showPopup('Adhura form', 'Party ka naam aur amount likhein', true); return }
  if (received > amount) { showPopup('Galat amount', 'Received amount, total se zyada nahi ho sakta', true); return }

  let due = document.getElementById('pay-due').value || null
  if (!due && days) due = payAddDays(payToday(), days)

  const row = {
    party, amount, received, due_date: due, credit_days: days,
    status: received >= amount ? 'paid' : 'pending',
    mode: document.getElementById('pay-mode').value || null,
    note: document.getElementById('pay-note').value.trim() || null,
    paid_on: received >= amount ? payToday() : null
  }
  if (payIsAdmin()) row.assigned_to = document.getElementById('pay-assign').value || null

  const q = payEditId ? db.from('pay_payments').update(row).eq('id', payEditId) : db.from('pay_payments').insert([row])
  const { error } = await q
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  const wasEdit = !!payEditId
  payEditId = null
  payToggle(false)
  showPopup(wasEdit ? 'Payment update ho gaya' : 'Payment save ho gaya', party + ' · ' + payMoney(amount), false)
  payInit()
}

async function payAssign(id, uid) {
  const { error } = await db.from('pay_payments').update({ assigned_to: uid || null }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  const r = payRows.find(x => x.id === id); if (r) r.assigned_to = uid || null
  show('Assign ho gaya', false)
}

async function payDelete(id) {
  if (!confirm('Ye payment aur uski saari entries delete ho jayengi. Pakka?')) return
  const { error } = await db.from('pay_payments').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

// ---------- ledger entry ----------
function payEntryOpen(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Entry: ${esc(r.party)}</h3>
    <p class="ins-note">Amount ${payMoney(r.amount)} · Balance <b>${payMoney(payBal(r))}</b></p>
    <div class="ins-grid2">
      <div style="grid-column:1/-1"><label>Entry Type *</label>
        <input type="hidden" id="pe-kind" value="receipt">
        <div class="pay-chips">
          ${Object.keys(payKinds).map(k => `<button type="button" class="pay-chip ${k === 'receipt' ? 'active' : ''}" data-k="${k}" onclick="paySetKind('${k}')">${payKinds[k].label}</button>`).join('')}
        </div></div>
      <div><label>Amount (₹) *</label><input id="pe-amt" type="number" placeholder="0" value="${payBal(r) || ''}"></div>
      <div><label>Date</label><input id="pe-date" type="date" value="${payToday()}"></div>
      <div id="pe-rnoBox"><label>Receipt Number *</label><input id="pe-rno" placeholder="Receipt number likhein"></div>
      <div id="pe-modeBox"><label>Payment Mode</label>
        <select id="pe-mode"><option value="">-- Select --</option>
          <option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Cheque</option><option>Card</option></select></div>
      <div id="pe-remarkBox" style="grid-column:1/-1"><label id="pe-remarkLbl">Remark</label><input id="pe-remark" placeholder="Remark likhein"></div>
    </div>
    <button class="btn" onclick="payEntrySave('${id}')">Save Entry</button>
    <button class="btn light" onclick="payModalClose()">Cancel</button>`
  document.getElementById('pay-modal').style.display = 'flex'
  payEntryKind()
}

function paySetKind(k) {
  document.getElementById('pe-kind').value = k
  document.querySelectorAll('.pay-chip').forEach(c => c.classList.toggle('active', c.dataset.k === k))
  payEntryKind()
}

function payEntryKind() {
  const k = document.getElementById('pe-kind').value
  const rc = payIsReceipt(k)
  document.getElementById('pe-rnoBox').style.display = rc ? '' : 'none'
  document.getElementById('pe-modeBox').style.display = rc ? '' : 'none'
  document.getElementById('pe-remarkBox').style.display = (rc || k === 'credit_note') ? '' : 'none'
  document.getElementById('pe-remarkLbl').textContent = k === 'credit_note' ? 'Remark *' : 'Remark'
}

async function payEntrySave(id) {
  const r = payRows.find(x => x.id === id)
  const kind = document.getElementById('pe-kind').value
  const amount = Number(document.getElementById('pe-amt').value)
  const remark = document.getElementById('pe-remark').value.trim()
  if (!amount || amount <= 0) { showPopup('Adhura form', 'Sahi amount likhein', true); return }
  if (amount > payBal(r)) { showPopup('Galat amount', 'Amount balance (' + payMoney(payBal(r)) + ') se zyada hai', true); return }
  if (kind === 'credit_note' && !remark) { showPopup('Adhura form', 'Credit Note me remark likhna zaroori hai', true); return }
  const rc = payIsReceipt(kind)
  const rno = rc ? document.getElementById('pe-rno').value.trim() : ''
  if (rc && !rno) { showPopup('Adhura form', 'Receipt number likhein', true); return }

  const { error } = await db.from('pay_entries').insert([{
    payment_id: id, kind, amount,
    receipt_no: rc ? rno : null,
    mode: rc ? (document.getElementById('pe-mode').value || null) : null,
    remark: (rc || kind === 'credit_note') ? (remark || null) : null,
    entry_date: document.getElementById('pe-date').value || payToday()
  }])
  if (error) {
    const dup = /duplicate|unique/i.test(error.message)
    showPopup('Entry save nahi hui', dup ? 'Ye receipt number pehle se use ho chuka hai' : error.message, true); return
  }
  payModalClose()
  showPopup(payKinds[kind].label + ' entry save ho gayi', (rno ? rno + ' · ' : '') + payMoney(amount), false)
  payInit()
}

function payHistory(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  const es = payEnt(id)
  const isAdmin = payIsAdmin()
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>${esc(r.party)} · Ledger</h3>
    <p class="ins-note">Amount ${payMoney(r.amount)} · Received ${payMoney(payRecv(r))} · TDS/TCS/CN ${payMoney(payAdj(r))} · <b>Balance ${payMoney(payBal(r))}</b></p>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Date</th><th>Type</th><th>Receipt No</th><th>Amount</th><th>Mode</th><th>Remark</th>${isAdmin ? '<th></th>' : ''}</tr></thead>
      <tbody>
        ${payNum(r.received) > 0 ? `<tr><td>-</td><td>Opening received</td><td>-</td><td>${payMoney(r.received)}</td><td>-</td><td>Bill banate waqt</td>${isAdmin ? '<td></td>' : ''}</tr>` : ''}
        ${es.length ? es.map(e => `<tr>
          <td>${e.entry_date ? new Date(e.entry_date + 'T00:00:00').toLocaleDateString('en-IN') : '-'}</td>
          <td>${esc(payKinds[e.kind] ? payKinds[e.kind].label : e.kind)}</td>
          <td>${esc(e.receipt_no || '-')}</td><td>${payMoney(e.amount)}</td>
          <td>${esc(e.mode || '-')}</td><td>${esc(e.remark || '-')}</td>
          ${isAdmin ? `<td><button class="btn small danger" onclick="payEntryDelete('${e.id}','${id}')">Delete</button></td>` : ''}
        </tr>`).join('') : (payNum(r.received) > 0 ? '' : `<tr><td colspan="7">Koi entry nahi</td></tr>`)}
      </tbody></table></div>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}

async function payEntryDelete(eid, pid) {
  if (!confirm('Ye entry delete karni hai? Balance dobara badh jayega.')) return
  const { error } = await db.from('pay_entries').delete().eq('id', eid)
  if (error) { show('Error: ' + error.message, true); return }
  await payInit()
  payHistory(pid)
}

// ---------- list ----------
function payCard(f) {
  document.getElementById('pay-filter').value = f
  payRender()
}

function payFiltered() {
  const term = document.getElementById('pay-search').value.toLowerCase().trim()
  const f = document.getElementById('pay-filter').value
  return payRows.filter(r => {
    const rnos = payEnt(r.id).map(e => e.receipt_no || '').join(' ')
    const hay = (r.party || '') + ' ' + (r.note || '') + ' ' + (r.invoice_no || '') + ' ' + rnos + ' ' + payUserName(r.assigned_to)
    if (term && !hay.toLowerCase().includes(term)) return false
    const s = payState(r)
    if (f === 'pending') return s === 'pending' || s === 'partial'
    if (f === 'paid') return s === 'paid'
    if (f === 'partial') return s === 'partial'
    if (f === 'overdue') return s === 'overdue'
    return true
  })
}

function payRender() {
  const sum = (a, fn) => a.reduce((s, r) => s + fn(r), 0)
  const cur = document.getElementById('pay-filter').value
  const pend = payRows.filter(r => ['pending', 'partial'].includes(payState(r)))
  const od = payRows.filter(r => payState(r) === 'overdue')
  const card = (f, cls, title, big, small) =>
    `<div class="pay-stat clickable ${cls} ${cur === f ? 'active' : ''}" onclick="payCard('${f}')">
       <span>${title}</span><b>${big}</b><small>${small}</small></div>`
  document.getElementById('pay-stats').innerHTML =
    card('all', '', 'All', payRows.length + ' bills', 'Billed ' + payMoney(sum(payRows, r => payNum(r.amount)))) +
    card('pending', 'warn', 'Pending', pend.length + ' bills', 'Balance ' + payMoney(sum(pend, payBal))) +
    card('overdue', 'bad', 'Overdue', od.length + ' bills', 'Balance ' + payMoney(sum(od, payBal)))

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) { list.innerHTML = '<tr><td colspan="10">Koi payment nahi mila</td></tr>'; return }

  const isAdmin = payIsAdmin()
  list.innerHTML = rows.map(r => {
    const s = payState(r)
    const dueTxt = r.due_date ? new Date(r.due_date + 'T00:00:00').toLocaleDateString('en-IN') : '-'
    const days = r.credit_days ? `<br><small class="ins-sub">${r.credit_days} din credit</small>` : ''
    return `
    <tr>
      <td>${esc(r.party)}${r.invoice_no ? `<br><small class="ins-sub">${esc(r.invoice_no)}</small>` : ''}</td>
      <td>${payMoney(r.amount)}</td>
      <td>${payMoney(payRecv(r))}</td>
      <td>${payMoney(payAdj(r))}</td>
      <td><b>${payMoney(payBal(r))}</b></td>
      <td>${dueTxt}${days}</td>
      <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
      <td>${isAdmin
        ? `<select class="pay-assignSel" onchange="payAssign('${r.id}', this.value)">${payUserOptions(r.assigned_to)}</select>`
        : esc(payUserName(r.assigned_to) || '-')}</td>
      <td>${esc(r.note || '-')}</td>
      <td>
        <button class="btn small light" onclick="payHistory('${r.id}')">Ledger</button>
        ${isAdmin ? `
          ${s !== 'paid' ? `<button class="btn small" onclick="payEntryOpen('${r.id}')">+ Entry</button>` : ''}
          <button class="btn small light" onclick="payEdit('${r.id}')">Edit</button>
          <button class="btn small danger" onclick="payDelete('${r.id}')">Delete</button>` : ''}
      </td>
    </tr>`
  }).join('') + `
    <tr class="pay-total">
      <td>Total (${rows.length})</td>
      <td>${payMoney(sum(rows, r => payNum(r.amount)))}</td>
      <td>${payMoney(sum(rows, payRecv))}</td>
      <td>${payMoney(sum(rows, payAdj))}</td>
      <td>${payMoney(sum(rows, payBal))}</td>
      <td colspan="5"></td>
    </tr>`
}

function payDownload() {
  const rows = payFiltered()
  if (!rows.length) { show('Download ke liye koi record nahi', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [['Party', 'Invoice No', 'Amount', 'Received', 'TDS', 'TCS', 'Credit Note', 'Balance', 'Credit Days', 'Due Date', 'Status', 'Assigned To', 'Receipt Nos', 'Note'].map(q).join(',')]
  rows.forEach(r => lines.push([
    r.party, r.invoice_no || '', r.amount, payRecv(r),
    payEntSum(r.id, ['tds']), payEntSum(r.id, ['tcs']), payEntSum(r.id, ['credit_note']),
    payBal(r), r.credit_days || '', r.due_date || '', payLabel[payState(r)], payUserName(r.assigned_to),
    payEnt(r.id).map(e => e.receipt_no).filter(Boolean).join(' / '), r.note || ''
  ].map(q).join(',')))
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'payments.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}
