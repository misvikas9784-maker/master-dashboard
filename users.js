// ================= USERS + ACCESS CONTROL =================
const USER_FN = 'quick-service'   // name of your Supabase Edge Function that creates users
const MODULES = [['forms', 'Forms'], ['insurance', 'Insurance'], ['payment', 'Payment Tracker']]
let myRole = 'user'
let myModules = []
let usersCache = []
let acc = { pipes: [], pa: [], forms: [], fa: [] }

appInit.push(() => checkRole())
sectionReset.push(() => uaClose())

const hasModule = m => myRole === 'admin' || myModules.includes(m)

async function checkRole() {
  const { data: { user } } = await db.auth.getUser()
  if (!user) return
  const { data } = await db.from('app_users').select('role, modules').eq('id', user.id).maybeSingle()
  myRole = data ? data.role : 'user'
  myModules = data && data.modules ? data.modules : []
  document.getElementById('tabUsers').style.display = myRole === 'admin' ? '' : 'none'
  applyAccess()

  // Redraw views now that the role is known
  if (typeof loadForms === 'function') loadForms()
  if (typeof payRender === 'function') payRender()
}

// Show only the tabs this user has access to
function applyAccess() {
  MODULES.forEach(([k]) => {
    const t = document.querySelector('.tab[data-sec="' + k + '"]')
    if (t) t.style.display = hasModule(k) ? '' : 'none'
  })
  const createBtn = document.querySelector('#sec-forms .top .btn')
  if (createBtn) createBtn.style.display = myRole === 'admin' ? '' : 'none'

  const active = document.querySelector('.tab.active')
  if (active && active.style.display === 'none') {
    const first = MODULES.find(([k]) => hasModule(k))
    if (first) showSection(first[0])
    else {
      document.querySelectorAll('.section').forEach(s => s.style.display = 'none')
      show('No access has been given to you yet. Please contact the admin.', true)
    }
  }
}

// "Module Access" checkboxes inside the Create User card
;(function addModuleBoxes() {
  const btn = document.getElementById('uBtn')
  if (!btn || document.getElementById('uModules')) return
  const d = document.createElement('div')
  d.id = 'uModules'
  d.innerHTML = '<label>Module Access (Admins always get everything)</label>' +
    '<div class="pay-access" style="margin:6px 0 6px">' +
    MODULES.map(([k, l]) => '<label class="chk"><input type="checkbox" class="u-mod" value="' + k + '"> ' + l + '</label>').join('') +
    '</div><p class="ins-note" style="margin:0 0 14px">After creating the user, click "Access" to choose their pipelines and forms.</p>'
  btn.parentNode.insertBefore(d, btn)
})()

// ---------- users list ----------
async function loadUsers() {
  const [u, pl, pa, fm, fa] = await Promise.all([
    db.from('app_users').select('*').order('created_at'),
    db.from('pay_pipelines').select('id, name').order('created_at'),
    db.from('pay_pipeline_access').select('*'),
    db.from('forms').select('id, name').order('created_at'),
    db.from('form_user_access').select('*')
  ])
  if (u.error) {
    document.getElementById('userList').innerHTML = ''
    show('Error: ' + u.error.message, true); return
  }
  usersCache = u.data
  acc = { pipes: pl.data || [], pa: pa.data || [], forms: fm.data || [], fa: fa.data || [] }
  renderUsers()
}

function renderUsers() {
  const list = document.getElementById('userList')
  list.closest('table').querySelector('thead').innerHTML =
    '<tr><th>Name</th><th>Email</th><th>Role</th><th>Access Summary</th><th>Action</th></tr>'
  if (!usersCache.length) { list.innerHTML = '<tr><td colspan="5">No users</td></tr>'; return }
  list.innerHTML = usersCache.map(u => {
    let summary
    if (u.role === 'admin') {
      summary = 'All access'
    } else {
      const m = u.modules || [], parts = []
      const nf = acc.fa.filter(a => a.user_id === u.id).length
      const np = acc.pa.filter(a => a.user_id === u.id).length
      if (m.includes('forms')) parts.push('Forms (' + nf + ' form' + (nf === 1 ? '' : 's') + ')')
      if (m.includes('insurance')) parts.push('Insurance')
      if (m.includes('payment')) parts.push('Payment Tracker (' + np + ' pipeline' + (np === 1 ? '' : 's') + ')')
      summary = parts.length ? parts.join(' · ') : '<span class="ins-red">No access</span>'
    }
    return `<tr>
      <td>${esc(u.full_name || '-')}</td>
      <td>${esc(u.email || '-')}</td>
      <td>${esc(u.role)}</td>
      <td>${summary}</td>
      <td>
        ${u.role === 'admin' ? '' : `<button class="btn small" onclick="accessOpen('${u.id}')">Access</button>`}
        <button class="btn small danger" onclick="deleteUser('${u.id}')">Remove</button>
      </td></tr>`
  }).join('')
}

// ---------- access screen ----------
function uaModal(html) {
  let m = document.getElementById('ua-modal')
  if (!m) {
    m = document.createElement('div')
    m.id = 'ua-modal'
    m.className = 'ins-overlay'
    m.innerHTML = '<div class="ins-modalCard" id="ua-modalBody"></div>'
    m.onclick = e => { if (e.target === m) uaClose() }
    document.body.appendChild(m)
  }
  document.getElementById('ua-modalBody').innerHTML = html
  m.style.display = 'flex'
}
function uaClose() {
  const m = document.getElementById('ua-modal')
  if (m) m.style.display = 'none'
}

