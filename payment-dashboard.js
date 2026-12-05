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

  // table header (11 columns, fits the screen)
  const table = document.getElementById('pay-list').closest('table')
  table.classList.remove('pay-wide')
  table.classList.add('pay-dash')
  table.querySelector('thead').innerHTML = `<tr>
    <th>Invoice</th><th>Party</th><th class="r">Amount</th><th class="r">Received</th><th class="r">TDS / TCS / CN</th>
    <th class="r">Balance</th><th>Due Date</th><th>Status</th><th>Assigned To</th><th>Mode &amp; Note</th><th>Action</th></tr>`

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) { list.innerHTML = '<tr><td colspan="11"><div class="empty" style="margin:8px">No payments found</div></td></tr>'; return }
  const isAdmin = payIsAdmin()

  list.innerHTML = rows.map(r => {
    const s = payState(r)
    const late = s === 'overdue' && r.due_date ? payDiff(r.due_date) : 0
    const who = payUserName(r.assigned_to)
    return `<tr>
      <td><b>${esc(r.invoice_no || '-')}</b><br><small class="ins-sub">${payFmt(r.bill_date)}</small></td>
      <td>${esc(r.party)}<br><small class="ins-sub">${esc(payPipeName(r.pipeline_id))}</small></td>
      <td class="r">${payMoney(r.amount)}</td>
      <td class="r">${payMoney(payRecv(r))}</td>
      <td class="r">${payMoney(payAdj(r))}</td>
      <td class="r"><b>${payMoney(payBal(r))}</b></td>
      <td>${payFmt(r.due_date)}<br><small class="${late ? 'ins-red' : 'ins-sub'}">${late ? late + ' day' + (late === 1 ? '' : 's') + ' late' : (r.credit_days ? r.credit_days + ' days credit' : '')}</small></td>
      <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
      <td>${who ? `<span class="pay-who"><span class="pm-av pm-av-s">${esc(who.charAt(0).toUpperCase())}</span>${esc(who)}</span>` : '<span class="ins-sub">Unassigned</span>'}</td>
      <td>${r.mode ? `<span class="pm-chip">${esc(r.mode)}</span>` : ''}${r.note ? `<div class="pay-note" title="${esc(r.note)}">${esc(r.note)}</div>` : (r.mode ? '' : '-')}</td>
      <td>${isAdmin ? `<div class="pay-acts"><button class="btn small light" onclick="payEdit('${r.id}')">Edit</button>
        <button class="btn small danger" onclick="payDelete('${r.id}')">Delete</button></div>` : '-'}</td>
    </tr>`
  }).join('') + `<tr class="pay-total"><td colspan="2">Total (${rows.length})</td>
      <td class="r">${payMoney(sum(rows, r => payNum(r.amount)))}</td><td class="r">${payMoney(sum(rows, payRecv))}</td>
      <td class="r">${payMoney(sum(rows, payAdj))}</td><td class="r">${payMoney(sum(rows, payBal))}</td><td colspan="5"></td></tr>`
}
