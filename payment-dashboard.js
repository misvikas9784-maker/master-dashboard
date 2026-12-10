// ================= PAYMENT: DASHBOARD LAYOUT (compact + Select All & Bulk Delete/Transfer) =================
// Loaded after payment.js and payment-settings.js.

const paySelectedIds = () => [...document.querySelectorAll('.pay-rowChk:checked')].map(c => c.value)

function payToggleAllBills(checked) {
  document.querySelectorAll('.pay-rowChk').forEach(c => { c.checked = checked })
  payBulkSync()
}

function payBulkClear() {
  const all = document.getElementById('pay-selAll')
  if (all) { all.checked = false; all.indeterminate = false }
  payToggleAllBills(false)
}

function payBulkSync() {
  const chks = [...document.querySelectorAll('.pay-rowChk')]
  const sel = chks.filter(c => c.checked)
  const all = document.getElementById('pay-selAll')
  if (all) {
    all.checked = chks.length > 0 && sel.length === chks.length
    all.indeterminate = sel.length > 0 && sel.length < chks.length
  }
  const bar = document.getElementById('pay-bulkBar')
  if (!bar) return
  if (!sel.length || !payIsAdmin()) { bar.style.display = 'none'; bar.innerHTML = ''; return }
  bar.style.display = 'flex'
  bar.innerHTML = `
    <div><b>${sel.length}</b> bill${sel.length === 1 ? '' : 's'} selected</div>
    <div class="pay-acts">
      <button type="button" class="btn small light" onclick="payBulkClear()">Clear</button>
      <button type="button" class="btn small light" onclick="payBulkTransferOpen()">⇄ Transfer (${sel.length})</button>
      <button type="button" class="btn small danger" onclick="payBulkDelete()">🗑️ Delete (${sel.length})</button>
    </div>`
}

async function payBulkDelete() {
  if (!payIsAdmin()) return
  const ids = paySelectedIds()
  if (!ids.length) return
  if (!confirm(`Delete ${ids.length} selected bill${ids.length === 1 ? '' : 's'}? Their entries and follow-ups will also be deleted.`)) return
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await db.from('pay_payments').delete().in('id', ids.slice(i, i + 100))
    if (error) { showPopup('Delete failed', error.message, true); return }
  }
  showPopup('Bills deleted', `${ids.length} bill${ids.length === 1 ? '' : 's'} deleted.`, false)
  payInit()
}

