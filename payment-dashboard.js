// ================= PAYMENT: DASHBOARD LAYOUT (Compact + Bulk + Sticky Lock + Per-Pipeline Card/Column Customization) =================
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
    #pay-stats.pay-stats-dyn {
      grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)) !important;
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
    .pay-cfgSec {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--accent, #0f766e);
      margin: 12px 0 6px;
    }
    .pay-cfgGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 6px;
    }
    .pay-cfgItem {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 7px 9px;
      border: 1px solid #e2e8f0;
      border-radius: 7px;
      font-size: 12.5px;
      cursor: pointer;
      background: #f8fafc;
    }
    .pay-cfgItem input {
      width: 15px !important;
      height: 15px !important;
      margin: 0 !important;
      cursor: pointer;
    }
  `
  document.head.appendChild(st)
})()

// ---------- Per-Pipeline Card & Column Config (Default: Customer, TDS, TCS, Credit Note — NO Insurance) ----------
const PAY_DEF_CFG = {
  cards: { total: true, received: true, pending: true, overdue: true, customer: false, insurance: false, tds_tcs: false, credit_note: false },
  kinds: { receipt: true, insurance_receipt: false, tds: true, tcs: true, credit_note: true },
  cols: { invoice_no: true, bill_date: true, pipeline: true, due_date: true, assigned_to: true }
}

function payMergeCfg(raw) {
  let obj = raw
  if (typeof obj === 'string') { try { obj = JSON.parse(obj) } catch (_) { obj = {} } }
  if (!obj || typeof obj !== 'object') obj = {}
  return {
    cards: Object.assign({}, PAY_DEF_CFG.cards, obj.cards || {}),
    kinds: Object.assign({}, PAY_DEF_CFG.kinds, obj.kinds || {}),
    cols: Object.assign({}, PAY_DEF_CFG.cols, obj.cols || {})
  }
}

function payPipeCfg(pid) {
  if (!pid || pid === 'all') return payMergeCfg({})
  const p = payPipes.find(x => x.id === pid)
  if (p && p.config && Object.keys(p.config).length) return payMergeCfg(p.config)
  try {
    const loc = localStorage.getItem('pay_pipe_cfg_' + pid)
    if (loc) return payMergeCfg(loc)
  } catch (_) {}
  return payMergeCfg({})
}

function payAllPipeCfg() {
  const vis = typeof payVisiblePipes === 'function' ? payVisiblePipes() : payPipes
  if (!vis.length) return payMergeCfg({})
  const out = { cards: {}, kinds: {}, cols: {} }
  const cfgs = vis.map(p => payPipeCfg(p.id))
  Object.keys(PAY_DEF_CFG.cards).forEach(k => { out.cards[k] = cfgs.some(c => c.cards[k]) })
  Object.keys(PAY_DEF_CFG.kinds).forEach(k => { out.kinds[k] = cfgs.some(c => c.kinds[k]) })
  Object.keys(PAY_DEF_CFG.cols).forEach(k => { out.cols[k] = cfgs.some(c => c.cols[k]) })
  return out
}

// Wrap payEntryOpen & payHistory so disabled entry types (e.g. Insurance) stay hidden there too
if (typeof window.payEntryOpen === 'function' && !window.payEntryOpen._payCfgWrapped) {
  const _origEntryOpen = window.payEntryOpen
  window.payEntryOpen = function(id) {
    _origEntryOpen(id)
    const r = payRows.find(x => x.id === id)
    if (!r) return
    const cfg = payPipeCfg(r.pipeline_id)
    const allowed = Object.keys(payKinds).filter(k => cfg.kinds[k])
    document.querySelectorAll('#pay-modalBody .pay-chip').forEach(btn => {
      if (!cfg.kinds[btn.dataset.k]) btn.style.display = 'none'
    })
    const curK = document.getElementById('pe-kind') ? document.getElementById('pe-kind').value : 'receipt'
    if (!cfg.kinds[curK] && allowed.length && typeof paySetKind === 'function') {
      paySetKind(allowed[0])
    }
  }
  window.payEntryOpen._payCfgWrapped = true
}

if (typeof window.payHistory === 'function' && !window.payHistory._payCfgWrapped) {
  const _origHistory = window.payHistory
  window.payHistory = function(id) {
    _origHistory(id)
    const r = payRows.find(x => x.id === id)
    if (!r) return
    const cfg = payPipeCfg(r.pipeline_id)
    const noteEl = document.querySelector('#pay-modalBody .ins-note')
    if (noteEl) {
      const parts = [`Amount ${payMoney(r.amount)}`]
      if (cfg.kinds.receipt) parts.push(`Customer ${payMoney(payCustRecv(r))}`)
      if (cfg.kinds.insurance_receipt) parts.push(`Insurance ${payMoney(payInsRecv(r))}`)
      if (cfg.kinds.tds) parts.push(`TDS ${payMoney(payTdsSum(r))}`)
      if (cfg.kinds.tcs) parts.push(`TCS ${payMoney(payTcsSum(r))}`)
      if (cfg.kinds.credit_note) parts.push(`CN ${payMoney(payCnApproved(r))}`)
      parts.push(`<b>Balance ${payMoney(payBal(r))}</b>`)
      noteEl.innerHTML = parts.join(' · ')
    }
  }
  window.payHistory._payCfgWrapped = true
}

// ---------- Customize Modal (Admin) ----------
function payCfgOpen() {
  if (!payIsAdmin()) return
  if (!payPipes.length) {
    showPopup('No pipeline found', 'Pehle Settings me jaakar ek Pipeline banayein.', true)
    return
  }
  const defPid = (payPipe !== 'all' && payPipes.some(p => p.id === payPipe)) ? payPipe : payPipes[0].id
  const chk = (grp, k, lbl) => `<label class="pay-cfgItem"><input type="checkbox" class="pay-cfgChk" data-grp="${grp}" data-k="${k}"><span>${lbl}</span></label>`
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>⚙️ Customize Cards &amp; Columns (Pipeline-wise)</h3>
    <p class="ins-note">Har pipeline ke liye alag choose karein ki kaunse KPI Cards, Columns aur Entry options dikhne chahiye.</p>
    <div>
      <label>Select Pipeline</label>
      <select id="pcfg-pipe" onchange="payCfgFill(this.value)">
        ${payPipes.map(p => `<option value="${p.id}" ${p.id === defPid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
    </div>
    <div class="pay-cfgSec">KPI Cards (Top Summary)</div>
    <div class="pay-cfgGrid">
      ${chk('cards', 'total', '🧾 Total Billed')}
      ${chk('cards', 'received', '💰 Received')}
      ${chk('cards', 'pending', '⏳ Pending')}
      ${chk('cards', 'overdue', '⚠️ Overdue')}
      ${chk('cards', 'customer', '👤 Customer Received')}
      ${chk('cards', 'insurance', '🏥 Insurance Received')}
      ${chk('cards', 'tds_tcs', '📄 TDS + TCS')}
      ${chk('cards', 'credit_note', '📝 Credit Note')}
    </div>
    <div class="pay-cfgSec">Payment Columns &amp; Entry Types</div>
    <div class="pay-cfgGrid">
      ${chk('kinds', 'receipt', 'Customer')}
      ${chk('kinds', 'insurance_receipt', 'Insurance')}
      ${chk('kinds', 'tds', 'TDS')}
      ${chk('kinds', 'tcs', 'TCS')}
      ${chk('kinds', 'credit_note', 'Credit Note')}
    </div>
    <div class="pay-cfgSec">Bill Info Columns</div>
    <div class="pay-cfgGrid">
      ${chk('cols', 'invoice_no', 'Bill No')}
      ${chk('cols', 'bill_date', 'Bill Date')}
      ${chk('cols', 'pipeline', 'Outlet / Pipeline')}
      ${chk('cols', 'due_date', 'Due Date')}
      ${chk('cols', 'assigned_to', 'Assigned To')}
    </div>
    <div class="pay-acts" style="margin-top:14px">
      <button type="button" class="btn" onclick="payCfgSave()">Save Settings</button>
      <button type="button" class="btn light" onclick="payModalClose()">Cancel</button>
    </div>`
  document.getElementById('pay-modal').style.display = 'flex'
  payCfgFill(defPid)
}

function payCfgFill(pid) {
  const cfg = payPipeCfg(pid)
  document.querySelectorAll('#pay-modalBody .pay-cfgChk').forEach(el => {
    const grp = el.dataset.grp, k = el.dataset.k
    el.checked = !!(cfg[grp] && cfg[grp][k])
  })
}

async function payCfgSave() {
  const pid = document.getElementById('pcfg-pipe').value
  if (!pid) return
  const cfg = { cards: {}, kinds: {}, cols: {} }
  document.querySelectorAll('#pay-modalBody .pay-cfgChk').forEach(el => {
    cfg[el.dataset.grp][el.dataset.k] = !!el.checked
  })
  if (!Object.values(cfg.kinds).some(Boolean)) {
    showPopup('Select at least 1 entry type', 'Kam se kam ek payment type (jaise Customer) ON rakhein.', true)
    return
  }
  try { localStorage.setItem('pay_pipe_cfg_' + pid, JSON.stringify(cfg)) } catch (_) {}
  const p = payPipes.find(x => x.id === pid)
  if (p) p.config = cfg

  const { error } = await db.from('pay_pipelines').update({ config: cfg }).eq('id', pid)
  payModalClose()
  if (error) {
    showPopup('Saved locally only', 'Database me save karne ke liye Supabase me SQL chalayein: alter table pay_pipelines add column if not exists config jsonb;', true)
  } else {
    showPopup('Settings saved', `${payPipeName(pid)} ka layout update ho gaya.`, false)
  }
  payRender()
}

// ---------- Bulk Selection / Delete / Transfer ----------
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

// ---------- Render Bills ----------
function payRenderBills() {
  const all = payScope()
  const sum = (a, fn) => a.reduce((s, r) => s + fn(r), 0)
  const cur = document.getElementById('pay-filter').value
  const cfg = (typeof payPipe !== 'undefined' && payPipe === 'all') ? payAllPipeCfg() : payPipeCfg(typeof payPipe !== 'undefined' ? payPipe : 'all')

  const pend = all.filter(r => ['pending', 'partial'].includes(payState(r)))
  const od = all.filter(r => payState(r) === 'overdue')
  const billed = sum(all, r => payNum(r.amount)), got = sum(all, payRecv)
  const pct = billed ? Math.min(100, Math.round(got / billed * 100)) : 0

  const kpi = (f, cls, ico, title, big, small, extra) => `
    <div class="pay-stat clickable ${cls} ${cur === f ? 'active' : ''}" onclick="payCard('${f}')">
      <div class="pay-kpiTop"><span>${title}</span><i class="pay-ico">${ico}</i></div>
      <b>${big}</b><small>${small}</small>${extra || ''}
    </div>`

  const cardsHtml = []
  if (cfg.cards.total) cardsHtml.push(kpi('all', '', '🧾', 'Total Billed', payMoney(billed), all.length + ' bills'))
  if (cfg.cards.received) cardsHtml.push(kpi('paid', 'ok', '💰', 'Received', payMoney(got), pct + '% of billed collected', `<div class="pay-prog"><i style="width:${pct}%"></i></div>`))
  if (cfg.cards.pending) cardsHtml.push(kpi('pending', 'warn', '⏳', 'Pending', payMoney(sum(pend, payBal)), pend.length + ' bills'))
  if (cfg.cards.overdue) cardsHtml.push(kpi('overdue', 'bad', '⚠️', 'Overdue', payMoney(sum(od, payBal)), od.length + ' bills'))
  if (cfg.cards.customer) cardsHtml.push(kpi('all', 'ok', '👤', 'Customer', payMoney(sum(all, payCustRecv)), 'Customer received'))
  if (cfg.cards.insurance) cardsHtml.push(kpi('all', '', '🏥', 'Insurance', payMoney(sum(all, payInsRecv)), 'Insurance received'))
  if (cfg.cards.tds_tcs) cardsHtml.push(kpi('all', '', '📄', 'TDS / TCS', payMoney(sum(all, r => payTdsSum(r) + payTcsSum(r))), `TDS ${payMoney(sum(all, payTdsSum))} · TCS ${payMoney(sum(all, payTcsSum))}`))
  if (cfg.cards.credit_note) cardsHtml.push(kpi('all', 'warn', '📝', 'Credit Note', payMoney(sum(all, payCnApproved)), `Pending CN ${payMoney(sum(all, payCnPending))}`))

  const statsEl = document.getElementById('pay-stats')
  statsEl.className = 'pay-stats ' + (cardsHtml.length === 4 ? 'pay-stats4' : 'pay-stats-dyn')
  statsEl.innerHTML = cardsHtml.join('')

  const isAdmin = payIsAdmin()
  const filtersEl = document.querySelector('#pay-v-bills .pay-filters')
  if (filtersEl) {
    let cfgBtn = document.getElementById('pay-cfgBtn')
    if (!cfgBtn) {
      cfgBtn = document.createElement('button')
      cfgBtn.id = 'pay-cfgBtn'
      cfgBtn.type = 'button'
      cfgBtn.className = 'btn small light'
      cfgBtn.textContent = '⚙️ Cards & Columns'
      cfgBtn.onclick = payCfgOpen
      filtersEl.appendChild(cfgBtn)
    }
    cfgBtn.style.display = isAdmin ? '' : 'none'
  }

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

  const showInv = !!cfg.cols.invoice_no
  const showBDate = !!cfg.cols.bill_date
  const showPipe = !!cfg.cols.pipeline
  const showCust = !!cfg.kinds.receipt
  const showIns = !!cfg.kinds.insurance_receipt
  const showTds = !!cfg.kinds.tds
  const showTcs = !!cfg.kinds.tcs
  const showCn = !!cfg.kinds.credit_note
  const showDue = !!cfg.cols.due_date
  const showWho = !!cfg.cols.assigned_to

  const leftSpan = (isAdmin ? 1 : 0) + 1 + (showInv ? 1 : 0) + (showBDate ? 1 : 0) + (showPipe ? 1 : 0)
  const midSpan = 1 + (showCust ? 1 : 0) + (showIns ? 1 : 0) + (showTds ? 1 : 0) + (showTcs ? 1 : 0) + (showCn ? 1 : 0) + 1
  const rightSpan = (showDue ? 1 : 0) + 1 + (showWho ? 1 : 0) + 1
  const totalCols = leftSpan + midSpan + rightSpan

  table.querySelector('thead').innerHTML = `<tr>
    ${isAdmin ? `<th class="pay-chkCol pay-stick-1" style="${chkCellStyle}"><div style="width:15px;height:15px;margin:0 auto;display:flex;align-items:center;justify-content:center;"><input type="checkbox" id="pay-selAll" title="Select all" onchange="payToggleAllBills(this.checked)"></div></th>` : ''}
    <th class="${partyStickCls}">Party</th>
    ${showInv ? '<th>Bill No</th>' : ''}
    ${showBDate ? '<th>Bill Date</th>' : ''}
    ${showPipe ? '<th>Outlet / Pipeline</th>' : ''}
    <th class="r">Amount</th>
    ${showCust ? '<th class="r">Customer</th>' : ''}
    ${showIns ? '<th class="r">Insurance</th>' : ''}
    ${showTds ? '<th class="r">TDS</th>' : ''}
    ${showTcs ? '<th class="r">TCS</th>' : ''}
    ${showCn ? '<th class="r">Credit Note</th>' : ''}
    <th class="r">Balance</th>
    ${showDue ? '<th>Due Date</th>' : ''}
    <th>Status</th>
    ${showWho ? '<th>Assigned To</th>' : ''}
    <th>Action</th></tr>`

  if (isAdmin) {
    const chkTh = table.querySelector('thead th.pay-chkCol')
    if (chkTh) table.style.setProperty('--pay-chk-w', chkTh.offsetWidth + 'px')
  }

  const rows = payFiltered()
  const list = document.getElementById('pay-list')
  if (!rows.length) {
    if (bar) bar.style.display = 'none'
    list.innerHTML = `<tr><td colspan="${totalCols}"><div class="empty" style="margin:8px">No payments found</div></td></tr>`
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
      ${showInv ? `<td>${esc(r.invoice_no || '-')}</td>` : ''}
      ${showBDate ? `<td>${payFmt(r.bill_date)}</td>` : ''}
      ${showPipe ? `<td title="${esc(pipeName)}"><span class="pay-ell-sm ins-sub">${esc(pipeName)}</span></td>` : ''}
      <td class="r">${payMoney(r.amount)}</td>
      ${showCust ? `<td class="r">${payMoney(payCustRecv(r))}</td>` : ''}
      ${showIns ? `<td class="r">${payMoney(payInsRecv(r))}</td>` : ''}
      ${showTds ? `<td class="r">${payMoney(payTdsSum(r))}</td>` : ''}
      ${showTcs ? `<td class="r">${payMoney(payTcsSum(r))}</td>` : ''}
      ${showCn ? `<td class="r">${payMoney(payCnApproved(r))}${approvers.length ? ` <small class="ins-sub">(${esc(approvers.join(', '))})</small>` : ''}${pCn ? ` <small class="ins-amber">+${payMoney(pCn)}${pendNames.length ? ' (' + esc(pendNames.join(', ')) + ')' : ''}</small>` : ''}</td>` : ''}
      <td class="r"><b>${payMoney(payBal(r))}</b></td>
      ${showDue ? `<td>${payFmt(r.due_date)}${late ? ` <small class="ins-red">(${late}d late)</small>` : (r.credit_days ? ` <small class="ins-sub">(${r.credit_days}d)</small>` : '')}</td>` : ''}
      <td><span class="pay-badge ${s}">${payLabel[s]}</span></td>
      ${showWho ? `<td>${who ? `<span class="pay-who"><span class="pm-av pm-av-s">${esc(who.charAt(0).toUpperCase())}</span>${esc(who)}</span>` : '<span class="ins-sub">Unassigned</span>'}</td>` : ''}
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
  }).join('') + `<tr class="pay-total"><td colspan="${leftSpan}"><b>Total (${rows.length})</b></td>
      <td class="r">${payMoney(sum(rows, r => payNum(r.amount)))}</td>
      ${showCust ? `<td class="r">${payMoney(sum(rows, payCustRecv))}</td>` : ''}
      ${showIns ? `<td class="r">${payMoney(sum(rows, payInsRecv))}</td>` : ''}
      ${showTds ? `<td class="r">${payMoney(sum(rows, payTdsSum))}</td>` : ''}
      ${showTcs ? `<td class="r">${payMoney(sum(rows, payTcsSum))}</td>` : ''}
      ${showCn ? `<td class="r">${payMoney(sum(rows, payCnApproved))}</td>` : ''}
      <td class="r">${payMoney(sum(rows, payBal))}</td><td colspan="${rightSpan}"></td></tr>`
  payBulkSync()
}
