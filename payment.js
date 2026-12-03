// ================= PAYMENT TRACKER (pipelines / team auto-assign / transfer / follow-up / report) =================
let payRows = [], payEntries = [], payUsers = [], payPipes = [], payAccess = []
let payEditId = null, payView = 'bills', payPipe = 'all', payMe = null

appInit.push(() => payInit())
sectionReset.push(() => { payToggle(false); payModalClose() })

const payNum = n => Number(n || 0)
function payMoney(n) { return '₹' + payNum(n).toLocaleString('en-IN') }
function payToday() { return new Date().toLocaleDateString('en-CA') }
function payAddDays(d, n) { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA') }
function payDiff(d) { return Math.round((new Date(payToday() + 'T00:00:00') - new Date(d + 'T00:00:00')) / 86400000) } // + = late
function payFmt(d) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN') : '-' }
function payModalClose() { const m = document.getElementById('pay-modal'); if (m) m.style.display = 'none' }
const payIsAdmin = () => typeof myRole !== 'undefined' && myRole === 'admin'
const payCanEntry = r => payIsAdmin() || (payMe && r.assigned_to === payMe)

const payKinds = {
  receipt: { label: 'Customer' }, insurance_receipt: { label: 'Insurance' },
  tds: { label: 'TDS' }, tcs: { label: 'TCS' }, credit_note: { label: 'Credit Note' }
}
const payIsReceipt = k => k === 'receipt' || k === 'insurance_receipt'

// ---------- calculations ----------
const payEnt = id => payEntries.filter(e => e.payment_id === id)
const payEntSum = (id, kinds) => payEnt(id).filter(e => kinds.includes(e.kind)).reduce((s, e) => s + payNum(e.amount), 0)
const payRecv = r => payNum(r.received) + payEntSum(r.id, ['receipt', 'insurance_receipt'])
const payAdj = r => payEntSum(r.id, ['tds', 'tcs', 'credit_note'])
const payBal = r => Math.max(payNum(r.amount) - payRecv(r) - payAdj(r), 0)
function payState(r) {
  if (payBal(r) <= 0) return 'paid'
  if (r.due_date && r.due_date < payToday()) return 'overdue'
  return (payRecv(r) + payAdj(r)) > 0 ? 'partial' : 'pending'
}
const payLabel = { paid: 'Paid', partial: 'Partial', pending: 'Pending', overdue: 'Overdue' }
const payScope = () => payRows.filter(r => payPipe === 'all' || r.pipeline_id === payPipe)

// ---------- users / pipelines / team ----------
const payUserName = id => { const u = payUsers.find(x => x.id === id); return u ? (u.full_name || u.email) : '' }
const payPipeName = id => { const p = payPipes.find(x => x.id === id); return p ? p.name : '-' }
function payUserOptions(sel, first) {
  return `<option value="">${first || '-- Koi nahi --'}</option>` +
    payUsers.map(u => `<option value="${u.id}" ${u.id === sel ? 'selected' : ''}>${esc(u.full_name || u.email)}</option>`).join('')
}

// pipeline ki team (jinko bills baante jayenge)
function payTeam(pid) {
  return payAccess.filter(a => a.pipeline_id === pid).map(a => a.user_id).filter(id => payUsers.some(u => u.id === id))
}

// n naye bills ke liye assignees: hamesha sabse kam unpaid bills wale ko agla bill
function payPick(pid, n, exclude) {
  const team = pid ? payTeam(pid).filter(u => !(exclude || []).includes(u)) : []
  if (!team.length) return Array(n).fill(null)
  const cnt = {}
  team.forEach(u => {
    cnt[u] = payRows.filter(r => r.pipeline_id === pid && r.assigned_to === u && payState(r) !== 'paid').length
  })
  const out = []
  for (let i = 0; i < n; i++) {
    let best = team[0]
    team.forEach(u => { if (cnt[u] < cnt[best]) best = u })
    cnt[best]++
    out.push(best)
  }
  return out
}

async function payBulkUpdate(groups) {
  for (const uid of Object.keys(groups)) {
    const ids = groups[uid]
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await db.from('pay_payments').update({ assigned_to: uid }).in('id', ids.slice(i, i + 100))
      if (error) return error
    }
  }
  return null
}

