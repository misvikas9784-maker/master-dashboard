// ================= PAYMENT SETTINGS (3-outlet pipelines, transfer modal, 5-min Google Sheet auto-sync) =================
let payNewOpen = false
let paySyncPreviewCache = {}
let paySyncRunning = false
let paySyncTimer = null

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
  payEnsureAutoTimer()

  const unpaidOf = (pid, uid) => payRows.filter(r => r.pipeline_id === pid && r.assigned_to === uid && payState(r) !== 'paid').length

  const head = `
    <div class="pm-head">
      <div>
        <h3>Outlets &amp; Pipelines</h3>
        <small class="ins-sub">Create a pipeline for each outlet. Users only see the pipelines and bills assigned to them.</small>
      </div>
      <div class="pm-headBtns">
        <button class="btn light" onclick="payTransferModalOpen()">🔄 Transfer Bills</button>
        <button class="btn light" onclick="payImportOpen('sheet')">📊 Sheet Sync</button>
        <button class="btn" onclick="payNewToggle()">${payNewOpen ? 'Cancel' : '+ New Pipeline'}</button>
      </div>
    </div>`

  const createPanel = payNewOpen ? `
    <div class="card pm-create">
      <h3 style="margin-bottom:12px">Create New Outlet / Pipeline</h3>
      <div class="pay-grid">
        <div><label>Pipeline / Outlet Name *</label><input id="pay-newPipe" placeholder="e.g. Outlet 1 - Sales"></div>
        <div><label>Credit Days (default)</label><input id="pay-newDays" type="number" placeholder="e.g. 30"></div>
        <div><label>Google Sheet Link (optional)</label><input id="pay-newSyUrl" placeholder="https://docs.google.com/spreadsheets/d/..."></div>
        <div><label>Sheet Tab Name (optional)</label><input id="pay-newSyTab" placeholder="e.g. Sheet1"></div>
        <div><label>Sheet Range (optional)</label><input id="pay-newSyRange" placeholder="e.g. A1:H200 or A2:H"></div>
      </div>
      <label>Team Members (only selected users can access this pipeline)</label>
      <div style="margin:6px 0 14px">${payUserDropdownHtml('ps-teamDd', 'pay-newTeam', '-- Select Team Members --', '')}</div>
      <button class="btn" onclick="payCreatePipe()">Create Pipeline</button>
    </div>` : ''

  const cards = payPipes.length ? payPipes.map(p => {
    const bills = payRows.filter(r => r.pipeline_id === p.id)
    const unpaid = bills.filter(r => payState(r) !== 'paid').length
    const none = bills.filter(r => !r.assigned_to && payState(r) !== 'paid').length
    const team = payAccess.filter(a => a.pipeline_id === p.id).map(a => payUsers.find(u => u.id === a.user_id)).filter(Boolean)
    const rest = payUsers.filter(u => !team.some(t => t.id === u.id))
    const pipeSyncs = paySyncs.filter(s => s.pipeline_id === p.id)

    return `
    <div class="card pm-card">
      <div class="pm-top">
        <div>
          <div class="pm-name">${esc(p.name)}</div>
          <div class="pm-chips">
            <span class="pm-chip">${p.default_days ? p.default_days + ' days credit' : 'No default credit'}</span>
            ${pipeSyncs.map(s => `<span class="pm-chip pm-chip-blue">📊 ${esc(s.name)}${s.auto ? ' · ⏱️5m' : ''}</span>`).join('')}
          </div>
        </div>
        <div class="pm-actions">
          <button class="btn small light" onclick="payTransferModalOpen('${p.id}')" title="Transfer bills of this pipeline">🔄 Transfer</button>
          ${pipeSyncs.length ? `<button class="btn small" onclick="paySyncRun('${pipeSyncs[0].id}')">Sync</button>` : ''}
          <button class="btn small light" onclick="payRenamePipe('${p.id}')">Rename</button>
          <button class="btn small light" onclick="payPipeDays('${p.id}')">Days</button>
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
        <select id="pm-sel-${p.id}"><option value="">Add a user to team...</option>
          ${rest.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select>
        <button class="btn small" onclick="payAddMember('${p.id}')">+ Add</button>
      </div>

      ${none ? `<button class="btn small light" style="margin-top:12px;width:100%" onclick="payDistribute('${p.id}')">⚡ Distribute ${none} unassigned bills to team</button>` : ''}
    </div>`
  }).join('') : '<div class="empty">No pipelines yet. Click "+ New Pipeline" to create one for each outlet.</div>'

  const syncList = paySyncs.length ? `
    <div class="card pm-card" style="margin-top:18px">
      <div class="pm-top" style="margin-bottom:12px">
        <div>
          <div class="pm-name">Connected Google Sheets (Auto-Sync Every 5 Min)</div>
          <small class="ins-sub">Sheets with Auto-5m ON automatically sync every 5 minutes while Admin is signed in.</small>
        </div>
        <button class="btn small light" onclick="payImportOpen('sheet')">+ Connect / Import Sheet</button>
      </div>
      <div class="pm-members">
        ${paySyncs.map(s => `
          <div class="pm-member">
            <div class="pm-mname">
              <b>${esc(s.name)}</b>
              <small class="ins-sub">${esc(payPipeName(s.pipeline_id) || 'No pipeline')}${s.sheet_name ? ' · Tab: ' + esc(s.sheet_name) : ''}${s.sheet_range ? ' · Range: ' + esc(s.sheet_range) : ''} · ${s.credit_days ? s.credit_days + 'd credit · ' : ''}${s.last_sync ? 'Last: ' + new Date(s.last_sync).toLocaleString('en-IN') : 'Never synced'}</small>
              ${s.last_result ? `<small class="ins-sub">${esc(s.last_result)}</small>` : ''}
            </div>
            <button class="btn small ${s.auto ? '' : 'light'}" onclick="paySyncToggleAuto('${s.id}')" title="Toggle 5-minute auto sync">⏱️ 5m: ${s.auto ? 'ON' : 'OFF'}</button>
            <button class="btn small light" onclick="paySyncEditOpen('${s.id}')">Edit</button>
            <button class="btn small" onclick="paySyncRun('${s.id}')">🔄 Sync</button>
            <button class="pm-x" title="Disconnect" onclick="paySyncDelete('${s.id}')">✕</button>
          </div>`).join('')}
      </div>
    </div>` : ''

  root.innerHTML = head + createPanel + '<div class="pm-grid">' + cards + '</div>' + syncList
}

