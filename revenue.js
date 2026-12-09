// ================= DEALERSHIP BILLING & REVENUE REPORT =================
let revRows = [], revView = 'summary', revPeriod = 'monthly'
let revImpHead = [], revImpData = [], revImpMap = {}

appInit.push(() => revInit())
sectionReset.push(() => revModalClose())

const revNum = n => {
  const s = String(n ?? 0).replace(/[^0-9.-]/g, '')
  const v = Number(s)
  return isNaN(v) ? 0 : v
}
const revMoney = n => '₹' + Math.round(revNum(n)).toLocaleString('en-IN')
const revToday = () => new Date().toLocaleDateString('en-CA')
const revMonthNow = () => revToday().slice(0, 7)
const revNorm = s => String(s || '').replace(/[\r\n]+/g, ' ').toLowerCase().replace(/[^a-z0-9]/g, '')
function revFmt(d) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN') : '-' }
function revModalClose() { const m = document.getElementById('rev-modal'); if (m) m.style.display = 'none' }

const REV_FIELDS = [
  { k: 's_no', label: 'S NO', alias: ['sno', 'srno', 'serialno'] },
  { k: 'main_dealer_code', label: 'Main Dealer Code', alias: ['maindealercode', 'maindealer'] },
  { k: 'dealer_code', label: 'Dealer Code', alias: ['dealercode', 'dealer'] },
  { k: 'bill_no', label: 'Bill No', req: true, alias: ['billno', 'billnumber', 'invoiceno', 'invoice'] },
  { k: 'bill_date', label: 'Bill Date', req: true, alias: ['billdate', 'invoicedate', 'date'] },
  { k: 'bill_type', label: 'Bill Type', alias: ['billtype', 'type'] },
  { k: 'customer_name', label: 'Customer Name', alias: ['customername', 'customer', 'party', 'partyname'] },
  { k: 'mobile_no', label: 'Mobile No', alias: ['mobileno', 'mobile', 'phone', 'contact'] },
  { k: 'vin', label: 'VIN', alias: ['vin', 'chassisno', 'chassis'] },
  { k: 'vehicle_reg_no', label: 'Vehicle Reg No', alias: ['vehicleregno', 'regno', 'vehicleno', 'registrationno'] },
  { k: 'model', label: 'Model', alias: ['model', 'vehiclemodel'] },
  { k: 'ro_no', label: 'R/O No', alias: ['rono', 'ronumber', 'jobcardno'] },
  { k: 'ro_date', label: 'R/O Date', alias: ['rodate', 'jobcarddate'] },
  { k: 'service_advisor', label: 'Service Advisor', alias: ['serviceadvisor', 'advisor', 'sa'] },
  { k: 'technician', label: 'Technician / Techniciar', alias: ['techniciar', 'technician', 'tech'] },
  { k: 'insurance_company', label: 'Insurance Company', alias: ['insurancecompany', 'insurer', 'insurance', 'insurername', 'icname', 'inscompany'] },
  { k: 'work_type', label: 'Work Type', alias: ['worktype', 'jobtype', 'servicetype'] },
  { k: 'total_amt', label: 'Total Amt', req: true, alias: ['totalamt', 'totalamount', 'billamount', 'amount', 'netamt', 'grandtotal'] },
  { k: 'labour_amt', label: 'Labour Amt', alias: ['labouramt', 'laboramt', 'labouramount', 'labour', 'laboramount'] },
  { k: 'service_tax_mech', label: 'Service Tax on Mechanical Labour', alias: ['servcetaxonmechanicallabour', 'servicetaxonmechanicallabour', 'mechlabourtax'] },
  { k: 'vat_bodyshop', label: 'VAT on Bodyshop Labour', alias: ['vatonbodyshoplabour', 'bodyshoplabourvat'] },
  { k: 'labour_tax', label: 'Labour Tax', alias: ['labourtax', 'labortax'] },
  { k: 'part_amt', label: 'Part Amt', alias: ['partamt', 'partamount', 'partsamt', 'partsamount', 'part', 'parts', 'partvalue', 'partsvalue', 'partsale', 'partssale', 'partnetamt', 'spareamt', 'sparesamt', 'sparepartamt', 'sparepartsamt', 'parttotal', 'partstotal'] },
  { k: 'part_tax', label: 'Part Tax', alias: ['parttax', 'partstax'] },
  { k: 'other_amt', label: 'Other Amt', alias: ['otheramt', 'otheramount'] },
  { k: 'dis_amt', label: 'Dis. Amt', alias: ['disamt', 'discountamt', 'discamt'] },
  { k: 'round_off', label: 'Round Off', alias: ['roundoff'] },
  { k: 'total_disc', label: 'Total Disc', alias: ['totaldisc', 'totaldiscount'] },
  { k: 'part_disc', label: 'Part Disc', alias: ['partdisc', 'partdiscount'] },
  { k: 'labour_disc', label: 'Labour Disc', alias: ['labourdisc', 'labourdiscount'] },
  { k: 'sms_status', label: 'SMS Status', alias: ['smsstatus'] }
]