function payFillSelects() {
  const opts = payPipes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')
  if (payPipe !== 'all' && !payPipes.find(p => p.id === payPipe)) payPipe = 'all'
  const top = document.getElementById('pay-pipe')
  top.innerHTML = '<option value="all">All Pipelines</option>' + opts
  top.value = payPipe
  const f = document.getElementById('pay-pipeSel')
  const keep = f.value
  f.innerHTML = '<option value="">-- No pipeline --</option>' + opts
  f.value = keep
  const s = document.getElementById('pay-assign')
  const k = s.value
  s.innerHTML = payUserOptions(k, '-- Auto (pipeline team) --')
}
function payApplyRole() {
  const a = payIsAdmin()
  document.getElementById('pay-tabSettings').style.display = a ? '' : 'none'
  document.getElementById('pay-assignBox').style.display = a ? '' : 'none'
  if (!a && payView === 'settings') paySetView('bills')
}

// ---------- load ----------
async function payInit() {
  const { data: { user } } = await db.auth.getUser()
  payMe = user ? user.id : null
  const [p, e, u, pl, ac] = await Promise.all([
    db.from('pay_payments').select('*').order('created_at', { ascending: false }),
    db.from('pay_entries').select('*').order('created_at'),
    db.from('app_users').select('id, full_name, email, role').order('full_name'),
    db.from('pay_pipelines').select('*').order('created_at'),
    db.from('pay_pipeline_access').select('*')
  ])
  const err = p.error || e.error || pl.error
  if (err) {
    document.getElementById('pay-list').innerHTML =
      '<tr><td colspan="10">Error: ' + esc(err.message) + '<br>Supabase me Payment ka SQL chalayein.</td></tr>'
    return
  }
  payRows = p.data; payEntries = e.data; payUsers = u.data || []; payPipes = pl.data || []; payAccess = ac.data || []
  payFillSelects()
  payRender()
}

function payPipeChange() { payPipe = document.getElementById('pay-pipe').value; payRender() }

function paySetView(v) {
  payView = v
  ;['bills', 'follow', 'report', 'settings'].forEach(x =>
    document.getElementById('pay-v-' + x).style.display = x === v ? '' : 'none')
  document.querySelectorAll('.pay-tab').forEach(t => t.classList.toggle('active', t.dataset.v === v))
  payRender()
}

function payRender() {
  payApplyRole()
  if (payView === 'bills') payRenderBills()
  else if (payView === 'follow') payRenderFollow()
  else if (payView === 'report') payRenderReport()
  else payRenderSettings()
}

