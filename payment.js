// ================= PAYMENT TRACKER (bills / follow-ups / credit notes / report) =================
let payRows = [], payEntries = [], payFus = [], payUsers = [], payPipes = [], payAccess = [], paySyncs = []
let payEditId = null, payView = 'bills', payPipe = 'all', payMe = null
let payUIBuilt = false, payLoaded = false, paySyncTried = false
let payCnFilterVal = 'all', payCnSearchVal = '', payMenuBound = false

appInit.push(() => payInit())
sectionReset.push(() => { payToggle(false); payModalClose(); payCloseMenus() })

const payNum = n => Number(n || 0)
function payMoney(n) { return '₹' + payNum(n).toLocaleString('en-IN') }
function payToday() { return new Date().toLocaleDateString('en-CA') }
function payAddDays(d, n) { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA') }
function payDiff(d) { return Math.round((new Date(payToday() + 'T00:00:00') - new Date(d + 'T00:00:00')) / 86400000) }
function payFmt(d) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN') : '-' }
function payModalClose() { const m = document.getElementById('pay-modal'); if (m) m.style.display = 'none' }
const payIsAdmin = () => typeof myRole !== 'undefined' && myRole === 'admin'
const payCanEntry = r => payIsAdmin() || (payMe && r.assigned_to === payMe)
const payNorm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '')
const payVal = id => document.getElementById(id).value.trim()

function payCloseMenus() {
  document.querySelectorAll('.pay-menu.open').forEach(m => m.classList.remove('open'))
}
function payMoreToggle(btn, ev) {
  ev.stopPropagation()
  const menu = btn.nextElementSibling
  const wasOpen = menu.classList.contains('open')
  payCloseMenus()
  if (wasOpen) return
  const r = btn.getBoundingClientRect()
  menu.classList.add('open')
  const mh = menu.offsetHeight || 120
  const top = (r.bottom + mh + 8 > window.innerHeight) ? Math.max(8, r.top - mh - 4) : (r.bottom + 4)
  menu.style.top = top + 'px'
  menu.style.left = Math.max(8, r.right - (menu.offsetWidth || 130)) + 'px'
}

// ---------- single field list ----------
const PAY_MODES = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card']
const PAY_FIELDS = [
  { k: 'invoice_no', id: 'pay-invoice', label: 'Invoice / Bill No', sec: 'Bill Details', ph: 'e.g. INV-1001', sample: 'INV-1001',
    alias: ['invoiceno', 'invoicenumber', 'invoice', 'billno', 'billnumber', 'bill'] },
  { k: 'bill_date', id: 'pay-billdate', label: 'Bill Date', type: 'date', sec: 'Bill Details', sample: '25/11/2026',
    alias: ['billdate', 'invoicedate', 'date'] },
  { k: 'party', id: 'pay-party', label: 'Party / Customer Name', req: true, sec: 'Bill Details', ph: 'Name', sample: 'Ramesh Traders',
    alias: ['party', 'partyname', 'customername', 'customer', 'name', 'client'] },
  { k: 'amount', id: 'pay-amount', label: 'Bill Amount (₹)', type: 'number', req: true, sec: 'Bill Details', ph: '0', sample: 15000,
    alias: ['billamount', 'amount', 'total', 'totalamount', 'invoiceamount'] },
  { k: 'received', id: 'pay-received', label: 'Amount Received (₹)', type: 'number', sec: 'Payment Terms', ph: '0', sample: 0,
    alias: ['amountreceived', 'received', 'paid', 'paidamount'] },
  { k: 'credit_days', id: 'pay-days', label: 'Credit Days', type: 'number', sec: 'Payment Terms', ph: 'e.g. 30', sample: 30,
    alias: ['creditdays', 'days'] },
  { k: 'due_date', id: 'pay-due', label: 'Due Date', type: 'date', sec: 'Payment Terms', sample: '25/12/2026',
    alias: ['duedate', 'due', 'paymentdue'] },
  { k: 'mode', id: 'pay-mode', label: 'Payment Mode', type: 'mode', sec: 'Payment Terms', sample: 'UPI',
    alias: ['paymentmode', 'mode'] },
  { k: 'status', label: 'Status (Paid / Pending)', form: false, sec: 'Payment Terms',
    alias: ['status', 'paymentstatus'] },
  { k: 'note', id: 'pay-note', label: 'Note', sec: 'Notes', ph: 'Optional note', sample: 'Dec billing',
    alias: ['note', 'notes', 'remark', 'remarks', 'description'] }
]

function payFieldHtml(f) {
  if (f.type === 'mode') {
    return `<div><label>${f.label}</label><select id="${f.id}"><option value="">-- Select --</option>${PAY_MODES.map(m => `<option>${m}</option>`).join('')}</select></div>`
  }
  return `<div><label>${f.label}${f.req ? ' *' : ''}</label><input id="${f.id}" type="${f.type || 'text'}" placeholder="${f.ph || ''}"></div>`
}

function payBuildUI() {
  if (!payMenuBound) {
    payMenuBound = true
    document.addEventListener('click', payCloseMenus)
  }
  if (payUIBuilt) return
  const box = document.getElementById('pay-formBox')
  if (!box) return
  payUIBuilt = true

  const tabsWrap = document.querySelector('#sec-payment .pay-tabs')
  if (tabsWrap && !document.getElementById('pay-tabCn')) {
    const repTab = tabsWrap.querySelector('[data-v="report"]')
    const btn = document.createElement('button')
    btn.className = 'pay-tab'
    btn.dataset.v = 'cn'
    btn.id = 'pay-tabCn'
    btn.onclick = () => paySetView('cn')
    btn.textContent = '📝 Credit Notes'
    tabsWrap.insertBefore(btn, repTab || null)
  }
  if (!document.getElementById('pay-v-cn')) {
    const repEl = document.getElementById('pay-v-report')
    const cnEl = document.createElement('div')
    cnEl.id = 'pay-v-cn'
    cnEl.style.display = 'none'
    if (repEl && repEl.parentNode) repEl.parentNode.insertBefore(cnEl, repEl)
  }

  const fieldsOf = sec => PAY_FIELDS.filter(f => f.form !== false && f.sec === sec).map(payFieldHtml).join('')
  box.innerHTML = `
    <h3 id="pay-formTitle">New Payment</h3>
    <div class="pf-sec">Bill Details</div>
    <div class="pay-grid">
      <div><label>Pipeline</label><select id="pay-pipeSel" onchange="payFormPipe()"><option value="">-- No pipeline --</option></select></div>
      ${fieldsOf('Bill Details')}
    </div>
    <div class="pf-sec">Payment Terms</div>
    <div class="pay-grid">${fieldsOf('Payment Terms')}</div>
    <div class="pf-sec">Assignment &amp; Notes</div>
    <div class="pay-grid">
      <div id="pay-assignBox"><label>Assign To (User)</label><select id="pay-assign"><option value="">-- Auto (pipeline team) --</option></select></div>
      ${fieldsOf('Notes')}
    </div>
    <p class="ins-note">If Due Date is empty, it is calculated as Bill Date + Credit Days.</p>
    <button class="btn" onclick="paySave()">Save</button>
    <button class="btn light" onclick="payToggle(false)">Close</button>`

  document.getElementById('pay-stats').className = 'pay-stats pay-stats4'
  const fm = document.getElementById('pay-fuMode')
  if (fm) {
    fm.innerHTML = '<option value="all">All</option><option value="pending">Pending</option><option value="overdue">Overdue</option><option value="paid">Paid</option>'
    fm.value = 'all'
  }
}

// ---------- calculations ----------
const payEnt = id => payEntries.filter(e => e.payment_id === id)
const payIsCnApproved = e => e.kind !== 'credit_note' || !e.cn_status || e.cn_status === 'approved'
const payEntSum = (id, kinds) => payEnt(id).filter(e => kinds.includes(e.kind) && payIsCnApproved(e)).reduce((s, e) => s + payNum(e.amount), 0)

