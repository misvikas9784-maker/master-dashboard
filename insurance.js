// ================= INSURANCE RENEWALS =================
// Naam "ins" se, HTML id "ins-" se, tables "ins_" se.

let insCustomers = [], insLeads = [], insFollows = []
let insView = 'follow'
let insFound = null

appInit.push(() => insInit())
sectionReset.push(() => insModalClose())

const insStepLabel = {
  0: 'Next Follow-up (apna)',
  60: '60 din pehle · Follow-up 1',
  30: '30 din pehle · Follow-up 2',
  4: '4 din pehle · Final Follow-up'
}
const insLostReasons = [
  'Price zyada laga', 'Dusri company se le li', 'Gaadi bech di',
  'Customer reachable nahi', 'Claim se naraz', 'Khud/agent se karaya', 'Other'
]

// ---------- helpers ----------
function insToday() { return new Date().toLocaleDateString('en-CA') }
function insAddDays(d, n) {
  const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n)
  return x.toLocaleDateString('en-CA')
}
function insDiff(d) {
  return Math.round((new Date(d + 'T00:00:00') - new Date(insToday() + 'T00:00:00')) / 86400000)
}
function insFmt(d) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN') : '-' }
function insTime(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h >= 12 ? 'PM' : 'AM')
}
function insMobile(v) { return String(v || '').replace(/\D/g, '').slice(-10) }
function insVal(id) { return document.getElementById(id).value.trim() }

function insLeft(d) {
  if (!d) return '-'
  const n = insDiff(d)
  if (n < 0) return `<span class="ins-red">${-n} din nikal gaye</span>`
  if (n === 0) return '<span class="ins-amber">Aaj expiry</span>'
  return n + ' din baaki'
}

// ---------- load ----------
async function insInit() {
  const body = document.getElementById('ins-body')
  const [c, l, f] = await Promise.all([
    db.from('ins_customers').select('*').order('created_at', { ascending: false }),
    db.from('ins_leads').select('*, customer:ins_customers(*)').order('created_at', { ascending: false }),
    db.from('ins_followups').select('*').eq('status', 'pending')
      .order('due_date').order('due_time', { nullsFirst: false })
  ])
  const err = c.error || l.error || f.error
  if (err) {
    body.innerHTML = '<div class="empty">Error: ' + esc(err.message) +
      '<br>Pehle Supabase me Insurance ka SQL chalayein.</div>'
    return
  }
  insCustomers = c.data; insLeads = l.data; insFollows = f.data
  insRender()
}

// ---------- render ----------
function insSetView(v) { insView = v; insRender() }

function insRender() {
  document.querySelectorAll('.ins-tab').forEach(t => t.classList.toggle('active', t.dataset.v === insView))
  document.getElementById('ins-status').style.display = insView === 'leads' ? '' : 'none'
  insRenderStats()
  if (insView === 'follow') insRenderFollow()
  else if (insView === 'leads') insRenderLeads()
  else insRenderCustomers()
}

function insDueRows() {
  const byId = Object.fromEntries(insLeads.map(l => [l.id, l]))
  return insFollows.map(f => ({ f, l: byId[f.lead_id] })).filter(x => x.l && x.l.status === 'open')
}

function insRenderStats() {
  const due = insDueRows().filter(x => insDiff(x.f.due_date) <= 0).length
  const cnt = s => insLeads.filter(l => l.status === s).length
  document.getElementById('ins-stats').innerHTML = `
    <div class="ins-stat bad"><span>Aaj / Overdue Follow-up</span><b>${due}</b></div>
    <div class="ins-stat"><span>Open Leads</span><b>${cnt('open')}</b></div>
    <div class="ins-stat ok"><span>Won</span><b>${cnt('won')}</b></div>
    <div class="ins-stat bad"><span>Lost</span><b>${cnt('lost')}</b></div>
    <div class="ins-stat"><span>Awaiting Expiry</span><b>${cnt('awaiting')}</b></div>`
}

function insMatch(l, term) {
  if (!term) return true
  const c = l.customer || {}
  return ((c.name || '') + ' ' + (c.mobile || '') + ' ' + (l.vehicle_no || '') + ' ' + (l.vehicle_model || ''))
    .toLowerCase().includes(term)
}

