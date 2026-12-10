// ================= PAYMENT: DASHBOARD LAYOUT (overrides payRenderBills from payment.js) =================
// Loaded after payment.js and payment-settings.js.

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
    kpi('paid', 'ok', '💰', 'Received', payMoney(got), pct + '% of billed collected',
        `<div class="pay-prog"><i style="width:${pct}%"></i></div>`) +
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
        ${isAdmin ? `<button class="btn small light" onclick="payTransferBillOpen('${r.id}')" title="Transfer bill">⇄ Transfer</button>
        <div class="pay-more">
          <button class="btn small light" type="button" onclick="payMoreToggle(this, event)">⋯</button>
          <div class="pay-menu">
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
