// ================= PAYMENT SETTINGS (pipelines, team access, transfer, Google Sheet sync) =================
let payNewOpen = false

const payInitial = u => esc((u.full_name || u.email || '?').charAt(0).toUpperCase())
const payULabel = u => esc(u.full_name || u.email)

// make sure a user can open the Payment Tracker tab
async function payEnsureModule(uid) {
  const u = payUsers.find(x => x.id === uid)
  if (!u || u.role === 'admin') return
  const { data } = await db.from('app_users').select('modules').eq('id', uid).maybeSingle()
  const m = (data && data.modules) || []
  if (!m.includes('payment')) await db.from('app_users').update({ modules: [...m, 'payment'] }).eq('id', uid)
}

function payNewToggle() { payNewOpen = !payNewOpen; payRenderSettings() }

function payRenderSettings() {
  const root = document.getElementById('pay-v-settings')
  if (!payIsAdmin()) {
  root.innerHTML = `<div class="card" style="padding:16px">
    Admin access not detected.<br>
    Current role: <b>${String(myRole)}</b>
  </div>`
  return
}

  const unpaidOf = (pid, uid) => payRows.filter(r => r.pipeline_id === pid && r.assigned_to === uid && payState(r) !== 'paid').length
  const pipeOpts = payPipes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')

  const head = `
    <div class="pm-head">
      <div><h3>Pipelines</h3><small class="ins-sub">Each pipeline has its own team. Only the team members can see its bills.</small></div>
      <button class="btn" onclick="payNewToggle()">${payNewOpen ? 'Cancel' : '+ New Pipeline'}</button>
    </div>`

  const createPanel = payNewOpen ? `
    <div class="card pm-create">
      <div class="pay-grid">
        <div><label>Pipeline Name *</label><input id="pay-newPipe" placeholder="e.g. Insurance Dues"></div>
        <div><label>Credit Days (default)</label><input id="pay-newDays" type="number" placeholder="e.g. 30"></div>
      </div>
      <label>Team (new bills are split equally among them)</label>
      <div class="pm-pick">${payUsers.length ? payUsers.map(u => `
        <label class="pm-pickItem"><input type="checkbox" class="pay-newTeam" value="${u.id}">
          <span class="pm-av">${payInitial(u)}</span> ${payULabel(u)}</label>`).join('')
        : '<small class="ins-sub">Create users in the Users tab first.</small>'}</div>
      <button class="btn" onclick="payCreatePipe()">Create Pipeline</button>
    </div>` : ''

  const cards = payPipes.length ? payPipes.map(p => {
    const bills = payRows.filter(r => r.pipeline_id === p.id)
    const unpaid = bills.filter(r => payState(r) !== 'paid').length
    const none = bills.filter(r => !r.assigned_to && payState(r) !== 'paid').length
    const team = payAccess.filter(a => a.pipeline_id === p.id).map(a => payUsers.find(u => u.id === a.user_id)).filter(Boolean)
    const rest = payUsers.filter(u => !team.some(t => t.id === u.id))
    return `
    <div class="card pm-card">
      <div class="pm-top">
        <div>
          <div class="pm-name">${esc(p.name)}</div>
          <span class="pm-chip">${p.default_days ? p.default_days + ' days credit' : 'No default credit'}</span>
        </div>
        <div class="pm-actions">
          <button class="btn small light" onclick="payRenamePipe('${p.id}')">Rename</button>
          <button class="btn small light" onclick="payPipeDays('${p.id}')">Credit days</button>
          <button class="btn small danger" onclick="payDeletePipe('${p.id}')">Delete</button>
        </div>
      </div>
      <div class="pm-stats">
        <div><b>${bills.length}</b><span>Bills</span></div>
        <div><b>${unpaid}</b><span>Unpaid</span></div>
        <div><b class="${none ? 'pm-warn' : ''}">${none}</b><span>Unassigned</span></div>
        <div><b>${team.length}</b><span>Team</span></div>
      </div>
      <div class="pm-sec">Team &amp; Access</div>
      <div class="pm-members">
        ${team.length ? team.map(u => `
          <div class="pm-member">
            <span class="pm-av">${payInitial(u)}</span>
            <div class="pm-mname"><b>${payULabel(u)}</b><small class="ins-sub">${unpaidOf(p.id, u.id)} unpaid bills</small></div>
            <button class="pm-x" title="Remove from team" onclick="payRemoveMember('${p.id}','${u.id}')">✕</button>
          </div>`).join('')
          : '<div class="pm-empty">No one has access yet. Add a user below.</div>'}
      </div>
      <div class="pm-add">
        <select id="pm-sel-${p.id}"><option value="">Add a user...</option>
          ${rest.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select>
        <button class="btn small" onclick="payAddMember('${p.id}')">Add</button>
      </div>
      ${none ? `<button class="btn small light" style="margin-top:12px" onclick="payDistribute('${p.id}')">Distribute ${none} unassigned bills to the team</button>` : ''}
    </div>`
  }).join('') : '<div class="empty">No pipelines yet. Click "+ New Pipeline" to create one.</div>'

  // ----- Google Sheet sync -----
  const syncList = paySyncs.length ? paySyncs.map(s => `
    <div class="pm-member">
      <div class="pm-mname"><b>${esc(s.name)}</b>
        <small class="ins-sub">${esc(payPipeName(s.pipeline_id))} · ${s.credit_days ? s.credit_days + ' days credit · ' : ''}${s.auto ? 'Auto-sync on' : 'Manual only'}</small>
        <small class="ins-sub">${s.last_sync ? 'Last sync: ' + new Date(s.last_sync).toLocaleString() + ' · ' + esc(s.last_result || '') : 'Never synced'}</small></div>
      <button class="btn small" onclick="paySyncRun('${s.id}')">Sync now</button>
      <button class="pm-x" title="Delete" onclick="paySyncDelete('${s.id}')">✕</button>
    </div>`).join('') : '<div class="pm-empty">No Google Sheet connected yet.</div>'

  const syncCard = `
    <div class="card pm-card" style="margin-top:18px">
      <div class="pm-top"><div><div class="pm-name">Google Sheet Sync</div>
        <small class="ins-sub">New rows are added to the pipeline automatically. Duplicates are skipped.</small></div></div>
      <div class="pm-members" style="margin-top:14px">${syncList}</div>
      <details class="pm-details" style="margin-top:14px">
        <summary>+ Connect a Google Sheet</summary>
        <ol class="ins-note" style="padding-left:18px;line-height:1.8">
          <li>Put headings in the first row of the sheet (use the Import template headings).</li>
          <li>In Google Sheets: <b>File &gt; Share &gt; Publish to web</b>, choose the sheet tab and <b>Comma-separated values (.csv)</b>, then click <b>Publish</b>.</li>
          <li>Copy the link and paste it below.</li>
        </ol>
        <div class="pay-grid">
          <div><label>Name *</label><input id="sy-name" placeholder="e.g. Insurance billing sheet"></div>
          <div><label>Published CSV link *</label><input id="sy-url" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"></div>
          <div><label>Pipeline</label><select id="sy-pipe" onchange="paySyncPipe()"><option value="">-- No pipeline --</option>${pipeOpts}</select></div>
          <div><label>Credit Days</label><input id="sy-days" type="number" placeholder="e.g. 30"></div>
        </div>
        <label>Assign To (bills are split equally; leave empty to use the pipeline team)</label>
        <div class="pm-pick">${payUsers.map(u => `<label class="pm-pickItem"><input type="checkbox" class="sy-user" value="${u.id}"> ${payULabel(u)}</label>`).join('')}</div>
        <label class="chk"><input type="checkbox" id="sy-auto" checked> Sync automatically when an admin opens the app (every 5 minutes)</label>
        <button class="btn" onclick="paySyncAdd()">Save Sheet</button>
      </details>
    </div>`

  const transfer = `
    <details class="card pm-details">
      <summary>Transfer bills (when a user leaves)</summary>
      <p class="ins-note">Move one user's bills to another user, or split them equally among a pipeline's team.</p>
      <div class="pay-grid">
        <div><label>From *</label><select id="tr-from"><option value="">-- Select --</option>
          ${payUsers.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select></div>
        <div><label>To *</label><select id="tr-to"><option value="">-- Select --</option>
          <option value="split">Split equally among the pipeline team</option>
          ${payUsers.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select></div>
        <div><label>Pipeline</label><select id="tr-pipe"><option value="">All pipelines</option>${pipeOpts}</select></div>
      </div>
      <label class="chk"><input type="checkbox" id="tr-unpaid" checked> Transfer unpaid bills only</label>
      <label class="chk"><input type="checkbox" id="tr-remove" checked> Remove the "From" user from all pipeline teams</label>
      <button class="btn" onclick="payTransfer()">Transfer</button>
    </details>`

  root.innerHTML = head + createPanel + '<div class="pm-grid">' + cards + '</div>' + syncCard + transfer
}