function insRenderFollow() {
  const term = insVal('ins-search').toLowerCase()
  const rows = insDueRows().filter(x => insMatch(x.l, term))
  const body = document.getElementById('ins-body')
  if (!rows.length) { body.innerHTML = '<div class="empty">Koi pending follow-up nahi.</div>'; return }
  body.innerHTML = `<table>
    <thead><tr><th>Customer</th><th>Vehicle</th><th>Expiry</th><th>Follow-up</th><th>Due</th><th>Action</th></tr></thead>
    <tbody>${rows.map(({ f, l }) => {
      const c = l.customer || {}
      const n = insDiff(f.due_date)
      const badge = n < 0 ? `<span class="ins-badge overdue">${-n} din late</span>`
        : n === 0 ? '<span class="ins-badge today">Aaj</span>'
        : `<span class="ins-badge up">${n} din baad</span>`
      return `<tr>
        <td>${esc(c.name)}<br><small class="ins-sub">${esc(c.mobile)}</small></td>
        <td>${esc(l.vehicle_no || '-')}<br><small class="ins-sub">${esc(l.vehicle_model || '')}</small></td>
        <td>${insFmt(l.policy_expiry)}<br><small class="ins-sub">${insLeft(l.policy_expiry)}</small></td>
        <td>${esc(insStepLabel[f.step] || f.step)}${f.note ? `<br><small class="ins-sub">${esc(f.note)}</small>` : ''}</td>
        <td>${insFmt(f.due_date)} ${f.due_time ? '<b>' + insTime(f.due_time) + '</b>' : ''} ${badge}</td>
        <td>
          <a class="btn small light ins-a" href="tel:${esc(c.mobile)}">Call</a>
          <a class="btn small light ins-a" target="_blank" href="https://wa.me/91${esc(c.mobile)}">WhatsApp</a>
          <button class="btn small light" onclick="insFollowDone('${f.id}')">Done</button>
          <button class="btn small light" onclick="insNextFu('${l.id}')">+ Next Follow-up</button>
          <button class="btn small" onclick="insWon('${l.id}')">Won</button>
          <button class="btn small danger" onclick="insLost('${l.id}')">Lost</button>
        </td></tr>`
    }).join('')}</tbody></table>`
}

function insLeadsFiltered() {
  const term = insVal('ins-search').toLowerCase()
  const st = document.getElementById('ins-status').value
  return insLeads.filter(l => insMatch(l, term) && (st === 'all' || l.status === st))
}

function insRenderLeads() {
  const rows = insLeadsFiltered()
  const body = document.getElementById('ins-body')
  if (!rows.length) { body.innerHTML = '<div class="empty">Koi lead nahi mila.</div>'; return }
  body.innerHTML = `<table>
    <thead><tr><th>Customer</th><th>Vehicle</th><th>Expiry</th><th>Status</th><th>Cycle</th><th>Action</th></tr></thead>
    <tbody>${rows.map(l => {
      const c = l.customer || {}
      let act = ''
      if (l.status === 'open') act = `<button class="btn small light" onclick="insNextFu('${l.id}')">+ Next Follow-up</button>
        <button class="btn small" onclick="insWon('${l.id}')">Won</button>
        <button class="btn small danger" onclick="insLost('${l.id}')">Lost</button>`
      if (l.status === 'awaiting') act = `<button class="btn small" onclick="insAwait('${l.id}')">Update Expiry</button>`
      const extra = l.status === 'lost' && l.lost_reason ? `<br><small class="ins-sub">${esc(l.lost_reason)}</small>`
        : l.status === 'awaiting' && l.future_contact ? `<br><small class="ins-sub">Contact: ${insFmt(l.future_contact)}</small>` : ''
      return `<tr>
        <td>${esc(c.name)}<br><small class="ins-sub">${esc(c.mobile)}</small></td>
        <td>${esc(l.vehicle_no || '-')}<br><small class="ins-sub">${esc(l.vehicle_model || '')}</small></td>
        <td>${insFmt(l.policy_expiry)}<br><small class="ins-sub">${l.status === 'open' ? insLeft(l.policy_expiry) : ''}</small></td>
        <td><span class="ins-badge ${l.status}">${esc(l.status)}</span>${extra}</td>
        <td>#${l.cycle_no || 1}</td>
        <td>${act}</td></tr>`
    }).join('')}</tbody></table>`
}

