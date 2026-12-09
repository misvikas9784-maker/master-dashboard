// ================= USERS: list / create / permissions =================
const USER_FN = 'quick-service'   // name of your Supabase Edge Function that creates users
const MODULES = [
  ['forms', 'Forms'],
  ['insurance', 'Insurance'],
  ['payment', 'Payment Tracker'],
  ['revenue', 'Revenue']
]
const MOD_INFO = {
  forms: { ico: '📋', desc: 'Build and fill forms' },
  insurance: { ico: '🛡️', desc: 'Leads, renewals and follow-ups' },
  payment: { ico: '💳', desc: 'Bills, follow-ups and reports' },
  revenue: { ico: '📊', desc: 'DMS billing & revenue reports' }
}
let myRole = 'user'
let myModules = []
let myId = null
let usersCache = []
let usPipes = {}   // user_id -> number of pipelines
let usForms = {}   // user_id -> number of forms
let usView = 'list'

appInit.push(() => checkRole())
sectionReset.push(() => usModalClose())

const hasModule = m => myRole === 'admin' || myModules.includes(m)

async function checkRole() {
  const { data: { user } } = await db.auth.getUser()
  if (!user) return
  myId = user.id
  const { data } = await db.from('app_users').select('role, modules').eq('id', user.id).maybeSingle()
  myRole = data ? data.role : 'user'
  myModules = data && data.modules ? data.modules : []
  document.getElementById('tabUsers').style.display = myRole === 'admin' ? '' : 'none'
  applyAccess()
  if (typeof loadForms === 'function') loadForms()
  if (typeof payRender === 'function') payRender()
  if (typeof revRender === 'function' && hasModule('revenue')) revRender()
}

// Show only the tabs this user can open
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

// ================= popups: modal, confirm, toast =================
let usPending = null

function usModal(html) {
  let m = document.getElementById('us-modal')
  if (!m) {
    m = document.createElement('div')
    m.id = 'us-modal'
    m.className = 'us-overlay'
    m.onclick = e => { if (e.target === m) usModalClose() }
    document.body.appendChild(m)
  }
  m.innerHTML = '<div class="us-modalCard">' + html + '</div>'
  m.style.display = 'flex'
}
function usModalClose() {
  const m = document.getElementById('us-modal')
  if (m) m.style.display = 'none'
  if (usPending) { const r = usPending; usPending = null; r(false) }
}

function usConfirm(title, text, okLabel, danger) {
  return new Promise(res => {
    usModal(`<div class="us-dlg">
      <div class="us-dlgIcon ${danger ? 'bad' : ''}">${danger ? '!' : '?'}</div>
      <h3>${esc(title)}</h3><p>${esc(text)}</p>
      <div class="us-dlgBtns">
        <button class="btn light" id="us-no">Cancel</button>
        <button class="btn ${danger ? 'us-btnBad' : ''}" id="us-yes">${esc(okLabel || 'Confirm')}</button>
      </div></div>`)
    usPending = res
    document.getElementById('us-no').onclick = () => usModalClose()
    document.getElementById('us-yes').onclick = () => {
      usPending = null
      const m = document.getElementById('us-modal'); if (m) m.style.display = 'none'
      res(true)
    }
  })
}

function usToast(msg, type) {
  let box = document.getElementById('us-toasts')
  if (!box) { box = document.createElement('div'); box.id = 'us-toasts'; document.body.appendChild(box) }
  const t = document.createElement('div')
  t.className = 'us-toast ' + (type || 'ok')
  t.innerHTML = '<span>' + (type === 'bad' ? '!' : '✓') + '</span>' + esc(msg)
  box.appendChild(t)
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300) }, 2800)
}

function usCopy(btn) {
  const txt = btn.dataset.copy || ''
  const done = () => { const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = o }, 1400) }
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done)
  else done()
}

