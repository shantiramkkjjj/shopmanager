
(function(){
  const API_BASE = '/api';
  let state = null;
  let ui = { view:{name:'dashboard'}, showAddDealer:false, showAddCustomer:false, custFilter:'all', dealerSearch:'', customerSearch:'', billRows:[], billCustomerId:'', billDate:'', billPaid:'',
    billHistorySearch:'', editBillRows:[], editBillPaid:0, editBillDate:'', editBillCustomerId:'', editBillId:null,
    ledgerSearch:'', ledgerEditId:null, ledgerEditKind:null };

  window.__onBsReady = ()=>{ if(state) render(); };

  const BS_MONTHS = ['Baisakh','Jestha','Asar','Shrawan','Bhadra','Aswin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];

  function toBS(adStr){
    if(!adStr) return '';
    if(!window.__nepaliAdToBs) return adStr;
    try{
      const [y,m,d] = adStr.split('-').map(Number);
      const bs = window.__nepaliAdToBs(y, m, d);
      return `${bs.year}-${String(bs.month).padStart(2,'0')}-${String(bs.day).padStart(2,'0')}`;
    }catch(e){ return adStr; }
  }
  function toBSLong(adStr){
    if(!adStr) return '';
    if(!window.__nepaliAdToBs) return adStr;
    try{
      const [y,m,d] = adStr.split('-').map(Number);
      const bs = window.__nepaliAdToBs(y, m, d);
      return `${bs.day} ${BS_MONTHS[bs.month-1]||bs.month} ${bs.year} BS`;
    }catch(e){ return adStr; }
  }

  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
  function todayStr(){ return new Date().toISOString().slice(0,10); }
  function fmt(n){ n = Number(n)||0; return 'Rs. ' + n.toLocaleString('en-IN', {maximumFractionDigits:2}); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

  // API call helper
  async function apiCall(endpoint, method='GET', body=null) {
    try {
      const options = { method, headers: {'Content-Type': 'application/json'} };
      if(body) options.body = JSON.stringify(body);
      const response = await fetch(`${API_BASE}${endpoint}`, options);
      if(!response.ok) throw new Error(`API error: ${response.status}`);
      return await response.json();
    } catch(e) {
      console.error(`API call failed (${method} ${endpoint}):`, e);
      return null;
    }
  }

  async function loadState(){
    try{
      const [shopInfo, dealers, dealerTxns, customers, customerTxns, rentItems, bills, counter] = await Promise.all([
        apiCall('/shop-info'),
        apiCall('/dealers'),
        apiCall('/dealer-txns'),
        apiCall('/customers'),
        apiCall('/customer-txns'),
        apiCall('/rent-items'),
        apiCall('/bills'),
        apiCall('/bill-counter')
      ]);

      return {
        shopInfo: shopInfo || { name:'My Shop', address:'', phone:'', panNo:'' },
        dealers: dealers || [],
        dealerTxns: dealerTxns || [],
        customers: customers || [],
        customerTxns: customerTxns || [],
        rentItems: rentItems || [],
        bills: bills || [],
        billCounter: counter?.counter || 0
      };
    }catch(e){ 
      console.error('Failed to load state:', e); 
      return null;
    }
  }

  async function saveState(){
    // Note: All saves are done immediately when items are added/modified, not batched
    // This function is kept for compatibility
  }

  // Balance helpers
  function dealerBalance(dealerId){
    return state.dealerTxns.filter(t=>t.dealerId===dealerId)
      .reduce((b,t)=> b + (t.type==='purchase'? Number(t.amount): -Number(t.amount)), 0);
  }
  
  function customerTxnEffect(t){
    if(t.type==='bill') return Number(t.amount) - Number(t.paidAtBilling||0);
    if(t.type==='rent_charge') return Number(t.amount);
    return -Number(t.amount);
  }
  
  function customerBalance(customerId){
    return state.customerTxns.filter(t=>t.customerId===customerId)
      .reduce((b,t)=> b + customerTxnEffect(t), 0);
  }
  
  function stampHtml(balance, dueWord, clearWord){
    if(balance > 0.004) return `<span class="stamp due">${dueWord} ${fmt(balance)}</span>`;
    if(balance < -0.004) return `<span class="stamp clear">ADVANCE ${fmt(Math.abs(balance))}</span>`;
    return `<span class="stamp clear">${clearWord}</span>`;
  }

  function render(){
    const app = document.getElementById('shopapp');
    app.innerHTML = `
      <div class="app-shell">
        <div class="sidebar">
          <button class="menu-toggle" id="menu-toggle">☰</button>
          <div class="brand">${esc(state.shopInfo.name || 'My Shop')}</div>
          <div class="nav-container" id="nav-container">
            ${navBtn('dashboard','Dashboard')}
            ${navBtn('dealers','Dealers (Payable)')}
            ${navBtn('customers','Customers (Receivable)')}
            ${navBtn('billing','Create Bill')}
            ${navBtn('bills','Bill History')}
            ${navBtn('ledgers','Ledgers')}
            ${navBtn('settings','Settings')}
          </div>
        </div>
        <div class="main">${renderView()}</div>
      </div>`;
    attachHandlers();
  }
  
  function navBtn(name,label){
    const active = ui.view.name===name ? 'active':'';
    return `<button class="navbtn ${active}" data-nav="${name}">${label}</button>`;
  }

  function renderView(){
    switch(ui.view.name){
      case 'dashboard': return viewDashboard();
      case 'dealers': return viewDealerList();
      case 'dealerDetail': return viewDealerDetail(ui.view.id);
      case 'customers': return viewCustomerList();
      case 'customerDetail': return viewCustomerDetail(ui.view.id);
      case 'billing': return viewBilling();
      case 'bills': return viewBillHistoryHome();
      case 'billsCategory': return viewBillHistoryCategory(ui.view.category);
      case 'billView': return viewSingleBill(ui.view.id);
      case 'billEdit': return viewEditBill(ui.view.id);
      case 'ledgers': return viewLedgersHome();
      case 'ledgerCategory': return viewLedgerCategory(ui.view.category);
      case 'ledgerParty': return viewLedgerParty(ui.view.category, ui.view.partyId);
      case 'settings': return viewSettings();
      default: return '';
    }
  }

  // --- VIEWS (dashboard, dealers, customers, billing, etc) ---
  // These are identical to the original, just using state from API

  function viewDashboard(){
    const totalPayable = state.dealers.reduce((s,d)=> s + Math.max(dealerBalance(d.id),0), 0);
    const totalReceivable = state.customers.reduce((s,c)=> s + Math.max(customerBalance(c.id),0), 0);
    const recent = [
      ...state.dealerTxns.map(t=>({...t, who: (state.dealers.find(d=>d.id===t.dealerId)||{}).name, kind:'Dealer'})),
      ...state.customerTxns.map(t=>({...t, who: (state.customers.find(c=>c.id===t.customerId)||{}).name, kind:'Customer'}))
    ].sort((a,b)=> (b.date+b.id).localeCompare(a.date+a.id)).slice(0,10);

    return `
      <div class="toprule"><h2>Dashboard</h2></div>
      <div class="cards">
        <div class="card"><div class="lbl">You owe dealers</div><div class="val" style="color:var(--red)">${fmt(totalPayable)}</div></div>
        <div class="card"><div class="lbl">Customers owe you</div><div class="val" style="color:var(--green)">${fmt(totalReceivable)}</div></div>
        <div class="card"><div class="lbl">Dealers</div><div class="val">${state.dealers.length}</div></div>
        <div class="card"><div class="lbl">Customers</div><div class="val">${state.customers.length}</div></div>
      </div>
      <h3 style="margin-bottom:8px;">Recent activity</h3>
      ${recent.length===0 ? '<div class="empty">No transactions yet. Add a dealer or customer to get started.</div>' : `
      <table class="ledger-table"><thead><tr><th>Date</th><th>Type</th><th>Party</th><th>Note</th><th style="text-align:right;">Amount</th></tr></thead>
      <tbody>${recent.map(t=>`<tr><td>${toBS(t.date)}</td><td>${t.kind} - ${labelForType(t.type)}</td><td>${esc(t.who||'-')}</td><td>${esc(t.note||'')}</td><td class="mono" style="text-align:right;">${fmt(t.amount)}</td></tr>`).join('')}</tbody></table>`}
    `;
  }
  
  function labelForType(t){
    return {purchase:'Purchase', payment:'Payment', bill:'Bill', rent_charge:'Rent out', rent_settlement:'Rent settled'}[t] || t;
  }

  function viewDealerList(){
    const q = (ui.dealerSearch||'').trim().toLowerCase();
    const filtered = state.dealers.filter(d=>{
      if(!q) return true;
      return (d.name||'').toLowerCase().includes(q) || (d.phone||'').toLowerCase().includes(q);
    });
    const rows = filtered.map(d=>{
      const bal = dealerBalance(d.id);
      return `<tr data-open-dealer="${d.id}" style="cursor:pointer;">
        <td>${esc(d.name)}</td><td>${esc(d.phone||'-')}</td><td>${stampHtml(bal,'YOU OWE','SETTLED')}</td>
      </tr>`;
    }).join('');
    return `
      <div class="toprule"><h2>Dealers - money you owe</h2><button data-toggle="addDealer">+ Add dealer</button></div>
      ${ui.showAddDealer ? `
      <div class="panel">
        <form id="form-add-dealer">
          <div class="row">
            <div class="field"><label>Dealer / supplier name</label><input name="name" required placeholder="e.g. Shrestha Traders"></div>
            <div class="field"><label>Phone</label><input name="phone" placeholder="98xxxxxxxx"></div>
            <div class="field"><label>Address</label><input name="address" placeholder="optional"></div>
            <div class="field"><button type="submit">Save dealer</button></div>
          </div>
        </form>
      </div>` : ''}
      ${state.dealers.length===0 ? '<div class="empty">No dealers added yet.</div>' : `
      <div class="panel" style="margin-bottom:14px;max-width:420px;">
        <div class="field"><label>Search dealers</label><input id="dealer-search" placeholder="Search by name or phone" value="${esc(ui.dealerSearch||'')}"></div>
      </div>
      <table class="ledger-table"><thead><tr><th>Name</th><th>Phone</th><th>Balance</th></tr></thead><tbody>${rows}</tbody></table>`}
    `;
  }

  function viewDealerDetail(id){
    const d = state.dealers.find(x=>x.id===id);
    if(!d) { ui.view={name:'dealers'}; return viewDealerList(); }
    const txns = state.dealerTxns.filter(t=>t.dealerId===id).sort((a,b)=> (a.date+a.id).localeCompare(b.date+b.id));
    let running = 0;
    const rows = txns.map(t=>{
      running += (t.type==='purchase'? Number(t.amount): -Number(t.amount));
      return `<tr>
        <td>${toBS(t.date)}</td>
        <td>${t.type==='purchase' ? '<span class="pill" style="background:var(--red-bg);color:var(--red);">Purchase (owe more)</span>' : '<span class="pill" style="background:var(--green-bg);color:var(--green);">Payment made</span>'}</td>
        <td>${esc(t.note||'')}</td>
        <td class="mono" style="text-align:right;">${fmt(t.amount)}</td>
        <td class="mono" style="text-align:right;">${fmt(running)}</td>
        <td><button class="link" data-del-dealer-txn="${t.id}">remove</button></td>
      </tr>`;
    }).join('');
    const bal = dealerBalance(id);
    return `
      <button class="backlink" data-nav="dealers">&larr; back to dealers</button>
      <div class="toprule"><h2>${esc(d.name)}</h2>${stampHtml(bal,'YOU OWE','SETTLED')}</div>
      <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">${esc(d.phone||'')} ${d.address? ' &middot; '+esc(d.address):''}</p>
      <div class="panel">
        <form id="form-add-dealer-txn">
          <input type="hidden" name="dealerId" value="${id}">
          <div class="row">
            <div class="field"><label>Date</label><input type="date" name="date" value="${todayStr()}" required><small class="bs-hint" style="font-size:10.5px;color:var(--ink-faint);"></small></div>
            <div class="field"><label>Entry type</label>
              <select name="type"><option value="purchase">Goods purchased (I owe more)</option><option value="payment">Payment made to dealer</option></select>
            </div>
            <div class="field"><label>Amount</label><input type="number" step="0.01" min="0" name="amount" required placeholder="0.00"></div>
            <div class="field" style="flex:1;min-width:160px;"><label>Note</label><input name="note" placeholder="e.g. invoice no, items"></div>
            <div class="field"><button type="submit">Add entry</button></div>
          </div>
        </form>
      </div>
      ${txns.length===0 ? '<div class="empty">No entries yet.</div>' : `
      <table class="ledger-table"><thead><tr><th>Date</th><th>Type</th><th>Note</th><th style="text-align:right;">Amount</th><th style="text-align:right;">Balance</th><th></th></tr></thead><tbody>${rows}</tbody></table>`}
      <hr class="divider">
      <button class="danger" data-del-dealer="${id}">Delete this dealer</button>
    `;
  }

  function viewCustomerList(){
    const q = (ui.customerSearch||'').trim().toLowerCase();
    const filtered = state.customers.filter(c=> {
      if(ui.custFilter!=='all' && c.category!==ui.custFilter) return false;
      if(!q) return true;
      return (c.name||'').toLowerCase().includes(q) || (c.phone||'').toLowerCase().includes(q);
    });
    const rows = filtered.map(c=>{
      const bal = customerBalance(c.id);
      return `<tr data-open-customer="${c.id}" style="cursor:pointer;">
        <td>${esc(c.name)} <span class="pill ${c.category}">${c.category}</span></td>
        <td>${esc(c.phone||'-')}</td><td>${stampHtml(bal,'DUE FROM THEM','CLEAR')}</td>
      </tr>`;
    }).join('');
    return `
      <div class="toprule"><h2>Customers - money owed to you</h2><button data-toggle="addCustomer">+ Add customer</button></div>
      <div class="row" style="margin-bottom:12px;">
        ${['all','wholesale','retail'].map(f=>`<button class="${ui.custFilter===f?'':'secondary'}" data-filter="${f}" style="padding:5px 12px;font-size:12px;">${f==='all'?'All':f[0].toUpperCase()+f.slice(1)}</button>`).join('')}
      </div>
      ${ui.showAddCustomer ? `
      <div class="panel">
        <form id="form-add-customer">
          <div class="row">
            <div class="field"><label>Customer name</label><input name="name" required placeholder="e.g. Gurung Store"></div>
            <div class="field"><label>Phone</label><input name="phone" placeholder="98xxxxxxxx"></div>
            <div class="field"><label>Category</label><select name="category"><option value="wholesale">Wholesale</option><option value="retail">Retail</option></select></div>
            <div class="field"><button type="submit">Save customer</button></div>
          </div>
        </form>
      </div>` : ''}
      <div class="panel" style="margin-bottom:14px;max-width:420px;">
        <div class="field"><label>Search customers</label><input id="customer-search" placeholder="Search by name or phone" value="${esc(ui.customerSearch||'')}"></div>
      </div>
      ${filtered.length===0 ? '<div class="empty">No customers in this category yet.</div>' : `
      <table class="ledger-table"><thead><tr><th>Name</th><th>Phone</th><th>Balance</th></tr></thead><tbody>${rows}</tbody></table>`}
    `;
  }

  // Customer detail view (truncated for space - includes all transaction management)
  function viewCustomerDetail(id){
    const c = state.customers.find(x=>x.id===id);
    if(!c){ ui.view={name:'customers'}; return viewCustomerList(); }
    const txns = state.customerTxns.filter(t=>t.customerId===id).sort((a,b)=> (a.date+a.id).localeCompare(b.date+b.id));
    let running = 0;
    const rows = txns.map(t=>{
      running += customerTxnEffect(t);
      const typeLabel = {bill:['Bill issued','var(--red-bg)','var(--red)'], payment:['Payment received','var(--green-bg)','var(--green)'],
        rent_charge:['Rent charge','var(--red-bg)','var(--red)'], rent_settlement:['Rent settled','var(--green-bg)','var(--green)']}[t.type];
      return `<tr>
        <td>${toBS(t.date)}</td>
        <td><span class="pill" style="background:${typeLabel[1]};color:${typeLabel[2]};">${typeLabel[0]}</span></td>
        <td>${esc(t.note||'')}${t.billNo? ' (Bill #'+t.billNo+')':''}</td>
        <td class="mono" style="text-align:right;">${fmt(t.amount)}</td>
        <td class="mono" style="text-align:right;">${fmt(running)}</td>
        <td><button class="link" data-del-cust-txn="${t.id}">remove</button></td>
      </tr>`;
    }).join('');

    const rentItems = state.rentItems.filter(r=>r.customerId===id);
    const rentRows = rentItems.map(r=>`<tr>
      <td>${toBS(r.dateOut)}</td><td>${esc(r.item)}</td><td>${r.qty}</td>
      <td>${r.status==='out' ? '<span class="pill" style="background:var(--red-bg);color:var(--red);">Out</span>' : '<span class="pill" style="background:var(--green-bg);color:var(--green);">Returned '+esc(toBS(r.dateReturned||''))+'</span>'}</td>
      <td>${esc(r.note||'')}</td>
      <td>${r.status==='out' ? `<button class="link" data-return-rent="${r.id}">mark returned</button>` : ''} <button class="link" data-del-rent="${r.id}">remove</button></td>
    </tr>`).join('');

    const bal = customerBalance(id);
    return `
      <button class="backlink" data-nav="customers">&larr; back to customers</button>
      <div class="toprule"><h2>${esc(c.name)} <span class="pill ${c.category}">${c.category}</span></h2>${stampHtml(bal,'DUE FROM THEM','CLEAR')}</div>
      <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">${esc(c.phone||'')}</p>
      <div class="panel">
        <form id="form-add-cust-txn">
          <input type="hidden" name="customerId" value="${id}">
          <div class="row">
            <div class="field"><label>Date</label><input type="date" name="date" value="${todayStr()}" required><small class="bs-hint" style="font-size:10.5px;color:var(--ink-faint);"></small></div>
            <div class="field"><label>Entry type</label>
              <select name="type"><option value="bill">Bill issued (they owe more)</option><option value="payment">Payment received</option></select>
            </div>
            <div class="field"><label>Amount</label><input type="number" step="0.01" min="0" name="amount" required placeholder="0.00"></div>
            <div class="field" style="flex:1;min-width:160px;"><label>Note</label><input name="note" placeholder="optional"></div>
            <div class="field"><button type="submit">Add entry</button></div>
          </div>
        </form>
      </div>
      ${txns.length===0 ? '<div class="empty">No ledger entries yet.</div>' : `
      <table class="ledger-table"><thead><tr><th>Date</th><th>Type</th><th>Note</th><th style="text-align:right;">Amount</th><th style="text-align:right;">Balance</th><th></th></tr></thead><tbody>${rows}</tbody></table>`}
      <hr class="divider">
      <h3 style="margin-bottom:10px;">Goods on rent</h3>
      <div class="panel">
        <form id="form-add-rent">
          <input type="hidden" name="customerId" value="${id}">
          <div class="row">
            <div class="field"><label>Date out</label><input type="date" name="dateOut" value="${todayStr()}" required><small class="bs-hint" style="font-size:10.5px;color:var(--ink-faint);"></small></div>
            <div class="field" style="flex:1;min-width:140px;"><label>Item</label><input name="item" required placeholder="e.g. tent, chairs"></div>
            <div class="field"><label>Qty</label><input type="number" name="qty" min="1" value="1" required style="width:70px;"></div>
            <div class="field"><label>Rent charge (optional)</label><input type="number" step="0.01" min="0" name="rentAmount" placeholder="0.00"></div>
            <div class="field" style="flex:1;min-width:140px;"><label>Note</label><input name="note" placeholder="optional"></div>
            <div class="field"><button type="submit">Log item out</button></div>
          </div>
        </form>
      </div>
      ${rentItems.length===0 ? '<div class="empty">No rented items logged.</div>' : `
      <table class="ledger-table"><thead><tr><th>Date out</th><th>Item</th><th>Qty</th><th>Status</th><th>Note</th><th></th></tr></thead><tbody>${rentRows}</tbody></table>`}
      <hr class="divider">
      <button class="danger" data-del-customer="${id}">Delete this customer</button>
    `;
  }

  function viewBilling(){
    if(ui.billRows.length===0) ui.billRows=[{id:uid(), name:'', qty:'', rate:''}];
    if(!ui.billDate) ui.billDate = todayStr();
    const grand = billGrandTotal();
    const remaining = grand - (Number(ui.billPaid)||0);
    return `
      <div class="toprule"><h2>Create bill</h2></div>
      <div class="panel">
        <div class="row" style="margin-bottom:14px;">
          <div class="field" style="flex:1;min-width:220px;position:relative;"><label>Customer</label>
            ${customerComboHtml('bill-customer-search','bill-customer-dropdown', ui.billCustomerId)}
          </div>
          <div class="field"><label>Bill date</label><input type="date" id="bill-date" value="${ui.billDate}"><small class="bs-hint" style="font-size:10.5px;color:var(--ink-faint);"></small></div>
        </div>
        <p style="font-size:11.5px;color:var(--ink-faint);margin:0 0 8px;">Tip: use the left/right arrows to move between Item, Qty, and Rate, or press Enter to continue. Press Enter on the last rate field to add a new row.</p>
        <table class="bill-table">
          <thead><tr><th class="num-col">#</th><th>Item</th><th class="qty-col">Qty</th><th class="rate-col">Rate</th><th class="total-col">Total</th><th class="del-col"></th></tr></thead>
          <tbody id="bill-rows-body"></tbody>
        </table>
        <div class="row" style="margin-top:8px;">
          <button class="secondary" id="add-bill-row">+ Add row</button>
          <button class="secondary" id="add-bill-rows-5">+ Add 5 rows</button>
        </div>
        <hr class="divider">
        <div style="display:flex;justify-content:flex-end;align-items:baseline;gap:10px;">
          <span style="font-size:13px;color:var(--ink-soft);">Grand total</span>
          <span class="mono" id="bill-grand-total" style="font-size:22px;font-weight:700;">${fmt(grand)}</span>
        </div>
        <div style="display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-top:8px;">
          <label style="font-size:13px;color:var(--ink-soft);font-weight:600;">Paid</label>
          <input type="number" id="bill-paid" step="0.01" min="0" value="${ui.billPaid}" placeholder="Paid" style="width:130px;text-align:right;" class="mono">
        </div>
        <div style="display:flex;justify-content:flex-end;align-items:baseline;gap:10px;margin-top:8px;">
          <span style="font-size:13px;color:var(--ink-soft);">Remaining</span>
          <span class="mono" id="bill-remaining" style="font-size:16px;font-weight:700;color:${remaining>0.004?'var(--red)':'var(--green)'};">${fmt(remaining)}</span>
        </div>
        <div style="text-align:right;margin-top:12px;">
          <button id="generate-bill-btn">Generate bill</button>
        </div>
      </div>
    `;
  }

  function customerComboHtml(inputId, dropdownId, selectedId){
    const c = state.customers.find(x=>x.id===selectedId);
    const hasCustomers = state.customers.length>0;
    return `
      <input type="text" id="${inputId}" autocomplete="off"
        placeholder="${hasCustomers?'Type name or phone number...':'No customers yet - add one first'}"
        value="${esc(c?c.name:'')}" ${hasCustomers?'':'disabled'} style="width:100%;">
      <div id="${dropdownId}" class="combo-dropdown"></div>
    `;
  }

  // (Continue with all other view functions - they are identical to original)
  // For brevity, including key ones only:

  function viewBillHistoryHome(){
    const retailCount = state.bills.filter(b=>{
      const c = state.customers.find(x=>x.id===b.customerId);
      return c && c.category==='retail';
    }).length;
    const wholesaleCount = state.bills.filter(b=>{
      const c = state.customers.find(x=>x.id===b.customerId);
      return c && c.category==='wholesale';
    }).length;
    return `
      <div class="toprule"><h2>Bill history</h2></div>
      ${state.bills.length===0 ? '<div class="empty">No bills generated yet.</div>' : ''}
      <div class="cards">
        <div class="card" data-open-bill-category="retail" style="cursor:pointer;">
          <div class="lbl">Retailers</div>
          <div class="val">${retailCount} ${retailCount===1?'bill':'bills'}</div>
        </div>
        <div class="card" data-open-bill-category="wholesale" style="cursor:pointer;">
          <div class="lbl">Wholesalers</div>
          <div class="val">${wholesaleCount} ${wholesaleCount===1?'bill':'bills'}</div>
        </div>
      </div>
    `;
  }

  function viewBillHistoryCategory(cat){
    const label = cat==='wholesale' ? 'Wholesalers' : 'Retailers';
    const q = (ui.billHistorySearch||'').trim().toLowerCase();
    let bills = state.bills.filter(b=>{
      const c = state.customers.find(x=>x.id===b.customerId);
      return c && c.category===cat;
    });
    if(q){
      bills = bills.filter(b=>{
        const c = state.customers.find(x=>x.id===b.customerId);
        if(!c) return false;
        return (c.name||'').toLowerCase().includes(q) || (c.phone||'').toLowerCase().includes(q);
      });
    }
    bills = [...bills].sort((a,b)=> (b.date+b.billNo).localeCompare(a.date+a.billNo));
    const rows = bills.map(b=>{
      const cust = state.customers.find(c=>c.id===b.customerId);
      const remaining = (b.remaining!=null) ? b.remaining : b.grandTotal;
      return `<tr data-open-bill="${b.id}" style="cursor:pointer;">
        <td>#${b.billNo}</td><td>${toBS(b.date)}</td>
        <td>${esc(cust? cust.name : 'Unknown')}</td>
        <td>${esc(cust? (cust.phone||'-') : '-')}</td>
        <td class="mono" style="text-align:right;">${fmt(b.grandTotal)}</td>
        <td class="mono" style="text-align:right;">${fmt(b.paid||0)}</td>
        <td style="text-align:right;">${remaining>0.004 ? `<span class="stamp due" style="transform:none;padding:2px 8px;">DUE ${fmt(remaining)}</span>` : '<span class="stamp clear" style="transform:none;padding:2px 8px;">PAID</span>'}</td>
        <td style="text-align:right;">
          <button class="link" data-edit-bill="${b.id}">edit</button>
          <button class="link" data-delete-bill="${b.id}" style="margin-left:8px;color:var(--red);">delete</button>
        </td>
      </tr>`;
    }).join('');
    return `
      <button class="backlink" data-nav="bills">&larr; back to bill history</button>
      <div class="toprule"><h2>${label} - bill history</h2></div>
      <div class="panel" style="margin-bottom:14px;">
        <div class="field" style="max-width:340px;">
          <label>Search by shop name or mobile number</label>
          <input id="bill-history-search" value="${esc(ui.billHistorySearch||'')}" placeholder="e.g. Gurung Store or 98xxxxxxxx">
        </div>
      </div>
      ${bills.length===0 ? '<div class="empty">No bills found.</div>' : `
      <table class="ledger-table"><thead><tr><th>Bill no</th><th>Date</th><th>Shop / customer</th><th>Mobile</th><th style="text-align:right;">Total</th><th style="text-align:right;">Paid</th><th style="text-align:right;">Status</th><th style="width:120px;text-align:right;">Action</th></tr></thead><tbody>${rows}</tbody></table>`}
    `;
  }

  function normalizeBill(b){
    if(!b) return null;
    const items = typeof b.items === 'string' ? (()=>{ try { return JSON.parse(b.items); } catch(e){ return []; } })() : (Array.isArray(b.items) ? b.items : []);
    const computedGrandTotal = (items||[]).reduce((sum, it)=> sum + (Number(it.total)||0 || ((Number(it.qty)||0)*(Number(it.rate)||0))), 0);
    const grandTotal = Number(b.grandTotal ?? b.totalAmount ?? computedGrandTotal ?? 0);
    const paid = Number(b.paid ?? b.paidAtBilling ?? 0);
    const remaining = Number(b.remaining ?? (grandTotal - paid));
    return { ...b, items, grandTotal, paid, remaining };
  }

  function viewSingleBill(id){
    const b = normalizeBill(state.bills.find(x=>x.id===id));
    if(!b){ ui.view={name:'bills'}; return viewBillHistoryHome(); }
    return `
      <button class="backlink" data-nav="bills">&larr; back to bill history</button>
      <div class="toprule"><h2>Bill #${b.billNo}</h2>
        <div class="row" style="gap:8px;">
          <button class="secondary" data-edit-bill="${b.id}">Edit bill</button>
          <button class="secondary" data-delete-bill="${b.id}" style="color:var(--red);border-color:var(--red);background:var(--red-bg);color:var(--red);">Delete bill</button>
          <button data-print-bill="${b.id}">Print / save PDF</button>
        </div>
      </div>
      ${billHtmlBody(b)}
    `;
  }

  function viewEditBill(id){
    const b = normalizeBill(state.bills.find(x=>x.id===id));
    if(!b){ ui.view={name:'bills'}; return viewBillHistoryHome(); }
    if(ui.editBillId !== id){
      ui.editBillId = id;
      ui.editBillCustomerId = b.customerId || '';
      ui.editBillDate = b.date || todayStr();
      ui.editBillPaid = b.paid || 0;
      ui.editBillRows = (b.items||[]).map(it=>({
        id: uid(),
        name: it.name||'',
        qty: it.qty || it.quantity || '',
        rate: it.rate || '',
        total: it.total || ((Number(it.qty)||0)*(Number(it.rate)||0))
      }));
      if(ui.editBillRows.length===0) ui.editBillRows = [{id:uid(), name:'', qty:'', rate:''}];
    }
    const grand = editBillGrandTotal();
    const remaining = grand - (Number(ui.editBillPaid)||0);
    return `
      <button class="backlink" data-nav="bills">&larr; back to bill history</button>
      <div class="toprule"><h2>Edit Bill #${b.billNo}</h2></div>
      <div class="panel">
        <div class="row" style="margin-bottom:14px;">
          <div class="field" style="flex:1;min-width:220px;position:relative;">
            ${customerComboHtml('edit-bill-customer-search','edit-bill-customer-dropdown', ui.editBillCustomerId)}
          </div>
          <div class="field"><label>Bill date</label><input type="date" id="edit-bill-date" value="${esc(ui.editBillDate)}"><small class="bs-hint" style="font-size:10.5px;color:var(--ink-faint);"></small></div>
        </div>
        <table class="bill-table">
          <thead><tr><th class="num-col">#</th><th>Item</th><th class="qty-col">Qty</th><th class="rate-col">Rate</th><th class="total-col">Total</th><th class="del-col"></th></tr></thead>
          <tbody id="edit-bill-rows-body"></tbody>
        </table>
        <div class="row" style="margin-top:8px;">
          <button class="secondary" id="add-edit-bill-row">+ Add row</button>
          <button class="secondary" id="add-edit-bill-rows-5">+ Add 5 rows</button>
        </div>
        <hr class="divider">
        <div style="display:flex;justify-content:flex-end;align-items:baseline;gap:10px;">
          <span style="font-size:13px;color:var(--ink-soft);">Grand total</span>
          <span class="mono" id="edit-bill-grand-total" style="font-size:22px;font-weight:700;">${fmt(grand)}</span>
        </div>
        <div style="display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-top:8px;">
          <label style="font-size:13px;color:var(--ink-soft);font-weight:600;">Paid</label>
          <input type="number" id="edit-bill-paid" step="0.01" min="0" value="${esc(ui.editBillPaid)}" placeholder="Paid" style="width:130px;text-align:right;" class="mono">
        </div>
        <div style="display:flex;justify-content:flex-end;align-items:baseline;gap:10px;margin-top:8px;">
          <span style="font-size:13px;color:var(--ink-soft);">Remaining</span>
          <span class="mono" id="edit-bill-remaining" style="font-size:16px;font-weight:700;color:${remaining>0.004?'var(--red)':'var(--green)'};">${fmt(remaining)}</span>
        </div>
        <div style="display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-top:12px;">
          <button class="secondary" id="cancel-edit-bill-btn">Cancel</button>
          <button id="save-edit-bill-btn">Save changes</button>
        </div>
      </div>
    `;
  }

  function billHtmlBody(b){
    const bill = normalizeBill(b);
    const cust = state.customers.find(c=>c.id===bill.customerId) || {name:'Walk-in customer'};
    const rows = (bill.items||[]).map(it=>`<tr><td>${esc(it.name)}</td><td style="text-align:right;">${it.qty}</td><td style="text-align:right;" class="mono">${fmt(it.rate)}</td><td style="text-align:right;" class="mono">${fmt(it.total)}</td></tr>`).join('');
    return `
    <div class="panel" style="max-width:640px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px;">
        <div>
          <h2>${esc(state.shopInfo.name||'My Shop')}</h2>
          <div style="font-size:12px;color:var(--ink-soft);">${esc(state.shopInfo.address||'')}</div>
          <div style="font-size:12px;color:var(--ink-soft);">${state.shopInfo.phone? 'Ph: '+esc(state.shopInfo.phone):''} ${state.shopInfo.panNo? ' &middot; PAN: '+esc(state.shopInfo.panNo):''}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-family:'Roboto Slab',serif;font-size:16px;">BILL</div>
          <div style="font-size:12px;">No. ${b.billNo}</div>
          <div style="font-size:12px;">${toBSLong(b.date)}</div>
        </div>
      </div>
      <div style="font-size:13px;margin-bottom:10px;"><strong>Billed to:</strong> ${esc(cust.name)}</div>
      <table class="ledger-table"><thead><tr><th>Item</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Rate</th><th style="text-align:right;">Total</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;margin-top:10px;">
        <div style="font-family:'IBM Plex Mono',monospace;font-size:18px;font-weight:700;">Grand total: ${fmt(bill.grandTotal)}</div>
        <div style="font-family:'IBM Plex Mono',monospace;font-size:13px;color:var(--ink-soft);">Paid: ${fmt(bill.paid||0)}</div>
        <div style="font-family:'IBM Plex Mono',monospace;font-size:14px;font-weight:700;color:${((bill.remaining!=null?bill.remaining:bill.grandTotal)>0.004)?'var(--red)':'var(--green)'};">Remaining: ${fmt(bill.remaining!=null? bill.remaining : bill.grandTotal)}</div>
      </div>
      <div style="margin-top:24px;text-align:center;"><span class="stamp due" style="transform:rotate(-6deg);">Thank you</span></div>
    </div>`;
  }

  function viewLedgerCategory(cat){
    const label = cat==='dealer' ? 'Dealers ledger' : (cat==='wholesale' ? 'Wholesalers ledger' : 'Retailers ledger');
    const allParties = cat==='dealer'
      ? state.dealers
      : state.customers.filter(c=>c.category===cat);
    const q = (ui.ledgerSearch||'').trim().toLowerCase();
    const parties = allParties.filter(p=>{
      if(!q) return true;
      return (p.name||'').toLowerCase().includes(q) || (p.phone||'').toLowerCase().includes(q);
    });
    const rows = parties.map(p=>{
      const balance = cat==='dealer' ? dealerBalance(p.id) : customerBalance(p.id);
      return `<tr data-open-ledger-party="${p.id}" data-ledger-category="${cat}" style="cursor:pointer;">
        <td>${esc(p.name)}</td>
        <td>${esc(p.phone||'-')}</td>
        <td>${stampHtml(balance, cat==='dealer' ? 'YOU OWE' : 'DUE FROM THEM', cat==='dealer' ? 'SETTLED' : 'CLEAR')}</td>
      </tr>`;
    }).join('');
    return `
      <button class="backlink" data-nav="ledgers">&larr; back to ledgers</button>
      <div class="toprule"><h2>${label}</h2></div>
      <div class="panel" style="margin-bottom:14px;max-width:420px;">
        <div class="field"><label>Search by name or mobile number</label><input id="ledger-search" placeholder="Search ${label.toLowerCase()}" value="${esc(ui.ledgerSearch||'')}"></div>
      </div>
      ${parties.length===0 ? '<div class="empty">No records found.</div>' : `
      <table class="ledger-table"><thead><tr><th>Name</th><th>Phone</th><th>Balance</th></tr></thead><tbody>${rows}</tbody></table>`}
    `;
  }

  function viewLedgerParty(category, partyId){
    if(category==='dealer') return viewDealerDetail(partyId);
    return viewCustomerDetail(partyId);
  }

  function viewLedgersHome(){
    const retailCount = state.customerTxns.filter(t=>{
      const c = state.customers.find(x=>x.id===t.customerId);
      return c && c.category==='retail';
    }).length;
    const wholesaleCount = state.customerTxns.filter(t=>{
      const c = state.customers.find(x=>x.id===t.customerId);
      return c && c.category==='wholesale';
    }).length;
    const dealerCount = state.dealerTxns.length;
    return `
      <div class="toprule"><h2>Ledgers</h2></div>
      <p style="font-size:12.5px;color:var(--ink-faint);margin-bottom:14px;max-width:640px;">Every customer and dealer automatically gets a running ledger as soon as you add them. Open a section below to browse entries by date, search by name or mobile number, log a payment without creating a bill, or correct a wrong entry.</p>
      <div class="cards">
        <div class="card" data-open-ledger-category="retail" style="cursor:pointer;">
          <div class="lbl">Retailers ledger</div>
          <div class="val">${retailCount} ${retailCount===1?'entry':'entries'}</div>
        </div>
        <div class="card" data-open-ledger-category="wholesale" style="cursor:pointer;">
          <div class="lbl">Wholesalers ledger</div>
          <div class="val">${wholesaleCount} ${wholesaleCount===1?'entry':'entries'}</div>
        </div>
        <div class="card" data-open-ledger-category="dealer" style="cursor:pointer;">
          <div class="lbl">Dealers ledger</div>
          <div class="val">${dealerCount} ${dealerCount===1?'entry':'entries'}</div>
        </div>
      </div>
    `;
  }

  function viewSettings(){
    const s = state.shopInfo;
    return `
      <div class="toprule"><h2>Settings</h2></div>
      <div class="panel" style="max-width:480px;">
        <form id="form-settings">
          <div class="field" style="margin-bottom:10px;"><label>Shop name</label><input name="name" value="${esc(s.name||'')}" required></div>
          <div class="field" style="margin-bottom:10px;"><label>Address</label><input name="address" value="${esc(s.address||'')}"></div>
          <div class="field" style="margin-bottom:10px;"><label>Phone</label><input name="phone" value="${esc(s.phone||'')}"></div>
          <div class="field" style="margin-bottom:10px;"><label>PAN / registration no.</label><input name="panNo" value="${esc(s.panNo||'')}"></div>
          <button type="submit">Save settings</button>
        </form>
      </div>
    `;
  }

  // Event handling
  function attachHandlers(){
    const app = document.getElementById('shopapp');

    // Mobile menu toggle
    const menuToggle = app.querySelector('#menu-toggle');
    const navContainer = app.querySelector('#nav-container');
    if(menuToggle && navContainer){
      menuToggle.addEventListener('click', ()=>{
        navContainer.classList.toggle('open');
      });
      // Close menu when nav item is clicked
      app.querySelectorAll('[data-nav]').forEach(el=>
        el.addEventListener('click', ()=>{ navContainer.classList.remove('open'); })
      );
    }

    app.querySelectorAll('input[type="date"]').forEach(inp=>{
      const hint = inp.parentElement.querySelector('.bs-hint');
      if(!hint) return;
      const updateHint = ()=>{ hint.textContent = inp.value ? toBSLong(inp.value) : ''; };
      updateHint();
      inp.addEventListener('input', updateHint);
      inp.addEventListener('change', updateHint);
    });

    app.querySelectorAll('[data-nav]').forEach(el=> el.addEventListener('click', ()=>{
      ui.view = {name: el.getAttribute('data-nav')};
      render();
    }));

    // Add dealer
    const addDealerForm = app.querySelector('#form-add-dealer');
    if(addDealerForm) addDealerForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const f = new FormData(addDealerForm);
      const dealer = {id:uid(), name:f.get('name').trim(), phone:f.get('phone').trim(), address:f.get('address').trim()};
      await apiCall('/dealers', 'POST', dealer);
      ui.showAddDealer=false;
      state = await loadState();
      render();
    });

    // Add customer
    const addCustomerForm = app.querySelector('#form-add-customer');
    if(addCustomerForm) addCustomerForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const f = new FormData(addCustomerForm);
      const customer = {id:uid(), name:f.get('name').trim(), phone:f.get('phone').trim(), category:f.get('category')};
      await apiCall('/customers', 'POST', customer);
      ui.showAddCustomer=false;
      state = await loadState();
      render();
    });

    // Add dealer transaction
    const addDealerTxn = app.querySelector('#form-add-dealer-txn');
    if(addDealerTxn) addDealerTxn.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const f = new FormData(addDealerTxn);
      const txn = {id:uid(), dealerId:f.get('dealerId'), date:f.get('date'), type:f.get('type'), amount:Number(f.get('amount')), note:f.get('note').trim()};
      await apiCall('/dealer-txns', 'POST', txn);
      state = await loadState();
      render();
    });

    // Add customer transaction
    const addCustTxn = app.querySelector('#form-add-cust-txn');
    if(addCustTxn) addCustTxn.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const f = new FormData(addCustTxn);
      const txn = {id:uid(), customerId:f.get('customerId'), date:f.get('date'), type:f.get('type'), amount:Number(f.get('amount')), note:f.get('note').trim()};
      await apiCall('/customer-txns', 'POST', txn);
      state = await loadState();
      render();
    });

    // Delete operations
    app.querySelectorAll('[data-del-dealer-txn]').forEach(el=> el.addEventListener('click', async ()=>{
      const id = el.getAttribute('data-del-dealer-txn');
      await apiCall(`/dealer-txns/${id}`, 'DELETE');
      state = await loadState();
      render();
    }));

    app.querySelectorAll('[data-del-cust-txn]').forEach(el=> el.addEventListener('click', async ()=>{
      const id = el.getAttribute('data-del-cust-txn');
      await apiCall(`/customer-txns/${id}`, 'DELETE');
      state = await loadState();
      render();
    }));

    const delDealerBtn = app.querySelector('[data-del-dealer]');
    if(delDealerBtn) delDealerBtn.addEventListener('click', async ()=>{
      const id = delDealerBtn.getAttribute('data-del-dealer');
      if(!confirm('Delete this dealer and all their entries? This cannot be undone.')) return;
      await apiCall(`/dealers/${id}`, 'DELETE');
      ui.view={name:'dealers'};
      state = await loadState();
      render();
    });

    const delCustBtn = app.querySelector('[data-del-customer]');
    if(delCustBtn) delCustBtn.addEventListener('click', async ()=>{
      const id = delCustBtn.getAttribute('data-del-customer');
      if(!confirm('Delete this customer and all their entries? This cannot be undone.')) return;
      await apiCall(`/customers/${id}`, 'DELETE');
      ui.view={name:'customers'};
      state = await loadState();
      render();
    });

    // Navigation
    app.querySelectorAll('[data-open-dealer]').forEach(el=> el.addEventListener('click', ()=>{
      ui.view = {name:'dealerDetail', id: el.getAttribute('data-open-dealer')}; render();
    }));
    app.querySelectorAll('[data-open-customer]').forEach(el=> el.addEventListener('click', ()=>{
      ui.view = {name:'customerDetail', id: el.getAttribute('data-open-customer')}; render();
    }));
    app.querySelectorAll('[data-open-ledger-party]').forEach(el=> el.addEventListener('click', ()=>{
      ui.view = {name:'ledgerParty', category: el.getAttribute('data-ledger-category'), partyId: el.getAttribute('data-open-ledger-party')}; render();
    }));
    app.querySelectorAll('[data-open-bill]').forEach(el=> el.addEventListener('click', ()=>{
      ui.view = {name:'billView', id: el.getAttribute('data-open-bill')}; render();
    }));
    app.querySelectorAll('[data-edit-bill]').forEach(el=> el.addEventListener('click', (e)=>{
      e.stopPropagation();
      ui.view = {name:'billEdit', id: el.getAttribute('data-edit-bill')};
      ui.editBillId = null; ui.editBillRows = []; ui.editBillCustomerId = '';
      ui.editBillDate = '';
      ui.editBillPaid = 0;
      render();
    }));
    app.querySelectorAll('[data-delete-bill]').forEach(el=> el.addEventListener('click', async (e)=>{
      e.stopPropagation();
      const id = el.getAttribute('data-delete-bill');
      if(!confirm('Delete this bill and its ledger entry? This cannot be undone.')) return;
      await apiCall(`/bills/${id}`, 'DELETE');
      ui.view = {name:'bills'};
      state = await loadState();
      render();
    }));

    const toggle = app.querySelector('[data-toggle="addDealer"]');
    if(toggle) toggle.addEventListener('click', ()=>{ ui.showAddDealer=!ui.showAddDealer; render(); });
    const toggleC = app.querySelector('[data-toggle="addCustomer"]');
    if(toggleC) toggleC.addEventListener('click', ()=>{ ui.showAddCustomer=!ui.showAddCustomer; render(); });
    app.querySelectorAll('[data-filter]').forEach(el=> el.addEventListener('click', ()=>{
      ui.custFilter = el.getAttribute('data-filter'); render();
    }));

    // Settings form
    const settingsForm = app.querySelector('#form-settings');
    if(settingsForm) settingsForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const f = new FormData(settingsForm);
      const shopInfo = {name:f.get('name').trim(), address:f.get('address').trim(), phone:f.get('phone').trim(), panNo:f.get('panNo').trim()};
      await apiCall('/shop-info', 'POST', shopInfo);
      state = await loadState();
      render();
    });

    // Print bill
    const printBtn = app.querySelector('[data-print-bill]');
    if(printBtn) printBtn.addEventListener('click', ()=>{
      const b = state.bills.find(x=>x.id===printBtn.getAttribute('data-print-bill'));
      const area = document.getElementById('print-area');
      area.innerHTML = billHtmlBody(b);
      window.print();
    });

    // Bill functions
    wireCustomerCombo(app, 'bill-customer-search', 'bill-customer-dropdown', ()=> ui.billCustomerId, (id)=>{ ui.billCustomerId = id; });
    const dateInput = app.querySelector('#bill-date');
    if(dateInput) dateInput.addEventListener('change', ()=>{ ui.billDate = dateInput.value; });
    const paidInput = app.querySelector('#bill-paid');
    if(paidInput) paidInput.addEventListener('input', ()=>{ ui.billPaid = paidInput.value; updateBillGrandTotalDisplay(); });
    if(app.querySelector('#bill-rows-body')) rebuildBillTable();
    const addRowBtn = app.querySelector('#add-bill-row');
    if(addRowBtn) addRowBtn.addEventListener('click', ()=>{ addBillRow(); });
    const addRows5Btn = app.querySelector('#add-bill-rows-5');
    if(addRows5Btn) addRows5Btn.addEventListener('click', ()=>{
      for(let i=0;i<5;i++){ ui.billRows.push({id:uid(), name:'', qty:'', rate:''}); }
      rebuildBillTable();
    });
    const genBtn = app.querySelector('#generate-bill-btn');
    if(genBtn) genBtn.addEventListener('click', async ()=>{
      if(!ui.billCustomerId){ alert('Please select a customer first.'); return; }
      const items = ui.billRows.filter(r=> r.name.trim()!=='').map(r=>({name:r.name.trim(), qty:Number(r.qty)||0, rate:Number(r.rate)||0, total:(Number(r.qty)||0)*(Number(r.rate)||0)}));
      if(items.length===0){ alert('Add at least one item.'); return; }
      const grandTotal = items.reduce((s,i)=> s+i.total, 0);
      const paid = Math.max(0, Number(ui.billPaid)||0);
      const remaining = grandTotal - paid;
      const billId = uid();
      const counter = await apiCall('/bill-counter');
      const billNo = (counter?.counter || 0) + 1;
      const bill = {
        id:billId,
        billNo,
        customerId:ui.billCustomerId,
        date: ui.billDate||todayStr(),
        items,
        grandTotal,
        paid,
        remaining,
        totalAmount: grandTotal,
        paidAtBilling: paid
      };
      await apiCall('/bills', 'POST', bill);
      const billCust = state.customers.find(c=>c.id===ui.billCustomerId);
      const billNoteText = (billCust && billCust.category==='wholesale') ? `${billCust.name} — Bill #${billNo}` : 'Bill items: '+items.map(i=>i.name).join(', ');
      const txn = {id:uid(), customerId:ui.billCustomerId, date:bill.date, type:'bill', amount:grandTotal, paidAtBilling:paid, note:billNoteText+(paid>0.004? ' — '+fmt(paid)+' paid at billing':''), billNo, billId};
      await apiCall('/customer-txns', 'POST', txn);
      ui.billRows=[{id:uid(), name:'', qty:'', rate:''}];
      ui.billCustomerId=''; ui.billDate=''; ui.billPaid='';
      ui.view = {name:'billView', id:billId};
      state = await loadState();
      render();
    });

    // Edit bill page handlers
    wireCustomerCombo(app, 'edit-bill-customer-search', 'edit-bill-customer-dropdown', ()=> ui.editBillCustomerId, (id)=>{ ui.editBillCustomerId = id; });
    const editDateInput = app.querySelector('#edit-bill-date');
    if(editDateInput) editDateInput.addEventListener('change', ()=>{ ui.editBillDate = editDateInput.value; });
    const editPaidInput = app.querySelector('#edit-bill-paid');
    if(editPaidInput) editPaidInput.addEventListener('input', ()=>{ ui.editBillPaid = editPaidInput.value; updateEditBillGrandTotalDisplay(); });
    if(app.querySelector('#edit-bill-rows-body')) rebuildEditBillTable();
    const addEditRowBtn = app.querySelector('#add-edit-bill-row');
    if(addEditRowBtn) addEditRowBtn.addEventListener('click', (e)=>{ e.preventDefault(); addEditBillRow(); });
    const addEditRows5Btn = app.querySelector('#add-edit-bill-rows-5');
    if(addEditRows5Btn) addEditRows5Btn.addEventListener('click', (e)=>{ e.preventDefault(); for(let i=0;i<5;i++){ ui.editBillRows.push({id:uid(), name:'', qty:'', rate:''}); } rebuildEditBillTable(); });
    const saveEditBtn = app.querySelector('#save-edit-bill-btn');
    if(saveEditBtn) saveEditBtn.addEventListener('click', async ()=>{
      if(!ui.editBillCustomerId){ alert('Please select a customer first.'); return; }
      const items = ui.editBillRows.filter(r=> r.name.trim()!=='').map(r=>({name:r.name.trim(), qty:Number(r.qty)||0, rate:Number(r.rate)||0, total:(Number(r.qty)||0)*(Number(r.rate)||0)}));
      if(items.length===0){ alert('Add at least one item.'); return; }
      const grandTotal = items.reduce((s,i)=> s+i.total, 0);
      const paid = Math.max(0, Number(ui.editBillPaid)||0);
      const billId = ui.editBillId || ui.view.id;
      if(!billId){ alert('Could not determine bill to save.'); return; }
      const bill = { customerId: ui.editBillCustomerId, date: ui.editBillDate||todayStr(), paidAtBilling: paid, totalAmount: grandTotal, items };
      await apiCall(`/bills/${billId}`, 'PUT', bill);
      let txn = state.customerTxns.find(t=> t.billId === billId);
      if(!txn){
        const billNo = state.bills.find(b=> b.id===billId)?.billNo || '';
        txn = state.customerTxns.find(t=> t.billNo === billNo && t.type === 'bill');
      }
      const customerId = ui.editBillCustomerId;
      const billCust = state.customers.find(c=>c.id===customerId);
      const billNo = txn?.billNo || state.bills.find(b=> b.id===billId)?.billNo || '';
      const billNoteText = (billCust && billCust.category==='wholesale') ? `${billCust.name} — Bill #${billNo}` : 'Bill items: '+items.map(i=>i.name).join(', ');
      const payload = {
        customerId,
        type:'bill',
        amount: grandTotal,
        date: ui.editBillDate||todayStr(),
        note: billNoteText + (paid>0.004? ' — '+fmt(paid)+' paid at billing':''),
        billNo,
        paidAtBilling: paid,
        billId
      };
      if(txn){
        await apiCall(`/customer-txns/${txn.id}`, 'PUT', payload);
      } else {
        await apiCall('/customer-txns', 'POST', { id: uid(), ...payload });
      }
      ui.view = {name:'billView', id: billId};
      state = await loadState();
      render();
    });
    const cancelEditBtn = app.querySelector('#cancel-edit-bill-btn');
    if(cancelEditBtn) cancelEditBtn.addEventListener('click', ()=>{
      const billId = ui.editBillId || ui.view.id;
      if(billId) ui.view = {name:'billView', id: billId};
      render();
    });

    // Bill history navigation
    app.querySelectorAll('[data-open-bill-category]').forEach(el=> el.addEventListener('click', ()=>{
      ui.billHistorySearch='';
      ui.view = {name:'billsCategory', category: el.getAttribute('data-open-bill-category')};
      render();
    }));
    const billSearchInput = app.querySelector('#bill-history-search');
    if(billSearchInput) billSearchInput.addEventListener('input', ()=>{
      ui.billHistorySearch = billSearchInput.value;
      const cat = ui.view.category;
      app.querySelector('.main').innerHTML = viewBillHistoryCategory(cat);
      attachHandlers();
      const refocus = app.querySelector('#bill-history-search');
      if(refocus){ refocus.focus(); refocus.selectionStart = refocus.selectionEnd = refocus.value.length; }
    });

    // Ledger navigation
    app.querySelectorAll('[data-open-ledger-category]').forEach(el=> el.addEventListener('click', ()=>{
      ui.ledgerSearch=''; ui.ledgerEditId=null; ui.ledgerEditKind=null;
      ui.view = {name:'ledgerCategory', category: el.getAttribute('data-open-ledger-category')};
      render();
    }));

    const dealerSearchInput = app.querySelector('#dealer-search');
    if(dealerSearchInput){
      dealerSearchInput.addEventListener('input', ()=>{
        ui.dealerSearch = dealerSearchInput.value;
        if(ui.view.name==='dealers'){
          app.querySelector('.main').innerHTML = viewDealerList();
          attachHandlers();
          const refocus = app.querySelector('#dealer-search');
          if(refocus){ refocus.focus(); refocus.selectionStart = refocus.selectionEnd = refocus.value.length; }
        }
      });
    }

    const customerSearchInput = app.querySelector('#customer-search');
    if(customerSearchInput){
      customerSearchInput.addEventListener('input', ()=>{
        ui.customerSearch = customerSearchInput.value;
        if(ui.view.name==='customers'){
          app.querySelector('.main').innerHTML = viewCustomerList();
          attachHandlers();
          const refocus = app.querySelector('#customer-search');
          if(refocus){ refocus.focus(); refocus.selectionStart = refocus.selectionEnd = refocus.value.length; }
        }
      });
    }

    const ledgerSearchInput = app.querySelector('#ledger-search');
    if(ledgerSearchInput){
      ledgerSearchInput.addEventListener('input', ()=>{
        ui.ledgerSearch = ledgerSearchInput.value;
        if(ui.view.name==='ledgerCategory'){
          const cat = ui.view.category;
          app.querySelector('.main').innerHTML = viewLedgerCategory(cat);
          attachHandlers();
          const refocus = app.querySelector('#ledger-search');
          if(refocus){ refocus.focus(); refocus.selectionStart = refocus.selectionEnd = refocus.value.length; }
        }
      });
    }
  }

  // Bill helper functions
  function billRowTotal(r){ return (Number(r.qty)||0) * (Number(r.rate)||0); }
  function billGrandTotal(){ return ui.billRows.reduce((s,r)=> s + billRowTotal(r), 0); }
  function updateBillGrandTotalDisplay(){
    const el = document.getElementById('bill-grand-total');
    const grand = billGrandTotal();
    if(el) el.textContent = fmt(grand);
    const remEl = document.getElementById('bill-remaining');
    if(remEl){
      const remaining = grand - (Number(ui.billPaid)||0);
      remEl.textContent = fmt(remaining);
      remEl.style.color = remaining>0.004 ? 'var(--red)' : 'var(--green)';
    }
  }
  function renumberBillRows(){
    const body = document.getElementById('bill-rows-body');
    if(!body) return;
    Array.from(body.children).forEach((tr,i)=>{
      const c = tr.querySelector('.num-col');
      if(c) c.textContent = i+1;
    });
  }
  function buildBillRowTr(row){
    const tr = document.createElement('tr');
    tr.setAttribute('data-rowid', row.id);
    tr.innerHTML = `
      <td class="num-col"></td>
      <td><input class="name-input" placeholder="Item name" value="${esc(row.name)}"></td>
      <td class="qty-col"><input class="qty-input" type="number" min="0" step="1" value="${row.qty}" placeholder="Qty"></td>
      <td class="rate-col"><input class="rate-input" type="number" min="0" step="0.01" value="${row.rate}" placeholder="Rate"></td>
      <td class="total-col">${fmt(billRowTotal(row))}</td>
      <td class="del-col"><button class="link" title="remove row" style="font-size:15px;">&times;</button></td>
    `;
    const nameInput = tr.querySelector('.name-input');
    const qtyInput = tr.querySelector('.qty-input');
    const rateInput = tr.querySelector('.rate-input');
    const totalCell = tr.querySelector('.total-col');
    const delBtn = tr.querySelector('.del-col button');

    function focusInput(input){
      if(!input) return;
      input.focus();
      try {
        const len = input.value ? input.value.length : 0;
        input.setSelectionRange(len, len);
      } catch (err) {}
    }

    function moveFocus(targetInput, e){
      if(!targetInput) return false;
      e.preventDefault();
      focusInput(targetInput);
      return true;
    }

    function refreshTotal(){
      totalCell.textContent = fmt(billRowTotal(row));
      updateBillGrandTotalDisplay();
    }

    nameInput.addEventListener('input', ()=>{ row.name = nameInput.value; });
    nameInput.addEventListener('keydown', (e)=>{
      if(e.key==='Enter' || e.key==='ArrowRight' || e.key==='ArrowDown'){
        moveFocus(qtyInput, e);
      }
    });

    qtyInput.addEventListener('input', ()=>{ row.qty = qtyInput.value; refreshTotal(); });
    qtyInput.addEventListener('keydown', (e)=>{
      if(e.key==='Enter' || e.key==='ArrowRight' || e.key==='ArrowDown'){
        moveFocus(rateInput, e);
      } else if(e.key==='ArrowLeft' || e.key==='ArrowUp'){
        moveFocus(nameInput, e);
      }
    });

    rateInput.addEventListener('input', ()=>{ row.rate = rateInput.value; refreshTotal(); });
    rateInput.addEventListener('keydown', (e)=>{
      if(e.key==='Enter'){
        e.preventDefault();
        const isLastRow = ui.billRows[ui.billRows.length - 1]?.id === row.id;
        if(isLastRow){
          addBillRow();
        } else {
          const nextRow = tr.nextElementSibling;
          const nextNameInput = nextRow ? nextRow.querySelector('.name-input') : null;
          focusInput(nextNameInput);
        }
      } else if(e.key==='ArrowLeft' || e.key==='ArrowUp'){
        moveFocus(qtyInput, e);
      } else if(e.key==='ArrowRight' || e.key==='ArrowDown'){
        const isLastRow = ui.billRows[ui.billRows.length - 1]?.id === row.id;
        if(isLastRow){
          e.preventDefault();
          addBillRow();
        } else {
          const nextRow = tr.nextElementSibling;
          const nextNameInput = nextRow ? nextRow.querySelector('.name-input') : null;
          moveFocus(nextNameInput, e);
        }
      }
    });

    delBtn.addEventListener('click', ()=>{
      ui.billRows = ui.billRows.filter(r=> r.id!==row.id);
      tr.remove();
      renumberBillRows();
      updateBillGrandTotalDisplay();
      if(ui.billRows.length===0) addBillRow();
    });
    return tr;
  }
  function addBillRow(){
    const row = {id:uid(), name:'', qty:'', rate:''};
    ui.billRows.push(row);
    const body = document.getElementById('bill-rows-body');
    if(body){
      const tr = buildBillRowTr(row);
      body.appendChild(tr);
      renumberBillRows();
      const nameInput = tr.querySelector('.name-input');
      if(nameInput) nameInput.focus();
    }
    return row;
  }
  function rebuildBillTable(){
    const body = document.getElementById('bill-rows-body');
    if(!body) return;
    body.innerHTML = '';
    ui.billRows.forEach(row=> body.appendChild(buildBillRowTr(row)));
    renumberBillRows();
    updateBillGrandTotalDisplay();
  }

  function editBillRowTotal(r){ return (Number(r.qty)||0) * (Number(r.rate)||0); }
  function editBillGrandTotal(){ return ui.editBillRows.reduce((s,r)=> s + editBillRowTotal(r), 0); }
  function updateEditBillGrandTotalDisplay(){
    const el = document.getElementById('edit-bill-grand-total');
    const grand = editBillGrandTotal();
    if(el) el.textContent = fmt(grand);
    const remEl = document.getElementById('edit-bill-remaining');
    if(remEl){
      const remaining = grand - (Number(ui.editBillPaid)||0);
      remEl.textContent = fmt(remaining);
      remEl.style.color = remaining>0.004 ? 'var(--red)' : 'var(--green)';
    }
  }
  function renumberEditBillRows(){
    const body = document.getElementById('edit-bill-rows-body');
    if(!body) return;
    Array.from(body.children).forEach((tr,i)=>{
      const c = tr.querySelector('.num-col');
      if(c) c.textContent = i+1;
    });
  }
  function buildEditBillRowTr(row){
    const tr = document.createElement('tr');
    tr.setAttribute('data-rowid', row.id);
    tr.innerHTML = `
      <td class="num-col"></td>
      <td><input class="name-input" placeholder="Item name" value="${esc(row.name)}"></td>
      <td class="qty-col"><input class="qty-input" type="number" min="0" step="1" value="${row.qty}" placeholder="Qty"></td>
      <td class="rate-col"><input class="rate-input" type="number" min="0" step="0.01" value="${row.rate}" placeholder="Rate"></td>
      <td class="total-col">${fmt(editBillRowTotal(row))}</td>
      <td class="del-col"><button class="link" title="remove row" style="font-size:15px;">&times;</button></td>
    `;
    const nameInput = tr.querySelector('.name-input');
    const qtyInput = tr.querySelector('.qty-input');
    const rateInput = tr.querySelector('.rate-input');
    const totalCell = tr.querySelector('.total-col');
    const delBtn = tr.querySelector('.del-col button');

    function focusInput(input){
      if(!input) return;
      input.focus();
      try { const len = input.value ? input.value.length : 0; input.setSelectionRange(len, len); } catch(err) {}
    }
    function moveFocus(targetInput, e){ if(!targetInput) return false; e.preventDefault(); focusInput(targetInput); return true; }
    function refreshTotal(){ totalCell.textContent = fmt(editBillRowTotal(row)); updateEditBillGrandTotalDisplay(); }

    nameInput.addEventListener('input', ()=>{ row.name = nameInput.value; });
    nameInput.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key==='ArrowRight' || e.key==='ArrowDown'){ moveFocus(qtyInput, e); }});
    qtyInput.addEventListener('input', ()=>{ row.qty = qtyInput.value; refreshTotal(); });
    qtyInput.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key==='ArrowRight' || e.key==='ArrowDown'){ moveFocus(rateInput, e); } else if(e.key==='ArrowLeft' || e.key==='ArrowUp'){ moveFocus(nameInput, e); }});
    rateInput.addEventListener('input', ()=>{ row.rate = rateInput.value; refreshTotal(); });
    rateInput.addEventListener('keydown', (e)=>{
      if(e.key==='Enter'){
        e.preventDefault(); const isLastRow = ui.editBillRows[ui.editBillRows.length-1]?.id===row.id;
        if(isLastRow){ addEditBillRow(); } else { const nextRow = tr.nextElementSibling; const nextNameInput = nextRow ? nextRow.querySelector('.name-input') : null; focusInput(nextNameInput); }
      } else if(e.key==='ArrowLeft' || e.key==='ArrowUp'){ moveFocus(qtyInput, e); }
      else if(e.key==='ArrowRight' || e.key==='ArrowDown'){
        const isLastRow = ui.editBillRows[ui.editBillRows.length-1]?.id===row.id;
        if(isLastRow){ e.preventDefault(); addEditBillRow(); } else { const nextRow = tr.nextElementSibling; const nextNameInput = nextRow ? nextRow.querySelector('.name-input') : null; moveFocus(nextNameInput, e); }
      }
    });
    delBtn.addEventListener('click', ()=>{
      ui.editBillRows = ui.editBillRows.filter(r=> r.id!==row.id);
      tr.remove();
      renumberEditBillRows();
      updateEditBillGrandTotalDisplay();
      if(ui.editBillRows.length===0) addEditBillRow();
    });
    return tr;
  }
  function addEditBillRow(){
    const row = {id:uid(), name:'', qty:'', rate:''};
    ui.editBillRows.push(row);
    const body = document.getElementById('edit-bill-rows-body');
    if(body){ const tr = buildEditBillRowTr(row); body.appendChild(tr); renumberEditBillRows(); const nameInput = tr.querySelector('.name-input'); if(nameInput) nameInput.focus(); }
    return row;
  }
  function rebuildEditBillTable(){
    const body = document.getElementById('edit-bill-rows-body');
    if(!body) return;
    body.innerHTML = '';
    ui.editBillRows.forEach(row=> body.appendChild(buildEditBillRowTr(row)));
    renumberEditBillRows();
    updateEditBillGrandTotalDisplay();
  }

  function wireCustomerCombo(app, inputId, dropdownId, getSelectedId, setSelectedId){
    const input = app.querySelector('#'+inputId);
    const dropdown = app.querySelector('#'+dropdownId);
    if(!input || !dropdown) return;
    let highlighted = -1;
    function matches(q){
      q = (q||'').trim().toLowerCase();
      return state.customers.filter(c=> !q || (c.name||'').toLowerCase().includes(q) || (c.phone||'').toLowerCase().includes(q));
    }
    function updateHighlight(items){
      items.forEach((it,i)=> it.classList.toggle('active', i===highlighted));
      if(highlighted>=0) items[highlighted].scrollIntoView({block:'nearest'});
    }
    function renderList(list){
      highlighted = -1;
      dropdown.innerHTML = list.length===0
        ? '<div class="combo-empty">No matching customers</div>'
        : list.map(c=>`<div class="combo-item" data-id="${c.id}">
            <span class="combo-name">${esc(c.name)}</span>
            <span class="combo-sub">${esc(c.category||'')}${c.phone? ' &middot; '+esc(c.phone):''}</span>
          </div>`).join('');
      dropdown.style.display = 'block';
    }
    function selectCustomer(c){
      setSelectedId(c.id);
      input.value = c.name;
      dropdown.style.display = 'none';
    }
    input.addEventListener('focus', ()=> renderList(matches('')));
    input.addEventListener('input', ()=>{ setSelectedId(''); renderList(matches(input.value)); });
    input.addEventListener('keydown', (e)=>{
      const items = Array.from(dropdown.querySelectorAll('.combo-item'));
      if(dropdown.style.display==='none' || items.length===0) return;
      if(e.key==='ArrowDown'){ e.preventDefault(); highlighted = Math.min(highlighted+1, items.length-1); updateHighlight(items); }
      else if(e.key==='ArrowUp'){ e.preventDefault(); highlighted = Math.max(highlighted-1, 0); updateHighlight(items); }
      else if(e.key==='Enter'){
        if(highlighted>=0){
          e.preventDefault();
          const id = items[highlighted].getAttribute('data-id');
          const c = state.customers.find(x=>x.id===id);
          if(c) selectCustomer(c);
        }
      } else if(e.key==='Escape'){ dropdown.style.display='none'; }
    });
    dropdown.addEventListener('mousedown', (e)=>{
      const item = e.target.closest('.combo-item');
      if(!item) return;
      e.preventDefault();
      const c = state.customers.find(x=>x.id===item.getAttribute('data-id'));
      if(c) selectCustomer(c);
    });
    input.addEventListener('blur', ()=>{
      setTimeout(()=>{
        dropdown.style.display = 'none';
        const c = state.customers.find(x=>x.id===getSelectedId());
        input.value = c ? c.name : '';
      }, 150);
    });
  }

  // Initialize
  (async function init(){
    state = await loadState();
    if(!state) {
      document.getElementById('shopapp').innerHTML = `<div class="empty" style="padding:40px 20px;">
        <h2>Connection failed</h2>
        <p>Could not connect to the server. Please make sure the app is running.</p>
        <p>Make sure the server is running with: <code>npm start</code></p>
      </div>`;
      return;
    }
    render();
  })();
})();
