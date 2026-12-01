// ================= USERS SECTION (Admin) =================
let myRole = 'user'

appInit.push(() => checkRole())

async function checkRole() {
  const { data: { user } } = await db.auth.getUser()
  if (!user) return
  const { data } = await db.from('app_users').select('role').eq('id', user.id).maybeSingle()
  myRole = data ? data.role : 'user'
  document.getElementById('tabUsers').style.display = myRole === 'admin' ? '' : 'none'

  // Role aane ke baad admin-only buttons dobara draw karo
  if (typeof payRender === 'function') payRender()
}

async function loadUsers() {
  const { data, error } = await db.from('app_users').select('*').order('created_at')
  const list = document.getElementById('userList')
  if (error) { list.innerHTML = ''; show('Error: ' + error.message, true); return }
  if (!data.length) { list.innerHTML = '<tr><td colspan="4">Koi user nahi</td></tr>'; return }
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
    showPopup('Adhura form', 'Email aur kam se kam 6 character ka password likhein', true); return
  }
  const btn = document.getElementById('uBtn')
  btn.disabled = true; btn.textContent = 'Creating...'
   const { data, error } = await db.functions.invoke('quick-service', {
    body: { email, password, full_name, role }
  })
  btn.disabled = false; btn.textContent = 'Create User'
  if (error || (data && data.error)) {
    let msg = (data && data.error) || error.message
    try { if (error && error.context) { const j = await error.context.json(); msg = j.error || msg } } catch (e) {}
    showPopup('User nahi bana', msg, true); return
  }
  showPopup('User ban gaya!', email + ' ab login kar sakta hai.', false)
  ;['uName', 'uEmail', 'uPass'].forEach(id => document.getElementById(id).value = '')
  loadUsers()
}

async function deleteUser(id) {
  if (!confirm('Is user ko app se hatana hai? (Uska login band nahi hoga, sirf list se hatega)')) return
  const { error } = await db.from('app_users').delete().eq('id', id)
  if (error) { show('Error: ' + error.message, true); return }
  loadUsers()
}
