// ================= PAYMENT TRACKER =================
// Naam "pay" se, HTML id "pay-" se, table "pay_" se.

let payRows = []
let payEditId = null

appInit.push(() => payInit())
sectionReset.push(() => payToggle(false))

async function payInit() {
  const { data, error } = await db.from('pay_payments')
    .select('*').order('created_at', { ascending: false })
  if (error) {
    document.getElementById('pay-list').innerHTML =
      '<tr><td colspan="7">Error: ' + esc(error.message) + '</td></tr>'
    return
  }
  payRows = data
  payRender()
}

function payIsOverdue(r) {
  if (r.status === 'paid' || !r.due_date) return false
  const today = new Date().toISOString().slice(0, 10)
  return r.due_date < today
}

function payMoney(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN')
}

function payToggle(open) {
  const box = document.getElementById('pay-formBox')
  const want = open === undefined ? box.style.display !== 'block' : open
  box.style.display = want ? 'block' : 'none'
  if (want && !payEditId) payClearForm()
  if (!want) payEditId = null
}

function payClearForm() {
  document.getElementById('pay-formTitle').textContent = 'New Payment'
  ;['pay-party', 'pay-amount', 'pay-due', 'pay-note'].forEach(id => document.getElementById(id).value = '')
  document.getElementById('pay-status').value = 'pending'
  document.getElementById('pay-mode').value = ''
}

function payEdit(id) {
  const r = payRows.find(x => x.id === id)
  if (!r) return
  payEditId = id
  document.getElementById('pay-formTitle').textContent = 'Payment Edit Karein'
  document.getElementById('pay-party').value = r.party || ''
  document.getElementById('pay-amount').value = r.amount || ''
  document.getElementById('pay-due').value = r.due_date || ''
  document.getElementById('pay-status').value = r.status || 'pending'
  document.getElementById('pay-mode').value = r.mode || ''
  document.getElementById('pay-note').value = r.note || ''
  document.getElementById('pay-formBox').style.display = 'block'
  window.scrollTo(0, 0)
}

async function paySave() {
  const party = document.getElementById('pay-party').value.trim()
  const amount = Number(document.getElementById('pay-amount').value)
  if (!party || !amount) { showPopup('Adhura form', 'Party ka naam aur amount likhein', true); return }

  const status = document.getElementById('pay-status').value
  const row = {
    party,
    amount,
    due_date: document.getElementById('pay-due').value || null,
    status,
    mode: document.getElementById('pay-mode').value || null,
    note: document.getElementById('pay-note').value.trim() || null,
    paid_on: status === 'paid' ? new Date().toISOString().slice(0, 10) : null
  }

  const q = payEditId
    ? db.from('pay_payments').update(row).eq('id', payEditId)
    : db.from('pay_payments').insert([row])
  const { error } = await q
  if (error) { showPopup('Save nahi hua', error.message, true); return }

  const wasEdit = !!payEditId
  payEditId = null
  payToggle(false)
  showPopup(wasEdit ? 'Payment update ho gaya' : 'Payment save ho gaya', party + ' · ' + payMoney(amount), false)
  payInit()
}

async function payMarkPaid(id) {
  const { error } = await db.from('pay_payments')
    .update({ status: 'paid', paid_on: new Date().toISOString().slice(0, 10) }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

async function payDelete(id) {
  if (!confirm('Ye payment record delete karna hai?')) return
  const { error } = await db.from('pay_payments').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

function payFiltered() {
  const term = document.getElementById('pay-search').value.toLowerCase().trim()
  const f = document.getElementById('pay-filter').value
  return payRows.filter(r => {
    if (term && !((r.party || '') + ' ' + (r.note || '')).toLowerCase().includes(term)) return false
    if (f === 'pending') return r.status !== 'paid'
    if (f === 'paid') return r.status === 'paid'
    if (f === 'overdue') return payIsOverdue(r)
    return true
  })
}

function payRender() {
  // Summary cards (sab records par)
  const pending = payRows.filter(r => r.status !== 'paid')
  const paid = payRows.filter(r => r.status === 'paid')
  const overdue = payRows.filter(payIsOverdue)
  const sum = a => a.reduce((s, r) => s + Number(r.amount || 0), 0)
  document.getElementById('pay-stats').innerHTML = `
    <div class="pay-stat"><span>Total Pending</span><b>${payMoney(sum(pending))}</b><small>${pending.length} records</small></div>
    <div class="pay-stat ok"><span>Total Paid</span><b>${payMoney(sum(paid))}</b><small>${paid.length} records</small></div>
    <div class="pay-stat bad"><span>Overdue</span><b>${payMoney(sum(overdue))}</b><small>${overdue.length} records</small></div>`

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) { list.innerHTML = '<tr><td colspan="7">No Payment Details</td></tr>'; return }
  list.innerHTML = rows.map(r => {
    const od = payIsOverdue(r)
    const label = r.status === 'paid' ? 'Paid' : (od ? 'Overdue' : 'Pending')
    const cls = r.status === 'paid' ? 'paid' : (od ? 'overdue' : 'pending')
    return `
    <tr>
      <td>${esc(r.party)}${r.invoice_no ? `<br><small class="ins-sub">${esc(r.invoice_no)}</small>` : ''}</td>
      <td>${payMoney(r.amount)}</td>
      <td>${r.due_date ? new Date(r.due_date).toLocaleDateString('en-IN') : '-'}</td>
      <td><span class="pay-badge ${cls}">${label}</span></td>
      <td>${esc(r.mode || '-')}</td>
      <td>${esc(r.note || '-')}</td>
                  <td>
        ${myRole === 'admin' ? `
          ${r.status !== 'paid' ? `<button class="btn small" onclick="payMarkPaid('${r.id}')">Mark Paid</button>` : ''}
          <button class="btn small light" onclick="payEdit('${r.id}')">Edit</button>
          <button class="btn small danger" onclick="payDelete('${r.id}')">Delete</button>
        ` : '<small class="ins-sub">View only</small>'}
      </td>
    </tr>`
  }).join('')
}

function payDownload() {
  const rows = payFiltered()
  if (!rows.length) { show('Not Download', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [['Party', 'Amount', 'Due Date', 'Status', 'Mode', 'Paid On', 'Note'].map(q).join(',')]
  rows.forEach(r => lines.push([
    r.party, r.amount, r.due_date || '', r.status, r.mode || '', r.paid_on || '', r.note || ''
  ].map(q).join(',')))
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'payments.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}