const payCustRecv = r => payNum(r.received) + payEntSum(r.id, ['receipt'])
const payInsRecv = r => payEntSum(r.id, ['insurance_receipt'])
const payRecv = r => payCustRecv(r) + payInsRecv(r)
const payTdsSum = r => payEntSum(r.id, ['tds'])
const payTcsSum = r => payEntSum(r.id, ['tcs'])
const payCnApproved = r => payEntSum(r.id, ['credit_note'])
const payCnPending = r => payEnt(r.id).filter(e => e.kind === 'credit_note' && e.cn_status === 'pending').reduce((s, e) => s + payNum(e.amount), 0)
const payAdj = r => payTdsSum(r) + payTcsSum(r) + payCnApproved(r)
const payBal = r => Math.max(payNum(r.amount) - payRecv(r) - payAdj(r), 0)

function payState(r) {
  if (payBal(r) <= 0) return 'paid'
  if (r.due_date && r.due_date < payToday()) return 'overdue'
  return (payRecv(r) + payAdj(r)) > 0 ? 'partial' : 'pending'
}
const payLabel = { paid: 'Paid', partial: 'Partial', pending: 'Pending', overdue: 'Overdue' }
const payScope = () => payRows.filter(r => payPipe === 'all' || r.pipeline_id === payPipe)

const payKinds = {
  receipt: { label: 'Customer' }, insurance_receipt: { label: 'Insurance' },
  tds: { label: 'TDS' }, tcs: { label: 'TCS' }, credit_note: { label: 'Credit Note' }
}
const payIsReceipt = k => k === 'receipt' || k === 'insurance_receipt'

async function paySyncPaidStatus(paymentId) {
  const [pr, er] = await Promise.all([
    db.from('pay_payments').select('*').eq('id', paymentId).maybeSingle(),
    db.from('pay_entries').select('*').eq('payment_id', paymentId)
  ])
  if (!pr.data) return
  const entries = er.data || []
  const settled = payNum(pr.data.received) + entries.filter(payIsCnApproved).reduce((s, e) => s + payNum(e.amount), 0)
  if (settled >= payNum(pr.data.amount)) {
    const now = new Date().toISOString()
    await Promise.all([
      db.from('pay_payments').update({ status: 'paid', paid_on: pr.data.paid_on || payToday() }).eq('id', paymentId),
      db.from('pay_followups').update({ status: 'done', outcome: 'Payment completed', done_at: now })
        .eq('payment_id', paymentId).eq('status', 'pending')
    ])
  }
}

// ---------- users / pipelines / team ----------
const payUserName = id => { const u = payUsers.find(x => x.id === id); return u ? (u.full_name || u.email) : '' }
const payPipeName = id => { const p = payPipes.find(x => x.id === id); return p ? p.name : '-' }
function payUserOptions(sel, first) {
  return `<option value="">${first || '-- None --'}</option>` +
    payUsers.map(u => `<option value="${u.id}" ${u.id === sel ? 'selected' : ''}>${esc(u.full_name || u.email)}</option>`).join('')
}
function payTeam(pid) {
  return payAccess.filter(a => a.pipeline_id === pid).map(a => a.user_id).filter(id => payUsers.some(u => u.id === id))
}
function payPick(pid, n, exclude) {
  const team = pid ? payTeam(pid).filter(u => !(exclude || []).includes(u)) : []
  if (!team.length) return Array(n).fill(null)
  const cnt = {}
  team.forEach(u => { cnt[u] = payRows.filter(r => r.pipeline_id === pid && r.assigned_to === u && payState(r) !== 'paid').length })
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
      const { error } = await db.from('pay_payments').update({ assigned_to: uid || null }).in('id', ids.slice(i, i + 100))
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
  if (f) { const keep = f.value; f.innerHTML = '<option value="">-- No pipeline --</option>' + opts; f.value = keep }
  const s = document.getElementById('pay-assign')
  if (s) { const k = s.value; s.innerHTML = payUserOptions(k, '-- Auto (pipeline team) --') }
}
function payApplyRole() {
  const a = payIsAdmin()
  const t = document.getElementById('pay-tabSettings'); if (t) t.style.display = a ? '' : 'none'
  const b = document.getElementById('pay-assignBox'); if (b) b.style.display = a ? '' : 'none'
  if (!a && payView === 'settings') paySetView('bills')
}

// ---------- load ----------
async function payInit() {
  payBuildUI()
  const { data: { user } } = await db.auth.getUser()
  payMe = user ? user.id : null
  const [p, e, fu, u, pl, ac, sy] = await Promise.all([
    db.from('pay_payments').select('*').order('created_at', { ascending: false }),
    db.from('pay_entries').select('*').order('created_at'),
    db.from('pay_followups').select('*').order('fu_date'),
    db.from('app_users').select('id, full_name, email, role').order('full_name'),
    db.from('pay_pipelines').select('*').order('created_at'),
    db.from('pay_pipeline_access').select('*'),
    db.from('pay_sync').select('*').order('created_at')
  ])
  const err = p.error || e.error || fu.error || pl.error
  if (err) {
    document.getElementById('pay-list').innerHTML =
      '<tr><td colspan="12">Error: ' + esc(err.message) + '</td></tr>'
    return
  }
  payRows = p.data || []; payEntries = e.data || []; payFus = fu.data || []
  payUsers = u.data || []; payPipes = pl.data || []; payAccess = ac.data || []
  paySyncs = sy.error ? [] : (sy.data || [])
  payLoaded = true
  payFillSelects()
  payRender()
}

function payPipeChange() { payPipe = document.getElementById('pay-pipe').value; payRender() }

function paySetView(v) {
  payView = v
  ;['bills', 'follow', 'cn', 'report', 'settings'].forEach(x => {
    const el = document.getElementById('pay-v-' + x)
    if (el) el.style.display = x === v ? '' : 'none'
  })
  document.querySelectorAll('.pay-tab').forEach(t => t.classList.toggle('active', t.dataset.v === v))
  payRender()
}

function payUpdateCnBadge() {
  const tab = document.getElementById('pay-tabCn')
  if (!tab) return
  const scopeIds = new Set(payScope().map(r => r.id))
  const myPending = payEntries.filter(e =>
    e.kind === 'credit_note' && e.cn_status === 'pending' && scopeIds.has(e.payment_id) &&
    e.approver_id === payMe && (!e.requested_by || e.requested_by !== payMe)
  ).length
  const adminPending = (!myPending && payIsAdmin()) ? payEntries.filter(e =>
    e.kind === 'credit_note' && e.cn_status === 'pending' && scopeIds.has(e.payment_id)
  ).length : 0
  const n = myPending || adminPending
  tab.innerHTML = n ? `📝 Credit Notes <span class="badge" style="margin-left:4px">${n}</span>` : '📝 Credit Notes'
}