function insRenderCustomers() {
  const term = insVal('ins-search').toLowerCase()
  const rows = insCustomers.filter(c => !term || (c.name + ' ' + c.mobile).toLowerCase().includes(term))
  const body = document.getElementById('ins-body')
  if (!rows.length) { body.innerHTML = '<div class="empty">Koi customer nahi.</div>'; return }
  body.innerHTML = `<table>
    <thead><tr><th>Naam</th><th>Mobile</th><th>Email</th><th>Vehicles</th><th>Leads</th><th>Action</th></tr></thead>
    <tbody>${rows.map(c => {
      const ls = insLeads.filter(l => l.customer_id === c.id)
      const veh = [...new Set(ls.map(l => l.vehicle_no).filter(Boolean))].join(', ') || '-'
      return `<tr>
        <td>${esc(c.name)}</td><td>${esc(c.mobile)}</td><td>${esc(c.email || '-')}</td>
        <td>${esc(veh)}</td><td>${ls.length}</td>
        <td><button class="btn small light" onclick="insHistory('${c.id}')">History</button></td></tr>`
    }).join('')}</tbody></table>`
}

// ---------- new lead ----------
function insToggleForm(open) {
  const box = document.getElementById('ins-formBox')
  const want = open === undefined ? box.style.display !== 'block' : open
  box.style.display = want ? 'block' : 'none'
  if (want) {
    ;['ins-mobile', 'ins-name', 'ins-email', 'ins-vehno', 'ins-vehmodel', 'ins-insurer', 'ins-expiry']
      .forEach(id => document.getElementById(id).value = '')
    document.getElementById('ins-hint').innerHTML = ''
    insFound = null
  }
}

function insLookup() {
  const m = insMobile(document.getElementById('ins-mobile').value)
  const hint = document.getElementById('ins-hint')
  insFound = null
  if (m.length < 10) { hint.innerHTML = ''; return }
  const c = insCustomers.find(x => x.mobile === m)
  if (!c) { hint.innerHTML = '<span class="ins-new">Naya customer. Details bharein.</span>'; return }
  insFound = c
  const set = (id, v) => { const el = document.getElementById(id); if (!el.value) el.value = v || '' }
  document.getElementById('ins-name').value = c.name
  document.getElementById('ins-email').value = c.email || ''
  const ls = insLeads.filter(l => l.customer_id === c.id)
  const last = ls[0]
  if (last) { set('ins-vehno', last.vehicle_no); set('ins-vehmodel', last.vehicle_model); set('ins-insurer', last.insurer) }
  hint.innerHTML = `<span class="ins-old">Purana customer: ${esc(c.name)} · ${ls.length} purane lead. Data bhar diya gaya.</span>`
}

async function insGenFollowups(leadId, expiry) {
  const today = insToday()
  let rows = [60, 30, 4].map(s => ({ lead_id: leadId, step: s, due_date: insAddDays(expiry, -s) }))
    .filter(r => r.due_date >= today)
  if (!rows.length) rows = [{ lead_id: leadId, step: 4, due_date: today }]
  return db.from('ins_followups').insert(rows)
}

async function insSaveLead() {
  const mobile = insMobile(document.getElementById('ins-mobile').value)
  const name = insVal('ins-name')
  const vehicle_no = insVal('ins-vehno').toUpperCase()
  const expiry = document.getElementById('ins-expiry').value
  if (mobile.length !== 10 || !name || !vehicle_no || !expiry) {
    showPopup('Adhura form', 'Mobile (10 digit), naam, vehicle number aur expiry date zaroori hain', true); return
  }
  let cid
  if (insFound) {
    cid = insFound.id
  } else {
    const { data, error } = await db.from('ins_customers')
      .insert([{ name, mobile, email: insVal('ins-email') || null }]).select().single()
    if (error) { showPopup('Customer save nahi hua', error.message, true); return }
    cid = data.id
  }
  const { data: lead, error } = await db.from('ins_leads').insert([{
    customer_id: cid, vehicle_no, vehicle_model: insVal('ins-vehmodel') || null,
    insurer: insVal('ins-insurer') || null, policy_expiry: expiry, status: 'open', cycle_no: 1
  }]).select().single()
  if (error) { showPopup('Lead save nahi hua', error.message, true); return }
  const { error: e2 } = await insGenFollowups(lead.id, expiry)
  if (e2) { showPopup('Follow-up nahi bane', e2.message, true); return }
  insToggleForm(false)
  showPopup('Lead save ho gaya', name + ' ke follow-ups ban gaye.', false)
  insView = 'follow'
  insInit()
}

