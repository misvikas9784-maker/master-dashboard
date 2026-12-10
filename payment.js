function payHistory(id) {
  const r = payRows.find(x => x.id === id); if (!r) return
  const es = payEnt(id), canDel = payCanEntry(r)
  const fl = payFus.filter(x => x.payment_id === id && x.outcome).sort((a, b) => String(b.done_at || b.fu_date).localeCompare(String(a.done_at || a.fu_date)))
  document.getElementById('pay-modalBody').innerHTML = `
    <h3>${esc(r.party)} · Ledger <span class="pay-badge ${payState(r)}">${payLabel[payState(r)]}</span></h3>
    <p class="ins-note">Amount ${payMoney(r.amount)} · Customer ${payMoney(payCustRecv(r))} · Insurance ${payMoney(payInsRecv(r))} · TDS ${payMoney(payTdsSum(r))} · TCS ${payMoney(payTcsSum(r))} · CN ${payMoney(payCnApproved(r))} · <b>Balance ${payMoney(payBal(r))}</b></p>
    <h4>Entries</h4>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Date</th><th>Type</th><th>Receipt No</th><th>Amount</th><th>Mode</th><th>Remark</th><th>Approval</th>${canDel ? '<th></th>' : ''}</tr></thead>
      <tbody>
        ${payNum(r.received) > 0 ? `<tr><td>-</td><td>Opening received</td><td>-</td><td>${payMoney(r.received)}</td><td>-</td><td>Entered with the bill</td><td>-</td>${canDel ? '<td></td>' : ''}</tr>` : ''}
        ${es.length ? es.map(e => `<tr>
          <td>${payFmt(e.entry_date)}</td>
          <td>${esc(payKinds[e.kind] ? payKinds[e.kind].label : e.kind)}</td>
          <td>${esc(e.receipt_no || '-')}</td><td>${payMoney(e.amount)}</td>
          <td>${esc(e.mode || '-')}</td><td>${esc(e.remark || '-')}</td>
          <td>${payCnBadge(e, id)}</td>
          ${canDel ? `<td><button class="btn small danger" onclick="payEntryDelete('${e.id}','${id}')">Delete</button></td>` : ''}
        </tr>`).join('') : (payNum(r.received) > 0 ? '' : `<tr><td colspan="${canDel ? 8 : 7}">No entries</td></tr>`)}
      </tbody></table></div>
    <h4>Remarks</h4>
    <div class="ins-histWrap"><table>
      <thead><tr><th>Date</th><th>Remark</th></tr></thead>
      <tbody>${fl.length ? fl.map(x => `<tr><td>${x.done_at ? new Date(x.done_at).toLocaleDateString('en-IN') : payFmt(x.fu_date)}</td><td>${esc(x.outcome || '-')}</td></tr>`).join('') : '<tr><td colspan="2">No remarks yet</td></tr>'}</tbody></table></div>
    <button class="btn light" onclick="payModalClose()">Close</button>`
  document.getElementById('pay-modal').style.display = 'flex'
}
async function payEntryDelete(eid, pid) {
  const r = payRows.find(x => x.id === pid)
  if (!r || !payCanEntry(r)) {
    showPopup('Not allowed', 'Only admin or the assigned user can delete entries', true)
    return
  }
  if (!confirm('Delete this entry? The balance will increase again.')) return
  const { data, error } = await db.from('pay_entries').delete().eq('id', eid).select()
  if (error) { showPopup('Error', error.message, true); return }
  if (!data || !data.length) {
    showPopup('Delete blocked by Supabase', 'Please run the pay_entries DELETE RLS policy SQL in Supabase.', true)
    return
  }
  await payInit()
  payHistory(pid)
}