function revBuildShell() {
  const sec = document.getElementById('sec-revenue')
  if (!sec || sec.dataset.built) return
  sec.dataset.built = '1'
  const isAdmin = typeof myRole !== 'undefined' && myRole === 'admin'
  sec.innerHTML = `
    <div class="top">
      <div>
        <h1>Revenue &amp; Billing Reports</h1>
        <small>Daily, Weekly, Monthly &amp; Custom Date revenue by Insurance Company, Service Advisor &amp; Work Type</small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${isAdmin ? '<button class="btn danger" onclick="revClearAll()">🗑 Clear All</button>' : ''}
        <button class="btn light" onclick="revExportCSV()">⬇ Export Report (CSV)</button>
        <button class="btn" onclick="revImportOpen()">📥 Upload Billing Sheet</button>
      </div>
    </div>

    <div class="card pay-bar">
      <div class="pay-tabs">
        <button class="pay-tab active" data-rv="summary" onclick="revSetView('summary')">📊 Revenue Summary</button>
        <button class="pay-tab" data-rv="bills" onclick="revSetView('bills')">🧾 Billing Records</button>
      </div>
      <div class="rev-periods">
        <button class="pay-chip" data-rp="daily" onclick="revSetPeriod('daily')">Daily</button>
        <button class="pay-chip" data-rp="weekly" onclick="revSetPeriod('weekly')">Weekly</button>
        <button class="pay-chip active" data-rp="monthly" onclick="revSetPeriod('monthly')">Monthly</button>
        <button class="pay-chip" data-rp="custom" onclick="revSetPeriod('custom')">Custom Date</button>
        <button class="pay-chip" data-rp="all" onclick="revSetPeriod('all')">All Dates</button>
      </div>
    </div>

    <div class="card rev-filterCard">
      <div class="rev-fgrid">
        <div id="rev-p-daily" style="display:none"><label>Select Date</label><input id="rev-day" type="date" value="${revToday()}" onchange="revRender()"></div>
        <div id="rev-p-weekly" style="display:none"><label>Week Ending (Last 7 Days)</label><input id="rev-week" type="date" value="${revToday()}" onchange="revRender()"></div>
        <div id="rev-p-monthly"><label>Select Month</label><input id="rev-month" type="month" value="${revMonthNow()}" onchange="revRender()"></div>
        <div id="rev-p-custom" style="display:none;grid-column:span 2">
          <div class="ins-grid2">
            <div><label>From Date</label><input id="rev-from" type="date" value="${revMonthNow()}-01" onchange="revRender()"></div>
            <div><label>To Date</label><input id="rev-to" type="date" value="${revToday()}" onchange="revRender()"></div>
          </div>
        </div>
        <div><label>Insurance Company</label><select id="rev-fIns" onchange="revRender()"><option value="all">All Insurance Companies</option></select></div>
        <div><label>Service Advisor</label><select id="rev-fAdv" onchange="revRender()"><option value="all">All Service Advisors</option></select></div>
        <div><label>Work Type</label><select id="rev-fWork" onchange="revRender()"><option value="all">All Work Types</option></select></div>
        <div><label>Bill Type</label><select id="rev-fType" onchange="revRender()"><option value="all">All Bill Types</option></select></div>
        <div><label>Search</label><input id="rev-search" placeholder="Bill no, customer, reg no, VIN, model..." oninput="revRender()"></div>
      </div>
    </div>

    <div id="rev-kpis" class="pay-stats pay-stats4" style="margin-top:16px"></div>
    <div id="rev-body">Loading...</div>

    <div id="rev-modal" class="ins-overlay" onclick="if(event.target===this) revModalClose()">
      <div class="ins-modalCard" id="rev-modalBody"></div>
    </div>`
}