function payBulkTransferOpen() {
  if (!payIsAdmin()) return
  const ids = paySelectedIds()
  if (!ids.length) return
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>⇄ Bulk Transfer (${ids.length} Bill${ids.length === 1 ? '' : 's'})</h3>
    <p class="ins-note">Selected bills will be assigned to the chosen user / outlet.</p>
    <div class="ins-grid2">
      <div><label>Target Outlet / Pipeline</label>
        <select id="bt-pipe">
          <option value="keep">Keep in current pipeline</option>
          <option value="remove">Remove from pipeline (No pipeline)</option>
          ${payPipes.map(p => `<option value="${p.id}">Move to: ${esc(p.name)}</option>`).join('')}
        </select></div>
      <div><label>Transfer To User *</label>
        <select id="bt-user">${payUserOptions('', '-- Select User --')}</select></div>
    </div>
    <div class="pay-acts">
      <button class="btn" onclick="payBulkTransferSave()">Confirm Transfer</button>
      <button class="btn light" onclick="payModalClose()">Cancel</button>
    </div>`
  document.getElementById('pay-modal').style.display = 'flex'
}

async function payBulkTransferSave() {
  const ids = paySelectedIds()
  const pipe = document.getElementById('bt-pipe').value
  const uid = document.getElementById('bt-user').value || null
  if (!uid) { showPopup('Select user', 'Please choose a user to transfer bills to', true); return }
  const patch = { assigned_to: uid }
  if (pipe === 'remove') patch.pipeline_id = null
  else if (pipe !== 'keep') patch.pipeline_id = pipe
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await db.from('pay_payments').update(patch).in('id', ids.slice(i, i + 100))
    if (error) { showPopup('Transfer failed', error.message, true); return }
  }
  const pids = pipe === 'remove' ? []
    : pipe !== 'keep' ? [pipe]
    : [...new Set(payRows.filter(r => ids.includes(r.id)).map(r => r.pipeline_id).filter(Boolean))]
  if (pids.length) {
    await db.from('pay_pipeline_access')
      .upsert(pids.map(p => ({ pipeline_id: p, user_id: uid })), { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
  }
  if (typeof payEnsureModule === 'function') await payEnsureModule(uid)
  payModalClose()
  showPopup('Bulk transfer complete', `${ids.length} bill${ids.length === 1 ? '' : 's'} assigned to ${payUserName(uid) || 'user'}.`, false)
  payInit()
}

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

  const isAdmin = payIsAdmin()
  const filtersEl = document.querySelector('#pay-v-bills .pay-filters')
  let bar = document.getElementById('pay-bulkBar')
  if (!bar && filtersEl && filtersEl.parentNode) {
    bar = document.createElement('div')
    bar.id = 'pay-bulkBar'
    bar.className = 'card'
    bar.style.cssText = 'display:none;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 14px;margin-bottom:10px;border-left:4px solid var(--accent);'
    filtersEl.parentNode.insertBefore(bar, filtersEl)
  }

  const table = document.getElementById('pay-list').closest('table')
  table.classList.remove('pay-wide')
  table.classList.add('pay-dash')
  table.querySelector('thead').innerHTML = `<tr>
    ${isAdmin ? '<th style="width:28px;padding:10px 4px 10px 12px"><input type="checkbox" id="pay-selAll" title="Select all" onchange="payToggleAllBills(this.checked)"></th>' : ''}
    <th>Bill / Party</th><th class="r">Amount</th><th class="r">Customer</th><th class="r">Insurance</th>
    <th class="r">TDS</th><th class="r">TCS</th><th class="r">Credit Note</th><th class="r">Balance</th>
    <th>Due Date</th><th>Status</th><th>Assigned To</th><th>Action</th></tr>`

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) {
    if (bar) bar.style.display = 'none'
    list.innerHTML = `<tr><td colspan="${isAdmin ? 13 : 12}"><div class="empty" style="margin:8px">No payments found</div></td></tr>`
    return
  }

  list.innerHTML = rows.map(r => {
    const s = payState(r)
    const late = s === 'overdue' && r.due_date ? payDiff(r.due_date) : 0
    const who = payUserName(r.assigned_to)
    const pCn = payCnPending(r)
    const cnApprovedList = payEnt(r.id).filter(e => e.kind === 'credit_note' && (!e.cn_status || e.cn_status === 'approved'))
    const approvers = [...new Set(cnApprovedList.map(e => e.approved_by_name || payUserName(e.approved_by)).filter(Boolean))]
    return `<tr>
      ${isAdmin ? `<td style="width:28px;padding:10px 4px 10px 12px"><input type="checkbox" class="pay-rowChk" value="${r.id}" onchange="payBulkSync()"></td>` : ''}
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
        ${isAdmin ? `<button class="btn small light" onclick="payTransferBillOpen('${r.id}')" title="Transfer bill">⇄</button>
        <div class="pay-more">
          <button class="btn small light" type="button" onclick="payMoreToggle(this, event)">⋯</button>
          <div class="pay-menu">
            <button type="button" onclick="payTransferBillOpen('${r.id}')">Transfer</button>
            <button type="button" onclick="payEdit('${r.id}')">Edit</button>
            <button type="button" class="danger" onclick="payDelete('${r.id}')">Delete</button>
          </div>
        </div>` : ''}
      </div></td>
    </tr>`
  }).join('') + `<tr class="pay-total">${isAdmin ? '<td></td>' : ''}<td>Total (${rows.length})</td>
      <td class="r">${payMoney(sum(rows, r => payNum(r.amount)))}</td>
      <td class="r">${payMoney(sum(rows, payCustRecv))}</td>
      <td class="r">${payMoney(sum(rows, payInsRecv))}</td>
      <td class="r">${payMoney(sum(rows, payTdsSum))}</td>
      <td class="r">${payMoney(sum(rows, payTcsSum))}</td>
      <td class="r">${payMoney(sum(rows, payCnApproved))}</td>
      <td class="r">${payMoney(sum(rows, payBal))}</td><td colspan="4"></td></tr>`
  payBulkSync()
}
