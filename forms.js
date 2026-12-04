// ================= FORMS SECTION =================
let allForms = []
let currentFormId = null
let currentFields = []
let currentResp = { name: 'responses', keys: [], rows: [] }

appInit.push(() => loadForms())
sectionReset.push(() => { closeFill(); closeResp(); fmModalClose() })

const formIsAdmin = () => typeof myRole !== 'undefined' && myRole === 'admin'

function toggleForm() {
  const box = document.getElementById('formBox')
  box.style.display = box.style.display === 'block' ? 'none' : 'block'
}

function addField() {
  const div = document.createElement('div')
  div.className = 'fieldRow'
  div.innerHTML = `
    <div><label>Field Name</label><input class="f-name" placeholder="e.g., orderId"></div>
    <div><label>Field Label</label><input class="f-label" placeholder="e.g., Order ID"></div>
    <div><label>Field Type</label>
      <select class="f-type" onchange="typeChanged(this)">
        <option value="text">Text</option>
        <option value="number">Number</option>
        <option value="date">Date</option>
        <option value="textarea">Long Text</option>
        <option value="select">Dropdown</option>
        <option value="radio">Single Choice (Radio)</option>
        <option value="checkbox">Multi Choice (Checkbox)</option>
      </select>
    </div>
    <div>
      <label class="chk"><input type="checkbox" class="f-req" checked> Mandatory</label>
      <button class="btn light" onclick="this.closest('.fieldRow').remove()">Remove</button>
    </div>
    <div class="optWrap" style="display:none">
      <label>Options (add one at a time)</label>
      <div class="optList"></div>
      <button type="button" class="btn light small" onclick="addOption(this)">+ Add Option</button>
    </div>`
  document.getElementById('fieldsBox').appendChild(div)
}

function typeChanged(sel) {
  const row = sel.closest('.fieldRow')
  const needs = ['select', 'radio', 'checkbox'].includes(sel.value)
  const wrap = row.querySelector('.optWrap')
  wrap.style.display = needs ? 'block' : 'none'
  if (needs && !wrap.querySelector('.opt-input')) {
    addOption(wrap.querySelector('button'))
  }
}

function addOption(btn) {
  const d = document.createElement('div')
  d.className = 'optItem'
  d.innerHTML = `<input class="opt-input" placeholder="Enter option">
    <button type="button" class="btn light small" onclick="this.parentElement.remove()">✕</button>`
  btn.closest('.optWrap').querySelector('.optList').appendChild(d)
}

async function loadForms() {
  const { data, error } = await db.from('forms').select('*')
  const list = document.getElementById('list')
  if (error) { list.innerHTML = ''; show('Error: ' + error.message, true); return }
  allForms = data
  if (!data.length) {
    list.innerHTML = '<tr><td colspan="4">' + (formIsAdmin() ? 'No forms' : 'No forms have been shared with you yet') + '</td></tr>'
    return
  }
  const admin = formIsAdmin()
  list.innerHTML = data.map(f => `
    <tr>
      <td>${esc(f.name || f.title || '-')}</td>
      <td>${esc(f.description || '-')}</td>
      <td>${f.created_at ? new Date(f.created_at).toLocaleDateString() : '-'}</td>
      <td>
        <button class="btn small" onclick="openFill('${f.id}')">Fill Form</button>
        ${admin ? `<button class="btn small light" onclick="openResp('${f.id}')">Responses</button>
        <button class="btn small light" onclick="formAccessOpen('${f.id}')">Access</button>
        <button class="btn small danger" onclick="deleteForm('${f.id}')">Delete</button>` : ''}
      </td>
    </tr>`).join('')
}

async function createForm() {
  const name = document.getElementById('fname').value.trim()
  const description = document.getElementById('fdesc').value.trim()
  if (!name) { show('Please enter a form name', true); return }

  const { data: form, error } = await db.from('forms')
    .insert([{ name, description }]).select().single()
  if (error) { show('Error: ' + error.message, true); return }

  const rows = [...document.querySelectorAll('.fieldRow')].map((r, i) => ({
    form_id: form.id,
    field_name: r.querySelector('.f-name').value.trim(),
    field_label: r.querySelector('.f-label').value.trim(),
    field_type: r.querySelector('.f-type').value,
    is_required: r.querySelector('.f-req').checked,
    options: [...r.querySelectorAll('.opt-input')].map(x => x.value.trim()).filter(Boolean).join('\n') || null,
    sort_order: i
  })).filter(x => x.field_name)

  if (rows.length) {
    const { error: e2 } = await db.from('form_fields').insert(rows)
    if (e2) { show('Form created, but the fields failed: ' + e2.message, true); loadForms(); return }
  }

  show('Form created. Use the Access button to choose who can see it.', false)
  document.getElementById('fname').value = ''
  document.getElementById('fdesc').value = ''
  document.getElementById('fieldsBox').innerHTML = ''
  toggleForm()
  loadForms()
}

