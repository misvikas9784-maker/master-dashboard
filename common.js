// ================= COMMON (shared by all sections) =================
const db = supabase.createClient(
  'https://myfaocuplaflovivvbuc.supabase.co',
  'sb_publishable_c-MxAmulbj5IzjxWcJRpFA_j6pNQe03'
)

// Each section registers its functions here:
const appInit = []        // run after login
const sectionReset = []   // run when the tab changes

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function showPopup(title, text, isError) {
  document.getElementById('popupTitle').textContent = title
  document.getElementById('popupText').textContent = text || ''
  const icon = document.getElementById('popupIcon')
  icon.textContent = isError ? '!' : '✓'
  icon.className = 'popup-icon' + (isError ? ' err' : '')
  document.getElementById('popup').style.display = 'flex'
}

function closePopup() {
  document.getElementById('popup').style.display = 'none'
}

function show(msg, isError) {
  const m = document.getElementById('msg')
  m.textContent = msg
  m.style.color = isError ? '#f87171' : '#9ccc5a'
}

// ---------- Login ----------
async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim()
  const password = document.getElementById('loginPass').value
  const msg = document.getElementById('loginMsg')
  const btn = document.getElementById('loginBtn')
  msg.textContent = ''
  if (!email || !password) { msg.textContent = 'Please enter both email and password'; return }
  btn.disabled = true
  btn.textContent = 'Logging in...'
  const { error } = await db.auth.signInWithPassword({ email, password })
  btn.disabled = false
  btn.textContent = 'Login'
  if (error) { msg.textContent = 'Login failed: ' + error.message; return }
  showApp()
}

async function doLogout() {
  await db.auth.signOut()
  document.getElementById('appBox').style.display = 'none'
  document.getElementById('loginBox').style.display = 'flex'
}

function togglePass() {
  const p = document.getElementById('loginPass')
  const b = document.querySelector('.eye')
  p.type = p.type === 'password' ? 'text' : 'password'
  b.textContent = p.type === 'password' ? 'Show' : 'Hide'
}

async function showUser() {
  const { data } = await db.auth.getUser()
  const u = data.user
  if (!u) return
  const email = u.email || ''
  const meta = u.user_metadata || {}
  const name = meta.full_name || meta.name || email.split('@')[0]
  document.getElementById('userName').textContent = name
  document.getElementById('userEmail').textContent = email
  document.getElementById('userAvatar').textContent = name.charAt(0).toUpperCase()
}

// ---------- Tabs / Sections ----------
function showSection(name) {
  sectionReset.forEach(fn => { try { fn() } catch (e) { console.error(e) } })
  document.querySelectorAll('.section').forEach(s => {
    s.style.display = s.id === 'sec-' + name ? 'block' : 'none'
  })
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.sec === name)
  })
  window.scrollTo(0, 0)
}

function showApp() {
  document.getElementById('loginBox').style.display = 'none'
  document.getElementById('appBox').style.display = 'block'
  showSection('forms')
  showUser()
  // Each section runs its own init; one failure will not stop the others
  appInit.forEach(fn => { try { fn() } catch (e) { console.error(e) } })
}

async function checkSession() {
  const { data } = await db.auth.getSession()
  if (data.session) showApp()
}

// ---------- Forgot / Reset Password ----------
async function forgotPassword() {
  const email = document.getElementById('loginEmail').value.trim()
  const msg = document.getElementById('loginMsg')
  if (!email) { msg.style.color = '#f87171'; msg.textContent = 'Enter your email above, then click "Forgot password?"'; return }
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
  if (error) { msg.style.color = '#f87171'; msg.textContent = 'Error: ' + error.message; return }
  msg.style.color = '#4ade80'
  msg.textContent = 'Reset link sent to your email. Check your inbox or spam folder.'
}

// When the user arrives from the reset email link
db.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') {
    document.getElementById('loginBox').style.display = 'none'
    document.getElementById('resetBox').style.display = 'flex'
  }
})

async function saveNewPassword() {
  const p1 = document.getElementById('newPass').value
  const p2 = document.getElementById('newPass2').value
  const msg = document.getElementById('resetMsg')
  if (p1.length < 6) { msg.textContent = 'Password must be at least 6 characters'; return }
  if (p1 !== p2) { msg.textContent = 'Passwords do not match'; return }
  const { error } = await db.auth.updateUser({ password: p1 })
  if (error) { msg.textContent = 'Error: ' + error.message; return }
  document.getElementById('resetBox').style.display = 'none'
  showPopup('Password changed', 'You are now signed in with your new password.', false)
  showApp()
}
// ---------- Light / Dark Theme Toggle ----------
function applyTheme(t) {
  const dark = t === 'dark'
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  localStorage.setItem('sh_theme', dark ? 'dark' : 'light')
  document.querySelectorAll('.theme-btn').forEach(b => {
    b.textContent = dark ? '☀️ Light' : '🌙 Dark'
  })
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  applyTheme(cur === 'dark' ? 'light' : 'dark')
}
applyTheme(localStorage.getItem('sh_theme') || 'light')