async function revInit() {
  revBuildShell()
  const { data, error } = await db.from('rev_billing').select('*').order('bill_date', { ascending: false }).limit(5000)
  if (error) {
    document.getElementById('rev-body').innerHTML = `<div class="card"><p class="ins-red">Error: ${esc(error.message)}<br>Please run the <b>rev_billing</b> SQL in Supabase first.</p></div>`
    return
  }
  revRows = data || []
  revFillFilters()
  revRender()
}

async function revClearAll() {
  if (!confirm('Delete ALL uploaded revenue billing rows? You can re-upload anytime.')) return
  const { error } = await db.from('rev_billing').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  if (error) { showPopup('Error', error.message, true); return }
  showPopup('Cleared', 'All billing records cleared.', false)
  revInit()
}

function revFillFilters() {
  const fill = (id, key, allLbl) => {
    const el = document.getElementById(id); if (!el) return
    const keep = el.value
    const vals = [...new Set(revRows.map(r => (r[key] || '').trim()).filter(Boolean))].sort()
    el.innerHTML = `<option value="all">${allLbl}</option>` + vals.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('')
    if (vals.includes(keep)) el.value = keep
  }
  fill('rev-fIns', 'insurance_company', 'All Insurance Companies')
  fill('rev-fAdv', 'service_advisor', 'All Service Advisors')
  fill('rev-fWork', 'work_type', 'All Work Types')
  fill('rev-fType', 'bill_type', 'All Bill Types')
}

function revSetView(v) {
  revView = v
  document.querySelectorAll('#sec-revenue [data-rv]').forEach(b => b.classList.toggle('active', b.dataset.rv === v))
  revRender()
}

function revSetPeriod(p) {
  revPeriod = p
  document.querySelectorAll('#sec-revenue [data-rp]').forEach(b => b.classList.toggle('active', b.dataset.rp === p))
  ;['daily', 'weekly', 'monthly', 'custom'].forEach(x => {
    const el = document.getElementById('rev-p-' + x)
    if (el) el.style.display = x === p ? '' : 'none'
  })
  revRender()
}

function revDateRange() {
  if (revPeriod === 'daily') {
    const d = document.getElementById('rev-day').value
    return d ? [d, d] : [null, null]
  }
  if (revPeriod === 'weekly') {
    const end = document.getElementById('rev-week').value
    if (!end) return [null, null]
    const x = new Date(end + 'T00:00:00'); x.setDate(x.getDate() - 6)
    return [x.toLocaleDateString('en-CA'), end]
  }
  if (revPeriod === 'monthly') {
    const m = document.getElementById('rev-month').value
    if (!m) return [null, null]
    const [y, mo] = m.split('-').map(Number)
    const last = new Date(y, mo, 0).getDate()
    return [`${m}-01`, `${m}-${String(last).padStart(2, '0')}`]
  }
  if (revPeriod === 'custom') {
    return [document.getElementById('rev-from').value || null, document.getElementById('rev-to').value || null]
  }
  return [null, null]
}