// ---------- pipelines ----------
async function payCreatePipe() {
  const name = payVal('pay-newPipe')
  const d = parseInt(payVal('pay-newDays'), 10) || null
  const team = [...document.querySelectorAll('.pay-newTeam:checked')].map(x => x.value)
  if (!name) { showPopup('Incomplete form', 'Enter a pipeline name', true); return }
  const { data, error } = await db.from('pay_pipelines').insert([{ name, default_days: d }]).select().single()
  if (error) { showPopup('Could not create pipeline', error.message, true); return }
  if (team.length) {
    const { error: e2 } = await db.from('pay_pipeline_access').insert(team.map(u => ({ pipeline_id: data.id, user_id: u })))
    if (e2) { showPopup('Pipeline created, but the team was not added', e2.message, true); payInit(); return }
    for (const u of team) await payEnsureModule(u)
  }
  payNewOpen = false
  showPopup('Pipeline created', name + ' · ' + team.length + ' team member' + (team.length === 1 ? '' : 's'), false)
  payInit()
}
async function payRenamePipe(id) {
  const p = payPipes.find(x => x.id === id)
  const n = prompt('New name', p.name); if (n === null || !n.trim()) return
  const { error } = await db.from('pay_pipelines').update({ name: n.trim() }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}
async function payPipeDays(id) {
  const p = payPipes.find(x => x.id === id)
  const v = prompt('Credit days (leave empty for none)', p.default_days || ''); if (v === null) return
  const { error } = await db.from('pay_pipelines').update({ default_days: parseInt(v, 10) || null }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}
async function payDeletePipe(id) {
  if (!confirm('This pipeline will be deleted. Its bills will not be deleted; they will move to "No pipeline". Continue?')) return
  const { error } = await db.from('pay_pipelines').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}
async function payAddMember(pid) {
  const uid = document.getElementById('pm-sel-' + pid).value
  if (!uid) { show('Choose a user first', true); return }
  const { error } = await db.from('pay_pipeline_access').insert([{ pipeline_id: pid, user_id: uid }])
  if (error) { show('Error: ' + error.message, true); return }
  payAccess.push({ pipeline_id: pid, user_id: uid })
  await payEnsureModule(uid)
  show('Added. The user can now open Payment Tracker and see this pipeline.', false)
  payRenderSettings()
}
async function payRemoveMember(pid, uid) {
  const n = payRows.filter(r => r.pipeline_id === pid && r.assigned_to === uid && payState(r) !== 'paid').length
  const msg = n
    ? payUserName(uid) + ' has ' + n + ' unpaid bill(s) in this pipeline. They will stop seeing them. Transfer the bills first if needed. Remove anyway?'
    : 'Remove ' + payUserName(uid) + ' from this pipeline?'
  if (!confirm(msg)) return
  const { error } = await db.from('pay_pipeline_access').delete().eq('pipeline_id', pid).eq('user_id', uid)
  if (error) { show('Error: ' + error.message, true); return }
  payAccess = payAccess.filter(a => !(a.pipeline_id === pid && a.user_id === uid))
  payRenderSettings()
}

// split bills that have no assignee equally among the team
async function payDistribute(pid) {
  const list = payRows.filter(r => r.pipeline_id === pid && !r.assigned_to && payState(r) !== 'paid')
  if (!list.length) { showPopup('No bills', 'This pipeline has no unassigned unpaid bills', true); return }
  if (!payTeam(pid).length) { showPopup('Team is empty', 'Add users to this pipeline team first', true); return }
  if (!confirm(list.length + ' bills will be split equally among the team. Continue?')) return
  const picks = payPick(pid, list.length)
  const groups = {}
  list.forEach((r, i) => { (groups[picks[i]] = groups[picks[i]] || []).push(r.id) })
  const err = await payBulkUpdate(groups)
  if (err) { showPopup('Error', err.message, true); return }
  showPopup('Bills distributed', Object.keys(groups).map(u => payUserName(u) + ': ' + groups[u].length).join(' · '), false)
  payInit()
}

// a user has left: transfer their bills
async function payTransfer() {
  const from = document.getElementById('tr-from').value
  const to = document.getElementById('tr-to').value
  const pipe = document.getElementById('tr-pipe').value
  const onlyUnpaid = document.getElementById('tr-unpaid').checked
  const removeTeam = document.getElementById('tr-remove').checked
  if (!from || !to) { showPopup('Incomplete form', 'Select both "From" and "To"', true); return }
  if (from === to) { showPopup('Invalid choice', '"From" and "To" must be different', true); return }

  const list = payRows.filter(r => r.assigned_to === from && (!pipe || r.pipeline_id === pipe) && (!onlyUnpaid || payState(r) !== 'paid'))
  if (!list.length && !removeTeam) { showPopup('No bills', 'No bills found for this user', true); return }
  if (!confirm(list.length + ' bills of ' + payUserName(from) + ' will be transferred. Continue?')) return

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
  if (err) { showPopup('Transfer failed', err.message, true); return }

  if (to !== 'split') {
    const pids = [...new Set(list.map(r => r.pipeline_id).filter(Boolean))]
    if (pids.length) {
      await db.from('pay_pipeline_access')
        .upsert(pids.map(p => ({ pipeline_id: p, user_id: to })), { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
      await payEnsureModule(to)
    }
  }
  if (removeTeam) await db.from('pay_pipeline_access').delete().eq('user_id', from)

  const moved = Object.values(groups).reduce((s, a) => s + a.length, 0)
  const detail = to === 'split'
    ? Object.keys(groups).map(u => payUserName(u) + ': ' + groups[u].length).join(' · ')
    : moved + ' bills to ' + payUserName(to)
  showPopup('Transfer complete', detail + (skipped ? ` · ${skipped} skipped (pipeline team is empty)` : ''), false)
  payInit()
}

async function payTransferOne(paymentId, toUser) {
  const r = payRows.find(x => x.id === paymentId)

  if (!r) {
    showPopup('Bill not found', 'Please refresh and try again', true)
    return
  }

  if (!toUser) {
    showPopup('Select employee', 'Please select a user', true)
    return
  }

  if (r.assigned_to === toUser) {
    showPopup('Invalid choice', 'Bill is already assigned to this user', true)
    return
  }

  if (!confirm('Transfer bill ' + (r.invoice_no || '') +
    ' to ' + payUserName(toUser) + '?')) return

  const groups = {
    [toUser]: [paymentId]
  }

  const err = await payBulkUpdate(groups)

  if (err) {
    showPopup('Transfer failed', err.message, true)
    return
  }

  if (r.pipeline_id) {
    await db.from('pay_pipeline_access').upsert(
      [{ pipeline_id: r.pipeline_id, user_id: toUser }],
      { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true }
    )
    await payEnsureModule(toUser)
  }

  showPopup('Transfer complete',
    (r.invoice_no || 'Bill') + ' transferred to ' + payUserName(toUser),
    false
  )

  payInit()
}


// ================= GOOGLE SHEET SYNC =================
function payNormUrl(u) {
  u = String(u || '').trim()
  if (/\/pubhtml/.test(u)) {
    u = u.replace('/pubhtml', '/pub')
    if (!/output=csv/.test(u)) u += (u.includes('?') ? '&' : '?') + 'output=csv'
  }
  return u
}

function paySyncPipe() {
  const pid = document.getElementById('sy-pipe').value
  const p = payPipes.find(x => x.id === pid)
  document.getElementById('sy-days').value = p && p.default_days ? p.default_days : ''
  const team = pid ? payTeam(pid) : []
  document.querySelectorAll('.sy-user').forEach(c => { c.checked = team.includes(c.value) })
}

async function paySyncAdd() {
  const name = payVal('sy-name'), url = payNormUrl(payVal('sy-url'))
  if (!name || !url) { showPopup('Incomplete form', 'Enter a name and the published CSV link', true); return }
  if (!/^https?:\/\//.test(url)) { showPopup('Invalid link', 'The link must start with https://', true); return }
  const row = {
    name, url,
    pipeline_id: document.getElementById('sy-pipe').value || null,
    credit_days: parseInt(payVal('sy-days'), 10) || null,
    user_ids: [...document.querySelectorAll('.sy-user:checked')].map(x => x.value),
    auto: document.getElementById('sy-auto').checked
  }
  const { error } = await db.from('pay_sync').insert([row])
  if (error) { showPopup('Could not save', error.message, true); return }
  showPopup('Sheet connected', 'Click "Sync now" to import the rows.', false)
  payInit()
}

async function paySyncDelete(id) {
  if (!confirm('Disconnect this sheet? Bills that were already imported stay.')) return
  const { error } = await db.from('pay_sync').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

async function paySyncRun(id, silent) {
  const s = paySyncs.find(x => x.id === id); if (!s) return
  if (typeof XLSX === 'undefined') { showPopup('Sync failed', 'The Excel library did not load. Please refresh the page.', true); return }
  let msg
  try {
    if (!silent) { show('Syncing ' + s.name + '...', false); await payInit() }
    const res = await fetch(payNormUrl(s.url), { cache: 'no-store' })
    if (!res.ok) throw new Error('The sheet could not be opened (HTTP ' + res.status + '). Check that it is published to the web.')
    const text = await res.text()
    if (text.trim().startsWith('<')) throw new Error('The link is not a published CSV link. Use File > Share > Publish to web > CSV.')
    const wb = XLSX.read(text, { type: 'string', raw: true })
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true })
      .filter(r => r.some(c => String(c).trim() !== ''))
    if (rows.length < 2) throw new Error('The sheet has no data rows.')
    const head = rows[0].map((h, i) => String(h).trim() || ('Column ' + (i + 1)))
    const map = payAutoMap(head)
    if (map.party < 0 || map.amount < 0)
      throw new Error('Could not find the Party and Bill Amount columns. Headings found: ' + head.join(', '))
    const out = await payCommit(payBuildRows(rows.slice(1), map), { pipe: s.pipeline_id, days: s.credit_days, chosen: s.user_ids || [] })
    msg = `${out.added} added, ${out.dup} duplicate, ${out.bad} invalid` + (out.split ? ' · ' + out.split : '')
    await db.from('pay_sync').update({ last_sync: new Date().toISOString(), last_result: msg }).eq('id', id)
    if (silent) { if (out.added) show('Google Sheet "' + s.name + '": ' + out.added + ' new bills synced', false) }
    else showPopup('Sync complete', s.name + ': ' + msg, false)
    if (out.added || !silent) await payInit()
  } catch (err) {
    msg = 'Error: ' + err.message
    await db.from('pay_sync').update({ last_sync: new Date().toISOString(), last_result: msg }).eq('id', id)
    if (silent) show('Google Sheet sync failed: ' + err.message, true)
    else showPopup('Sync failed', err.message, true)
  }
}

// runs once after login for admins; skips sources synced in the last 5 minutes
async function paySyncAuto() {
  const now = Date.now()
  for (const s of paySyncs) {
    if (!s.auto || !s.url) continue
    if (s.last_sync && now - new Date(s.last_sync).getTime() < 5 * 60000) continue
    await paySyncRun(s.id, true)
  }
}
