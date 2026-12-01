// ================= COMMON (sabhi sections ke liye) =================
const db = supabase.createClient(
  'https://myfaocuplaflovivvbuc.supabase.co',
  'sb_publishable_c-MxAmulbj5IzjxWcJRpFA_j6pNQe03'
)

// Har section apne functions yahan register karta hai:
const appInit = []        // login ke baad chalne wale functions
const sectionReset = []   // tab badalne par chalne wale functions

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
  if (!email || !password) { msg.textContent = 'Email aur password dono likhein'; return }
  btn.disabled = true
  btn.textContent = 'Logging in...'
  const { error } = await db.auth.signInWithPassword({ email, password })
  btn.disabled = false
  btn.textContent = 'Login'
  if (error) { msg.textContent = 'Login fail: ' + error.message; return }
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
  // Har section ka apna init, ek fail ho to baaki chalte rahenge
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
  if (!email) { msg.style.color = '#f87171'; msg.textContent = 'Pehle upar apna email likhein, phir "Password bhool gaye?" dabayein'; return }
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
  if (error) { msg.style.color = '#f87171'; msg.textContent = 'Error: ' + error.message; return }
  msg.style.color = '#4ade80'
  msg.textContent = 'Reset link aapke email par bhej diya. Inbox/Spam check karein.'
}

// Mail ke link se aane par naya password maangna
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
  if (p1.length < 6) { msg.textContent = 'Password kam se kam 6 character ka ho'; return }
  if (p1 !== p2) { msg.textContent = 'Dono password same nahi hain'; return }
  const { error } = await db.auth.updateUser({ password: p1 })
  if (error) { msg.textContent = 'Error: ' + error.message; return }
  document.getElementById('resetBox').style.display = 'none'
  showPopup('Password badal gaya', 'Ab naye password se login rahenge.', false)
  showApp()
}