// ---------- clean Transfer Modal ----------
function payTransferModalOpen(presetPipeId) {
  const pipeOpts = payPipes.map(p => `<option value="${p.id}" ${p.id === presetPipeId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>🔄 Transfer Bills</h3>
    <p class="ins-note">Move bills cleanly from one user to another, or move them across outlet pipelines.</p>
    <div class="ins-grid2">
      <div><label>From User *</label>
        <select id="tr-from" onchange="payTransferPreview()"><option value="">-- Select User --</option>
          ${payUsers.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select></div>
      <div><label>Source Outlet / Pipeline</label>
        <select id="tr-pipe" onchange="payTransferPreview()"><option value="">All pipelines</option>${pipeOpts}</select></div>
      <div><label>Transfer To *</label>
        <select id="tr-to"><option value="">-- Select Target --</option>
          <option value="split">⚡ Split equally among pipeline team</option>
          ${payUsers.map(u => `<option value="${u.id}">${payULabel(u)}</option>`).join('')}</select></div>
      <div><label>Target Pipeline Action</label>
        <select id="tr-targetPipe">
          <option value="keep">Keep in current pipeline</option>
          <option value="remove">Remove from pipeline (No pipeline)</option>
          ${payPipes.map(p => `<option value="${p.id}">Move to: ${esc(p.name)}</option>`).join('')}
        </select></div>
    </div>
    <div id="tr-preview" class="ins-note" style="margin:6px 0 12px">Select "From User" to see matching bills.</div>
    <label class="chk"><input type="checkbox" id="tr-unpaid" checked onchange="payTransferPreview()"> Transfer unpaid bills only</label>
    <label class="chk"><input type="checkbox" id="tr-remove" checked> Remove the "From" user from pipeline teams</label>
    <div class="pay-acts" style="margin-top:14px">
      <button class="btn" onclick="payTransfer()">🔄 Confirm Transfer</button>
      <button class="btn light" onclick="payModalClose()">Cancel</button>
    </div>`
  document.getElementById('pay-modal').style.display = 'flex'
}

function payTransferPreview() {
  const from = (document.getElementById('tr-from') || {}).value
  const pipe = (document.getElementById('tr-pipe') || {}).value
  const onlyUnpaid = (document.getElementById('tr-unpaid') || {}).checked
  const el = document.getElementById('tr-preview')
  if (!el) return
  if (!from) { el.innerHTML = 'Select "From User" to see matching bills.'; return }
  const cnt = payRows.filter(r => r.assigned_to === from && (!pipe || r.pipeline_id === pipe) && (!onlyUnpaid || payState(r) !== 'paid')).length
  el.innerHTML = cnt
    ? `<span class="ins-old"><b>${cnt}</b> matching bill${cnt === 1 ? '' : 's'} ready to transfer.</span>`
    : `<span class="ins-amber">0 matching bills found for this selection.</span>`
}

// ---------- pipelines ----------
async function payCreatePipe() {
  const name = payVal('pay-newPipe')
  const d = parseInt(payVal('pay-newDays'), 10) || null
  const syUrl = payNormUrl(payVal('pay-newSyUrl'))
  const syTab = (document.getElementById('pay-newSyTab') ? document.getElementById('pay-newSyTab').value.trim() : '') || null
  const syRange = (document.getElementById('pay-newSyRange') ? document.getElementById('pay-newSyRange').value.trim() : '') || null
  const team = [...document.querySelectorAll('.pay-newTeam:checked')].map(x => x.value)
  if (!name) { showPopup('Incomplete form', 'Enter a pipeline / outlet name', true); return }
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
      name: name + ' Sheet',
      url: syUrl,
      pipeline_id: data.id,
      credit_days: d,
      user_ids: team,
      sheet_name: syTab,
      sheet_range: syRange,
      auto: true
    }]).select().single()
    if (syErr) showPopup('Sheet link save failed', syErr.message, true)
    else if (syData) createdSyncId = syData.id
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
    <div class="pay-acts">
      <button class="btn" onclick="payRemoveMemberRun('${pid}','${uid}')">Confirm Remove &amp; Transfer</button>
      <button class="btn light" onclick="payModalClose()">Cancel</button>
    </div>`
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
  payModalClose()
  showPopup('Transfer complete', detail + (skipped ? ` · ${skipped} skipped (pipeline team is empty)` : ''), false)
  payInit()
}

// ================= GOOGLE SHEET SYNC (Manual Confirm + Edit + 5-Min Auto Sync) =================
function paySyncEditOpen(id) {
  const s = paySyncs.find(x => x.id === id); if (!s) return
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>Edit Google Sheet Sync</h3>
    <div class="ins-grid2">
      <div><label>Connection Name *</label><input id="se-name" value="${esc(s.name)}"></div>
      <div><label>Credit Days</label><input id="se-days" type="number" value="${s.credit_days || ''}" placeholder="e.g. 30"></div>
      <div style="grid-column:1/-1"><label>Google Sheet Link *</label><input id="se-url" value="${esc(s.url)}"></div>
      <div><label>Sheet Name / Tab Name (optional)</label><input id="se-tab" value="${esc(s.sheet_name || '')}" placeholder="e.g. Sheet1"></div>
      <div><label>Range (optional)</label><input id="se-range" value="${esc(s.sheet_range || '')}" placeholder="e.g. A1:H200 or A2:H"></div>
    </div>
    <label class="chk"><input type="checkbox" id="se-auto" ${s.auto ? 'checked' : ''}> ⏱️ Auto-sync every 5 minutes</label>
    <div class="pay-acts">
      <button class="btn" onclick="paySyncEditSave('${id}')">Save Changes</button>
      <button class="btn light" onclick="payModalClose()">Cancel</button>
    </div>`
  document.getElementById('pay-modal').style.display = 'flex'
}