function accessOpen(uid) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  const mods = u.modules || []
  const payOn = mods.includes('payment'), formsOn = mods.includes('forms')
  const hasPipe = pid => acc.pa.some(a => a.pipeline_id === pid && a.user_id === uid)
  const hasForm = fid => acc.fa.some(a => a.form_id === fid && a.user_id === uid)

  uaModal(`
    <h3>Access: ${esc(u.full_name || u.email)}</h3>
    <p class="ins-note">${esc(u.email || '')}. Changes are saved instantly. The user sees them after refreshing the page.</p>

    <h4>1. Modules (tabs this user can open)</h4>
    <div class="pay-access" style="margin-bottom:18px">
      ${MODULES.map(([k, l]) => `<label class="chk"><input type="checkbox" ${mods.includes(k) ? 'checked' : ''}
        onchange="uaSetModule('${uid}','${k}',this.checked)"> ${l}</label>`).join('')}
    </div>

    <h4>2. Payment Tracker: pipelines this user can see</h4>
    ${payOn ? '' : '<p class="ins-note">Turn on the Payment Tracker module above first.</p>'}
    <div class="pay-access" style="flex-direction:column;margin-bottom:18px">
      ${acc.pipes.length ? acc.pipes.map(p => `<label class="chk"><input type="checkbox" ${hasPipe(p.id) ? 'checked' : ''} ${payOn ? '' : 'disabled'}
        onchange="uaTogglePipe('${uid}','${p.id}',this.checked)"> ${esc(p.name)}</label>`).join('')
        : '<small class="ins-sub">No pipelines yet. Create one in Payment Tracker > Settings.</small>'}
    </div>

    <h4>3. Forms this user can fill</h4>
    ${formsOn ? '' : '<p class="ins-note">Turn on the Forms module above first.</p>'}
    <div class="pay-access" style="flex-direction:column;margin-bottom:18px">
      ${acc.forms.length ? acc.forms.map(f => `<label class="chk"><input type="checkbox" ${hasForm(f.id) ? 'checked' : ''} ${formsOn ? '' : 'disabled'}
        onchange="uaToggleForm('${uid}','${f.id}',this.checked)"> ${esc(f.name)}</label>`).join('')
        : '<small class="ins-sub">No forms yet.</small>'}
    </div>

    <button class="btn light" onclick="uaClose()">Close</button>`)
}

async function uaSetModule(uid, mod, on) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  const cur = new Set(u.modules || [])
  if (on) cur.add(mod); else cur.delete(mod)
  const arr = [...cur]
  const { error } = await db.from('app_users').update({ modules: arr }).eq('id', uid)
  if (error) { show('Error: ' + error.message, true); accessOpen(uid); return }
  u.modules = arr
  renderUsers()
  accessOpen(uid)
}

async function uaTogglePipe(uid, pid, on) {
  if (!on) {
    const { count } = await db.from('pay_payments').select('id', { count: 'exact', head: true })
      .eq('assigned_to', uid).eq('pipeline_id', pid)
    if (count && !confirm('This user has ' + count + ' bill(s) assigned in this pipeline. They will no longer see them. ' +
      'Use Payment Tracker > Settings > Transfer to move the bills first. Remove access anyway?')) {
      accessOpen(uid); return
    }
  }
  const q = on
    ? db.from('pay_pipeline_access').insert([{ pipeline_id: pid, user_id: uid }])
    : db.from('pay_pipeline_access').delete().eq('pipeline_id', pid).eq('user_id', uid)
  const { error } = await q
  if (error) { show('Error: ' + error.message, true); accessOpen(uid); return }
  if (on) acc.pa.push({ pipeline_id: pid, user_id: uid })
  else acc.pa = acc.pa.filter(a => !(a.pipeline_id === pid && a.user_id === uid))
  renderUsers()
}

async function uaToggleForm(uid, fid, on) {
  const q = on
    ? db.from('form_user_access').insert([{ form_id: fid, user_id: uid }])
    : db.from('form_user_access').delete().eq('form_id', fid).eq('user_id', uid)
  const { error } = await q
  if (error) { show('Error: ' + error.message, true); accessOpen(uid); return }
  if (on) acc.fa.push({ form_id: fid, user_id: uid })
  else acc.fa = acc.fa.filter(a => !(a.form_id === fid && a.user_id === uid))
  renderUsers()
}

// ---------- create / remove ----------
async function createUser() {
  const full_name = document.getElementById('uName').value.trim()
  const email = document.getElementById('uEmail').value.trim()
  const password = document.getElementById('uPass').value
  const role = document.getElementById('uRole').value
  const modules = [...document.querySelectorAll('.u-mod:checked')].map(x => x.value)
  if (!email || password.length < 6) {
    showPopup('Incomplete form', 'Enter an email and a password of at least 6 characters', true); return
  }
  const btn = document.getElementById('uBtn')
  btn.disabled = true; btn.textContent = 'Creating...'
  const { data, error } = await db.functions.invoke(USER_FN, {
    body: { email, password, full_name, role }
  })
  btn.disabled = false; btn.textContent = 'Create User'
  if (error || (data && data.error)) {
    let msg = (data && data.error) || error.message
    try { if (error && error.context) { const j = await error.context.json(); msg = j.error || msg } } catch (e) {}
    showPopup('Could not create user', msg, true); return
  }
  if (data && data.id && role !== 'admin') {
    await db.from('app_users').update({ modules }).eq('id', data.id)
  }
  showPopup('User created', email + ' can now log in. Click "Access" to choose pipelines and forms.', false)
  ;['uName', 'uEmail', 'uPass'].forEach(id => document.getElementById(id).value = '')
  document.querySelectorAll('.u-mod').forEach(c => c.checked = false)
  loadUsers()
}

async function deleteUser(id) {
  if (!confirm('Remove this user from the app? (Their login stays active in Supabase; they are only removed from this list.)')) return
  const { error } = await db.from('app_users').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  loadUsers()
}
