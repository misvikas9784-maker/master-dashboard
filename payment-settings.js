// ================= PAYMENT SETTINGS (pipeline cards with Team & Access) =================
// Loaded after payment.js. It replaces payRenderSettings and payCreatePipe.

let payNewOpen = false

// make sure a user can open the Payment Tracker tab
async function payEnsureModule(uid) {
  const u = payUsers.find(x => x.id === uid)
  if (!u || u.role === 'admin') return
  const { data } = await db.from('app_users').select('modules').eq('id', uid).maybeSingle()
  const m = (data && data.modules) || []
  if (!m.includes('payment')) await db.from('app_users').update({ modules: [...m, 'payment'] }).eq('id', uid)
}

const payInitial = u => esc((u.full_name || u.email || '?').charAt(0).toUpperCase())
const payULabel = u => esc(u.full_name || u.email)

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

  root.innerHTML = head + createPanel + '<div class="pm-grid">' + cards + '</div>' + transfer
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

async function payCreatePipe() {
  const name = document.getElementById('pay-newPipe').value.trim()
  const d = parseInt(document.getElementById('pay-newDays').value, 10) || null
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