async function deleteForm(formId) {
  const form = allForms.find(f => String(f.id) === String(formId))
  const name = form ? (form.name || 'this form') : 'this form'
  if (!confirm('Delete "' + name + '"? All its fields and responses will also be deleted.')) return
  const { error } = await db.from('forms').delete().eq('id', formId)
  if (error) { show('Error: ' + error.message, true); return }
  show('Form deleted', false)
  closeResp()
  closeFill()
  loadForms()
}

// ----- Form access (admin) -----
function fmModal(html) {
  let m = document.getElementById('fm-modal')
  if (!m) {
    m = document.createElement('div')
    m.id = 'fm-modal'
    m.className = 'ins-overlay'
    m.innerHTML = '<div class="ins-modalCard" id="fm-modalBody"></div>'
    m.onclick = e => { if (e.target === m) fmModalClose() }
    document.body.appendChild(m)
  }
  document.getElementById('fm-modalBody').innerHTML = html
  m.style.display = 'flex'
}
function fmModalClose() {
  const m = document.getElementById('fm-modal')
  if (m) m.style.display = 'none'
}

async function formAccessOpen(id) {
  const form = allForms.find(f => String(f.id) === String(id))
  const [u, a] = await Promise.all([
    db.from('app_users').select('id, full_name, email, role').order('full_name'),
    db.from('form_user_access').select('*').eq('form_id', id)
  ])
  if (u.error || a.error) { show('Error: ' + (u.error || a.error).message, true); return }
  const have = new Set(a.data.map(x => x.user_id))
  const users = u.data.filter(x => x.role !== 'admin')
  fmModal(`
    <h3>Access: ${esc(form ? (form.name || '') : '')}</h3>
    <p class="ins-note">Only the selected users can see and fill this form. Admins always have access. A user also needs the Forms module enabled in the Users tab.</p>
    <div class="pay-access" style="flex-direction:column;margin:10px 0 18px">
      ${users.length ? users.map(x => `<label class="chk"><input type="checkbox" ${have.has(x.id) ? 'checked' : ''}
        onchange="formToggleAccess('${id}','${x.id}',this.checked)"> ${esc(x.full_name || x.email)}</label>`).join('')
        : '<small class="ins-sub">No normal users yet. Create users in the Users tab.</small>'}
    </div>
    <button class="btn light" onclick="fmModalClose()">Close</button>`)
}

async function formToggleAccess(fid, uid, on) {
  const q = on
    ? db.from('form_user_access').insert([{ form_id: fid, user_id: uid }])
    : db.from('form_user_access').delete().eq('form_id', fid).eq('user_id', uid)
  const { error } = await q
  if (error) { show('Error: ' + error.message, true); formAccessOpen(fid); return }
  show('Access updated', false)
}

// ----- Fill -----
async function openFill(formId) {
  currentFormId = formId
  document.getElementById('formBox').style.display = 'none'
  document.getElementById('respBox').style.display = 'none'
  const form = allForms.find(f => String(f.id) === String(formId))
  const { data, error } = await db.from('form_fields')
    .select('*').eq('form_id', formId).order('sort_order')
  if (error) { show('Error: ' + error.message, true); return }
  currentFields = data
  document.getElementById('fillTitle').textContent = form ? (form.name || form.title || 'Fill Form') : 'Fill Form'
  document.getElementById('fillFields').innerHTML = data.map(f => {
    const star = f.is_required ? '<span class="star">*</span>' : ''
    const opts = (f.options || '').split('\n').map(o => o.trim()).filter(Boolean)
    let input
    if (f.field_type === 'textarea') {
      input = `<textarea id="ff-${f.id}"></textarea>`
    } else if (f.field_type === 'select') {
      input = `<select id="ff-${f.id}"><option value="">-- Select --</option>` +
        opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('') + `</select>`
    } else if (f.field_type === 'radio') {
      input = `<div id="ff-${f.id}" class="choices">` + opts.map(o =>
        `<label class="choice"><input type="radio" name="r-${f.id}" value="${esc(o)}"> ${esc(o)}</label>`).join('') + `</div>`
    } else if (f.field_type === 'checkbox') {
      input = `<div id="ff-${f.id}" class="choices">` + opts.map(o =>
        `<label class="choice"><input type="checkbox" value="${esc(o)}"> ${esc(o)}</label>`).join('') + `</div>`
    } else {
      input = `<input id="ff-${f.id}" type="${esc(f.field_type || 'text')}">`
    }
    return `<div class="fillField"><label>${esc(f.field_label || f.field_name)} ${star}</label>${input}</div>`
  }).join('')
  document.getElementById('fillBox').style.display = 'block'
}

