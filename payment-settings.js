// ================= PAYMENT SETTINGS (3-outlet pipelines, team access, transfer modal, sheet sync) =================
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
        <div><label>Google Sheet CSV Link (optional)</label><input id="pay-newSyUrl" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"></div>
      </div>
      <label>Team Members (only selected users can access this pipeline)</label>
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
    const pipeSyncs = paySyncs.filter(s => s.pipeline_id === p.id)

    return `
    <div class="card pm-card">
      <div class="pm-top">
        <div>
          <div class="pm-name">${esc(p.name)}</div>
          <div class="pm-chips">
            <span class="pm-chip">${p.default_days ? p.default_days + ' days credit' : 'No default credit'}</span>
            ${pipeSyncs.map(s => `<span class="pm-chip pm-chip-blue">📊 ${esc(s.name)}</span>`).join('')}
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
          <div class="pm-name">Connected Google Sheets</div>
          <small class="ins-sub">Manage saved sheet connections. You can also sync or add new sheets directly from "Import Billing".</small>
        </div>
        <button class="btn small light" onclick="payImportOpen('sheet')">+ Connect / Import Sheet</button>
      </div>
      <div class="pm-members">
        ${paySyncs.map(s => `
          <div class="pm-member">
            <div class="pm-mname">
              <b>${esc(s.name)}</b>
              <small class="ins-sub">${esc(payPipeName(s.pipeline_id))} · ${s.credit_days ? s.credit_days + ' days credit · ' : ''}${s.last_sync ? 'Last sync: ' + new Date(s.last_sync).toLocaleString() : 'Never synced'}</small>
              ${s.last_result ? `<small class="ins-sub">${esc(s.last_result)}</small>` : ''}
            </div>
            <button class="btn small" onclick="paySyncRun('${s.id}')">🔄 Sync (Confirm)</button>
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

// ================= GOOGLE SHEET SYNC (Confirm modal) =================
function payNormUrl(u) {
  u = String(u || '').trim()
  if (/\/pubhtml/.test(u)) {
    u = u.replace('/pubhtml', '/pub')
    if (!/output=csv/.test(u)) u += (u.includes('?') ? '&' : '?') + 'output=csv'
  }
  return u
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
    const out = await payCommit(built, { pipe: s.pipeline_id, days: s.credit_days, chosen: s.user_ids || [] })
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

async function paySyncAuto() {}
