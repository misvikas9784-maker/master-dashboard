// ================= USERS SECTION (Admin) =================
const USER_FN = 'quick-service'   // name of your Supabase Edge Function that creates users
let myRole = 'user'

appInit.push(() => checkRole())

async function checkRole() {
  const { data: { user } } = await db.auth.getUser()
  if (!user) return
  const { data } = await db.from('app_users').select('role').eq('id', user.id).maybeSingle()
  myRole = data ? data.role : 'user'
  document.getElementById('tabUsers').style.display = myRole === 'admin' ? '' : 'none'

  // Redraw admin-only buttons now that the role is known
  if (typeof payRender === 'function') payRender()
}

async function loadUsers() {
  const { data, error } = await db.from('app_users').select('*').order('created_at')
  const list = document.getElementById('userList')
  if (error) { list.innerHTML = ''; show('Error: ' + error.message, true); return }
  if (!data.length) { list.innerHTML = '<tr><td colspan="4">No users</td></tr>'; return }
  list.innerHTML = data.map(u => `
    <tr>
      <td>${esc(u.full_name || '-')}</td>
      <td>${esc(u.email || '-')}</td>
      <td>${esc(u.role)}</td>
      <td><button class="btn small danger" onclick="deleteUser('${u.id}')">Remove</button></td>
    </tr>`).join('')
}

async function createUser() {
  const full_name = document.getElementById('uName').value.trim()
  const email = document.getElementById('uEmail').value.trim()
  const password = document.getElementById('uPass').value
  const role = document.getElementById('uRole').value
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
  showPopup('User created', email + ' can now log in.', false)
  ;['uName', 'uEmail', 'uPass'].forEach(id => document.getElementById(id).value = '')
  loadUsers()
}

async function deleteUser(id) {
  if (!confirm('Remove this user from the app? (Their login stays active in Supabase; they are only removed from this list.)')) return
  const { error } = await db.from('app_users').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  loadUsers()
}