// ================= build the Users section =================
function usBuild() {
  const sec = document.getElementById('sec-users')
  if (!sec || sec.dataset.built) return
  sec.dataset.built = '1'
  sec.innerHTML = `
    <div class="top">
      <div><h1>Users</h1><small>Create users and manage what each person can access</small></div>
      <div><button class="btn" onclick="usSetView('create')">+ New User</button></div>
    </div>

    <div class="pay-stats pay-stats4" id="us-kpis"></div>

    <div class="us-bar">
      <button class="us-tab active" data-v="list" onclick="usSetView('list')">👥 All Users</button>
      <button class="us-tab" data-v="create" onclick="usSetView('create')">➕ Create User</button>
      <button class="us-tab" data-v="perm" onclick="usSetView('perm')">🔐 Permissions</button>
    </div>

    <div id="us-v-list">
      <div class="us-tools">
        <input id="us-search" placeholder="Search by name or email..." oninput="renderUsers()">
        <select id="us-roleF" onchange="renderUsers()">
          <option value="all">All roles</option><option value="admin">Admins</option><option value="user">Users</option>
        </select>
      </div>
      <div class="us-grid" id="us-grid"><div class="empty">Loading...</div></div>
    </div>

    <div id="us-v-create" style="display:none">
      <div class="us-createWrap">
        <div class="card us-create">
          <h3>Account details</h3>
          <div class="us-two">
            <div><label>Full name</label><input id="uName" placeholder="e.g. Rahul Sharma"></div>
            <div><label>Email *</label><input id="uEmail" type="email" placeholder="user@email.com"></div>
          </div>
          <label>Password * (at least 6 characters)</label>
          <div class="us-passRow">
            <input id="uPass" type="password" placeholder="Password">
            <button type="button" class="btn light" onclick="usShowPass()" id="uShow">Show</button>
            <button type="button" class="btn light" onclick="usGenPass()">Generate</button>
          </div>

          <h3 style="margin-top:22px">Role</h3>
          <div class="us-segs">
            <label class="us-seg"><input type="radio" name="uRole" value="user" checked onchange="usRoleChanged()">
              <span><b>User</b><small>Sees only what you allow</small></span></label>
            <label class="us-seg"><input type="radio" name="uRole" value="admin" onchange="usRoleChanged()">
              <span><b>Admin</b><small>Full access and can manage users</small></span></label>
          </div>

          <div id="uModules">
            <h3 style="margin-top:22px">Modules</h3>
            <div class="us-modGrid">
              ${MODULES.map(([k, l]) => `
                <label class="us-modCard"><input type="checkbox" class="u-mod" value="${k}">
                  <span class="us-modIco">${MOD_INFO[k].ico}</span>
                  <span><b>${l}</b><small>${MOD_INFO[k].desc}</small></span></label>`).join('')}
            </div>
          </div>
          <p class="ins-note" id="uAdminNote" style="display:none">Admins automatically get access to every module.</p>
          <button class="btn" id="uBtn" onclick="createUser()" style="margin-top:20px">Create User</button>
        </div>

        <div class="card us-side">
          <h3>How access works</h3>
          <div class="us-step"><i>1</i><div><b>Modules</b><small>Choose which tabs the user can open (Forms, Insurance, Payment, Revenue).</small></div></div>
          <div class="us-step"><i>2</i><div><b>Pipelines</b><small>Set in Payment Tracker &gt; Settings. The user only sees bills of their pipelines.</small></div></div>
          <div class="us-step"><i>3</i><div><b>Forms</b><small>Set with the Access button in Forms. The user only sees the forms shared with them.</small></div></div>
        </div>
      </div>
    </div>

    <div id="us-v-perm" style="display:none">
      <div class="card">
        <table>
          <thead><tr><th>User</th><th>Role</th><th class="c">Forms</th><th class="c">Insurance</th><th class="c">Payment Tracker</th><th class="c">Revenue</th><th>Pipelines</th><th>Forms Access</th></tr></thead>
          <tbody id="permList"><tr><td colspan="8">Loading...</td></tr></tbody>
        </table>
      </div>
      <p class="ins-note" style="margin-top:12px">Changes save instantly. The user sees them after refreshing the page. Admins always have full access.</p>
    </div>`
}
usBuild()

// ---------- sub navigation ----------
function usSetView(v) {
  usView = v
  ;['list', 'create', 'perm'].forEach(x => {
    const el = document.getElementById('us-v-' + x)
    if (el) el.style.display = x === v ? '' : 'none'
  })
  document.querySelectorAll('.us-tab').forEach(t => t.classList.toggle('active', t.dataset.v === v))
}

const usRole = () => (document.querySelector('input[name="uRole"]:checked') || {}).value || 'user'
function usRoleChanged() {
  const admin = usRole() === 'admin'
  document.getElementById('uModules').style.display = admin ? 'none' : ''
  document.getElementById('uAdminNote').style.display = admin ? '' : 'none'
}
function usShowPass() {
  const p = document.getElementById('uPass')
  p.type = p.type === 'password' ? 'text' : 'password'
  document.getElementById('uShow').textContent = p.type === 'password' ? 'Show' : 'Hide'
}
function usGenPass() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  let s = ''
  for (let i = 0; i < 10; i++) s += c[Math.floor(Math.random() * c.length)]
  const p = document.getElementById('uPass')
  p.value = s; p.type = 'text'
  document.getElementById('uShow').textContent = 'Hide'
}

