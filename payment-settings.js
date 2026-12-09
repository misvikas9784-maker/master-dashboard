// ================= PAYMENT SETTINGS (pipelines, team access, transfer, Google Sheet sync) =================
let payNewOpen = false
let paySyncPreviewCache = {}

const payInitial = u => esc((u.full_name || u.email || '?').charAt(0).toUpperCase())
const payULabel = u => esc(u.full_name || u.email)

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
  if (!payIsAdmin()) { root.innerHTML = ''; return }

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
        <div><label>Google Sheet Sync Name (optional)</label><input id="pay-newSyName" placeholder="e.g. Monthly Sheet"></div>
        <div><label>Published CSV Link (optional)</label><input id="pay-newSyUrl" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"></div>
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
            <button class="pm-x" title="Remove from pipeline & transfer files" onclick="payRemoveMember('${p.id}','${u.id}')">✕</button>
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

  // ----- Google Sheet sync (requires a created pipeline + [Confirm] before applying changes) -----
  const syncList = paySyncs.length ? paySyncs.map(s => `
    <div class="pm-member">
      <div class="pm-mname"><b>${esc(s.name)}</b>
        <small class="ins-sub">${esc(payPipeName(s.pipeline_id))} · ${s.credit_days ? s.credit_days + ' days credit · ' : ''}${s.confirmed ? 'Confirmed' : 'Pending Confirm'}</small>
        <small class="ins-sub">${s.last_sync ? 'Last sync: ' + new Date(s.last_sync).toLocaleString() + ' · ' + esc(s.last_result || '') : 'Never synced'}</small></div>
      <button class="btn small" onclick="paySyncRun('${s.id}')">Sync (Confirm)</button>
      <button class="pm-x" title="Delete" onclick="paySyncDelete('${s.id}')">✕</button>
    </div>`).join('') : '<div class="pm-empty">No Google Sheet connected yet.</div>'

  const syncCard = `
    <div class="card pm-card" style="margin-top:18px">
      <div class="pm-top"><div><div class="pm-name">Google Sheet Sync</div>
        <small class="ins-sub">Sync is linked to a created Pipeline and only applies after you click [Confirm].</small></div></div>
      <div class="pm-members" style="margin-top:14px">${syncList}</div>
      ${payPipes.length ? `<details class="pm-details" style="margin-top:14px">
        <summary>+ Connect a Google Sheet</summary>
        <ol class="ins-note" style="padding-left:18px;line-height:1.8">
          <li>Put headings in the first row of the sheet (use the Import template headings).</li>
          <li>In Google Sheets: <b>File &gt; Share &gt; Publish to web</b>, choose the sheet tab and <b>Comma-separated values (.csv)</b>, then click <b>Publish</b>.</li>
          <li>Select the created Pipeline and paste the CSV link below.</li>
        </ol>
        <div class="pay-grid">
          <div><label>Name *</label><input id="sy-name" placeholder="e.g. Insurance billing sheet"></div>
          <div><label>Published CSV link *</label><input id="sy-url" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"></div>
          <div><label>Pipeline *</label><select id="sy-pipe" onchange="paySyncPipe()"><option value="">-- Select Pipeline --</option>${pipeOpts}</select></div>
          <div><label>Credit Days</label><input id="sy-days" type="number" placeholder="e.g. 30"></div>
        </div>
        <label>Assign To (bills are split equally; leave empty to use the pipeline team)</label>
        <div class="pm-pick">${payUsers.map(u => `<label class="pm-pickItem"><input type="checkbox" class="sy-user" value="${u.id}"> ${payULabel(u)}</label>`).join('')}</div>
        <button class="btn" onclick="paySyncAdd()">Save Sheet</button>
      </details>` : '<p class="ins-note" style="margin-top:12px">Create a pipeline first to connect Google Sheet Sync.</p>'}
    </div>`

  const transfer = `
    <details class="card pm-details">
      <summary>Transfer bills (or remove from pipeline)</summary>
      <p class="ins-note">Move one user's bills to another user, or remove them from a pipeline and assign to a user.</p>
      <div class="pay-grid">
        <div><label>From User *</label><select id="tr-from"><option value="">-- Select --</option>
          ${payUsers.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select></div>
        <div><label>To User *</label><select id="tr-to"><option value="">-- Select --</option>
          <option value="split">Split equally among the pipeline team</option>
          ${payUsers.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select></div>
        <div><label>Source Pipeline</label><select id="tr-pipe"><option value="">All pipelines</option>${pipeOpts}</select></div>
        <div><label>Target Pipeline Action</label><select id="tr-targetPipe">
          <option value="keep">Keep in current pipeline</option>
          <option value="remove">Remove from pipeline (No pipeline)</option>
          ${payPipes.map(p => `<option value="${p.id}">Move to: ${esc(p.name)}</option>`).join('')}
        </select></div>
      </div>
      <label class="chk"><input type="checkbox" id="tr-unpaid" checked> Transfer unpaid bills only</label>
      <label class="chk"><input type="checkbox" id="tr-remove" checked> Remove the "From" user from pipeline teams</label>
      <button class="btn" onclick="payTransfer()">Transfer</button>
    </details>`

  root.innerHTML = head + createPanel + '<div class="pm-grid">' + cards + '</div>' + syncCard + transfer
}