async function paySyncEditSave(id) {
  const name = payVal('se-name')
  const url = payNormUrl(payVal('se-url'))
  const sName = payVal('se-tab') || null
  const sRange = payVal('se-range') || null
  const days = parseInt(payVal('se-days'), 10) || null
  const auto = document.getElementById('se-auto').checked
  if (!name || !url || !/^https?:\/\//.test(url)) {
    showPopup('Invalid input', 'Enter a valid name and https:// Google Sheet link', true); return
  }
  const { error } = await db.from('pay_sync').update({
    name, url, sheet_name: sName, sheet_range: sRange, credit_days: days, auto
  }).eq('id', id)
  if (error) { showPopup('Error', error.message, true); return }
  payModalClose()
  showPopup('Updated', name + ' saved.', false)
  await payInit()
  if (auto) paySyncAuto(true)
}

async function paySyncToggleAuto(id) {
  const s = paySyncs.find(x => x.id === id); if (!s) return
  const next = !s.auto
  const { error } = await db.from('pay_sync').update({ auto: next }).eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  s.auto = next
  show(s.name + ': 5-min Auto-Sync ' + (next ? 'ON' : 'OFF'), false)
  payRenderSettings()
  if (next) paySyncAuto(true)
}

async function paySyncDelete(id) {
  if (!confirm('Disconnect this sheet? Bills that were already imported stay.')) return
  const { error } = await db.from('pay_sync').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  payInit()
}

