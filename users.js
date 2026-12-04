// ================= USERS + ACCESS CONTROL =================
const USER_FN = 'quick-service'   // name of your Supabase Edge Function that creates users
const MODULES = [['forms', 'Forms'], ['insurance', 'Insurance'], ['payment', 'Payment Tracker']]
let myRole = 'user'
let myModules = []
let usersCache = []

appInit.push(() => checkRole())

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
    '<div class="pay-access" style="margin:6px 0 16px">' +
    MODULES.map(([k, l]) => '<label class="chk"><input type="checkbox" class="u-mod" value="' + k + '"> ' + l + '</label>').join('') +
    '</div>'
  btn.parentNode.insertBefore(d, btn)
})()

async function loadUsers() {
  const { data, error } = await db.from('app_users').select('*').order('created_at')
  const list = document.getElementById('userList')
  if (error) { list.innerHTML = ''; show('Error: ' + error.message, true); return }
  usersCache = data
  list.closest('table').querySelector('thead').innerHTML =
    '<tr><th>Name</th><th>Email</th><th>Role</th><th>Module Access</th><th>Action</th></tr>'
  if (!data.length) { list.innerHTML = '<tr><td colspan="5">No users</td></tr>'; return }
  list.innerHTML = data.map(u => `
    <tr>
      <td>${esc(u.full_name || '-')}</td>
      <td>${esc(u.email || '-')}</td>
      <td>${esc(u.role)}</td>
      <td>${u.role === 'admin' ? '<span class="ins-sub">All access</span>' : `<div class="pay-access" style="margin:0">${MODULES.map(([k, l]) =>
        `<label class="chk" style="margin:0"><input type="checkbox" ${(u.modules || []).includes(k) ? 'checked' : ''} onchange="setModule('${u.id}','${k}',this.checked)"> ${l}</label>`).join('')}</div>`}</td>
      <td><button class="btn small danger" onclick="deleteUser('${u.id}')">Remove</button></td>
    </tr>`).join('')
}

async function setModule(uid, mod, on) {
  const u = usersCache.find(x => x.id === uid); if (!u) return
  const cur = new Set(u.modules || [])
  if (on) cur.add(mod); else cur.delete(mod)
  const arr = [...cur]
  const { error } = await db.from('app_users').update({ modules: arr }).eq('id', uid)
  if (error) { show('Error: ' + error.message, true); loadUsers(); return }
  u.modules = arr
  show('Access updated. The user sees the change after refreshing.', false)
}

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
  loadUsers()
}

async function deleteUser(id) {
  if (!confirm('Remove this user from the app? (Their login stays active in Supabase; they are only removed from this list.)')) return
  const { error } = await db.from('app_users').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  loadUsers()
}