// ---------- modal ----------
function insModal(html) {
  document.getElementById('ins-modalBody').innerHTML = html
  document.getElementById('ins-modal').style.display = 'flex'
}
function insModalClose() {
  const m = document.getElementById('ins-modal')
  if (m) m.style.display = 'none'
}
function insLead(id) { return insLeads.find(l => l.id === id) }

// ---------- follow-up done + next follow-up ----------
function insFollowDone(id) {
  const f = insFollows.find(x => x.id === id); if (!f) return
  const l = insLead(f.lead_id) || {}
  const c = l.customer || {}
  insModal(`
    <h3>Follow-up Done: ${esc(c.name)}</h3>
    <label>Kya baat hui?</label>
    <textarea id="im-fnote" rows="3" placeholder="optional"></textarea>
    <label class="chk"><input type="checkbox" id="im-nextchk" checked onchange="document.getElementById('im-nextbox').style.display=this.checked?'':'none'"> Agla follow-up set karein</label>
    <div id="im-nextbox" class="ins-grid2">
      <div><label>Next Follow-up Date *</label><input id="im-ndate" type="date" value="${insAddDays(insToday(), 1)}"></div>
      <div><label>Time *</label><input id="im-ntime" type="time" value="10:00"></div>
    </div>
    <button class="btn" onclick="insFollowDoneSave('${id}')">Save</button>
    <button class="btn light" onclick="insModalClose()">Cancel</button>`)
}

async function insFollowDoneSave(id) {
  const f = insFollows.find(x => x.id === id)
  const wantNext = document.getElementById('im-nextchk').checked
  const nd = document.getElementById('im-ndate').value
  const nt = document.getElementById('im-ntime').value
  if (wantNext && (!nd || !nt)) { showPopup('Adhura form', 'Next follow-up ki date aur time dono likhein', true); return }
  const { error } = await db.from('ins_followups').update({
    status: 'done', note: insVal('im-fnote') || null, done_at: new Date().toISOString()
  }).eq('id', id)
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  if (wantNext) {
    const { error: e2 } = await db.from('ins_followups').insert([{
      lead_id: f.lead_id, step: 0, due_date: nd, due_time: nt
    }])
    if (e2) { showPopup('Next follow-up nahi bana', e2.message, true); return }
  }
  insModalClose()
  showPopup('Follow-up save ho gaya', wantNext ? 'Agla follow-up: ' + insFmt(nd) + ' ' + insTime(nt) : '', false)
  insInit()
}

function insNextFu(leadId) {
  const l = insLead(leadId); if (!l) return
  const c = l.customer || {}
  insModal(`
    <h3>Next Follow-up: ${esc(c.name)} · ${esc(l.vehicle_no || '')}</h3>
    <div class="ins-grid2">
      <div><label>Date *</label><input id="im-ndate" type="date" value="${insAddDays(insToday(), 1)}"></div>
      <div><label>Time *</label><input id="im-ntime" type="time" value="10:00"></div>
    </div>
    <label>Note (kis baare me baat karni hai)</label>
    <input id="im-nnote" placeholder="optional">
    <button class="btn" onclick="insNextFuSave('${leadId}')">Save Follow-up</button>
    <button class="btn light" onclick="insModalClose()">Cancel</button>`)
}

async function insNextFuSave(leadId) {
  const nd = document.getElementById('im-ndate').value
  const nt = document.getElementById('im-ntime').value
  if (!nd || !nt) { showPopup('Adhura form', 'Date aur time dono likhein', true); return }
  const { error } = await db.from('ins_followups').insert([{
    lead_id: leadId, step: 0, due_date: nd, due_time: nt, note: insVal('im-nnote') || null
  }])
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  insModalClose()
  showPopup('Follow-up set ho gaya', insFmt(nd) + ' ' + insTime(nt), false)
  insInit()
}

// ---------- next cycle ----------
async function insNextCycle(lead, expiry, insurer) {
  const { data, error } = await db.from('ins_leads').insert([{
    customer_id: lead.customer_id, vehicle_no: lead.vehicle_no, vehicle_model: lead.vehicle_model,
    insurer: insurer || lead.insurer, policy_expiry: expiry, status: 'open',
    cycle_no: (lead.cycle_no || 1) + 1, parent_lead_id: lead.id
  }]).select().single()
  if (error) return { error }
  return insGenFollowups(data.id, expiry)
}

