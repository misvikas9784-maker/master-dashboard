// ================= FORMS SECTION =================
let allForms = []
let currentFormId = null
let currentFields = []
let currentResp = { name: 'responses', keys: [], rows: [] }

appInit.push(() => loadForms())
sectionReset.push(() => { closeFill(); closeResp() })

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
      <label>Options (ek ek karke add karein)</label>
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
  d.innerHTML = `<input class="opt-input" placeholder="Option likhein">
    <button type="button" class="btn light small" onclick="this.parentElement.remove()">✕</button>`
  btn.closest('.optWrap').querySelector('.optList').appendChild(d)
}

async function loadForms() {
  const { data, error } = await db.from('forms').select('*')
  const list = document.getElementById('list')
  if (error) { list.innerHTML = ''; show('Error: ' + error.message, true); return }
  allForms = data
  if (!data.length) { list.innerHTML = '<tr><td colspan="4">No forms</td></tr>'; return }
  list.innerHTML = data.map(f => `
    <tr>
      <td>${esc(f.name || f.title || '-')}</td>
      <td>${esc(f.description || '-')}</td>
      <td>${f.created_at ? new Date(f.created_at).toLocaleDateString() : '-'}</td>
      <td>
        <button class="btn small" onclick="openFill('${f.id}')">Fill Form</button>
        <button class="btn small light" onclick="openResp('${f.id}')">Responses</button>
        <button class="btn small danger" onclick="deleteForm('${f.id}')">Delete</button>
      </td>
    </tr>`).join('')
}

async function createForm() {
  const name = document.getElementById('fname').value.trim()
  const description = document.getElementById('fdesc').value.trim()
  if (!name) { show('Form name likhein', true); return }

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
    if (e2) { show('Form bana, par fields me error: ' + e2.message, true); loadForms(); return }
  }

  show('Form aur fields ban gaye!', false)
  document.getElementById('fname').value = ''
  document.getElementById('fdesc').value = ''
  document.getElementById('fieldsBox').innerHTML = ''
  toggleForm()
  loadForms()
}

async function deleteForm(formId) {
  const form = allForms.find(f => String(f.id) === String(formId))
  const name = form ? (form.name || 'is form') : 'is form'
  if (!confirm('"' + name + '" delete karna hai? Iske saare fields aur responses bhi delete ho jayenge.')) return
  const { error } = await db.from('forms').delete().eq('id', formId)
  if (error) { show('Error: ' + error.message, true); return }
  show('Form delete ho gaya', false)
  closeResp()
  closeFill()
  loadForms()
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
    if (f.is_required && !val) { showPopup('Adhura form', `"${f.field_label || f.field_name}" zaroori hai`, true); return }
    answers[f.field_name] = val
  }
  const { error } = await db.from('form_submissions')
    .insert([{ form_id: currentFormId, data: answers }])
  if (error) { showPopup('Submit nahi hua', error.message, true); return }
  closeFill()
  showPopup('Form submit ho gaya!', 'Aapka response save ho gaya hai.', false)
}

// ----- Responses -----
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
    box.innerHTML = '<div class="empty">Abhi tak koi response nahi aaya.</div>'
    return
  }
  if (!shown.length) {
    box.innerHTML = '<div class="empty">Search se koi response match nahi hua.</div>'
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
  if (!rows.length) { show('Download karne ke liye koi response nahi hai', true); return }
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