// ================= BILLS =================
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
  document.getElementById('pay-pipeSel').value = payPipe !== 'all' ? payPipe : (payPipes[0] ? payPipes[0].id : '')
  document.getElementById('pay-pipeSel').parentElement.style.display = payPipe === 'all' ? '' : 'none'
  payFormPipe()
}
function payFormPipe() {
  const p = payPipes.find(x => x.id === document.getElementById('pay-pipeSel').value)
  const d = document.getElementById('pay-days')
  if (p && p.default_days && !d.value && !payEditId) d.value = p.default_days
}
function payEdit(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  payEditId = id
  document.getElementById('pay-pipeSel').parentElement.style.display = ''
  document.getElementById('pay-formTitle').textContent = 'Payment Edit Karein'
  document.getElementById('pay-pipeSel').value = r.pipeline_id || ''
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
  const pipe = document.getElementById('pay-pipeSel').value || null
  const pl = payPipes.find(x => x.id === pipe)
  const days = parseInt(document.getElementById('pay-days').value, 10) || (pl && pl.default_days) || null
  if (!party || !amount) { showPopup('Adhura form', 'Party ka naam aur amount likhein', true); return }
  if (received > amount) { showPopup('Galat amount', 'Received amount, total se zyada nahi ho sakta', true); return }
  let due = document.getElementById('pay-due').value || null
  if (!due && days) due = payAddDays(payToday(), days)
  const row = {
    party, amount, received, due_date: due, credit_days: days,
    pipeline_id: pipe,
    status: received >= amount ? 'paid' : 'pending',
    mode: document.getElementById('pay-mode').value || null,
    note: document.getElementById('pay-note').value.trim() || null,
    paid_on: received >= amount ? payToday() : null
  }
  // assign: admin chune to wahi, warna pipeline team me barabar; normal user ka bill usi ka
  const sel = document.getElementById('pay-assign').value
  if (payIsAdmin()) {
    if (payEditId) { if (sel) row.assigned_to = sel }
    else row.assigned_to = sel || payPick(pipe, 1)[0]
  } else if (!payEditId) {
    row.assigned_to = payMe
  }
  const q = payEditId ? db.from('pay_payments').update(row).eq('id', payEditId) : db.from('pay_payments').insert([row])
  const { error } = await q
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  const wasEdit = !!payEditId
  payEditId = null
  payToggle(false)
  showPopup(wasEdit ? 'Payment update ho gaya' : 'Payment save ho gaya',
    party + ' · ' + payMoney(amount) + (!wasEdit && row.assigned_to ? ' · ' + (payUserName(row.assigned_to) || 'assigned') : ''), false)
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

function payCard(f) { document.getElementById('pay-filter').value = f; payRender() }

function payFiltered() {
  const term = document.getElementById('pay-search').value.toLowerCase().trim()
  const f = document.getElementById('pay-filter').value
  return payScope().filter(r => {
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

function payRenderBills() {
  const all = payScope()
  const sum = (a, fn) => a.reduce((s, r) => s + fn(r), 0)
  const cur = document.getElementById('pay-filter').value
  const pend = all.filter(r => ['pending', 'partial'].includes(payState(r)))
  const od = all.filter(r => payState(r) === 'overdue')
  const card = (f, cls, title, big, small) =>
    `<div class="pay-stat clickable ${cls} ${cur === f ? 'active' : ''}" onclick="payCard('${f}')"><span>${title}</span><b>${big}</b><small>${small}</small></div>`
  document.getElementById('pay-stats').innerHTML =
    card('all', '', 'All', all.length + ' bills', 'Billed ' + payMoney(sum(all, r => payNum(r.amount)))) +
    card('pending', 'warn', 'Pending', pend.length + ' bills', 'Balance ' + payMoney(sum(pend, payBal))) +
    card('overdue', 'bad', 'Overdue', od.length + ' bills', 'Balance ' + payMoney(sum(od, payBal)))

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) { list.innerHTML = '<tr><td colspan="10">Koi payment nahi mila</td></tr>'; return }
  const isAdmin = payIsAdmin()
  list.innerHTML = rows.map(r => {
    const s = payState(r)
    const days = r.credit_days ? `<br><small class="ins-sub">${r.credit_days} din credit</small>` : ''
    return `<tr>
      <td>${esc(r.party)}<br><small class="ins-sub">${esc(payPipeName(r.pipeline_id))}${r.invoice_no ? ' · ' + esc(r.invoice_no) : ''}</small></td>
      <td>${payMoney(r.amount)}</td><td>${payMoney(payRecv(r))}</td><td>${payMoney(payAdj(r))}</td>
      <td><b>${payMoney(payBal(r))}</b></td>
      <td>${payFmt(r.due_date)}${days}</td>
      <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
      <td>${isAdmin ? `<select class="pay-assignSel" onchange="payAssign('${r.id}', this.value)">${payUserOptions(r.assigned_to)}</select>` : esc(payUserName(r.assigned_to) || '-')}</td>
      <td>${esc(r.note || '-')}</td>
      <td>
        <button class="btn small light" onclick="payHistory('${r.id}')">Ledger</button>
        ${s !== 'paid' && payCanEntry(r) ? `<button class="btn small" onclick="payEntryOpen('${r.id}')">+ Entry</button>` : ''}
        ${isAdmin ? `<button class="btn small light" onclick="payEdit('${r.id}')">Edit</button>
          <button class="btn small danger" onclick="payDelete('${r.id}')">Delete</button>` : ''}
      </td></tr>`
  }).join('') + `<tr class="pay-total"><td>Total (${rows.length})</td>
      <td>${payMoney(sum(rows, r => payNum(r.amount)))}</td><td>${payMoney(sum(rows, payRecv))}</td>
      <td>${payMoney(sum(rows, payAdj))}</td><td>${payMoney(sum(rows, payBal))}</td><td colspan="5"></td></tr>`
}

function payDownload() {
  const rows = payFiltered()
  if (!rows.length) { show('Download ke liye koi record nahi', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [['Pipeline', 'Party', 'Invoice No', 'Amount', 'Received', 'TDS', 'TCS', 'Credit Note', 'Balance', 'Credit Days', 'Due Date', 'Status', 'Assigned To', 'Receipt Nos', 'Note'].map(q).join(',')]
  rows.forEach(r => lines.push([
    payPipeName(r.pipeline_id), r.party, r.invoice_no || '', r.amount, payRecv(r),
    payEntSum(r.id, ['tds']), payEntSum(r.id, ['tcs']), payEntSum(r.id, ['credit_note']),
    payBal(r), r.credit_days || '', r.due_date || '', payLabel[payState(r)], payUserName(r.assigned_to),
    payEnt(r.id).map(e => e.receipt_no).filter(Boolean).join(' / '), r.note || ''
  ].map(q).join(',')))
  payCsv(lines, 'payments.csv')
}
function payCsv(lines, name) {
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href)
}

// ================= FOLLOW-UP =================
function payFollowRows() {
  const mode = document.getElementById('pay-fuMode').value
  const term = document.getElementById('pay-fuSearch').value.toLowerCase().trim()
  const rank = { overdue: 0, partial: 1, pending: 2 }
  return payScope().filter(r => {
    const s = payState(r)
    if (s === 'paid') return false
    if (!payIsAdmin() && r.assigned_to !== payMe) return false
    if (mode === 'core' && s !== 'overdue' && s !== 'partial') return false
    if (term && !(r.party || '').toLowerCase().includes(term)) return false
    return true
  }).sort((a, b) => rank[payState(a)] - rank[payState(b)] || (a.due_date || '9999').localeCompare(b.due_date || '9999'))
}

function payRenderFollow() {
  const rows = payFollowRows()
  document.getElementById('pay-fuCount').textContent = rows.length + ' bills'
  const body = document.getElementById('pay-followBody')
  if (!rows.length) { body.innerHTML = '<div class="empty">Koi follow-up nahi.</div>'; return }
  const isAdmin = payIsAdmin()
  body.innerHTML = `<table>
    <thead><tr><th>Party</th><th>Balance</th><th>Due Date</th><th>Status</th>${isAdmin ? '<th>Assigned To</th>' : ''}<th>Next Follow-up</th><th>Action</th></tr></thead>
    <tbody>${rows.map(r => {
      const s = payState(r)
      const late = r.due_date && payDiff(r.due_date) > 0 ? `<br><small class="ins-red">${payDiff(r.due_date)} din late</small>` : ''
      const fu = r.fu_date ? `${payFmt(r.fu_date)}${r.fu_date <= payToday() ? ' <span class="pay-badge overdue">Aaj/Late</span>' : ''}${r.fu_note ? `<br><small class="ins-sub">${esc(r.fu_note)}</small>` : ''}` : '-'
      return `<tr>
        <td>${esc(r.party)}<br><small class="ins-sub">${esc(payPipeName(r.pipeline_id))}</small></td>
        <td><b>${payMoney(payBal(r))}</b></td>
        <td>${payFmt(r.due_date)}${late}</td>
        <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
        ${isAdmin ? `<td>${esc(payUserName(r.assigned_to) || '-')}</td>` : ''}
        <td>${fu}</td>
        <td>
          ${payCanEntry(r) ? `<button class="btn small" onclick="payEntryOpen('${r.id}')">+ Entry</button>` : ''}
          ${payCanEntry(r) ? `<button class="btn small light" onclick="payFuOpen('${r.id}')">Follow-up</button>` : ''}
          <button class="btn small light" onclick="payHistory('${r.id}')">Ledger</button>
        </td></tr>`
    }).join('')}</tbody></table>`
}

function payFuOpen(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Follow-up: ${esc(r.party)}</h3>
    <p class="ins-note">Balance <b>${payMoney(payBal(r))}</b> · Due ${payFmt(r.due_date)}</p>
    <div class="ins-grid2">
      <div><label>Next Follow-up Date</label><input id="fu-date" type="date" value="${r.fu_date || payAddDays(payToday(), 1)}"></div>
      <div><label>Note (kya baat hui)</label><input id="fu-note" value="${esc(r.fu_note || '')}" placeholder="jaise Friday tak dega"></div>
    </div>
    <button class="btn" onclick="payFuSave('${id}')">Save</button>
    <button class="btn light" onclick="payModalClose()">Cancel</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}
async function payFuSave(id) {
  const { error } = await db.from('pay_payments').update({
    fu_date: document.getElementById('fu-date').value || null,
    fu_note: document.getElementById('fu-note').value.trim() || null
  }).eq('id', id)
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  payModalClose()
  showPopup('Follow-up save ho gaya', '', false)
  payInit()
}

// ================= LEDGER ENTRY =================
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
  const es = payEnt(id), isAdmin = payIsAdmin()
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>${esc(r.party)} · Ledger</h3>
    <p class="ins-note">Amount ${payMoney(r.amount)} · Received ${payMoney(payRecv(r))} · TDS/TCS/CN ${payMoney(payAdj(r))} · <b>Balance ${payMoney(payBal(r))}</b></p>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Date</th><th>Type</th><th>Receipt No</th><th>Amount</th><th>Mode</th><th>Remark</th>${isAdmin ? '<th></th>' : ''}</tr></thead>
      <tbody>
        ${payNum(r.received) > 0 ? `<tr><td>-</td><td>Opening received</td><td>-</td><td>${payMoney(r.received)}</td><td>-</td><td>Bill banate waqt</td>${isAdmin ? '<td></td>' : ''}</tr>` : ''}
        ${es.length ? es.map(e => `<tr>
          <td>${payFmt(e.entry_date)}</td>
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

// ================= REPORT =================
const payAgg = list => {
  const od = list.filter(r => payState(r) === 'overdue')
  const s = (a, fn) => a.reduce((t, r) => t + fn(r), 0)
  return {
    bills: list.length, billed: s(list, r => payNum(r.amount)), recv: s(list, payRecv),
    adj: s(list, payAdj), bal: s(list, payBal), odN: od.length, od: s(od, payBal)
  }
}
function payGroups() {
  const rows = payScope()
  const byPipe = payPipes.filter(p => payPipe === 'all' || p.id === payPipe)
    .map(p => ({ name: p.name, list: rows.filter(r => r.pipeline_id === p.id) }))
  const noPipe = rows.filter(r => !r.pipeline_id)
  if (noPipe.length) byPipe.push({ name: 'No pipeline', list: noPipe })
  const ids = [...new Set(rows.map(r => r.assigned_to || ''))]
  const byUser = ids.map(id => ({ name: id ? (payUserName(id) || 'User') : 'Unassigned', list: rows.filter(r => (r.assigned_to || '') === id) }))
  return { rows, byPipe, byUser }
}
function payRepTable(title, first, groups) {
  const tot = payAgg(groups.flatMap(g => g.list))
  const line = (n, a, b) => `<tr${b ? ' class="pay-total"' : ''}><td>${esc(n)}</td><td>${a.bills}</td><td>${payMoney(a.billed)}</td><td>${payMoney(a.recv)}</td><td>${payMoney(a.adj)}</td><td><b>${payMoney(a.bal)}</b></td><td>${payMoney(a.od)} <small class="ins-sub">(${a.odN})</small></td></tr>`
  return `<div class="card pay-repCard"><h3>${title}</h3><div class="tableWrap"><table>
    <thead><tr><th>${first}</th><th>Bills</th><th>Billed</th><th>Received</th><th>TDS/TCS/CN</th><th>Balance</th><th>Overdue</th></tr></thead>
    <tbody>${groups.map(g => line(g.name, payAgg(g.list))).join('') || '<tr><td colspan="7">Koi data nahi</td></tr>'}${line('Total', tot, true)}</tbody></table></div></div>`
}
function payRenderReport() {
  const { rows, byPipe, byUser } = payGroups()
  const t = payAgg(rows)
  const pct = t.billed ? Math.round((t.recv + t.adj) / t.billed * 100) : 0
  const buckets = [['1-30 din', 1, 30], ['31-60 din', 31, 60], ['61-90 din', 61, 90], ['90+ din', 91, 99999]]
  const od = rows.filter(r => payState(r) === 'overdue')
  const age = buckets.map(([n, lo, hi]) => {
    const l = od.filter(r => { const d = payDiff(r.due_date); return d >= lo && d <= hi })
    return { n, c: l.length, b: l.reduce((s, r) => s + payBal(r), 0) }
  })
  document.getElementById('pay-reportBody').innerHTML = `
    <div class="pay-stats pay-stats4">
      <div class="pay-stat"><span>Total Billed</span><b>${payMoney(t.billed)}</b><small>${t.bills} bills</small></div>
      <div class="pay-stat ok"><span>Received</span><b>${payMoney(t.recv)}</b><small>${pct}% settled</small></div>
      <div class="pay-stat warn"><span>Balance</span><b>${payMoney(t.bal)}</b><small>TDS/TCS/CN ${payMoney(t.adj)}</small></div>
      <div class="pay-stat bad"><span>Overdue</span><b>${payMoney(t.od)}</b><small>${t.odN} bills</small></div>
    </div>
    ${payRepTable('Pipeline-wise', 'Pipeline', byPipe)}
    ${payRepTable('User-wise (Assigned)', 'User', byUser)}
    <div class="card pay-repCard"><h3>Overdue Ageing</h3><div class="tableWrap"><table>
      <thead><tr><th>Due ke baad</th><th>Bills</th><th>Balance</th></tr></thead>
      <tbody>${age.map(a => `<tr><td>${a.n}</td><td>${a.c}</td><td><b>${payMoney(a.b)}</b></td></tr>`).join('')}</tbody></table></div></div>`
}
function payReportDownload() {
  const { byPipe, byUser } = payGroups()
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = []
  const add = (title, groups) => {
    lines.push([title, 'Bills', 'Billed', 'Received', 'TDS/TCS/CN', 'Balance', 'Overdue'].map(q).join(','))
    groups.forEach(g => { const a = payAgg(g.list); lines.push([g.name, a.bills, a.billed, a.recv, a.adj, a.bal, a.od].map(q).join(',')) })
    lines.push('')
  }
  add('Pipeline', byPipe); add('User', byUser)
  payCsv(lines, 'payment-report.csv')
}

// ================= SETTINGS (admin) =================
function payRenderSettings() {
  const root = document.getElementById('pay-v-settings')
  if (!payIsAdmin()) { root.innerHTML = ''; return }
  const uLabel = u => esc(u.full_name || u.email) + (u.role === 'admin' ? ' (Admin)' : '')
  const unpaidOf = id => payRows.filter(r => r.assigned_to === id && payState(r) !== 'paid').length
  const pipeOpts = payPipes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')

  const createCard = `
    <div class="card" style="margin-bottom:18px">
      <h3>Naya Pipeline Banayein</h3>
      <div class="pay-grid">
        <div><label>Pipeline ka naam *</label><input id="pay-newPipe" placeholder="jaise Insurance Dues"></div>
        <div><label>Credit Days (default)</label><input id="pay-newDays" type="number" placeholder="jaise 30"></div>
      </div>
      <label>Team: is pipeline ke bills in users me barabar baante jayenge</label>
      <div class="pay-access" style="margin-bottom:16px">${payUsers.length ? payUsers.map(u => `
        <label class="chk"><input type="checkbox" class="pay-newTeam" value="${u.id}"> ${uLabel(u)}</label>`).join('')
        : '<small class="ins-sub">Pehle Users tab se user banayein.</small>'}</div>
      <button class="btn" onclick="payCreatePipe()">Create Pipeline</button>
    </div>`

  const transferCard = `
    <div class="card" style="margin-bottom:18px">
      <h3>Transfer Bills (koi user chhod gaya)</h3>
      <p class="ins-note">Ek user ke bills kisi dusre user ko, ya pipeline ki team me barabar baant do.</p>
      <div class="pay-grid">
        <div><label>Kisse (From) *</label><select id="tr-from"><option value="">-- Select --</option>
          ${payUsers.map(u => `<option value="${u.id}">${uLabel(u)} · ${unpaidOf(u.id)} unpaid</option>`).join('')}</select></div>
        <div><label>Kisko (To) *</label><select id="tr-to"><option value="">-- Select --</option>
          <option value="split">Pipeline team me barabar baant do</option>
          ${payUsers.map(u => `<option value="${u.id}">${uLabel(u)}</option>`).join('')}</select></div>
        <div><label>Pipeline</label><select id="tr-pipe"><option value="">Sabhi pipelines</option>${pipeOpts}</select></div>
      </div>
      <label class="chk"><input type="checkbox" id="tr-unpaid" checked> Sirf unpaid bills transfer karein</label>
      <label class="chk"><input type="checkbox" id="tr-remove" checked> From user ko pipeline teams se hata do</label>
      <button class="btn" onclick="payTransfer()">Transfer Karein</button>
    </div>`

  const cards = payPipes.length ? payPipes.map(p => {
    const n = payRows.filter(r => r.pipeline_id === p.id).length
    const un = payRows.filter(r => r.pipeline_id === p.id && !r.assigned_to && payState(r) !== 'paid').length
    return `<div class="card pay-pipeCard">
      <div class="pay-pipeHead">
        <div><b>${esc(p.name)}</b><br><small class="ins-sub">Credit: ${p.default_days ? p.default_days + ' din' : '-'} · ${n} bills · ${un} unassigned</small></div>
        <div>
          <button class="btn small light" onclick="payRenamePipe('${p.id}')">Rename</button>
          <button class="btn small light" onclick="payPipeDays('${p.id}')">Credit Days</button>
          <button class="btn small light" onclick="payDistribute('${p.id}')">Unassigned baant do</button>
          <button class="btn small danger" onclick="payDeletePipe('${p.id}')">Delete</button>
        </div>
      </div>
      <label>Team (naye bills in me barabar baante jayenge)</label>
      <div class="pay-access">${payUsers.length ? payUsers.map(u => {
        const mine = payRows.filter(r => r.pipeline_id === p.id && r.assigned_to === u.id && payState(r) !== 'paid').length
        return `<label class="chk"><input type="checkbox" ${payAccess.some(a => a.pipeline_id === p.id && a.user_id === u.id) ? 'checked' : ''}
          onchange="payToggleAccess('${p.id}','${u.id}',this.checked)"> ${uLabel(u)} <small class="ins-sub">(${mine} unpaid)</small></label>`
      }).join('') : '<small class="ins-sub">Koi user nahi.</small>'}</div>
    </div>`
  }).join('') : '<div class="empty">Abhi koi pipeline nahi. Upar se banayein.</div>'

  root.innerHTML = createCard + transferCard + cards
}

async function payCreatePipe() {
  const name = document.getElementById('pay-newPipe').value.trim()
  const d = parseInt(document.getElementById('pay-newDays').value, 10) || null
  const team = [...document.querySelectorAll('.pay-newTeam:checked')].map(x => x.value)
  if (!name) { showPopup('Adhura form', 'Pipeline ka naam likhein', true); return }
  const { data, error } = await db.from('pay_pipelines').insert([{ name, default_days: d }]).select().single()
  if (error) { showPopup('Pipeline nahi bani', error.message, true); return }
  if (team.length) {
    const { error: e2 } = await db.from('pay_pipeline_access').insert(team.map(u => ({ pipeline_id: data.id, user_id: u })))
    if (e2) { showPopup('Pipeline bani, par team nahi judi', e2.message, true); payInit(); return }
  }
  showPopup('Pipeline ban gayi', name + (d ? ' · ' + d + ' din credit' : '') + ' · team: ' + team.length + ' user', false)
  payInit()
}
async function payRenamePipe(id) {
  const p = payPipes.find(x => x.id === id)
  const n = prompt('Naya naam', p.name); if (n === null || !n.trim()) return
  const { error } = await db.from('pay_pipelines').update({ name: n.trim() }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}
async function payPipeDays(id) {
  const p = payPipes.find(x => x.id === id)
  const v = prompt('Credit days (khali = koi nahi)', p.default_days || ''); if (v === null) return
  const { error } = await db.from('pay_pipelines').update({ default_days: parseInt(v, 10) || null }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}
async function payDeletePipe(id) {
  if (!confirm('Pipeline delete hogi. Iske bills delete nahi honge, bas "No pipeline" me chale jayenge. Pakka?')) return
  const { error } = await db.from('pay_pipelines').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}
async function payToggleAccess(pid, uid, on) {
  const q = on
    ? db.from('pay_pipeline_access').insert([{ pipeline_id: pid, user_id: uid }])
    : db.from('pay_pipeline_access').delete().eq('pipeline_id', pid).eq('user_id', uid)
  const { error } = await q
  if (error) { show('Error: ' + error.message, true); payInit(); return }
  if (on) payAccess.push({ pipeline_id: pid, user_id: uid })
  else payAccess = payAccess.filter(a => !(a.pipeline_id === pid && a.user_id === uid))
  show('Team update ho gayi', false)
}

// jin bills ka koi assignee nahi, unhe team me barabar baant do
async function payDistribute(pid) {
  const list = payRows.filter(r => r.pipeline_id === pid && !r.assigned_to && payState(r) !== 'paid')
  if (!list.length) { showPopup('Koi bill nahi', 'Is pipeline me koi unassigned unpaid bill nahi hai', true); return }
  if (!payTeam(pid).length) { showPopup('Team khali hai', 'Pehle is pipeline ki team me user chunein', true); return }
  if (!confirm(list.length + ' bills team me barabar baante jayenge. Pakka?')) return
  const picks = payPick(pid, list.length)
  const groups = {}
  list.forEach((r, i) => { (groups[picks[i]] = groups[picks[i]] || []).push(r.id) })
  const err = await payBulkUpdate(groups)
  if (err) { showPopup('Error', err.message, true); return }
  const sum = Object.keys(groups).map(u => payUserName(u) + ': ' + groups[u].length).join(' · ')
  showPopup('Bills baant diye', sum, false)
  payInit()
}

// user chhod gaya: uske bills transfer
async function payTransfer() {
  const from = document.getElementById('tr-from').value
  const to = document.getElementById('tr-to').value
  const pipe = document.getElementById('tr-pipe').value
  const onlyUnpaid = document.getElementById('tr-unpaid').checked
  const removeTeam = document.getElementById('tr-remove').checked
  if (!from || !to) { showPopup('Adhura form', 'From aur To dono chunein', true); return }
  if (from === to) { showPopup('Galat choice', 'From aur To alag hone chahiye', true); return }

  const list = payRows.filter(r => r.assigned_to === from && (!pipe || r.pipeline_id === pipe) && (!onlyUnpaid || payState(r) !== 'paid'))
  if (!list.length && !removeTeam) { showPopup('Koi bill nahi', 'Is user ke koi bill nahi mile', true); return }
  if (!confirm(payUserName(from) + ' ke ' + list.length + ' bills transfer honge. Pakka?')) return

  const groups = {}
  let skipped = 0
  if (to === 'split') {
    const cnt = {}
    list.forEach(r => {
      const team = payTeam(r.pipeline_id).filter(u => u !== from)
      if (!team.length) { skipped++; return }
      const k = u => r.pipeline_id + '|' + u
      team.forEach(u => {
        if (cnt[k(u)] === undefined)
          cnt[k(u)] = payRows.filter(x => x.pipeline_id === r.pipeline_id && x.assigned_to === u && payState(x) !== 'paid').length
      })
      let best = team[0]
      team.forEach(u => { if (cnt[k(u)] < cnt[k(best)]) best = u })
      cnt[k(best)]++
      ;(groups[best] = groups[best] || []).push(r.id)
    })
  } else if (list.length) {
    groups[to] = list.map(r => r.id)
  }

  const err = await payBulkUpdate(groups)
  if (err) { showPopup('Transfer nahi hua', err.message, true); return }

  // specific user ko bills diye to us pipeline ki team me bhi jod do, taaki pipeline ka naam dikhe
  if (to !== 'split') {
    const pids = [...new Set(list.map(r => r.pipeline_id).filter(Boolean))]
    if (pids.length) {
      await db.from('pay_pipeline_access')
        .upsert(pids.map(p => ({ pipeline_id: p, user_id: to })), { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
    }
  }
  if (removeTeam) await db.from('pay_pipeline_access').delete().eq('user_id', from)

  const moved = Object.values(groups).reduce((s, a) => s + a.length, 0)
  const detail = to === 'split'
    ? Object.keys(groups).map(u => payUserName(u) + ': ' + groups[u].length).join(' · ')
    : payUserName(to) + ' ko ' + moved + ' bills'
  showPopup('Transfer ho gaya', detail + (skipped ? ` · ${skipped} bills skip (pipeline team khali)` : ''), false)
  payInit()
}
