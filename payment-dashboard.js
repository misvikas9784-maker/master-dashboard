// ================= PAYMENT: DASHBOARD LAYOUT (clean compact single-line + separate columns + Select All & Bulk Delete/Transfer + Sticky Lock) =================
// Loaded after payment.js and payment-settings.js.

(function injectPayCompactStyles() {
  const old = document.getElementById('pay-dash-compact-css')
  if (old) old.remove()
  const st = document.createElement('style')
  st.id = 'pay-dash-compact-css'
  st.textContent = `
    #pay-bulkBar {
      display: none;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: nowrap;
      padding: 6px 12px !important;
      margin: 0 0 8px 0 !important;
      border-left: 4px solid var(--accent);
      min-height: 0;
      white-space: nowrap;
      font-size: 12.5px;
    }
    #pay-bulkBar .pay-acts {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: nowrap;
      margin: 0;
    }
    #pay-bulkBar .btn.small {
      padding: 4px 9px;
      font-size: 12px;
      line-height: 1.2;
      white-space: nowrap;
    }
    #pay-v-bills .pay-filters {
      padding: 8px 12px !important;
      margin-bottom: 8px !important;
      gap: 8px !important;
    }
    #pay-v-bills .pay-table-wrap {
      overflow: auto !important;
      max-height: calc(100vh - 250px);
      min-height: 260px;
      position: relative;
    }
    #pay-v-bills table.pay-dash {
      width: 100% !important;
      min-width: 0 !important;
      table-layout: auto !important;
      border-collapse: collapse !important;
    }
    #pay-v-bills table.pay-dash th,
    #pay-v-bills table.pay-dash td {
      box-sizing: border-box !important;
      width: auto !important;
      padding: 7px 10px !important;
      vertical-align: middle !important;
      white-space: nowrap !important;
      font-size: 12.5px !important;
      line-height: 1.3 !important;
    }
    #pay-v-bills table.pay-dash thead th {
      position: sticky !important;
      top: 0 !important;
      z-index: 5 !important;
      background: #f4f7f6 !important;
      box-shadow: inset 0 -1px 0 #dce5e3;
      font-size: 11px !important;
      letter-spacing: 0.03em;
      padding: 8px 10px !important;
    }
    #pay-v-bills table.pay-dash tbody tr:not(.pay-total) td {
      background: #ffffff;
    }
    #pay-v-bills table.pay-dash tbody tr:not(.pay-total):hover td {
      background: #f6faf9 !important;
    }
    #pay-v-bills table.pay-dash .pay-stick-1 {
      position: sticky !important;
      left: 0 !important;
      z-index: 3 !important;
    }
    #pay-v-bills table.pay-dash .pay-stick-2 {
      position: sticky !important;
      left: var(--pay-chk-w, 32px) !important;
      z-index: 3 !important;
    }
    #pay-v-bills table.pay-dash tbody td.pay-stick-1,
    #pay-v-bills table.pay-dash tbody td.pay-stick-2 {
      background: #ffffff !important;
    }
    #pay-v-bills table.pay-dash tbody tr:not(.pay-total):hover td.pay-stick-1,
    #pay-v-bills table.pay-dash tbody tr:not(.pay-total):hover td.pay-stick-2 {
      background: #f6faf9 !important;
    }
    #pay-v-bills table.pay-dash .pay-stick-edge {
      box-shadow: inset -1px 0 0 #e2e8f0, 2px 0 6px -2px rgba(15, 23, 42, 0.08);
    }
    #pay-v-bills table.pay-dash thead th.pay-stick-1,
    #pay-v-bills table.pay-dash thead th.pay-stick-2 {
      z-index: 7 !important;
      background: #f4f7f6 !important;
    }
    #pay-v-bills table.pay-dash thead th.pay-stick-edge {
      box-shadow: inset 0 -1px 0 #dce5e3, inset -1px 0 0 #e2e8f0, 2px 0 6px -2px rgba(15, 23, 42, 0.08);
    }
    #pay-v-bills table.pay-dash tbody tr.pay-total td {
      position: sticky !important;
      bottom: 0 !important;
      z-index: 4 !important;
      background: #f4f7f6 !important;
      box-shadow: inset 0 1px 0 #dce5e3;
    }
    #pay-v-bills table.pay-dash th:not(.r):not(.pay-chkCol),
    #pay-v-bills table.pay-dash td:not(.r):not(.pay-chkCol) {
      text-align: left !important;
    }
    #pay-v-bills table.pay-dash th.r,
    #pay-v-bills table.pay-dash td.r {
      text-align: right !important;
    }
    #pay-v-bills table.pay-dash th.pay-chkCol,
    #pay-v-bills table.pay-dash td.pay-chkCol {
      width: 32px !important;
      min-width: 32px !important;
      max-width: 32px !important;
      padding: 6px 4px 6px 10px !important;
      text-align: center !important;
    }
    #pay-v-bills table.pay-dash th.pay-chkCol::before,
    #pay-v-bills table.pay-dash th.pay-chkCol::after,
    #pay-v-bills table.pay-dash td.pay-chkCol::before,
    #pay-v-bills table.pay-dash td.pay-chkCol::after {
      content: none !important;
      display: none !important;
    }
    #pay-v-bills table.pay-dash .pay-chkCol input[type="checkbox"] {
      width: 15px !important;
      height: 15px !important;
      min-width: 15px !important;
      max-width: 15px !important;
      margin: 0 !important;
      padding: 0 !important;
      display: block !important;
      cursor: pointer;
    }
    #pay-v-bills table.pay-dash small,
    #pay-v-bills table.pay-dash .ins-sub,
    #pay-v-bills table.pay-dash .ins-red,
    #pay-v-bills table.pay-dash .ins-amber {
      display: inline !important;
      white-space: nowrap !important;
    }
    #pay-v-bills table.pay-dash .pay-ell {
      display: inline-block;
      max-width: 190px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      vertical-align: middle;
    }
    #pay-v-bills table.pay-dash .pay-ell-sm {
      display: inline-block;
      max-width: 130px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      vertical-align: middle;
    }
    #pay-v-bills table.pay-dash .pay-who {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
    }
    #pay-v-bills table.pay-dash .pay-acts {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-wrap: nowrap;
      white-space: nowrap;
    }
    #pay-v-bills table.pay-dash .pay-acts .btn.small {
      padding: 3px 7px;
      font-size: 11.5px;
      line-height: 1.2;
    }
  `
  document.head.appendChild(st)
})()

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
    filtersEl.parentNode.insertBefore(bar, filtersEl)
  }

  const table = document.getElementById('pay-list').closest('table')
  table.querySelectorAll('colgroup').forEach(c => c.remove())
  table.classList.remove('pay-wide')
  table.classList.add('pay-dash')
  table.style.setProperty('table-layout', 'auto', 'important')
  table.style.setProperty('width', '100%', 'important')
  table.style.setProperty('min-width', '0', 'important')
  if (table.parentElement) {
    table.parentElement.classList.add('pay-table-wrap')
    table.parentElement.style.overflow = 'auto'
  }

  const chkCellStyle = 'width:32px!important;min-width:32px!important;max-width:32px!important;padding:6px 4px 6px 10px!important;text-align:center!important;'
  const partyStickCls = isAdmin ? 'pay-stick-2 pay-stick-edge' : 'pay-stick-1 pay-stick-edge'

  table.querySelector('thead').innerHTML = `<tr>
    ${isAdmin ? `<th class="pay-chkCol pay-stick-1" style="${chkCellStyle}"><div style="width:15px;height:15px;margin:0 auto;display:flex;align-items:center;justify-content:center;"><input type="checkbox" id="pay-selAll" title="Select all" onchange="payToggleAllBills(this.checked)"></div></th>` : ''}
    <th class="${partyStickCls}">Party</th><th>Bill No</th><th>Bill Date</th><th>Outlet / Pipeline</th>
    <th class="r">Amount</th><th class="r">Customer</th><th class="r">Insurance</th>
    <th class="r">TDS</th><th class="r">TCS</th><th class="r">Credit Note</th><th class="r">Balance</th>
    <th>Due Date</th><th>Status</th><th>Assigned To</th><th>Action</th></tr>`

  if (isAdmin) {
    const chkTh = table.querySelector('thead th.pay-chkCol')
    if (chkTh) table.style.setProperty('--pay-chk-w', chkTh.offsetWidth + 'px')
  }

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) {
    if (bar) bar.style.display = 'none'
    list.innerHTML = `<tr><td colspan="${isAdmin ? 16 : 15}"><div class="empty" style="margin:8px">No payments found</div></td></tr>`
    return
  }

  list.innerHTML = rows.map(r => {
    const s = payState(r)
    const late = s === 'overdue' && r.due_date ? payDiff(r.due_date) : 0
    const who = payUserName(r.assigned_to)
    const pipeName = payPipeName(r.pipeline_id) || '-'
    const pCn = payCnPending(r)
    const cnList = payEnt(r.id).filter(e => e.kind === 'credit_note')
    const cnApprovedList = cnList.filter(e => !e.cn_status || e.cn_status === 'approved')
    const cnPendingList = cnList.filter(e => e.cn_status === 'pending')
    const approvers = [...new Set(cnApprovedList.map(e => e.approved_by_name || payUserName(e.approved_by) || payUserName(e.approver_id)).filter(Boolean))]
    const pendNames = [...new Set(cnPendingList.map(e => payUserName(e.approver_id) || payUserName(e.requested_by)).filter(Boolean))]
    return `<tr>
      ${isAdmin ? `<td class="pay-chkCol pay-stick-1" style="${chkCellStyle}"><div style="width:15px;height:15px;margin:0 auto;display:flex;align-items:center;justify-content:center;"><input type="checkbox" class="pay-rowChk" value="${r.id}" onchange="payBulkSync()"></div></td>` : ''}
      <td class="${partyStickCls}" title="${esc(r.party)}"><b class="pay-ell">${esc(r.party)}</b></td>
      <td>${esc(r.invoice_no || '-')}</td>
      <td>${payFmt(r.bill_date)}</td>
      <td title="${esc(pipeName)}"><span class="pay-ell-sm ins-sub">${esc(pipeName)}</span></td>
      <td class="r">${payMoney(r.amount)}</td>
      <td class="r">${payMoney(payCustRecv(r))}</td>
      <td class="r">${payMoney(payInsRecv(r))}</td>
      <td class="r">${payMoney(payTdsSum(r))}</td>
      <td class="r">${payMoney(payTcsSum(r))}</td>
      <td class="r">${payMoney(payCnApproved(r))}${approvers.length ? ` <small class="ins-sub">(${esc(approvers.join(', '))})</small>` : ''}${pCn ? ` <small class="ins-amber">+${payMoney(pCn)}${pendNames.length ? ' (' + esc(pendNames.join(', ')) + ')' : ''}</small>` : ''}</td>
      <td class="r"><b>${payMoney(payBal(r))}</b></td>
      <td>${payFmt(r.due_date)}${late ? ` <small class="ins-red">(${late}d late)</small>` : (r.credit_days ? ` <small class="ins-sub">(${r.credit_days}d)</small>` : '')}</td>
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
  }).join('') + `<tr class="pay-total"><td colspan="${isAdmin ? 5 : 4}"><b>Total (${rows.length})</b></td>
      <td class="r">${payMoney(sum(rows, r => payNum(r.amount)))}</td>
      <td class="r">${payMoney(sum(rows, payCustRecv))}</td>
      <td class="r">${payMoney(sum(rows, payInsRecv))}</td>
      <td class="r">${payMoney(sum(rows, payTdsSum))}</td>
      <td class="r">${payMoney(sum(rows, payTcsSum))}</td>
      <td class="r">${payMoney(sum(rows, payCnApproved))}</td>
      <td class="r">${payMoney(sum(rows, payBal))}</td><td colspan="4"></td></tr>`
  payBulkSync()
}