async function insSkipPending(leadId) {
  return db.from('ins_followups').update({ status: 'skipped' }).eq('lead_id', leadId).eq('status', 'pending')
}

// ---------- WON ----------
function insWon(id) {
  const l = insLead(id); if (!l) return
  const c = l.customer || {}
  insModal(`
    <h3>Won: ${esc(c.name)} · ${esc(l.vehicle_no || '')}</h3>
    <p class="ins-note">Nayi policy ki details save karein. Agle saal ka renewal cycle apne aap ban jayega.</p>
    <div class="ins-grid2">
      <div><label>Policy Number *</label><input id="im-pno"></div>
      <div><label>Insurer / Company *</label><input id="im-ins"></div>
      <div><label>Premium (₹)</label><input id="im-prem" type="number"></div>
      <div><label>Policy Start Date</label><input id="im-start" type="date" value="${insToday()}"></div>
      <div><label>Naya Policy Expiry Date *</label><input id="im-exp" type="date" value="${insAddDays(l.policy_expiry || insToday(), 365)}"></div>
    </div>
    <button class="btn" onclick="insWonSave('${id}')">Save Won</button>
    <button class="btn light" onclick="insModalClose()">Cancel</button>`)
}

async function insWonSave(id) {
  const l = insLead(id)
  const policy_no = insVal('im-pno'), insurer = insVal('im-ins'), expiry = document.getElementById('im-exp').value
  if (!policy_no || !insurer || !expiry) { showPopup('Adhura form', 'Policy no, insurer aur expiry date zaroori hain', true); return }
  const { error } = await db.from('ins_policies').insert([{
    customer_id: l.customer_id, lead_id: id, kind: 'new', policy_no, insurer,
    premium: Number(document.getElementById('im-prem').value) || null,
    start_date: document.getElementById('im-start').value || null, expiry_date: expiry
  }])
  if (error) { showPopup('Policy save nahi hui', error.message, true); return }
  await db.from('ins_leads').update({ status: 'won', closed_at: new Date().toISOString() }).eq('id', id)
  await insSkipPending(id)
  const r = await insNextCycle(l, expiry, insurer)
  insModalClose()
  if (r && r.error) { showPopup('Agla cycle nahi bana', r.error.message, true); insInit(); return }
  showPopup('Won! Policy save ho gayi', 'Agle saal ka renewal cycle ban gaya.', false)
  insInit()
}

// ---------- LOST ----------
function insLost(id) {
  const l = insLead(id); if (!l) return
  const c = l.customer || {}
  insModal(`
    <h3>Lost: ${esc(c.name)} · ${esc(l.vehicle_no || '')}</h3>
    <div class="ins-grid2">
      <div><label>Lost Reason *</label>
        <select id="im-reason">${insLostReasons.map(r => `<option>${esc(r)}</option>`).join('')}</select></div>
      <div><label>Note</label><input id="im-lnote" placeholder="optional"></div>
      <div><label>Next policy expiry pata hai?</label>
        <select id="im-known" onchange="insLostToggle()">
          <option value="yes">Haan, pata hai</option>
          <option value="no">Nahi pata</option>
        </select></div>
    </div>
    <div id="im-yes" class="ins-grid2">
      <div><label>Dusri Company *</label><input id="im-oins"></div>
      <div><label>Policy Number</label><input id="im-opno"></div>
      <div><label>Policy Expiry Date *</label><input id="im-oexp" type="date" value="${insAddDays(insToday(), 365)}"></div>
    </div>
    <div id="im-no" class="ins-grid2" style="display:none">
      <div><label>Future Contact Date</label><input id="im-fut" type="date"></div>
    </div>
    <button class="btn danger" onclick="insLostSave('${id}')">Save Lost</button>
    <button class="btn light" onclick="insModalClose()">Cancel</button>`)
}

function insLostToggle() {
  const yes = document.getElementById('im-known').value === 'yes'
  document.getElementById('im-yes').style.display = yes ? '' : 'none'
  document.getElementById('im-no').style.display = yes ? 'none' : ''
}