// ---------- load ----------
async function loadUsers() {
  usBuild()
  const [u, pa, fa] = await Promise.all([
    db.from('app_users').select('*').order('created_at'),
    db.from('pay_pipeline_access').select('user_id'),
    db.from('form_user_access').select('user_id')
  ])
  if (u.error) {
    document.getElementById('us-grid').innerHTML = '<div class="empty">Error: ' + esc(u.error.message) + '</div>'
    return
  }
  usersCache = u.data
  usPipes = {}; usForms = {}
  ;(pa.data || []).forEach(a => { usPipes[a.user_id] = (usPipes[a.user_id] || 0) + 1 })
  ;(fa.data || []).forEach(a => { usForms[a.user_id] = (usForms[a.user_id] || 0) + 1 })
  renderKpis(); renderUsers(); renderPerm()
}

const usAv = u => esc((u.full_name || u.email || '?').charAt(0).toUpperCase())
const usName = u => esc(u.full_name || u.email || '-')

function renderKpis() {
  const n = usersCache.length
  const admins = usersCache.filter(u => u.role === 'admin').length
  const normal = usersCache.filter(u => u.role !== 'admin')
  const withAcc = normal.filter(u => (u.modules || []).length).length
  const none = normal.length - withAcc
  const k = (cls, ico, t, big, small) => `<div class="pay-stat ${cls}">
    <div class="pay-kpiTop"><span>${t}</span><i class="pay-ico">${ico}</i></div><b>${big}</b><small>${small}</small></div>`
  document.getElementById('us-kpis').innerHTML =
    k('', '👥', 'Total Users', n, 'in the app') +
    k('', '🛡️', 'Admins', admins, 'full access') +
    k('ok', '✅', 'With Access', withAcc, 'normal users') +
    k(none ? 'bad' : '', '🚫', 'No Access', none, none ? 'need a module' : 'everyone has access')
}

// ---------- All Users (cards) ----------
function renderUsers() {
  const grid = document.getElementById('us-grid')
  const term = (document.getElementById('us-search').value || '').toLowerCase().trim()
  const rf = document.getElementById('us-roleF').value
  const rows = usersCache.filter(u =>
    (rf === 'all' || u.role === rf) &&
    (!term || ((u.full_name || '') + ' ' + (u.email || '')).toLowerCase().includes(term)))
  if (!rows.length) { grid.innerHTML = '<div class="empty">No users found.</div>'; return }
  grid.innerHTML = rows.map(u => {
    const admin = u.role === 'admin'
    const mods = admin
      ? '<span class="pm-chip pm-chip-blue">All modules</span>'
      : ((u.modules || []).length
          ? (u.modules || []).map(m => `<span class="pm-chip">${esc((MODULES.find(x => x[0] === m) || [0, m])[1])}</span>`).join('')
          : '<span class="us-none">No access yet</span>')
    return `<div class="us-card">
      <div class="us-cardTop">
        <span class="pm-av us-avL">${usAv(u)}</span>
        <div class="us-cardName"><b>${usName(u)}</b><small>${esc(u.email || '')}</small></div>
        <span class="pm-chip ${admin ? 'pm-chip-blue' : ''}">${esc(u.role)}</span>
      </div>
      <div class="us-mods">${mods}</div>
      <div class="us-cardFoot">
        <small>Added ${u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN') : '-'}</small>
        <div>
          ${admin ? '' : `<button class="btn small light" onclick="usSetView('perm')">Permissions</button>`}
          ${u.id === myId ? '<span class="pm-chip">You</span>' : `<button class="btn small danger" onclick="deleteUser('${u.id}')">Remove</button>`}
        </div>
      </div>
    </div>`
  }).join('')
}

// ---------- Permissions ----------
function renderPerm() {
  const list = document.getElementById('permList')
  if (!usersCache.length) { list.innerHTML = '<tr><td colspan="8">No users</td></tr>'; return }
  list.innerHTML = usersCache.map(u => {
    const isAdmin = u.role === 'admin'
    const self = u.id === myId
    const sw = k => isAdmin
      ? '<span class="us-lock" title="Admins always have access">✓</span>'
      : `<label class="us-switch"><input type="checkbox" ${(u.modules || []).includes(k) ? 'checked' : ''}
          onchange="setModule('${u.id}','${k}',this.checked)"><span></span></label>`
    const cnt = (o, w) => `<span class="pm-chip">${o[u.id] || 0} ${w}${(o[u.id] || 0) === 1 ? '' : 's'}</span>`
    return `<tr>
      <td><div class="pm-user"><span class="pm-av">${usAv(u)}</span>
        <div><b>${usName(u)}</b><br><small class="ins-sub">${esc(u.email || '')}</small></div></div></td>
      <td>${self ? `<span class="pm-chip pm-chip-blue">${esc(u.role)}</span>`
        : `<select class="us-roleSel" onchange="setRole('${u.id}', this.value)">
            <option value="user" ${u.role === 'user' ? 'selected' : ''}>User</option>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option></select>`}</td>
      <td class="c">${sw('forms')}</td>
      <td class="c">${sw('insurance')}</td>
      <td class="c">${sw('payment')}</td>
      <td class="c">${sw('revenue')}</td>
      <td>${isAdmin ? '<span class="ins-sub">All</span>' : cnt(usPipes, 'pipeline')}</td>
      <td>${isAdmin ? '<span class="ins-sub">All</span>' : cnt(usForms, 'form')}</td>
    </tr>`
  }).join('')
}