// ---------- pipelines ----------
async function payCreatePipe() {
  const name = payVal('pay-newPipe')
  const d = parseInt(payVal('pay-newDays'), 10) || null
  const syName = payVal('pay-newSyName')
  const syUrl = payNormUrl(payVal('pay-newSyUrl'))
  const team = [...document.querySelectorAll('.pay-newTeam:checked')].map(x => x.value)
  if (!name) { showPopup('Incomplete form', 'Enter a pipeline name', true); return }
  if (syUrl && !/^https?:\/\//.test(syUrl)) { showPopup('Invalid sheet link', 'The link must start with https://', true); return }

  const { data, error } = await db.from('pay_pipelines').insert([{ name, default_days: d }]).select().single()
  if (error) { showPopup('Could not create pipeline', error.message, true); return }
  if (team.length) {
    const { error: e2 } = await db.from('pay_pipeline_access').insert(team.map(u => ({ pipeline_id: data.id, user_id: u })))
    if (e2) { showPopup('Pipeline created, but the team was not added', e2.message, true); payInit(); return }
    for (const u of team) await payEnsureModule(u)
  }
  let createdSyncId = null
  if (syUrl) {
    const { data: syData, error: syErr } = await db.from('pay_sync').insert([{
      name: syName || (name + ' Sheet'),
      url: syUrl,
      pipeline_id: data.id,
      credit_days: d,
      user_ids: team,
      auto: false
    }]).select().single()
    if (!syErr && syData) createdSyncId = syData.id
  }
  payNewOpen = false
  await payInit()
  if (createdSyncId) {
    paySyncRun(createdSyncId)
  } else {
    showPopup('Pipeline created', name + ' · ' + team.length + ' team member' + (team.length === 1 ? '' : 's'), false)
  }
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

// Remove member from Pipeline with option to transfer files to another user (or remove from pipeline)
function payRemoveMember(pid, uid) {
  const userBills = payRows.filter(r => r.pipeline_id === pid && r.assigned_to === uid)
  const unpaidBills = userBills.filter(r => payState(r) !== 'paid')
  const others = payUsers.filter(u => u.id !== uid)

  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Remove ${esc(payUserName(uid))} from ${esc(payPipeName(pid))}</h3>
    <p class="ins-note">This user has <b>${unpaidBills.length}</b> unpaid (${userBills.length} total) file(s) in this pipeline.</p>
    <label>Transfer their files</label>
    <select id="rm-mode" onchange="document.getElementById('rm-userBox').style.display=(this.value==='user'||this.value==='remove_pipe')?'':'none'">
      <option value="user">Transfer to another user (keep in pipeline)</option>
      <option value="remove_pipe">Remove files from this pipeline &amp; transfer to user</option>
      <option value="split">Split equally among remaining pipeline team</option>
      <option value="none">Do not transfer files (only remove from team)</option>
    </select>
    <div id="rm-userBox">
      <label>Select Target User *</label>
      <select id="rm-user"><option value="">-- Select User --</option>
        ${others.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select>
    </div>
    <label class="chk"><input type="checkbox" id="rm-unpaid" checked> Transfer unpaid files only</label>
    <button class="btn" onclick="payRemoveMemberRun('${pid}','${uid}')">Confirm Remove &amp; Transfer</button>
    <button class="btn light" onclick="payModalClose()">Cancel</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}

async function payRemoveMemberRun(pid, uid) {
  const mode = document.getElementById('rm-mode').value
  const targetUser = document.getElementById('rm-user').value
  const onlyUnpaid = document.getElementById('rm-unpaid').checked
  const list = payRows.filter(r => r.pipeline_id === pid && r.assigned_to === uid && (!onlyUnpaid || payState(r) !== 'paid'))

  if ((mode === 'user' || mode === 'remove_pipe') && !targetUser) {
    showPopup('Select user', 'Choose a target user to transfer the files to', true); return
  }

  if (list.length && mode !== 'none') {
    const ids = list.map(r => r.id)
    if (mode === 'user') {
      const err = await payBulkUpdate({ [targetUser]: ids })
      if (err) { showPopup('Transfer failed', err.message, true); return }
      await db.from('pay_pipeline_access')
        .upsert([{ pipeline_id: pid, user_id: targetUser }], { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
      await payEnsureModule(targetUser)
    } else if (mode === 'remove_pipe') {
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await db.from('pay_payments').update({ pipeline_id: null, assigned_to: targetUser }).in('id', ids.slice(i, i + 100))
        if (error) { showPopup('Transfer failed', error.message, true); return }
      }
      await payEnsureModule(targetUser)
    } else if (mode === 'split') {
      const team = payTeam(pid).filter(u => u !== uid)
      if (!team.length) { showPopup('No team members', 'No other users in this pipeline to split files', true); return }
      const picks = payPick(pid, list.length, [uid])
      const groups = {}
      list.forEach((r, i) => { (groups[picks[i]] = groups[picks[i]] || []).push(r.id) })
      const err = await payBulkUpdate(groups)
      if (err) { showPopup('Transfer failed', err.message, true); return }
    }
  }

  const { error } = await db.from('pay_pipeline_access').delete().eq('pipeline_id', pid).eq('user_id', uid)
  if (error) { showPopup('Error', error.message, true); return }
  payModalClose()
  showPopup('Removed & transferred', `${payUserName(uid)} removed from ${payPipeName(pid)}.`, false)
  payInit()
}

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

async function payTransfer() {
  const from = document.getElementById('tr-from').value
  const to = document.getElementById('tr-to').value
  const pipe = document.getElementById('tr-pipe').value
  const targetPipe = document.getElementById('tr-targetPipe').value
  const onlyUnpaid = document.getElementById('tr-unpaid').checked
  const removeTeam = document.getElementById('tr-remove').checked
  if (!from || !to) { showPopup('Incomplete form', 'Select both "From" and "To"', true); return }
  if (from === to) { showPopup('Invalid choice', '"From" and "To" must be different', true); return }
  if (targetPipe === 'remove' && to === 'split') { showPopup('Invalid choice', 'Select a specific user when removing from pipeline', true); return }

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

  for (const uid of Object.keys(groups)) {
    const ids = groups[uid]
    const patch = { assigned_to: uid }
    if (targetPipe === 'remove') patch.pipeline_id = null
    else if (targetPipe !== 'keep') patch.pipeline_id = targetPipe
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await db.from('pay_payments').update(patch).in('id', ids.slice(i, i + 100))
      if (error) { showPopup('Transfer failed', error.message, true); return }
    }
  }

  if (to !== 'split') {
    const pids = targetPipe === 'remove' ? []
      : targetPipe !== 'keep' ? [targetPipe]
      : [...new Set(list.map(r => r.pipeline_id).filter(Boolean))]
    if (pids.length) {
      await db.from('pay_pipeline_access')
        .upsert(pids.map(p => ({ pipeline_id: p, user_id: to })), { onConflict: 'pipeline_id,user_id', ignoreDuplicates: true })
    }
    await payEnsureModule(to)
  }
  if (removeTeam) {
    const q = pipe ? db.from('pay_pipeline_access').delete().eq('user_id', from).eq('pipeline_id', pipe)
      : db.from('pay_pipeline_access').delete().eq('user_id', from)
    await q
  }

  const moved = Object.values(groups).reduce((s, a) => s + a.length, 0)
  const detail = to === 'split'
    ? Object.keys(groups).map(u => payUserName(u) + ': ' + groups[u].length).join(' · ')
    : moved + ' bills to ' + payUserName(to)
  showPopup('Transfer complete', detail + (skipped ? ` · ${skipped} skipped (pipeline team is empty)` : ''), false)
  payInit()
}

// ================= GOOGLE SHEET SYNC (Requires Created Pipeline + [Confirm] only) =================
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
  const pipeId = document.getElementById('sy-pipe').value
  if (!pipeId) { showPopup('Pipeline required', 'Google Sheet Sync requires a created Pipeline. Please select a pipeline.', true); return }
  if (!name || !url) { showPopup('Incomplete form', 'Enter a name and the published CSV link', true); return }
  if (!/^https?:\/\//.test(url)) { showPopup('Invalid link', 'The link must start with https://', true); return }
  const row = {
    name, url,
    pipeline_id: pipeId,
    credit_days: parseInt(payVal('sy-days'), 10) || null,
    user_ids: [...document.querySelectorAll('.sy-user:checked')].map(x => x.value),
    auto: false
  }
  const { error } = await db.from('pay_sync').insert([row])
  if (error) { showPopup('Could not save', error.message, true); return }
  showPopup('Sheet connected', 'Click "Sync (Confirm)" to review and confirm changes.', false)
  payInit()
}

async function paySyncDelete(id) {
  if (!confirm('Disconnect this sheet? Bills that were already imported stay.')) return
  const { error } = await db.from('pay_sync').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

async function paySyncRun(id) {
  const s = paySyncs.find(x => x.id === id); if (!s) return
  if (!s.pipeline_id || !payPipes.some(p => p.id === s.pipeline_id)) {
    showPopup('Pipeline required', 'Changes only apply when a Pipeline is created and linked to this sheet.', true)
    return
  }
  if (typeof XLSX === 'undefined') { showPopup('Sync failed', 'The Excel library did not load. Please refresh the page.', true); return }
  try {
    show('Reading ' + s.name + '...', false)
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

    const built = payBuildRows(rows.slice(1), map)
    const exist = new Set(payRows.map(payKey)), seen = new Set()
    let ok = 0, dup = 0, bad = 0
    built.forEach(r => {
      if (!(r.party && r.amount > 0)) { bad++; return }
      const k = payKey(r)
      if (exist.has(k) || seen.has(k)) { dup++; return }
      seen.add(k); ok++
    })

    paySyncPreviewCache[id] = { s, built }
    document.getElementById('pay-modalBody').innerHTML = `
      <h3>Confirm Google Sheet Sync</h3>
      <p class="ins-note">Sheet: <b>${esc(s.name)}</b> · Pipeline: <b>${esc(payPipeName(s.pipeline_id))}</b></p>
      <div class="ins-impPrev">
        <p><b>${built.length}</b> total rows · <span class="ins-old"><b>${ok}</b> new to apply</span> · ${dup} duplicate · <span class="ins-red">${bad} invalid</span></p>
        <p class="ins-sub">Changes will only apply to pipeline <b>${esc(payPipeName(s.pipeline_id))}</b> after you click Confirm.</p>
      </div>
      ${ok ? `<button class="btn" id="sy-confirmBtn" onclick="paySyncConfirm('${id}')">Confirm</button>` : '<p class="ins-sub">No new rows to apply.</p>'}
      <button class="btn light" onclick="payModalClose()">Close</button>`
    document.getElementById('pay-modal').style.display = 'flex'
    show('', false)
  } catch (err) {
    showPopup('Sync preview failed', err.message, true)
  }
}

async function paySyncConfirm(id) {
  const cached = paySyncPreviewCache[id]; if (!cached) return
  const btn = document.getElementById('sy-confirmBtn')
  if (btn) { btn.disabled = true; btn.textContent = 'Applying...' }
  const { s, built } = cached
  try {
    const out = await payCommit(built, { pipe: s.pipeline_id, days: s.credit_days, chosen: s.user_ids || [] })
    const msg = `${out.added} added, ${out.dup} duplicate, ${out.bad} invalid` + (out.split ? ' · ' + out.split : '')
    await db.from('pay_sync').update({ last_sync: new Date().toISOString(), last_result: msg, confirmed: true }).eq('id', id)
    delete paySyncPreviewCache[id]
    payModalClose()
    showPopup('Sync confirmed', s.name + ': ' + msg, false)
    payInit()
  } catch (err) {
    if (btn) { btn.disabled = false; btn.textContent = 'Confirm' }
    await db.from('pay_sync').update({ last_sync: new Date().toISOString(), last_result: 'Error: ' + err.message }).eq('id', id)
    showPopup('Sync failed', err.message, true)
  }
}

// Auto-apply disabled so changes only apply on explicit [Confirm]
async function paySyncAuto() {}