async function insLostSave(id) {
  const l = insLead(id)
  const known = document.getElementById('im-known').value === 'yes'
  const note = insVal('im-lnote')
  const reason = document.getElementById('im-reason').value + (note ? ' - ' + note : '')
  const oins = known ? insVal('im-oins') : '', oexp = known ? document.getElementById('im-oexp').value : ''
  if (known && (!oins || !oexp)) { showPopup('Adhura form', 'Dusri company aur expiry date likhein', true); return }

  const { error } = await db.from('ins_leads')
    .update({ status: 'lost', lost_reason: reason, closed_at: new Date().toISOString() }).eq('id', id)
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  await insSkipPending(id)

  let r
  if (known) {
    await db.from('ins_policies').insert([{
      customer_id: l.customer_id, lead_id: id, kind: 'other_company',
      policy_no: insVal('im-opno') || null, insurer: oins, expiry_date: oexp
    }])
    r = await insNextCycle(l, oexp, oins)
  } else {
    r = await db.from('ins_leads').insert([{
      customer_id: l.customer_id, vehicle_no: l.vehicle_no, vehicle_model: l.vehicle_model,
      insurer: null, policy_expiry: null, status: 'awaiting',
      future_contact: document.getElementById('im-fut').value || null,
      cycle_no: (l.cycle_no || 1) + 1, parent_lead_id: id
    }])
  }
  insModalClose()
  if (r && r.error) { showPopup('Agla step nahi bana', r.error.message, true); insInit(); return }
  showPopup('Lost save ho gaya', known ? 'Agla renewal cycle ban gaya.' : 'Customer Awaiting me rakha gaya.', false)
  insInit()
}

// ---------- AWAITING -> expiry mila ----------
function insAwait(id) {
  const l = insLead(id); if (!l) return
  const c = l.customer || {}
  insModal(`
    <h3>Expiry Update: ${esc(c.name)} · ${esc(l.vehicle_no || '')}</h3>
    <div class="ins-grid2">
      <div><label>Policy Expiry Date *</label><input id="im-aexp" type="date"></div>
      <div><label>Current Insurer</label><input id="im-ains"></div>
    </div>
    <button class="btn" onclick="insAwaitSave('${id}')">Save & Cycle Shuru Karein</button>
    <button class="btn light" onclick="insModalClose()">Cancel</button>`)
}

async function insAwaitSave(id) {
  const expiry = document.getElementById('im-aexp').value
  if (!expiry) { showPopup('Adhura form', 'Expiry date likhein', true); return }
  const { error } = await db.from('ins_leads')
    .update({ policy_expiry: expiry, insurer: insVal('im-ains') || null, status: 'open' }).eq('id', id)
  if (error) { showPopup('Save nahi hua', error.message, true); return }
  await insGenFollowups(id, expiry)
  insModalClose()
  showPopup('Cycle shuru ho gaya', 'Follow-ups ban gaye.', false)
  insView = 'follow'
  insInit()
}

// ---------- customer history ----------
function insHistory(cid) {
  const c = insCustomers.find(x => x.id === cid)
  const ls = insLeads.filter(l => l.customer_id === cid)
  insModal(`
    <h3>${esc(c.name)} · ${esc(c.mobile)}</h3>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Cycle</th><th>Vehicle</th><th>Expiry</th><th>Status</th><th>Reason</th></tr></thead>
      <tbody>${ls.length ? ls.map(l => `<tr>
        <td>#${l.cycle_no || 1}</td><td>${esc(l.vehicle_no || '-')}</td><td>${insFmt(l.policy_expiry)}</td>
        <td><span class="ins-badge ${l.status}">${esc(l.status)}</span></td><td>${esc(l.lost_reason || '-')}</td></tr>`).join('')
        : '<tr><td colspan="5">Koi lead nahi</td></tr>'}</tbody></table></div>
    <button class="btn light" onclick="insModalClose()">Close</button>`)
}

// ---------- CSV ----------
function insDownload() {
  const rows = insLeadsFiltered()
  if (!rows.length) { show('Download ke liye koi lead nahi', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [['Naam', 'Mobile', 'Vehicle No', 'Model', 'Insurer', 'Expiry', 'Status', 'Cycle', 'Lost Reason'].map(q).join(',')]
  rows.forEach(l => {
    const c = l.customer || {}
    lines.push([c.name, c.mobile, l.vehicle_no, l.vehicle_model, l.insurer, l.policy_expiry, l.status, l.cycle_no, l.lost_reason]
      .map(q).join(','))
  })
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'insurance-leads.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}