function payRender() {
  payBuildUI()
  payApplyRole()
  payUpdateCnBadge()
  if (payView === 'bills') payRenderBills()
  else if (payView === 'follow') payRenderFollow()
  else if (payView === 'cn') payRenderCn()
  else if (payView === 'report') payRenderReport()
  else if (typeof payRenderSettings === 'function') payRenderSettings()
  if (payLoaded && !paySyncTried && payIsAdmin() && typeof paySyncAuto === 'function') {
    paySyncTried = true
    paySyncAuto()
  }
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
  document.getElementById('pay-formTitle').textContent = 'New Payment'
  PAY_FIELDS.filter(f => f.form !== false).forEach(f => { document.getElementById(f.id).value = '' })
  document.getElementById('pay-billdate').value = payToday()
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
  document.getElementById('pay-formTitle').textContent = 'Edit Payment'
  document.getElementById('pay-pipeSel').value = r.pipeline_id || ''
  PAY_FIELDS.filter(f => f.form !== false).forEach(f => { document.getElementById(f.id).value = r[f.k] ?? '' })
  document.getElementById('pay-assign').value = r.assigned_to || ''
  document.getElementById('pay-formBox').style.display = 'block'
  window.scrollTo(0, 0)
}
async function paySave() {
  const party = payVal('pay-party')
  const amount = Number(payVal('pay-amount'))
  const received = Number(payVal('pay-received')) || 0
  const pipe = payVal('pay-pipeSel') || null
  const pl = payPipes.find(x => x.id === pipe)
  const days = parseInt(payVal('pay-days'), 10) || (pl && pl.default_days) || null
  if (!party || !amount) { showPopup('Incomplete form', 'Enter the party name and bill amount', true); return }
  if (received > amount) { showPopup('Invalid amount', 'Received amount cannot be more than the bill amount', true); return }
  const billDate = payVal('pay-billdate') || payToday()
  let due = payVal('pay-due') || null
  if (!due && days) due = payAddDays(billDate, days)
  const row = {
    party, amount, received, invoice_no: payVal('pay-invoice') || null, bill_date: billDate,
    due_date: due, credit_days: days, pipeline_id: pipe,
    status: received >= amount ? 'paid' : 'pending',
    mode: payVal('pay-mode') || null, note: payVal('pay-note') || null,
    paid_on: received >= amount ? payToday() : null
  }
  const sel = payVal('pay-assign')
  if (payIsAdmin()) {
    if (payEditId) { row.assigned_to = sel || null }
    else row.assigned_to = sel || payPick(pipe, 1)[0]
  } else if (!payEditId) {
    row.assigned_to = payMe
  }
  const q = payEditId ? db.from('pay_payments').update(row).eq('id', payEditId) : db.from('pay_payments').insert([row])
  const { error } = await q
  if (error) { showPopup('Could not save', error.message, true); return }
  if (payEditId) await paySyncPaidStatus(payEditId)
  const wasEdit = !!payEditId
  payEditId = null
  payToggle(false)
  showPopup(wasEdit ? 'Payment updated' : 'Payment saved',
    party + ' · ' + payMoney(amount) + (!wasEdit && row.assigned_to ? ' · ' + (payUserName(row.assigned_to) || 'assigned') : ''), false)
  payInit()
}
async function payAssign(id, uid) {
  const { error } = await db.from('pay_payments').update({ assigned_to: uid || null }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  const r = payRows.find(x => x.id === id); if (r) r.assigned_to = uid || null
  show('Assigned', false)
}
async function payDelete(id) {
  if (!confirm('This payment, its entries and follow-ups will be deleted. Continue?')) return
  const { error } = await db.from('pay_payments').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

// ---------- Per-Bill File Transfer ----------
function payTransferBillOpen(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Transfer File: ${esc(r.party)}</h3>
    <p class="ins-note">Invoice: <b>${esc(r.invoice_no || '-')}</b> · Balance: <b>${payMoney(payBal(r))}</b><br>
    Current Pipeline: <b>${esc(payPipeName(r.pipeline_id))}</b> · Current User: <b>${esc(payUserName(r.assigned_to) || 'Unassigned')}</b></p>
    <div class="ins-grid2">
      <div><label>Target Pipeline (select "Remove from Pipeline" to unlink)</label>
        <select id="tb-pipe">
          <option value="">-- Remove from Pipeline (No pipeline) --</option>
          ${payPipes.map(p => `<option value="${p.id}" ${p.id === r.pipeline_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
        </select></div>
      <div><label>Transfer To User *</label>
        <select id="tb-user">${payUserOptions(r.assigned_to, '-- Select User --')}</select></div>
    </div>
    <button class="btn" onclick="payTransferBillSave('${id}')">Transfer File</button>
    <button class="btn light" onclick="payModalClose()">Cancel</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}
async function payTransferBillSave(id) {
  const pipe = document.getElementById('tb-pipe').value || null
  const uid = document.getElementById('tb-user').value || null
  if (!uid) { showPopup('Select user', 'Please choose a user to transfer this file to', true); return }
  const { error } = await db.from('pay_payments').update({ pipeline_id: pipe, assigned_to: uid }).eq('id', id)
  if (error) { showPopup('Transfer failed', error.message, true); return }
  if (pipe && uid) {
    await db.from('pay_pipeline_access')
      .upsert([{ pipeline_id: pipe, user_id: uid }], { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
    if (typeof payEnsureModule === 'function') await payEnsureModule(uid)
  }
  payModalClose()
  showPopup('File transferred', `Assigned to ${payUserName(uid) || 'user'}` + (pipe ? ` in ${payPipeName(pipe)}` : ' (removed from pipeline)'), false)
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

// Fallback payRenderBills (also overridden cleanly by payment-dashboard.js)
function payRenderBills() {
  const all = payScope()
  const sum = (a, fn) => a.reduce((s, r) => s + fn(r), 0)
  const cur = document.getElementById('pay-filter').value
  const pend = all.filter(r => ['pending', 'partial'].includes(payState(r)))
  const od = all.filter(r => payState(r) === 'overdue')
  const billed = sum(all, r => payNum(r.amount)), got = sum(all, payRecv)
  const pct = billed ? Math.min(100, Math.round(got / billed * 100)) : 0
  const kpi = (f, cls, ico, title, big, small, extra) => `
    <div class="pay-stat clickable ${cls} ${cur === f ? 'active' : ''}" onclick="payCard('${f}')">
      <div class="pay-kpiTop"><span>${title}</span><i class="pay-ico">${ico}</i></div>
      <b>${big}</b><small>${small}</small>${extra || ''}
    </div>`
  document.getElementById('pay-stats').innerHTML =
    kpi('all', '', '🧾', 'Total Billed', payMoney(billed), all.length + ' bills') +
    kpi('paid', 'ok', '💰', 'Received', payMoney(got), pct + '% of billed collected', `<div class="pay-prog"><i style="width:${pct}%"></i></div>`) +
    kpi('pending', 'warn', '⏳', 'Pending', payMoney(sum(pend, payBal)), pend.length + ' bills') +
    kpi('overdue', 'bad', '⚠️', 'Overdue', payMoney(sum(od, payBal)), od.length + ' bills')

  const table = document.getElementById('pay-list').closest('table')
  table.classList.remove('pay-wide')
  table.classList.add('pay-dash')
  table.querySelector('thead').innerHTML = `<tr>
    <th>Bill / Party</th><th class="r">Amount</th><th class="r">Customer</th><th class="r">Insurance</th>
    <th class="r">TDS</th><th class="r">TCS</th><th class="r">Credit Note</th><th class="r">Balance</th>
    <th>Due Date</th><th>Status</th><th>Assigned To</th><th>Action</th></tr>`

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) { list.innerHTML = '<tr><td colspan="12"><div class="empty" style="margin:8px">No payments found</div></td></tr>'; return }
  const isAdmin = payIsAdmin()
  list.innerHTML = rows.map(r => {
    const s = payState(r)
    const late = s === 'overdue' && r.due_date ? payDiff(r.due_date) : 0
    const who = payUserName(r.assigned_to)
    const pCn = payCnPending(r)
    const cnApprovedList = payEnt(r.id).filter(e => e.kind === 'credit_note' && (!e.cn_status || e.cn_status === 'approved'))
    const approvers = [...new Set(cnApprovedList.map(e => e.approved_by_name || payUserName(e.approved_by)).filter(Boolean))]
    return `<tr>
      <td><b>${esc(r.party)}</b><br><small class="ins-sub">${esc(r.invoice_no || '-')} · ${payFmt(r.bill_date)} · ${esc(payPipeName(r.pipeline_id))}</small></td>
      <td class="r">${payMoney(r.amount)}</td>
      <td class="r">${payMoney(payCustRecv(r))}</td>
      <td class="r">${payMoney(payInsRecv(r))}</td>
      <td class="r">${payMoney(payTdsSum(r))}</td>
      <td class="r">${payMoney(payTcsSum(r))}</td>
      <td class="r">${payMoney(payCnApproved(r))}${approvers.length ? `<br><small class="ins-sub">By ${esc(approvers.join(', '))}</small>` : ''}${pCn ? `<br><small class="ins-amber">+${payMoney(pCn)} pending</small>` : ''}</td>
      <td class="r"><b>${payMoney(payBal(r))}</b></td>
      <td>${payFmt(r.due_date)}<br><small class="${late ? 'ins-red' : 'ins-sub'}">${late ? late + ' day' + (late === 1 ? '' : 's') + ' late' : (r.credit_days ? r.credit_days + ' days' : '')}</small></td>
      <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
      <td>${who ? `<span class="pay-who"><span class="pm-av pm-av-s">${esc(who.charAt(0).toUpperCase())}</span>${esc(who)}</span>` : '<span class="ins-sub">Unassigned</span>'}</td>
      <td><div class="pay-acts">
        ${payCanEntry(r) && s !== 'paid' ? `<button class="btn small" onclick="payEntryOpen('${r.id}')">+ Entry</button>` : ''}
        <button class="btn small light" onclick="payHistory('${r.id}')">Ledger</button>
        ${isAdmin ? `<div class="pay-more">
          <button class="btn small light" type="button" onclick="payMoreToggle(this, event)">⋯</button>
          <div class="pay-menu">
            <button type="button" onclick="payTransferBillOpen('${r.id}')">Transfer</button>
            <button type="button" onclick="payEdit('${r.id}')">Edit</button>
            <button type="button" class="danger" onclick="payDelete('${r.id}')">Delete</button>
          </div>
        </div>` : ''}
      </div></td>
    </tr>`
  }).join('') + `<tr class="pay-total"><td>Total (${rows.length})</td>
      <td class="r">${payMoney(sum(rows, r => payNum(r.amount)))}</td>
      <td class="r">${payMoney(sum(rows, payCustRecv))}</td>
      <td class="r">${payMoney(sum(rows, payInsRecv))}</td>
      <td class="r">${payMoney(sum(rows, payTdsSum))}</td>
      <td class="r">${payMoney(sum(rows, payTcsSum))}</td>
      <td class="r">${payMoney(sum(rows, payCnApproved))}</td>
      <td class="r">${payMoney(sum(rows, payBal))}</td><td colspan="4"></td></tr>`
}

function payCsv(lines, name) {
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href)
}
function payDownload() {
  const rows = payFiltered()
  if (!rows.length) { show('There are no records to download', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [['Invoice No', 'Bill Date', 'Pipeline', 'Party', 'Amount', 'Customer', 'Insurance', 'TDS', 'TCS', 'Credit Note (Approved)', 'Credit Note (Pending)', 'Balance', 'Credit Days', 'Due Date', 'Status', 'Assigned To', 'Mode', 'Note', 'Receipt Nos'].map(q).join(',')]
  rows.forEach(r => lines.push([
    r.invoice_no || '', r.bill_date || '', payPipeName(r.pipeline_id), r.party, r.amount,
    payCustRecv(r), payInsRecv(r), payTdsSum(r), payTcsSum(r), payCnApproved(r), payCnPending(r),
    payBal(r), r.credit_days || '', r.due_date || '', payLabel[payState(r)], payUserName(r.assigned_to),
    r.mode || '', r.note || '', payEnt(r.id).map(e => e.receipt_no).filter(Boolean).join(' / ')
  ].map(q).join(',')))
  payCsv(lines, 'payments.csv')
}

// ================= FOLLOW-UP (max 7 days + CN follow-up routed to approver) =================
function payFuRows() {
  const f = document.getElementById('pay-fuMode').value
  const term = document.getElementById('pay-fuSearch').value.toLowerCase().trim()
  const out = []
  payScope().forEach(r => {
    if (!payIsAdmin() && r.assigned_to !== payMe) return
    const s = payState(r)
    if (f === 'pending' && !(s === 'pending' || s === 'partial')) return
    if (f === 'overdue' && s !== 'overdue') return
    if (f === 'paid' && s !== 'paid') return
    if (term && !((r.party || '') + ' ' + (r.invoice_no || '')).toLowerCase().includes(term)) return
    const list = payFus.filter(x => x.payment_id === r.id)
    list.forEach(x => {
      if (s === 'paid' && x.status === 'pending') return
      out.push({ r, f: x, s })
    })
    if (s !== 'paid' && !list.some(x => x.status === 'pending')) {
      out.push({ r, s, f: { id: null, fu_date: r.due_date || payToday(), note: null, status: 'pending', virtual: true } })
    }
  })
  const active = x => x.f.status === 'pending' && x.s !== 'paid'
  const A = out.filter(active).sort((a, b) => a.f.fu_date.localeCompare(b.f.fu_date))
  const B = out.filter(x => !active(x)).sort((a, b) => b.f.fu_date.localeCompare(a.f.fu_date))
  return A.concat(B)
}

function payRenderFollow() {
  const rows = payFuRows()
  const act = rows.filter(x => x.f.status === 'pending' && x.s !== 'paid')
  const late = act.filter(x => payDiff(x.f.fu_date) > 0).length
  const today = act.filter(x => payDiff(x.f.fu_date) === 0).length
  const upcoming = act.length - late - today

  const scopeMap = new Map(payScope().map(r => [r.id, r]))
  const myCnFus = payEntries.filter(e =>
    e.kind === 'credit_note' && e.cn_status === 'pending' &&
    scopeMap.has(e.payment_id) && e.approver_id === payMe && (!e.requested_by || e.requested_by !== payMe)
  )

  const cntEl = document.getElementById('pay-fuCount')
  if (cntEl) cntEl.textContent = `${rows.length} follow-ups`

  const body = document.getElementById('pay-followBody')
  const kpiHtml = `
    <div class="pay-stats pay-stats4" style="margin-bottom:16px">
      <div class="pay-stat bad clickable" onclick="document.getElementById('pay-fuMode').value='overdue';payRenderFollow()">
        <div class="pay-kpiTop"><span>Late / Overdue</span><i class="pay-ico">⏰</i></div>
        <b>${late}</b><small>Pending follow-ups late</small>
      </div>
      <div class="pay-stat warn clickable" onclick="document.getElementById('pay-fuMode').value='pending';payRenderFollow()">
        <div class="pay-kpiTop"><span>Due Today</span><i class="pay-ico">📅</i></div>
        <b>${today}</b><small>Follow-ups for today</small>
      </div>
      <div class="pay-stat clickable" onclick="document.getElementById('pay-fuMode').value='all';payRenderFollow()">
        <div class="pay-kpiTop"><span>Upcoming (≤ 7d)</span><i class="pay-ico">📞</i></div>
        <b>${upcoming}</b><small>Scheduled ahead</small>
      </div>
      <div class="pay-stat ok clickable" onclick="paySetView('cn')">
        <div class="pay-kpiTop"><span>CN For Your Approval</span><i class="pay-ico">📝</i></div>
        <b>${myCnFus.length}</b><small>${myCnFus.length ? 'Click to review in Credit Notes' : 'No CN pending for you'}</small>
      </div>
    </div>`

  const cnNoteHtml = myCnFus.length ? `
    <div class="card pay-cnBanner">
      <div class="pm-top" style="margin-bottom:10px">
        <div><b>Credit Note Follow-ups In Your Name (${myCnFus.length})</b>
        <br><small class="ins-sub">These Credit Notes were sent to you for approval.</small></div>
        <button class="btn small" onclick="paySetView('cn')">Open Credit Notes Tab →</button>
      </div>
      <div class="tableWrap"><table>
        <thead><tr><th>Party / Invoice</th><th>Receipt No</th><th class="r">CN Amount</th><th>Remark</th><th>From</th><th>Action</th></tr></thead>
        <tbody>${myCnFus.map(e => {
          const b = scopeMap.get(e.payment_id) || {}
          return `<tr>
            <td><b>${esc(b.party || '-')}</b><br><small class="ins-sub">${esc(b.invoice_no || '-')}</small></td>
            <td>${esc(e.receipt_no || '-')}</td>
            <td class="r"><b>${payMoney(e.amount)}</b></td>
            <td>${esc(e.remark || '-')}</td>
            <td>${esc(payUserName(e.requested_by) || '-')}</td>
            <td><div class="pay-acts">
              <button class="btn small" onclick="payCnDecide('${e.id}','approved')">Yes</button>
              <button class="btn small danger" onclick="payCnDecide('${e.id}','rejected')">No</button>
            </div></td>
          </tr>`
        }).join('')}</tbody>
      </table></div>
    </div>` : ''

  if (!rows.length) {
    body.innerHTML = kpiHtml + cnNoteHtml + '<div class="card"><div class="empty">No payment follow-ups.</div></div>'
    return
  }

  const isAdmin = payIsAdmin()
  body.innerHTML = kpiHtml + cnNoteHtml + `<div class="card" style="padding:0;overflow-x:auto"><table>
    <thead><tr><th>Follow-up Date</th><th>Party</th><th class="r">Balance</th><th>Due Date</th><th>Bill Status</th>${isAdmin ? '<th>Assigned To</th>' : ''}<th>Follow-up Note</th><th>Action</th></tr></thead>
    <tbody>${rows.map(({ r, f, s }) => {
      const active = f.status === 'pending' && s !== 'paid'
      let tag
      if (s === 'paid') tag = '<span class="pay-badge paid">Bill paid</span>'
      else if (f.status === 'done') tag = '<span class="pay-badge paid">Done</span>'
      else {
        const d = payDiff(f.fu_date)
        tag = d > 0 ? `<span class="pay-badge overdue">${d} day${d === 1 ? '' : 's'} late</span>`
          : d === 0 ? '<span class="pay-badge pending">Today</span>'
          : '<span class="pay-badge partial">Upcoming</span>'
      }
      const note = f.virtual ? '<small class="ins-sub">No follow-up scheduled</small>'
        : (f.note ? esc(f.note) : '-') + (f.outcome ? `<br><small class="ins-sub">Result: ${esc(f.outcome)}</small>` : '')
      return `<tr>
        <td>${payFmt(f.fu_date)}<br>${tag}</td>
        <td><b>${esc(r.party)}</b><br><small class="ins-sub">${esc(payPipeName(r.pipeline_id))}${r.invoice_no ? ' · ' + esc(r.invoice_no) : ''}</small></td>
        <td class="r"><b>${payMoney(payBal(r))}</b></td>
        <td>${payFmt(r.due_date)}</td>
        <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
        ${isAdmin ? `<td>${esc(payUserName(r.assigned_to) || '-')}</td>` : ''}
        <td>${note}</td>
        <td><div class="pay-acts">
          ${payCanEntry(r) && s !== 'paid' ? `<button class="btn small" onclick="payEntryOpen('${r.id}')">+ Entry</button>` : ''}
          ${payCanEntry(r) && active ? `<button class="btn small light" onclick="payFuOpen('${r.id}','${f.id || ''}')">Update</button>` : ''}
          <button class="btn small light" onclick="payHistory('${r.id}')">Ledger</button>
        </div></td></tr>`
    }).join('')}</tbody></table></div>`
}

function payFuOpen(pid, fid) {
  const r = payRows.find(x => x.id === pid); if (!r) return
  const f = fid ? payFus.find(x => x.id === fid) : null
  const today = payToday()
  const maxDate = payAddDays(today, 7)
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Follow-up: ${esc(r.party)}</h3>
    <p class="ins-note">Balance <b>${payMoney(payBal(r))}</b> · Due ${payFmt(r.due_date)}${f && f.note ? ' · Planned: ' + esc(f.note) : ''}</p>
    <label>What happened in this follow-up? *</label>
    <textarea id="fu-out" rows="3" placeholder="e.g. Customer promised to pay on Friday"></textarea>
    <label class="chk"><input type="checkbox" id="fu-nextchk" checked onchange="document.getElementById('fu-nextbox').style.display=this.checked?'':'none'"> Schedule the next follow-up</label>
    <div id="fu-nextbox" class="ins-grid2">
      <div><label>Next Follow-up Date * (Max 7 days: up to ${payFmt(maxDate)})</label>
        <input id="fu-date" type="date" min="${today}" max="${maxDate}" value="${payAddDays(today, 1)}"></div>
      <div><label>Note for the next follow-up</label><input id="fu-note" placeholder="Optional"></div>
    </div>
    <p class="ins-note">Follow-up cannot be scheduled for more than 7 days from today.</p>
    <button class="btn" onclick="payFuSave('${pid}','${fid || ''}')">Save</button>
    <button class="btn light" onclick="payModalClose()">Cancel</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}
async function payFuSave(pid, fid) {
  const r = payRows.find(x => x.id === pid); if (!r) return
  const out = payVal('fu-out')
  const next = document.getElementById('fu-nextchk').checked
  const nd = document.getElementById('fu-date').value
  const today = payToday()
  const maxDate = payAddDays(today, 7)
  if (!out) { showPopup('Incomplete form', 'Write what happened in this follow-up', true); return }
  if (next && !nd) { showPopup('Incomplete form', 'Choose the next follow-up date', true); return }
  if (next && (nd < today || nd > maxDate)) {
    showPopup('Invalid date', 'Follow-up cannot be created for more than 7 days from today.', true); return
  }
  const now = new Date().toISOString()
  const res = fid
    ? await db.from('pay_followups').update({ status: 'done', outcome: out, done_at: now }).eq('id', fid)
    : await db.from('pay_followups').insert([{ payment_id: pid, fu_date: r.due_date || today, status: 'done', outcome: out, done_at: now }])
  if (res.error) { showPopup('Could not save', res.error.message, true); return }
  if (next) {
    const r2 = await db.from('pay_followups').insert([{ payment_id: pid, fu_date: nd, note: payVal('fu-note') || null }])
    if (r2.error) { showPopup('Could not add the next follow-up', r2.error.message, true); return }
  }
  payModalClose()
  showPopup('Follow-up saved', next ? 'Next follow-up: ' + payFmt(nd) : '', false)
  payInit()
}

// ================= DEDICATED CREDIT NOTE SECTION =================
function payRenderCn() {
  const root = document.getElementById('pay-v-cn')
  if (!root) return
  const scopeMap = new Map(payScope().map(r => [r.id, r]))
  const allCn = payEntries
    .filter(e => e.kind === 'credit_note' && scopeMap.has(e.payment_id))
    .slice()

  const stOf = e => e.cn_status || 'approved'
  const isForMe = e => e.approver_id === payMe && (!e.requested_by || e.requested_by !== payMe)
  const forMePend = allCn.filter(e => stOf(e) === 'pending' && isForMe(e))
  const sentByMe = allCn.filter(e => e.requested_by === payMe)
  const appr = allCn.filter(e => stOf(e) === 'approved')
  const rej = allCn.filter(e => stOf(e) === 'rejected')
  const sumAmt = arr => arr.reduce((s, e) => s + payNum(e.amount), 0)

  const curFilter = payCnFilterVal
  const term = payCnSearchVal.toLowerCase().trim()

  const filtered = allCn.filter(e => {
    const st = stOf(e)
    if (curFilter === 'mine' && !(st === 'pending' && isForMe(e))) return false
    else if (curFilter === 'sent' && e.requested_by !== payMe) return false
    else if (['pending', 'approved', 'rejected'].includes(curFilter) && st !== curFilter) return false
    if (term) {
      const b = scopeMap.get(e.payment_id) || {}
      const hay = [b.party, b.invoice_no, e.receipt_no, e.remark, payUserName(e.requested_by), payUserName(e.approver_id), e.approved_by_name].join(' ').toLowerCase()
      if (!hay.includes(term)) return false
    }
    return true
  }).sort((a, b) => {
    const am = stOf(a) === 'pending' && isForMe(a) ? 0 : stOf(a) === 'pending' ? 1 : 2
    const bm = stOf(b) === 'pending' && isForMe(b) ? 0 : stOf(b) === 'pending' ? 1 : 2
    if (am !== bm) return am - bm
    return String(b.created_at || '').localeCompare(String(a.created_at || ''))
  })

  root.innerHTML = `
    <div class="pay-stats pay-stats4">
      <div class="pay-stat warn clickable ${curFilter === 'mine' ? 'active' : ''}" onclick="payCnFilterVal='mine';payRenderCn()">
        <div class="pay-kpiTop"><span>My CN Follow-ups</span><i class="pay-ico">🔔</i></div>
        <b>${payMoney(sumAmt(forMePend))}</b><small>${forMePend.length} waiting in your name</small>
      </div>
      <div class="pay-stat clickable ${curFilter === 'sent' ? 'active' : ''}" onclick="payCnFilterVal='sent';payRenderCn()">
        <div class="pay-kpiTop"><span>Requested By Me</span><i class="pay-ico">📤</i></div>
        <b>${payMoney(sumAmt(sentByMe))}</b><small>${sentByMe.length} sent by you</small>
      </div>
      <div class="pay-stat ok clickable ${curFilter === 'approved' ? 'active' : ''}" onclick="payCnFilterVal='approved';payRenderCn()">
        <div class="pay-kpiTop"><span>Approved</span><i class="pay-ico">✅</i></div>
        <b>${payMoney(sumAmt(appr))}</b><small>${appr.length} approved</small>
      </div>
      <div class="pay-stat bad clickable ${curFilter === 'rejected' ? 'active' : ''}" onclick="payCnFilterVal='rejected';payRenderCn()">
        <div class="pay-kpiTop"><span>Rejected</span><i class="pay-ico">❌</i></div>
        <b>${payMoney(sumAmt(rej))}</b><small>${rej.length} rejected</small>
      </div>
    </div>

    <div class="card pay-filters pay-cnFilters">
      <input id="pay-cnSearch" value="${esc(payCnSearchVal)}" placeholder="Search by party, invoice, receipt no, remark or approver..." oninput="payCnSearchVal=this.value;payRenderCn()">
      <select id="pay-cnFilter" onchange="payCnFilterVal=this.value;payRenderCn()">
        <option value="all" ${curFilter === 'all' ? 'selected' : ''}>All Credit Notes</option>
        <option value="mine" ${curFilter === 'mine' ? 'selected' : ''}>My Follow-ups (Mere Naam Ke)</option>
        <option value="pending" ${curFilter === 'pending' ? 'selected' : ''}>All Pending</option>
        <option value="sent" ${curFilter === 'sent' ? 'selected' : ''}>Requested By Me</option>
        <option value="approved" ${curFilter === 'approved' ? 'selected' : ''}>Approved</option>
        <option value="rejected" ${curFilter === 'rejected' ? 'selected' : ''}>Rejected</option>
      </select>
      <span class="ins-sub">${filtered.length} record${filtered.length === 1 ? '' : 's'}</span>
    </div>

    <div class="card pay-cnCard"><div class="tableWrap"><table>
      <thead><tr><th>Date</th><th>Bill / Party</th><th>Receipt No</th><th class="r">CN Amount</th><th>Remark</th><th>Requested By</th><th>Follow-up To</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>
        ${filtered.length ? filtered.map(e => {
          const b = scopeMap.get(e.payment_id) || {}
          const st = stOf(e)
          const mine = st === 'pending' && isForMe(e)
          const canApprove = st === 'pending' && (!e.requested_by || e.requested_by !== payMe) && (e.approver_id === payMe || payIsAdmin())
          let badge = ''
          if (st === 'approved') {
            badge = `<span class="pay-badge paid">Approved</span><br><small class="ins-sub">By ${esc(e.approved_by_name || payUserName(e.approved_by) || 'Approver')}${e.approved_at ? ' · ' + new Date(e.approved_at).toLocaleDateString('en-IN') : ''}</small>`
          } else if (st === 'rejected') {
            badge = `<span class="pay-badge overdue">Rejected</span><br><small class="ins-sub">By ${esc(e.approved_by_name || payUserName(e.approved_by) || 'Approver')}</small>`
          } else {
            badge = `<span class="pay-badge pending">${mine ? 'Pending Your Approval' : 'Pending Approval'}</span>`
          }
          const who = payUserName(e.approver_id) || '-'
          return `<tr>
            <td>${payFmt(e.entry_date)}</td>
            <td><b>${esc(b.party || '-')}</b><br><small class="ins-sub">${esc(b.invoice_no || '-')} · ${esc(payPipeName(b.pipeline_id))}</small></td>
            <td>${esc(e.receipt_no || '-')}</td>
            <td class="r"><b>${payMoney(e.amount)}</b></td>
            <td>${esc(e.remark || '-')}</td>
            <td>${esc(payUserName(e.requested_by) || '-')}</td>
            <td><span class="pay-who"><span class="pm-av pm-av-s">${esc(who.charAt(0).toUpperCase())}</span>${esc(who)}</span></td>
            <td>${badge}</td>
            <td><div class="pay-acts">
              ${canApprove ? `<button class="btn small" onclick="payCnDecide('${e.id}','approved')">Yes</button>
                <button class="btn small danger" onclick="payCnDecide('${e.id}','rejected')">No</button>` : ''}
              <button class="btn small light" onclick="payHistory('${e.payment_id}')">Ledger</button>
            </div></td>
          </tr>`
        }).join('') : '<tr><td colspan="9"><div class="empty" style="margin:8px">No Credit Notes found</div></td></tr>'}
      </tbody>
    </table></div></div>`
}

// ================= LEDGER ENTRY & CREDIT NOTE APPROVAL =================
function payEntryOpen(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  const others = payUsers.filter(u => u.id !== payMe)
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Entry: ${esc(r.party)}</h3>
    <p class="ins-note">Amount ${payMoney(r.amount)} · Balance <b>${payMoney(payBal(r))}</b>${payCnPending(r) ? ` · <span class="ins-amber">Pending CN: ${payMoney(payCnPending(r))}</span>` : ''}</p>
    <div class="ins-grid2">
      <div style="grid-column:1/-1"><label>Entry Type *</label>
        <input type="hidden" id="pe-kind" value="receipt">
        <div class="pay-chips">
          ${Object.keys(payKinds).map(k => `<button type="button" class="pay-chip ${k === 'receipt' ? 'active' : ''}" data-k="${k}" onclick="paySetKind('${k}')">${payKinds[k].label}</button>`).join('')}
        </div></div>
      <div><label>Amount (₹) *</label><input id="pe-amt" type="number" placeholder="0" value="${Math.max(payBal(r) - payCnPending(r), 0) || ''}"></div>
      <div><label>Date</label><input id="pe-date" type="date" value="${payToday()}"></div>
      <div id="pe-rnoBox"><label>Receipt Number *</label><input id="pe-rno" placeholder="Enter receipt number"></div>
      <div id="pe-modeBox"><label>Payment Mode</label>
        <select id="pe-mode"><option value="">-- Select --</option>${PAY_MODES.map(m => `<option>${m}</option>`).join('')}</select></div>
      <div id="pe-appBox" style="grid-column:1/-1;display:none"><label>Send Credit Note Follow-up / Approval To (Other Person) *</label>
        <select id="pe-approver"><option value="">-- Select Another Person --</option>
          ${others.map(u => `<option value="${u.id}">${esc(u.full_name || u.email)}</option>`).join('')}</select>
        ${others.length ? '' : '<small class="ins-red">No other users found. Create another user in Users tab for approval.</small>'}
      </div>
      <div id="pe-remarkBox" style="grid-column:1/-1"><label id="pe-remarkLbl">Remark</label><input id="pe-remark" placeholder="Enter remark"></div>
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
  const rc = payIsReceipt(k) // Sirf Customer & Insurance ke liye true
  document.getElementById('pe-rnoBox').style.display = rc ? '' : 'none'
  document.getElementById('pe-modeBox').style.display = rc ? '' : 'none'
  document.getElementById('pe-appBox').style.display = k === 'credit_note' ? '' : 'none'
  document.getElementById('pe-remarkBox').style.display = (rc || k === 'credit_note') ? '' : 'none'
  document.getElementById('pe-remarkLbl').textContent = k === 'credit_note' ? 'Remark *' : 'Remark'
}

async function payEntrySave(id) {
  const r = payRows.find(x => x.id === id)
  const kind = document.getElementById('pe-kind').value
  const amount = Number(document.getElementById('pe-amt').value)
  const rc = payIsReceipt(kind)
  const rno = rc ? payVal('pe-rno') : ''
  const remark = payVal('pe-remark')
  const avail = Math.max(payBal(r) - payCnPending(r), 0)

  if (!amount || amount <= 0) { showPopup('Incomplete form', 'Enter a valid amount', true); return }
  if (rc && !rno) { showPopup('Incomplete form', 'Enter the receipt number', true); return }
  if (amount > avail) {
    showPopup('Invalid amount', 'Amount exceeds available balance (' + payMoney(avail) + ')', true); return
  }

  const isCn = kind === 'credit_note'
  let approverId = null
  if (isCn) {
    if (!remark) { showPopup('Incomplete form', 'A remark is required for a Credit Note', true); return }
    approverId = document.getElementById('pe-approver').value
    if (!approverId) { showPopup('Approval required', 'Select another person to send Credit Note follow-up', true); return }
    if (approverId === payMe) { showPopup('Invalid approver', 'Credit Note must go to another person for approval', true); return }
  }

  const payload = {
    payment_id: id, kind, amount,
    receipt_no: rc ? rno : null,
    mode: rc ? (document.getElementById('pe-mode').value || null) : null,
    remark: (rc || isCn) ? (remark || null) : null,
    entry_date: document.getElementById('pe-date').value || payToday()
  }
  if (isCn) {
    payload.cn_status = 'pending'
    payload.requested_by = payMe
    payload.approver_id = approverId
  }

  const { error } = await db.from('pay_entries').insert([payload])
  if (error) {
    const dup = /duplicate|unique/i.test(error.message)
    showPopup('Could not save entry', dup ? 'This receipt number is already in use' : error.message, true); return
  }
  if (!isCn) await paySyncPaidStatus(id)
  payModalClose()
  showPopup(
    isCn ? 'Credit Note sent for approval' : (payKinds[kind].label + ' entry saved'),
    isCn ? `${payMoney(amount)} · Follow-up sent to ${payUserName(approverId) || 'approver'}` : `${rno ? rno + ' · ' : ''}${payMoney(amount)}`,
    false
  )
  payInit()
}
async function payCnDecide(eid, decision, pid) {
  const e = payEntries.find(x => x.id === eid)
  if (!e) return
  if (e.requested_by && e.requested_by === payMe) {
    showPopup('Not allowed', 'You cannot approve your own Credit Note request', true); return
  }
  if (e.approver_id && e.approver_id !== payMe && !payIsAdmin()) {
    showPopup('Not allowed', 'Only the assigned person can approve this Credit Note', true); return
  }
  const label = decision === 'approved' ? 'Yes (Approve)' : 'Reject'
  if (!confirm(`${label} Credit Note of ${payMoney(e.amount)}?`)) return
  const meName = payUserName(payMe) || 'User'
  const { data, error } = await db.from('pay_entries').update({
    cn_status: decision,
    approved_by: payMe,
    approved_by_name: meName,
    approved_at: new Date().toISOString()
  }).eq('id', eid).select()

  if (error) { showPopup('Error', error.message, true); return }
  if (!data || !data.length) {
    showPopup('Update blocked by Supabase', 'Please run the pay_entries UPDATE RLS policy SQL in Supabase.', true)
    return
  }
  if (decision === 'approved') await paySyncPaidStatus(e.payment_id)
  showPopup(decision === 'approved' ? 'Credit Note approved' : 'Credit Note rejected',
    `${payMoney(e.amount)} · By ${meName}`, false)
  await payInit()
  if (pid && document.getElementById('pay-modal').style.display === 'flex') payHistory(pid)
}

function payCnBadge(e, pid) {
  if (e.kind !== 'credit_note') return '-'
  const st = e.cn_status || 'approved'
  if (st === 'approved') {
    const who = e.approved_by_name || payUserName(e.approved_by) || 'Approver'
    return `<span class="pay-badge paid">Approved by ${esc(who)}</span>` +
      (e.approved_at ? `<br><small class="ins-sub">${new Date(e.approved_at).toLocaleDateString('en-IN')}</small>` : '')
  }
  if (st === 'rejected') {
    const who = e.approved_by_name || payUserName(e.approved_by) || 'Approver'
    return `<span class="pay-badge overdue">Rejected by ${esc(who)}</span>`
  }
  const canApprove = (!e.requested_by || e.requested_by !== payMe) && (e.approver_id === payMe || payIsAdmin())
  return `<span class="pay-badge pending">Pending (${esc(payUserName(e.approver_id) || 'Approver')})</span>` +
    (canApprove ? `<div style="margin-top:4px;display:flex;gap:4px">
      <button class="btn small" onclick="payCnDecide('${e.id}','approved','${pid || ''}')">Yes</button>
      <button class="btn small danger" onclick="payCnDecide('${e.id}','rejected','${pid || ''}')">No</button>
    </div>` : '')
}

function payHistory(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  const es = payEnt(id), isAdmin = payIsAdmin()
  const billPaid = payState(r) === 'paid'
  const fl = payFus.filter(x => x.payment_id === id).sort((a, b) => a.fu_date.localeCompare(b.fu_date))
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>${esc(r.party)} · Ledger <span class="pay-badge ${payState(r)}">${payLabel[payState(r)]}</span></h3>
    <p class="ins-note">Amount ${payMoney(r.amount)} · Customer ${payMoney(payCustRecv(r))} · Insurance ${payMoney(payInsRecv(r))} · TDS ${payMoney(payTdsSum(r))} · TCS ${payMoney(payTcsSum(r))} · CN ${payMoney(payCnApproved(r))} · <b>Balance ${payMoney(payBal(r))}</b></p>
    <h4>Entries</h4>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Date</th><th>Type</th><th>Receipt No</th><th>Amount</th><th>Mode</th><th>Remark</th><th>Approval</th>${isAdmin ? '<th></th>' : ''}</tr></thead>
      <tbody>
        ${payNum(r.received) > 0 ? `<tr><td>-</td><td>Opening received</td><td>-</td><td>${payMoney(r.received)}</td><td>-</td><td>Entered with the bill</td><td>-</td>${isAdmin ? '<td></td>' : ''}</tr>` : ''}
        ${es.length ? es.map(e => `<tr>
          <td>${payFmt(e.entry_date)}</td>
          <td>${esc(payKinds[e.kind] ? payKinds[e.kind].label : e.kind)}</td>
          <td>${esc(e.receipt_no || '-')}</td><td>${payMoney(e.amount)}</td>
          <td>${esc(e.mode || '-')}</td><td>${esc(e.remark || '-')}</td>
          <td>${payCnBadge(e, id)}</td>
          ${isAdmin ? `<td><button class="btn small danger" onclick="payEntryDelete('${e.id}','${id}')">Delete</button></td>` : ''}
        </tr>`).join('') : (payNum(r.received) > 0 ? '' : `<tr><td colspan="8">No entries</td></tr>`)}
      </tbody></table></div>
    <h4>Follow-ups</h4>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Date</th><th>Status</th><th>Note</th><th>Result</th></tr></thead>
      <tbody>${fl.length ? fl.map(x => {
        const badge = x.status === 'done'
          ? '<span class="pay-badge paid">Done</span>'
          : billPaid
            ? '<span class="pay-badge paid">Bill Paid</span>'
            : '<span class="pay-badge pending">Pending</span>'
        return `<tr><td>${payFmt(x.fu_date)}</td><td>${badge}</td><td>${esc(x.note || '-')}</td><td>${esc(x.outcome || '-')}</td></tr>`
      }).join('') : '<tr><td colspan="4">No follow-ups yet</td></tr>'}</tbody></table></div>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}
async function payEntryDelete(eid, pid) {
  if (!confirm('Delete this entry? The balance will increase again.')) return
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
    <thead><tr><th>${first}</th><th>Bills</th><th>Billed</th><th>Received</th><th>TDS/TCS/CN</th><th>Balance</th><th>Pending Overdue</th></tr></thead>
    <tbody>${groups.map(g => line(g.name, payAgg(g.list))).join('') || '<tr><td colspan="7">No data</td></tr>'}${line('Total', tot, true)}</tbody></table></div></div>`
}
function payRenderReport() {
  const { rows, byPipe, byUser } = payGroups()
  const t = payAgg(rows)
  const pct = t.billed ? Math.round((t.recv + t.adj) / t.billed * 100) : 0
  const buckets = [['1-30 days', 1, 30], ['31-60 days', 31, 60], ['61-90 days', 61, 90], ['90+ days', 91, 99999]]
  const od = rows.filter(r => payState(r) === 'overdue')
  const pendAll = rows.filter(r => payBal(r) > 0).sort((a, b) => payBal(b) - payBal(a))
  const age = buckets.map(([n, lo, hi]) => {
    const l = od.filter(r => { const d = payDiff(r.due_date); return d >= lo && d <= hi })
    return { n, c: l.length, b: l.reduce((s, r) => s + payBal(r), 0) }
  })
  const sum = (a, fn) => a.reduce((s, r) => s + fn(r), 0)
  document.getElementById('pay-reportBody').innerHTML = `
    <div class="pay-stats pay-stats4">
      <div class="pay-stat"><span>Total Billed</span><b>${payMoney(t.billed)}</b><small>${t.bills} bills</small></div>
      <div class="pay-stat ok"><span>Received</span><b>${payMoney(t.recv)}</b><small>${pct}% settled</small></div>
      <div class="pay-stat warn"><span>Total Pending</span><b>${payMoney(t.bal)}</b><small>TDS/TCS/CN ${payMoney(t.adj)}</small></div>
      <div class="pay-stat bad"><span>Pending Overdue Amount</span><b>${payMoney(t.od)}</b><small>${t.odN} overdue bills</small></div>
    </div>
    <div class="card pay-repCard">
      <h3>Pending Overdue &amp; Amount-wise Pending Breakdown</h3>
      <div class="tableWrap"><table>
        <thead><tr><th>Invoice / Party</th><th class="r">Total Amount</th><th class="r">Customer</th><th class="r">Insurance</th><th class="r">TDS / TCS</th><th class="r">Approved CN</th><th class="r">Pending CN</th><th class="r">Amount Pending</th><th>Status</th></tr></thead>
        <tbody>
          ${pendAll.length ? pendAll.map(r => {
            const s = payState(r), pCn = payCnPending(r)
            const cnApprovedRow = payEnt(r.id).filter(e => e.kind === 'credit_note' && (!e.cn_status || e.cn_status === 'approved'))
            const approvers = [...new Set(cnApprovedRow.map(e => e.approved_by_name || payUserName(e.approved_by)).filter(Boolean))]
            return `<tr>
              <td><b>${esc(r.party)}</b><br><small class="ins-sub">${esc(r.invoice_no || '-')} · ${esc(payPipeName(r.pipeline_id))} · Due ${payFmt(r.due_date)}</small></td>
              <td class="r">${payMoney(r.amount)}</td>
              <td class="r">${payMoney(payCustRecv(r))}</td>
              <td class="r">${payMoney(payInsRecv(r))}</td>
              <td class="r">${payMoney(payTdsSum(r) + payTcsSum(r))}</td>
              <td class="r">${payMoney(payCnApproved(r))}${approvers.length ? `<br><small class="ins-sub">By ${esc(approvers.join(', '))}</small>` : ''}</td>
              <td class="r">${pCn ? `<span class="ins-amber">${payMoney(pCn)}</span>` : '-'}</td>
              <td class="r"><b>${payMoney(payBal(r))}</b></td>
              <td><span class="pay-badge ${s}">${s === 'overdue' ? 'Pending Overdue' : payLabel[s]}</span></td>
            </tr>`
          }).join('') + `<tr class="pay-total">
            <td>Total (${pendAll.length})</td>
            <td class="r">${payMoney(sum(pendAll, r => payNum(r.amount)))}</td>
            <td class="r">${payMoney(sum(pendAll, payCustRecv))}</td>
            <td class="r">${payMoney(sum(pendAll, payInsRecv))}</td>
            <td class="r">${payMoney(sum(pendAll, r => payTdsSum(r) + payTcsSum(r)))}</td>
            <td class="r">${payMoney(sum(pendAll, payCnApproved))}</td>
            <td class="r">${payMoney(sum(pendAll, payCnPending))}</td>
            <td class="r">${payMoney(sum(pendAll, payBal))}</td>
            <td></td></tr>` : '<tr><td colspan="9">No pending bills</td></tr>'}
        </tbody>
      </table></div>
    </div>
    ${payRepTable('Pipeline-wise', 'Pipeline', byPipe)}
    ${payRepTable('User-wise (Assigned)', 'User', byUser)}
    <div class="card pay-repCard"><h3>Overdue Ageing</h3><div class="tableWrap"><table>
      <thead><tr><th>Past due</th><th>Bills</th><th>Pending Overdue</th></tr></thead>
      <tbody>${age.map(a => `<tr><td>${a.n}</td><td>${a.c}</td><td><b>${payMoney(a.b)}</b></td></tr>`).join('')}</tbody></table></div></div>`
}
function payReportDownload() {
  const { rows, byPipe, byUser } = payGroups()
  const pendAll = rows.filter(r => payBal(r) > 0)
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = []
  lines.push(['Pending Breakdown', 'Invoice', 'Total Amount', 'Customer', 'Insurance', 'TDS', 'TCS', 'Approved CN', 'Pending CN', 'Amount Pending', 'Status'].map(q).join(','))
  pendAll.forEach(r => lines.push([
    r.party, r.invoice_no || '', r.amount, payCustRecv(r), payInsRecv(r), payTdsSum(r), payTcsSum(r),
    payCnApproved(r), payCnPending(r), payBal(r), payState(r) === 'overdue' ? 'Pending Overdue' : payLabel[payState(r)]
  ].map(q).join(',')))
  lines.push('')
  const add = (title, groups) => {
    lines.push([title, 'Bills', 'Billed', 'Received', 'TDS/TCS/CN', 'Total Pending', 'Pending Overdue'].map(q).join(','))
    groups.forEach(g => { const a = payAgg(g.list); lines.push([g.name, a.bills, a.billed, a.recv, a.adj, a.bal, a.od].map(q).join(',')) })
    lines.push('')
  }
  add('Pipeline', byPipe); add('User', byUser)
  payCsv(lines, 'payment-report.csv')
}
