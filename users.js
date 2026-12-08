// ================= USERS: list / create / permissions =================
const USER_FN = 'quick-service'   // name of your Supabase Edge Function that creates users
const MODULES = [['forms', 'Forms'], ['insurance', 'Insurance'], ['payment', 'Payment Tracker']]
let myRole = 'user'
let myModules = []
let myId = null
let usersCache = []
let usPipes = {}   // user_id -> number of pipelines
let usForms = {}   // user_id -> number of forms
let usView = 'list'

appInit.push(() => checkRole())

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

// ---------- sub navigation ----------
function usSetView(v) {
  usView = v
  ;['list', 'create', 'perm'].forEach(x => {
    const el = document.getElementById('us-v-' + x)
    if (el) el.style.display = x === v ? '' : 'none'
  })
  document.querySelectorAll('.us-tab').forEach(t => t.classList.toggle('active', t.dataset.v === v))
}

function usRoleChanged() {
  const admin = document.getElementById('uRole').value === 'admin'
  document.getElementById('uModules').style.display = admin ? 'none' : ''
  document.getElementById('uAdminNote').style.display = admin ? '' : 'none'
}

// ---------- load ----------
async function loadUsers() {
  const [u, pa, fa] = await Promise.all([
    db.from('app_users').select('*').order('created_at'),
    db.from('pay_pipeline_access').select('user_id'),
    db.from('form_user_access').select('user_id')
  ])
  if (u.error) {
    document.getElementById('userList').innerHTML = '<tr><td colspan="4">Error: ' + esc(u.error.message) + '</td></tr>'
    return
  }
  usersCache = u.data
  usPipes = {}; usForms = {}
  ;(pa.data || []).forEach(a => { usPipes[a.user_id] = (usPipes[a.user_id] || 0) + 1 })
  ;(fa.data || []).forEach(a => { usForms[a.user_id] = (usForms[a.user_id] || 0) + 1 })
  renderUsers()
  renderPerm()
}

const usAv = u => esc((u.full_name || u.email || '?').charAt(0).toUpperCase())
const usName = u => esc(u.full_name || u.email || '-')

function usUserCell(u) {
  return `<div class="pm-user"><span class="pm-av">${usAv(u)}</span>
    <div><b>${usName(u)}</b><br><small class="ins-sub">${esc(u.email || '')}</small></div></div>`
}

// ---------- All Users ----------
function renderUsers() {
  const list = document.getElementById('userList')
  if (!usersCache.length) { list.innerHTML = '<tr><td colspan="4">No users</td></tr>'; return }
  list.innerHTML = usersCache.map(u => {
    const mods = u.role === 'admin'
      ? '<span class="pm-chip pm-chip-blue">All access</span>'
      : ((u.modules || []).length
          ? (u.modules || []).map(m => `<span class="pm-chip">${esc((MODULES.find(x => x[0] === m) || [0, m])[1])}</span>`).join(' ')
          : '<span class="ins-red">No access</span>')
    return `<tr>
      <td>${usUserCell(u)}</td>
      <td><span class="pm-chip ${u.role === 'admin' ? 'pm-chip-blue' : ''}">${esc(u.role)}</span></td>
      <td>${mods}</td>
      <td>${u.id === myId ? '<small class="ins-sub">You</small>' : `<button class="btn small danger" onclick="deleteUser('${u.id}')">Remove</button>`}</td>
    </tr>`
  }).join('')
}

// ---------- Permissions ----------
function renderPerm() {
  const list = document.getElementById('permList')
  if (!usersCache.length) { list.innerHTML = '<tr><td colspan="7">No users</td></tr>'; return }
  list.innerHTML = usersCache.map(u => {
    const isAdmin = u.role === 'admin'
    const self = u.id === myId
    const sw = k => isAdmin
      ? '<span class="us-lock" title="Admins always have access">✓</span>'
      : `<label class="us-switch"><input type="checkbox" ${(u.modules || []).includes(k) ? 'checked' : ''}
          onchange="setModule('${u.id}','${k}',this.checked)"><span></span></label>`
    return `<tr>
      <td>${usUserCell(u)}</td>
      <td>${self ? `<span class="pm-chip pm-chip-blue">${esc(u.role)}</span>`
        : `<select class="us-roleSel" onchange="setRole('${u.id}', this.value)">
            <option value="user" ${u.role === 'user' ? 'selected' : ''}>User</option>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option></select>`}</td>
      <td class="c">${sw('forms')}</td>
      <td class="c">${sw('insurance')}</td>
      <td class="c">${sw('payment')}</td>
      <td>${isAdmin ? '<span class="ins-sub">All</span>' : `<span class="pm-chip">${usPipes[u.id] || 0} pipeline${(usPipes[u.id] || 0) === 1 ? '' : 's'}</span>`}</td>
      <td>${isAdmin ? '<span class="ins-sub">All</span>' : `<span class="pm-chip">${usForms[u.id] || 0} form${(usForms[u.id] || 0) === 1 ? '' : 's'}</span>`}</td>
    </tr>`
  }).join('')
}

async function setModule(uid, mod, on) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  const cur = new Set(u.modules || [])
  if (on) cur.add(mod); else cur.delete(mod)
  const arr = [...cur]
  const { error } = await db.from('app_users').update({ modules: arr }).eq('id', uid)
  if (error) { show('Error: ' + error.message, true); loadUsers(); return }
  u.modules = arr
  renderUsers()
  show('Saved. The user sees the change after refreshing.', false)
}

async function setRole(uid, role) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  if (!confirm('Change ' + (u.full_name || u.email) + ' to ' + role + '?')) { renderPerm(); return }
  const { error } = await db.from('app_users').update({ role }).eq('id', uid)
  if (error) { show('Error: ' + error.message, true); loadUsers(); return }
  u.role = role
  renderUsers(); renderPerm()
  show('Role updated', false)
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
  showPopup('User created', email + ' can now log in.', false)
  ;['uName', 'uEmail', 'uPass'].forEach(id => document.getElementById(id).value = '')
  document.querySelectorAll('.u-mod').forEach(c => c.checked = false)
  await loadUsers()
  usSetView('list')
}

async function deleteUser(id) {
  if (!confirm('Remove this user from the app? (Their login stays active in Supabase; they are only removed from this list.)')) return
  const { error } = await db.from('app_users').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  loadUsers()
}