async function paySyncRun(id) {
  const s = paySyncs.find(x => x.id === id); if (!s) return
  if (s.pipeline_id && !payPipes.some(p => p.id === s.pipeline_id)) {
    showPopup('Pipeline required', 'Changes only apply when a valid Pipeline is linked to this sheet.', true)
    return
  }
  try {
    show('Reading ' + s.name + '...', false)
    const rows = await payReadGoogleSheet(s.url, s.sheet_name, s.sheet_range)
    if (rows.length < 2) throw new Error('The sheet/range has no data rows.')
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
      <p class="ins-note">Sheet: <b>${esc(s.name)}</b> · Pipeline: <b>${esc(payPipeName(s.pipeline_id) || 'No pipeline')}</b>
      ${s.sheet_name ? ` · Tab: <b>${esc(s.sheet_name)}</b>` : ''}${s.sheet_range ? ` · Range: <b>${esc(s.sheet_range)}</b>` : ''}</p>
      <div class="ins-impPrev">
        <p><b>${built.length}</b> total rows · <span class="ins-old"><b>${ok}</b> new to apply</span> · ${dup} duplicate · <span class="ins-red">${bad} invalid</span></p>
        <p class="ins-sub">Changes will apply after you click Confirm.</p>
      </div>
      <div class="pay-acts">
        ${ok ? `<button class="btn" id="sy-confirmBtn" onclick="paySyncConfirm('${id}')">Confirm Sync</button>` : '<p class="ins-sub">No new rows to apply.</p>'}
        <button class="btn light" onclick="payModalClose()">Close</button>
      </div>`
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
    const out = await payCommit(built, { pipe: s.pipeline_id || null, days: s.credit_days, chosen: s.user_ids || [] })
    const msg = `${out.added} added, ${out.dup} duplicate, ${out.bad} invalid` + (out.split ? ' · ' + out.split : '')
    await db.from('pay_sync').update({ last_sync: new Date().toISOString(), last_result: msg, confirmed: true }).eq('id', id)
    delete paySyncPreviewCache[id]
    payModalClose()
    showPopup('Sync confirmed', s.name + ': ' + msg, false)
    payInit()
  } catch (err) {
    if (btn) { btn.disabled = false; btn.textContent = 'Confirm Sync' }
    await db.from('pay_sync').update({ last_sync: new Date().toISOString(), last_result: 'Error: ' + err.message }).eq('id', id)
    showPopup('Sync failed', err.message, true)
  }
}

function payEnsureAutoTimer() {
  if (paySyncTimer || typeof payIsAdmin !== 'function' || !payIsAdmin()) return
  paySyncTimer = setInterval(() => {
    if (typeof payLoaded !== 'undefined' && payLoaded && payIsAdmin()) paySyncAuto(false)
  }, 5 * 60 * 1000)
}

async function paySyncAuto(force) {
  payEnsureAutoTimer()
  if (!payIsAdmin() || paySyncRunning || typeof XLSX === 'undefined') return
  const list = paySyncs.filter(s => s.auto && (!s.pipeline_id || payPipes.some(p => p.id === s.pipeline_id)))
  if (!list.length) return

  paySyncRunning = true
  let totalAdded = 0
  try {
    for (const s of list) {
      if (!force && s.last_sync && (Date.now() - new Date(s.last_sync).getTime() < 4.5 * 60 * 1000)) continue
      const now = new Date().toISOString()
      try {
        const rows = await payReadGoogleSheet(s.url, s.sheet_name, s.sheet_range)
        if (rows.length < 2) {
          const msg = 'Auto skipped: No data rows found'
          s.last_sync = now; s.last_result = msg
          await db.from('pay_sync').update({ last_sync: now, last_result: msg }).eq('id', s.id)
          continue
        }
        const head = rows[0].map((h, i) => String(h).trim() || ('Column ' + (i + 1)))
        const map = payAutoMap(head)
        if (map.party < 0 || map.amount < 0) {
          const msg = 'Auto error: Party/Amount column not matched (' + head.join(', ') + ')'
          s.last_sync = now; s.last_result = msg
          await db.from('pay_sync').update({ last_sync: now, last_result: msg }).eq('id', s.id)
          continue
        }
        const out = await payCommit(payBuildRows(rows.slice(1), map), {
          pipe: s.pipeline_id || null, days: s.credit_days, chosen: s.user_ids || []
        })
        const msg = `Auto: ${out.added} added, ${out.dup} dup` + (out.split ? ' · ' + out.split : '')
        s.last_sync = now
        s.last_result = msg
        await db.from('pay_sync').update({ last_sync: now, last_result: msg, confirmed: true }).eq('id', s.id)
        if (out.added > 0) {
          totalAdded += out.added
          const { data: freshRows } = await db.from('pay_payments').select('*').order('created_at', { ascending: false })
          if (freshRows) payRows = freshRows
        }
      } catch (err) {
        const msg = 'Auto error: ' + err.message
        s.last_sync = now; s.last_result = msg
        await db.from('pay_sync').update({ last_sync: now, last_result: msg }).eq('id', s.id)
      }
    }
    if (totalAdded > 0) {
      show(`⏱️ Auto-sync: ${totalAdded} new bill${totalAdded === 1 ? '' : 's'} added`, false)
      await payInit()
    } else {
      const sEl = document.getElementById('pay-v-settings')
      if (sEl && sEl.offsetParent !== null) payRenderSettings()
    }
  } finally {
    paySyncRunning = false
  }
}

// Auto-start 5-min timer safely after load
setTimeout(() => {
  if (typeof payLoaded !== 'undefined' && payLoaded && typeof payIsAdmin === 'function' && payIsAdmin()) {
    paySyncAuto(false)
  }
}, 4000)