function closeFill() {
  document.getElementById('fillBox').style.display = 'none'
}

async function submitForm() {
  const answers = {}
  for (const f of currentFields) {
    const el = document.getElementById('ff-' + f.id)
    let val
    if (f.field_type === 'radio') {
      const c = el.querySelector('input:checked')
      val = c ? c.value : ''
    } else if (f.field_type === 'checkbox') {
      val = [...el.querySelectorAll('input:checked')].map(x => x.value).join(', ')
    } else {
      val = el.value.trim()
    }
    if (f.is_required && !val) { showPopup('Incomplete form', `"${f.field_label || f.field_name}" is required`, true); return }
    answers[f.field_name] = val
  }
  const { error } = await db.from('form_submissions')
    .insert([{ form_id: currentFormId, data: answers }])
  if (error) { showPopup('Submit failed', error.message, true); return }
  closeFill()
  showPopup('Form submitted!', 'Your response has been saved.', false)
}

// ----- Responses (admin) -----
async function openResp(formId) {
  closeFill()
  document.getElementById('formBox').style.display = 'none'
  const form = allForms.find(f => String(f.id) === String(formId))
  const { data, error } = await db.from('form_submissions')
    .select('*').eq('form_id', formId).order('created_at', { ascending: false })
  if (error) { show('Error: ' + error.message, true); return }

  const keys = [...new Set(data.flatMap(r => Object.keys(r.data || {})))]
  currentResp = { name: form ? (form.name || 'responses') : 'responses', keys, rows: data }

  document.getElementById('respTitle').textContent = 'Responses: ' + currentResp.name
  document.getElementById('respSearch').value = ''
  renderResp('')

  document.getElementById('topBar').style.display = 'none'
  document.getElementById('formsList').style.display = 'none'
  document.getElementById('respBox').style.display = 'block'
  window.scrollTo(0, 0)
}

function renderResp(q) {
  const { keys, rows } = currentResp
  const term = (q || '').toLowerCase().trim()
  const shown = rows.filter(r => !term ||
    Object.values(r.data || {}).join(' ').toLowerCase().includes(term))

  document.getElementById('respCount').textContent =
    shown.length + ' of ' + rows.length + ' responses'

  const box = document.getElementById('respTable')
  if (!rows.length) {
    box.innerHTML = '<div class="empty">No responses yet.</div>'
    return
  }
  if (!shown.length) {
    box.innerHTML = '<div class="empty">No responses match your search.</div>'
    return
  }
  box.innerHTML = `
    <div class="tableWrap">
      <table>
        <thead><tr><th>#</th><th>Date</th>${keys.map(k => `<th>${esc(k)}</th>`).join('')}</tr></thead>
        <tbody>${shown.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${r.created_at ? new Date(r.created_at).toLocaleString() : '-'}</td>
            ${keys.map(k => `<td>${esc((r.data || {})[k] ?? '')}</td>`).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`
}

function downloadCSV() {
  const { name, keys, rows } = currentResp
  if (!rows.length) { show('There are no responses to download', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [['#', 'Date', ...keys].map(q).join(',')]
  rows.forEach((r, i) => {
    lines.push([
      i + 1,
      r.created_at ? new Date(r.created_at).toLocaleString() : '',
      ...keys.map(k => (r.data || {})[k] ?? '')
    ].map(q).join(','))
  })
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name + '.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}

function closeResp() {
  document.getElementById('respBox').style.display = 'none'
  document.getElementById('topBar').style.display = 'flex'
  document.getElementById('formsList').style.display = ''
}