function revFiltered() {
  const [from, to] = revDateRange()
  const fIns = document.getElementById('rev-fIns').value
  const fAdv = document.getElementById('rev-fAdv').value
  const fWork = document.getElementById('rev-fWork').value
  const fType = document.getElementById('rev-fType').value
  const q = document.getElementById('rev-search').value.toLowerCase().trim()
  return revRows.filter(r => {
    if (from && (!r.bill_date || r.bill_date < from)) return false
    if (to && (!r.bill_date || r.bill_date > to)) return false
    if (fIns !== 'all' && (r.insurance_company || '').trim() !== fIns) return false
    if (fAdv !== 'all' && (r.service_advisor || '').trim() !== fAdv) return false
    if (fWork !== 'all' && (r.work_type || '').trim() !== fWork) return false
    if (fType !== 'all' && (r.bill_type || '').trim() !== fType) return false
    if (q) {
      const hay = [r.bill_no, r.ro_no, r.customer_name, r.mobile_no, r.vehicle_reg_no, r.vin, r.model, r.service_advisor, r.technician, r.insurance_company, r.work_type, r.dealer_code].join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

const revTaxOf = r => revNum(r.labour_tax) + revNum(r.part_tax) + revNum(r.service_tax_mech) + revNum(r.vat_bodyshop)
const revDiscOf = r => revNum(r.total_disc) || revNum(r.dis_amt)

function revGroupBy(rows, fnKey) {
  const map = new Map()
  rows.forEach(r => {
    const k = fnKey(r) || 'Not Specified'
    if (!map.has(k)) map.set(k, { name: k, bills: 0, total: 0, labour: 0, parts: 0, tax: 0, other: 0, disc: 0 })
    const g = map.get(k)
    g.bills++
    g.total += revNum(r.total_amt)
    g.labour += revNum(r.labour_amt)
    g.parts += revNum(r.part_amt)
    g.tax += revTaxOf(r)
    g.other += revNum(r.other_amt)
    g.disc += revDiscOf(r)
  })
  return [...map.values()].sort((a, b) => b.total - a.total)
}

function revGroupTable(title, firstCol, groups, grandTotal) {
  const tot = groups.reduce((a, g) => ({
    bills: a.bills + g.bills, total: a.total + g.total, labour: a.labour + g.labour,
    parts: a.parts + g.parts, tax: a.tax + g.tax, disc: a.disc + g.disc
  }), { bills: 0, total: 0, labour: 0, parts: 0, tax: 0, disc: 0 })
  return `
    <div class="card pay-repCard">
      <h3>${title}</h3>
      <div class="tableWrap"><table>
        <thead><tr><th>${firstCol}</th><th class="r">Bills</th><th class="r">Labour Amt</th><th class="r">Part Amt</th><th class="r">Total Tax</th><th class="r">Discount</th><th class="r">Total Revenue</th><th class="r">Share</th></tr></thead>
        <tbody>
          ${groups.length ? groups.map(g => {
            const pct = grandTotal ? ((g.total / grandTotal) * 100).toFixed(1) : '0.0'
            return `<tr>
              <td><b>${esc(g.name)}</b></td>
              <td class="r">${g.bills}</td>
              <td class="r">${revMoney(g.labour)}</td>
              <td class="r">${revMoney(g.parts)}</td>
              <td class="r">${revMoney(g.tax)}</td>
              <td class="r">${revMoney(g.disc)}</td>
              <td class="r"><b>${revMoney(g.total)}</b></td>
              <td class="r"><span class="pay-badge partial">${pct}%</span></td>
            </tr>`
          }).join('') + `<tr class="pay-total">
            <td>Total (${groups.length})</td><td class="r">${tot.bills}</td>
            <td class="r">${revMoney(tot.labour)}</td><td class="r">${revMoney(tot.parts)}</td>
            <td class="r">${revMoney(tot.tax)}</td><td class="r">${revMoney(tot.disc)}</td>
            <td class="r">${revMoney(tot.total)}</td><td class="r">100%</td></tr>`
          : '<tr><td colspan="8"><div class="empty" style="margin:8px">No records in selected filter</div></td></tr>'}
        </tbody>
      </table></div>
    </div>`
}

function revWeekKey(dateStr) {
  if (!dateStr) return 'Unknown'
  const d = new Date(dateStr + 'T00:00:00')
  const day = d.getDay() || 7
  const mon = new Date(d); mon.setDate(d.getDate() - day + 1)
  return 'Week of ' + mon.toLocaleDateString('en-IN')
}

function revRender() {
  revBuildShell()
  const rows = revFiltered()
  const sum = fn => rows.reduce((s, r) => s + fn(r), 0)
  const totalRev = sum(r => revNum(r.total_amt))
  const totalLab = sum(r => revNum(r.labour_amt))
  const totalParts = sum(r => revNum(r.part_amt))
  const totalTax = sum(revTaxOf)
  const totalDisc = sum(revDiscOf)
  const avgBill = rows.length ? totalRev / rows.length : 0

  document.getElementById('rev-kpis').innerHTML = `
    <div class="pay-stat">
      <div class="pay-kpiTop"><span>Total Revenue</span><i class="pay-ico">💰</i></div>
      <b>${revMoney(totalRev)}</b><small>${rows.length} bills · Avg ${revMoney(avgBill)}</small>
    </div>
    <div class="pay-stat ok">
      <div class="pay-kpiTop"><span>Labour Revenue</span><i class="pay-ico">🔧</i></div>
      <b>${revMoney(totalLab)}</b><small>Tax: ${revMoney(sum(r => revNum(r.labour_tax) + revNum(r.service_tax_mech) + revNum(r.vat_bodyshop)))}</small>
    </div>
    <div class="pay-stat warn">
      <div class="pay-kpiTop"><span>Parts Revenue (Part Amt)</span><i class="pay-ico">⚙️</i></div>
      <b>${revMoney(totalParts)}</b><small>Part Tax: ${revMoney(sum(r => revNum(r.part_tax)))}</small>
    </div>
    <div class="pay-stat bad">
      <div class="pay-kpiTop"><span>Taxes &amp; Discount</span><i class="pay-ico">🏷️</i></div>
      <b>${revMoney(totalTax)}</b><small>Discount: ${revMoney(totalDisc)}</small>
    </div>`

  const body = document.getElementById('rev-body')
  if (revView === 'summary') {
    const byIns = revGroupBy(rows, r => (r.insurance_company || '').trim() || 'Not Specified / Non-Insurance')
    const byAdv = revGroupBy(rows, r => (r.service_advisor || '').trim() || 'Unassigned')
    const byWork = revGroupBy(rows, r => (r.work_type || '').trim() || 'Other')
    const trendFn = revPeriod === 'daily'
      ? r => revFmt(r.bill_date)
      : revPeriod === 'weekly'
        ? r => revWeekKey(r.bill_date)
        : r => (r.bill_date ? r.bill_date.slice(0, 7) : 'Unknown')
    const byTrend = revGroupBy(rows, trendFn).sort((a, b) => a.name.localeCompare(b.name))

    body.innerHTML =
      revGroupTable('Insurance Company-wise Revenue', 'Insurance Company', byIns, totalRev) +
      revGroupTable('Service Advisor-wise Revenue', 'Service Advisor', byAdv, totalRev) +
      revGroupTable('Work Type-wise Revenue', 'Work Type', byWork, totalRev) +
      revGroupTable(`Period Breakdown (${revPeriod.toUpperCase()})`, 'Period', byTrend, totalRev)
  } else {
    body.innerHTML = `
      <div class="card"><div class="tableWrap"><table style="min-width:1250px">
        <thead><tr>
          <th>Bill No / Date</th><th>Bill Type</th><th>Customer</th><th>Vehicle / VIN</th>
          <th>Service Advisor</th><th>Technician</th><th>Work Type</th><th>Insurance Co</th>
          <th class="r">Labour Amt</th><th class="r">Part Amt</th><th class="r">Tax</th><th class="r">Disc</th><th class="r">Total Amt</th>
        </tr></thead>
        <tbody>
          ${rows.length ? rows.slice(0, 500).map(r => `<tr>
            <td><b>${esc(r.bill_no)}</b><br><small class="ins-sub">${revFmt(r.bill_date)} · ${esc(r.dealer_code || '-')}</small></td>
            <td><span class="pay-badge partial">${esc(r.bill_type || '-')}</span></td>
            <td><b>${esc(r.customer_name || '-')}</b><br><small class="ins-sub">${esc(r.mobile_no || '-')}</small></td>
            <td>${esc(r.vehicle_reg_no || '-')} · ${esc(r.model || '-')}<br><small class="ins-sub">${esc(r.vin || '-')}</small></td>
            <td>${esc(r.service_advisor || '-')}</td>
            <td>${esc(r.technician || '-')}</td>
            <td>${esc(r.work_type || '-')}</td>
            <td>${esc(r.insurance_company || '-')}</td>
            <td class="r">${revMoney(r.labour_amt)}</td>
            <td class="r">${revMoney(r.part_amt)}</td>
            <td class="r">${revMoney(revTaxOf(r))}</td>
            <td class="r">${revMoney(revDiscOf(r))}</td>
            <td class="r"><b>${revMoney(r.total_amt)}</b></td>
          </tr>`).join('') : '<tr><td colspan="13"><div class="empty" style="margin:8px">No billing records found. Upload your billing sheet above.</div></td></tr>'}
        </tbody>
      </table></div>
      ${rows.length > 500 ? `<p class="ins-note" style="padding:12px 16px">Showing top 500 of ${rows.length} rows. Use Export Report (CSV) for all rows.</p>` : ''}
      </div>`
  }
}

// ---------- Excel / CSV Upload ----------
function revImpDate(v) {
  if (v === '' || v == null) return null
  if (v instanceof Date) return new Date(v.getTime() + 43200000).toLocaleDateString('en-CA')
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/)
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return null
}

function revAutoMap(head) {
  const used = new Set(), map = {}
  REV_FIELDS.forEach(f => {
    const names = [revNorm(f.label), ...f.alias]
    let i = head.findIndex((h, idx) => !used.has(idx) && names.includes(revNorm(h)))
    if (i < 0 && f.k === 'part_amt') {
      i = head.findIndex((h, idx) => {
        if (used.has(idx)) return false
        const n = revNorm(h)
        return n.includes('part') && !n.includes('tax') && !n.includes('disc')
      })
    }
    map[f.k] = i
    if (i >= 0) used.add(i)
  })
  return map
}

function revBuildImpRows(data, map) {
  const g = (r, k) => { const i = map[k]; return i >= 0 ? String(r[i] ?? '').replace(/[\r\n]+/g, ' ').trim() : '' }
  return data.map((r, i) => ({
    line: i + 2,
    s_no: g(r, 's_no') || null,
    main_dealer_code: g(r, 'main_dealer_code') || null,
    dealer_code: g(r, 'dealer_code') || null,
    bill_no: g(r, 'bill_no'),
    bill_date: revImpDate(map.bill_date >= 0 ? r[map.bill_date] : ''),
    bill_type: g(r, 'bill_type') || null,
    customer_name: g(r, 'customer_name') || null,
    mobile_no: g(r, 'mobile_no') || null,
    vin: g(r, 'vin') || null,
    vehicle_reg_no: g(r, 'vehicle_reg_no') || null,
    model: g(r, 'model') || null,
    ro_no: g(r, 'ro_no') || null,
    ro_date: revImpDate(map.ro_date >= 0 ? r[map.ro_date] : ''),
    service_advisor: g(r, 'service_advisor') || null,
    technician: g(r, 'technician') || null,
    insurance_company: g(r, 'insurance_company') || null,
    work_type: g(r, 'work_type') || null,
    total_amt: revNum(g(r, 'total_amt')),
    labour_amt: revNum(g(r, 'labour_amt')),
    service_tax_mech: revNum(g(r, 'service_tax_mech')),
    vat_bodyshop: revNum(g(r, 'vat_bodyshop')),
    labour_tax: revNum(g(r, 'labour_tax')),
    part_amt: revNum(g(r, 'part_amt')),
    part_tax: revNum(g(r, 'part_tax')),
    other_amt: revNum(g(r, 'other_amt')),
    dis_amt: revNum(g(r, 'dis_amt')),
    round_off: revNum(g(r, 'round_off')),
    total_disc: revNum(g(r, 'total_disc')),
    part_disc: revNum(g(r, 'part_disc')),
    labour_disc: revNum(g(r, 'labour_disc')),
    sms_status: g(r, 'sms_status') || null
  }))
}

const revKey = r => [String(r.bill_no || '').toLowerCase(), r.bill_date || '', String(r.dealer_code || '').toLowerCase()].join('|')

function revImportOpen() {
  revImpHead = []; revImpData = []; revImpMap = {}
  document.getElementById('rev-modalBody').innerHTML = `
    <h3>Upload DMS Billing Sheet</h3>
    <p class="ins-note">Supports Excel (.xlsx, .xls) or CSV with your DMS billing headings (Bill No, Bill Date, Service Advisor, Work Type, Insurance Company, Labour Amt, Part Amt, Total Amt, etc.).</p>
    <label>Optional: Default Insurance Company (if sheet doesn't have an Insurance Company column)</label>
    <input id="rev-defIns" placeholder="Leave empty unless all rows belong to one insurer">
    <label>Choose File *</label>
    <input type="file" id="rev-file" accept=".xlsx,.xls,.csv" onchange="revImportFile(this)">
    <div id="rev-map"></div>
    <label class="chk"><input type="checkbox" id="rev-upsert" checked onchange="revImportPreview()"> Update existing bills if duplicate Bill No found</label>
    <div id="rev-prev" class="ins-impPrev"></div>
    <button class="btn" id="rev-runBtn" onclick="revImportRun()" style="display:none">Save Billing Data</button>
    <button class="btn light" onclick="revModalClose()">Close</button>`
  document.getElementById('rev-modal').style.display = 'flex'
}

function revImportFile(input) {
  const file = input.files[0]
  const prev = document.getElementById('rev-prev')
  document.getElementById('rev-runBtn').style.display = 'none'
  document.getElementById('rev-map').innerHTML = ''
  prev.innerHTML = ''
  if (!file) return
  const reader = new FileReader()
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true, raw: true })
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true })
        .filter(r => r.some(c => String(c).trim() !== ''))
      if (rows.length < 2) { prev.innerHTML = '<span class="ins-red">No data rows found.</span>'; return }
      revImpHead = rows[0].map((h, i) => String(h).replace(/[\r\n]+/g, ' ').trim() || ('Column ' + (i + 1)))
      revImpData = rows.slice(1)
      revImpMap = revAutoMap(revImpHead)
      const core = ['bill_no', 'bill_date', 'total_amt', 'labour_amt', 'part_amt', 'service_advisor', 'work_type', 'insurance_company', 'bill_type', 'customer_name', 'labour_tax', 'part_tax']
      document.getElementById('rev-map').innerHTML = `
        <div class="pf-sec">Columns Matched (${revImpData.length} rows)</div>
        <div class="ins-grid2">${REV_FIELDS.filter(f => core.includes(f.k)).map(f => `
          <div><label>${f.label}${f.req ? ' *' : ''}</label>
            <select onchange="revImpMap['${f.k}']=Number(this.value);revImportPreview()">
              <option value="-1">-- Skip --</option>
              ${revImpHead.map((h, i) => `<option value="${i}" ${revImpMap[f.k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}
            </select></div>`).join('')}
        </div>`
      revImportPreview()
    } catch (err) {
      prev.innerHTML = '<span class="ins-red">Could not read file: ' + esc(err.message) + '</span>'
    }
  }
  reader.readAsArrayBuffer(file)
}

function revImportPreview() {
  if (!revImpData.length) return
  const rows = revBuildImpRows(revImpData, revImpMap)
  const exist = new Set(revRows.map(revKey)), seen = new Set()
  const doUpsert = document.getElementById('rev-upsert') && document.getElementById('rev-upsert').checked
  let ok = 0, dup = 0, bad = 0, partSum = 0
  rows.forEach(r => {
    if (!r.bill_no || !r.bill_date) { bad++; return }
    const k = revKey(r)
    if (seen.has(k)) { dup++; return }
    seen.add(k)
    if (exist.has(k)) { dup++; if (doUpsert) partSum += r.part_amt; return }
    ok++; partSum += r.part_amt
  })
  document.getElementById('rev-prev').innerHTML = `
    <p><b>${rows.length}</b> rows · <span class="ins-old"><b>${ok}</b> new</span> · <b>${dup}</b> existing${doUpsert ? ' (will update)' : ' (skip)'} · <span class="ins-red">${bad} invalid</span></p>
    <small class="ins-sub">Detected Part Amt Total: <b>${revMoney(partSum)}</b></small>`
  document.getElementById('rev-runBtn').style.display = (ok || (dup && doUpsert)) ? '' : 'none'
}

async function revImportRun() {
  const btn = document.getElementById('rev-runBtn')
  const prev = document.getElementById('rev-prev')
  btn.disabled = true; btn.textContent = 'Saving...'
  const defIns = document.getElementById('rev-defIns').value.trim() || null
  const doUpsert = document.getElementById('rev-upsert') && document.getElementById('rev-upsert').checked
  const { data: { user } } = await db.auth.getUser()
  const uid = user ? user.id : null
  const existMap = new Map(revRows.map(r => [revKey(r), r.id]))
  const seen = new Set(), fresh = [], updates = []

  revBuildImpRows(revImpData, revImpMap).forEach(r => {
    if (!r.bill_no || !r.bill_date) return
    const k = revKey(r)
    if (seen.has(k)) return
    seen.add(k)
    const { line, ...clean } = r
    if (!clean.insurance_company && defIns) clean.insurance_company = defIns
    clean.uploaded_by = uid
    if (existMap.has(k)) {
      if (doUpsert) updates.push({ id: existMap.get(k), clean })
    } else {
      fresh.push(clean)
    }
  })

  try {
    for (let i = 0; i < fresh.length; i += 200) {
      const { error } = await db.from('rev_billing').insert(fresh.slice(i, i + 200))
      if (error) throw error
    }
    for (const u of updates) {
      const { error } = await db.from('rev_billing').update(u.clean).eq('id', u.id)
      if (error) throw error
    }
    revModalClose()
    showPopup('Billing imported', `${fresh.length} added, ${updates.length} updated.`, false)
    revInit()
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Save Billing Data'
    prev.innerHTML = '<span class="ins-red">Error: ' + esc(err.message) + '</span>'
  }
}

function revExportCSV() {
  const rows = revFiltered()
  if (!rows.length) { show('No revenue rows to export', true); return }
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const totalRev = rows.reduce((s, r) => s + revNum(r.total_amt), 0)
  const lines = []
  const addGrp = (title, col, grp) => {
    lines.push([title, 'Bills', 'Labour Amt', 'Part Amt', 'Tax', 'Discount', 'Total Revenue', 'Share %'].map(q).join(','))
    grp.forEach(g => lines.push([g.name, g.bills, g.labour.toFixed(2), g.parts.toFixed(2), g.tax.toFixed(2), g.disc.toFixed(2), g.total.toFixed(2), totalRev ? ((g.total / totalRev) * 100).toFixed(1) + '%' : '0%'].map(q).join(',')))
    lines.push('')
  }
  addGrp('Insurance Company Revenue', 'Insurance Company', revGroupBy(rows, r => r.insurance_company || 'Not Specified'))
  addGrp('Service Advisor Revenue', 'Service Advisor', revGroupBy(rows, r => r.service_advisor || 'Unassigned'))
  addGrp('Work Type Revenue', 'Work Type', revGroupBy(rows, r => r.work_type || 'Other'))
  lines.push(['Bill No', 'Bill Date', 'Bill Type', 'Customer', 'Mobile', 'Reg No', 'Model', 'R/O No', 'Service Advisor', 'Technician', 'Insurance Co', 'Work Type', 'Labour Amt', 'Part Amt', 'Tax', 'Discount', 'Total Amt'].map(q).join(','))
  rows.forEach(r => lines.push([r.bill_no, r.bill_date, r.bill_type, r.customer_name, r.mobile_no, r.vehicle_reg_no, r.model, r.ro_no, r.service_advisor, r.technician, r.insurance_company, r.work_type, r.labour_amt, r.part_amt, revTaxOf(r).toFixed(2), revDiscOf(r).toFixed(2), r.total_amt].map(q).join(',')))
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = 'shivam-hyundai-revenue-report.csv'; a.click(); URL.revokeObjectURL(a.href)
}