async function setModule(uid, mod, on) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  const cur = new Set(u.modules || [])
  if (on) cur.add(mod); else cur.delete(mod)
  const arr = [...cur]
  const { error } = await db.from('app_users').update({ modules: arr }).eq('id', uid)
  if (error) { usToast(error.message, 'bad'); loadUsers(); return }
  u.modules = arr
  renderKpis(); renderUsers()
  const label = (MODULES.find(x => x[0] === mod) || [0, mod])[1]
  usToast((on ? label + ' enabled for ' : label + ' disabled for ') + (u.full_name || u.email), 'ok')
}

async function setRole(uid, role) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  const ok = await usConfirm('Change role',
    (u.full_name || u.email) + ' will become ' + (role === 'admin' ? 'an Admin with full access.' : 'a normal User.'), 'Change role', false)
  if (!ok) { renderPerm(); return }
  const { error } = await db.from('app_users').update({ role }).eq('id', uid)
  if (error) { usToast(error.message, 'bad'); loadUsers(); return }
  u.role = role
  renderKpis(); renderUsers(); renderPerm()
  usToast('Role changed to ' + role, 'ok')
}

// ---------- create / remove ----------
async function createUser() {
  const full_name = document.getElementById('uName').value.trim()
  const email = document.getElementById('uEmail').value.trim()
  const password = document.getElementById('uPass').value
  const role = usRole()
  const modules = [...document.querySelectorAll('.u-mod:checked')].map(x => x.value)
  if (!email || password.length < 6) {
    usModal(`<div class="us-dlg"><div class="us-dlgIcon bad">!</div><h3>Incomplete form</h3>
      <p>Enter an email and a password of at least 6 characters.</p>
      <div class="us-dlgBtns"><button class="btn" onclick="usModalClose()">OK</button></div></div>`)
    return
  }
  const btn = document.getElementById('uBtn')
  btn.disabled = true; btn.textContent = 'Creating...'
  const { data, error } = await db.functions.invoke(USER_FN, { body: { email, password, full_name, role } })
  btn.disabled = false; btn.textContent = 'Create User'
  if (error || (data && data.error)) {
    let msg = (data && data.error) || error.message
    try { if (error && error.context) { const j = await error.context.json(); msg = j.error || msg } } catch (e) {}
    usModal(`<div class="us-dlg"><div class="us-dlgIcon bad">!</div><h3>Could not create user</h3><p>${esc(msg)}</p>
      <div class="us-dlgBtns"><button class="btn" onclick="usModalClose()">OK</button></div></div>`)
    return
  }
  if (data && data.id && role !== 'admin') {
    await db.from('app_users').update({ modules }).eq('id', data.id)
  }
  ;['uName', 'uEmail', 'uPass'].forEach(id => document.getElementById(id).value = '')
  document.querySelectorAll('.u-mod').forEach(c => c.checked = false)
  await loadUsers()

  usModal(`<div class="us-dlg">
    <div class="us-dlgIcon ok">✓</div>
    <h3>User created</h3>
    <p>Share these login details with ${esc(full_name || 'the user')}.</p>
    <div class="us-cred"><div><small>Email</small><b>${esc(email)}</b></div>
      <button class="btn small light" data-copy="${esc(email)}" onclick="usCopy(this)">Copy</button></div>
    <div class="us-cred"><div><small>Password</small><b>${esc(password)}</b></div>
      <button class="btn small light" data-copy="${esc(password)}" onclick="usCopy(this)">Copy</button></div>
    <div class="us-dlgBtns">
      <button class="btn light" onclick="usModalClose(); usSetView('perm')">Set permissions</button>
      <button class="btn" onclick="usModalClose(); usSetView('list')">Done</button>
    </div></div>`)
}

async function deleteUser(id) {
  const u = usersCache.find(x => x.id === id); if (!u) return
  const ok = await usConfirm('Remove user',
    (u.full_name || u.email) + ' will be removed from the app. Their login stays active in Supabase; they only lose access here.', 'Remove', true)
  if (!ok) return
  const { error } = await db.from('app_users').delete().eq('id', id)
  if (error) { usToast(error.message, 'bad'); return }
  usToast('User removed', 'ok')
  loadUsers()
}
