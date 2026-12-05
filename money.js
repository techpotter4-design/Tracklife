/* LifeTrack Money Manager — Pro-only financial workspace */
(() => {
  "use strict";
  const db = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);
  const state = { user:null, plan:"", transactions:[], accounts:[], categories:[], budgets:[], goals:[], recurring:[], debts:[], chart:null, period:"month", editingTransaction:null };
  const moneyTables = ["money_accounts","money_categories","money_transactions","money_budgets","money_savings_goals","money_recurring_items","money_debts"];
  const defaultCategories = [
    ["Salary","income","#20b486"],["Business income","income","#3b9cbd"],["Bonus","income","#8b75e8"],["Other income","income","#7892a8"],
    ["Rent","expense","#e18b68"],["Food & groceries","expense","#d6a34f"],["Transport","expense","#6395d5"],["Utilities","expense","#8b75e8"],["School fees & exams","expense","#3b9cbd"],["Health","expense","#d47e9a"],["Clothes & shoes","expense","#b38ad8"],["Home & house assets","expense","#8b75e8"],["Emergency fund","expense","#d6a34f"],["Debt payment","expense","#c77a61"],["Savings contribution","expense","#20b486"],["Other expense","expense","#8793a5"]
  ];
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const today = () => new Date().toISOString().slice(0,10);
  const monthKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-01`;
  const fmt = (amount,currency="KES") => {
    const n = Number(amount || 0);
    try { return new Intl.NumberFormat("en-KE",{style:"currency",currency:String(currency||"KES").toUpperCase(),maximumFractionDigits:2}).format(n); }
    catch { return `${currency||"KES"} ${n.toLocaleString("en-KE",{maximumFractionDigits:2})}`; }
  };
  const dateLabel = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"}) : "—";
  const toast = message => { const el=$("money-toast"); if(!el)return; el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),3000); };
  const alertBox = message => { const el=$("money-alert"); if(!el)return; el.hidden=!message; el.textContent=message||""; };
  const show = id => { const d=$(id); if(d && !d.open)d.showModal(); };
  const close = id => { const d=$(id); if(d?.open)d.close(); };
  const rows = async (table, order="created_at") => {
    const {data,error}=await db.from(table).select("*").order(order,{ascending:false});
    if(error)throw error; return data||[];
  };
  const activePro = user => {
    const s=user?.subscription;
    if(!s || String(s.plan||"").toLowerCase()!=="pro" || s.status!=="active")return false;
    const now=Date.now();
    if(s.starts_at && new Date(s.starts_at).getTime()>now)return false;
    if(s.ends_at && new Date(s.ends_at).getTime()<=now)return false;
    return true;
  };
  function initTheme(){
    const apply=()=>{const dark=(localStorage.getItem("lifetrack-theme")||"light")==="dark";document.body.classList.toggle("dark-theme",dark);const b=$("money-theme-toggle");if(b)b.textContent=dark?"☀":"◐";};
    apply(); $("money-theme-toggle")?.addEventListener("click",()=>{localStorage.setItem("lifetrack-theme",document.body.classList.contains("dark-theme")?"light":"dark");apply();if(state.chart)renderChart();});
  }
  function initNavigation(){
    const sidebar=$("sidebar"),overlay=$("sidebar-overlay"),menu=$("menu-toggle");
    const closeMenu=()=>{sidebar?.classList.remove("open");overlay?.classList.remove("show");menu?.setAttribute("aria-expanded","false");};
    menu?.addEventListener("click",()=>{const open=!sidebar.classList.contains("open");sidebar.classList.toggle("open",open);overlay.classList.toggle("show",open);menu.setAttribute("aria-expanded",String(open));});
    overlay?.addEventListener("click",closeMenu);
    document.querySelectorAll(".sidebar .nav-link").forEach(a=>a.addEventListener("click",closeMenu));
    document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu();});
  }
  function setAccountIdentity(){
    const u=state.user||{},name=u.user_metadata?.full_name||u.user_metadata?.name||u.email?.split("@")[0]||"Member";
    ["sidebar-user-name"].forEach(id=>{if($(id))$(id).textContent=name;});
    ["sidebar-user-plan","subscription-plan"].forEach(id=>{if($(id))$(id).textContent="Pro";});
    if($("plan-status"))$("plan-status").textContent="ACTIVE";
    if($("subscription-expiry"))$("subscription-expiry").textContent="Pro access verified";
    if($("profile-avatar"))$("profile-avatar").textContent=name[0].toUpperCase();
    if($("topbar-avatar"))$("topbar-avatar").textContent=name[0].toUpperCase();
  }
  function proLock(){
    $("money-loading").hidden=true;
    $("money-shell").hidden=true;
    $("pro-access-screen").hidden=false;
  }
  async function seedCategories(){
    if(state.categories.length)return;
    const payload=defaultCategories.map(([name,category_type,color])=>({user_id:state.user.id,name,category_type,color,is_default:true}));
    const {error}=await db.from("money_categories").insert(payload);
    if(error && !/duplicate|unique/i.test(error.message))throw error;
    state.categories=await rows("money_categories","name");
  }
  async function loadAll(){
    const [accounts,categories,transactions,budgets,goals,recurring,debts]=await Promise.all([
      rows("money_accounts","created_at"),rows("money_categories","name"),rows("money_transactions","transaction_date"),
      rows("money_budgets","month"),rows("money_savings_goals","created_at"),rows("money_recurring_items","next_due_date"),rows("money_debts","created_at")
    ]);
    Object.assign(state,{accounts,categories,transactions,budgets,goals,recurring,debts});
    if(!state.categories.length){await seedCategories();}
    if(!$("tx-date").value)$("tx-date").value=today();
    populateSelects(); renderAll();
    $("money-loading").hidden=true;$("money-content").hidden=false;
    if($("connection-label"))$("connection-label").textContent=navigator.onLine?"Secure connection":"Offline";
    if($("sync-dot"))$("sync-dot").style.background=navigator.onLine?"#20b486":"#d99b38";
    $("last-updated-label").textContent=`Last refreshed ${new Date().toLocaleTimeString("en-KE",{hour:"2-digit",minute:"2-digit"})}`;
  }
  function populateSelects(){
    const categoryType=$("tx-type")?.value||"expense";
    const cats=state.categories.filter(c=>c.category_type===categoryType);
    $("tx-category").innerHTML=cats.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")||'<option value="">Add a category in the database</option>';
    $("budget-category").innerHTML=state.categories.filter(c=>c.category_type==="expense").map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("");
    $("tx-account").innerHTML=state.accounts.filter(a=>a.is_active!==false).map(a=>`<option value="${a.id}">${esc(a.name)} · ${esc(a.currency_code)}</option>`).join("")||'<option value="">Add an account first</option>';
  }
  const accountName=id=>state.accounts.find(a=>a.id===id)?.name||"Unknown account";
  const categoryName=id=>state.categories.find(c=>c.id===id)?.name||"Uncategorised";
  const dateRange=period=>{
    const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),1),end=new Date(now.getFullYear(),now.getMonth()+1,1);
    if(period==="last-month"){start.setMonth(start.getMonth()-1);end.setTime(start.getTime());end.setMonth(end.getMonth()+1);}
    if(period==="year"){start.setMonth(0);start.setDate(1);end.setFullYear(now.getFullYear()+1,0,1);}
    if(period==="all")return {start:null,end:null};
    return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
  };
  function selectedTransactions(period=state.period){
    const {start,end}=dateRange(period);
    return state.transactions.filter(t=>(!start||t.transaction_date>=start)&&(!end||t.transaction_date<end));
  }
  function accountBalance(account){
    const tx=state.transactions.filter(t=>t.account_id===account.id);
    const flow=tx.reduce((sum,t)=>sum+(t.transaction_type==="income"?Number(t.amount):-Number(t.amount)),0);
    return Number(account.opening_balance||0)+flow;
  }
  function renderMetrics(){
    const tx=selectedTransactions(),income=tx.filter(t=>t.transaction_type==="income").reduce((s,t)=>s+Number(t.amount),0),expense=tx.filter(t=>t.transaction_type==="expense").reduce((s,t)=>s+Number(t.amount),0);
    const currencies=[...new Set(tx.map(t=>t.currency_code||"KES"))];const currency=currencies.length===1?currencies[0]:null;
    $("metric-net").textContent=currency?fmt(income-expense,currency):(currencies.length?"Mixed currencies":"KES 0");
    $("metric-income").textContent=currency?fmt(income,currency):(currencies.length?"Mixed currencies":"KES 0");
    $("metric-expense").textContent=currency?fmt(expense,currency):(currencies.length?"Mixed currencies":"KES 0");
    const accountCurrencies=[...new Set(state.accounts.map(a=>a.currency_code||"KES"))];
    const balance=state.accounts.reduce((s,a)=>s+accountBalance(a),0);
    $("metric-balance").textContent=accountCurrencies.length>1?"Mixed currencies":fmt(balance,accountCurrencies[0]||"KES");
    $("metric-accounts").textContent=`${state.accounts.length} ACCOUNTS`;
    $("metric-net-note").textContent=income>=expense?"Positive cash flow":"Spending exceeds income";
  }
  function renderChart(){
    const canvas=$("cashflow-chart"),empty=$("cashflow-empty");if(!canvas||!window.Chart)return;
    const now=new Date(),labels=[],income=[],expense=[];
    for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`,list=state.transactions.filter(t=>String(t.transaction_date).startsWith(key));labels.push(d.toLocaleDateString("en-KE",{month:"short"}));income.push(list.filter(t=>t.transaction_type==="income").reduce((s,t)=>s+Number(t.amount),0));expense.push(list.filter(t=>t.transaction_type==="expense").reduce((s,t)=>s+Number(t.amount),0));}
    const has=income.some(Boolean)||expense.some(Boolean);empty.style.display=has?"none":"grid";
    if(state.chart)state.chart.destroy();
    state.chart=new Chart(canvas,{type:"bar",data:{labels,datasets:[{label:"Income",data:income,backgroundColor:"#27bd91",borderRadius:5,maxBarThickness:19},{label:"Expenses",data:expense,backgroundColor:"#e59a72",borderRadius:5,maxBarThickness:19}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${fmt(c.raw)}`}}},scales:{x:{grid:{display:false},ticks:{color:"#8793a5",font:{size:10}}},y:{beginAtZero:true,grid:{color:document.body.classList.contains("dark-theme")?"#293448":"#edf0f5"},ticks:{color:"#8793a5",font:{size:9},callback:v=>Number(v).toLocaleString("en-KE")}}}}});
  }
  function renderBudgetPreview(){
    const key=monthKey(new Date()),budgets=state.budgets.filter(b=>b.month===key),spent=state.transactions.filter(t=>t.transaction_type==="expense"&&String(t.transaction_date).startsWith(key));
    const total=budgets.reduce((s,b)=>s+Number(b.amount),0),spentTotal=spent.reduce((s,t)=>s+Number(t.amount),0),pct=total?Math.min(100,spentTotal/total*100):0;
    $("budget-total").textContent=fmt(total);$("budget-spent").textContent=fmt(spentTotal);$("budget-progress").style.width=`${pct}%`;
    $("budget-status").textContent=total?(pct>100?"Budget exceeded":`${Math.round(pct)}% of budget used`):"No budget set yet";
    $("budget-remaining").textContent=total?`${fmt(total-spentTotal)} remaining`:"Add a budget to begin";
    $("budget-preview").innerHTML=budgets.slice(0,4).map(b=>{const used=spent.filter(t=>t.category_id===b.category_id).reduce((s,t)=>s+Number(t.amount),0),p=Math.min(100,used/Number(b.amount)*100);return `<div class="mm-budget-row"><span>${esc(categoryName(b.category_id))}</span><small>${fmt(used)} / ${fmt(b.amount,b.currency_code)}</small><div class="mm-mini-track"><span style="width:${p}%"></span></div></div>`;}).join("")||'<div class="mm-empty-inline">No monthly category budgets set.</div>';
  }
  function renderRecent(){
    const list=state.transactions.slice(0,5);
    $("recent-transactions").innerHTML=list.map(t=>`<tr><td><span class="mm-tx-sub">${esc(String(t.id).slice(0,8).toUpperCase())}</span></td><td><span class="mm-tx-name">${esc(t.title)}</span><span class="mm-tx-sub">${esc(t.merchant||t.notes||"—")}</span></td><td>${esc(categoryName(t.category_id))}</td><td>${esc(accountName(t.account_id))}</td><td>${dateLabel(t.transaction_date)}</td><td class="${t.transaction_type==="income"?"mm-amount-in":"mm-amount-out"}">${t.transaction_type==="income"?"+":"−"} ${fmt(t.amount,t.currency_code)}</td></tr>`).join("")||'<tr><td colspan="5" class="mm-empty-cell">No transactions yet. Add your first record.</td></tr>';
  }
  function renderGoalsPreview(){
    $("goal-preview").innerHTML=state.goals.slice(0,3).map(g=>{const p=Math.min(100,Number(g.saved_amount)/Number(g.target_amount)*100);return `<div class="mm-goal-item"><div class="mm-goal-line"><span>${esc(g.name)}</span><small>${Math.round(p)}%</small></div><div class="mm-goal-track"><span style="width:${p}%"></span></div><small class="mm-muted">${fmt(g.saved_amount,g.currency_code)} of ${fmt(g.target_amount,g.currency_code)}</small></div>`;}).join("")||'<div class="mm-empty-inline">Your savings goals will show here.</div>';
  }
  function renderTransactions(){
    const q=$("transaction-search").value.toLowerCase(),type=$("transaction-type-filter").value,period=$("transaction-month-filter").value;
    const list=(period==="all"?state.transactions:selectedTransactions(period)).filter(t=>(type==="all"||t.transaction_type===type)&&`${t.title} ${t.merchant||""} ${t.notes||""} ${categoryName(t.category_id)}`.toLowerCase().includes(q));
    $("transactions-body").innerHTML=list.map(t=>`<tr><td><span class="mm-tx-sub">${esc(String(t.id).slice(0,8).toUpperCase())}</span></td><td><span class="mm-tx-name">${esc(t.title)}</span><span class="mm-tx-sub">${esc(t.merchant||t.notes||"No additional details")}</span></td><td>${esc(categoryName(t.category_id))}</td><td>${esc(accountName(t.account_id))}</td><td>${dateLabel(t.transaction_date)}</td><td><span class="mm-type-pill mm-type-${t.transaction_type}">${t.transaction_type}</span></td><td class="${t.transaction_type==="income"?"mm-amount-in":"mm-amount-out"}">${t.transaction_type==="income"?"+":"−"} ${fmt(t.amount,t.currency_code)}</td><td><button class="mm-row-action" data-delete-transaction="${t.id}">Delete</button></td></tr>`).join("")||'<tr><td colspan="8" class="mm-empty-cell">No matching records found.</td></tr>';
    $("transaction-count").textContent=`${list.length} record${list.length===1?"":"s"}`;
  }
  function card(title,subtitle,value,meta,actions=""){
    return `<article class="mm-data-card"><h4>${esc(title)}</h4><p>${esc(subtitle||"")}</p><strong>${value}</strong><div class="mm-card-meta">${meta||""}</div>${actions?`<div class="mm-card-actions">${actions}</div>`:""}</article>`;
  }
  function renderCards(){
    $("budgets-list").innerHTML=state.budgets.map(b=>{const spent=state.transactions.filter(t=>t.transaction_type==="expense"&&t.category_id===b.category_id&&String(t.transaction_date).startsWith(b.month)).reduce((s,t)=>s+Number(t.amount),0);return card(categoryName(b.category_id),`Month: ${String(b.month).slice(0,7)}`,fmt(b.amount,b.currency_code),`<span>Spent ${fmt(spent,b.currency_code)}</span><span>${Math.round(spent/Number(b.amount)*100)}% used</span>`,`<button data-delete-budget="${b.id}" class="danger">Delete</button>`);}).join("")||'<div class="mm-empty-state">No budgets yet. Create your first monthly spending limit.</div>';
    $("goals-list").innerHTML=state.goals.map(g=>{const p=Math.min(100,Number(g.saved_amount)/Number(g.target_amount)*100);return card(g.name,`Target date: ${dateLabel(g.target_date)}`,fmt(g.saved_amount,g.currency_code),`<span>Target ${fmt(g.target_amount,g.currency_code)}</span><span>${Math.round(p)}% complete</span>`,`<button data-add-goal="${g.id}">＋ Add savings</button><button data-delete-goal="${g.id}" class="danger">Delete</button>`);}).join("")||'<div class="mm-empty-state">No savings goals yet.</div>';
    $("recurring-list").innerHTML=state.recurring.map(r=>card(r.name,`${r.frequency} · Next: ${dateLabel(r.next_due_date)}`,fmt(r.amount,r.currency_code),`<span>${r.item_type==="income"?"Expected income":"Recurring expense"}</span><span>${r.is_active?"Active":"Paused"}</span>`,`<button data-toggle-recurring="${r.id}">${r.is_active?"Pause":"Resume"}</button><button data-delete-recurring="${r.id}" class="danger">Delete</button>`)).join("")||'<div class="mm-empty-state">No recurring items recorded.</div>';
    $("accounts-list").innerHTML=state.accounts.map(a=>card(a.name,`${a.account_type.replace("_"," ")}${a.institution?" · "+a.institution:""}`,fmt(accountBalance(a),a.currency_code),`<span>Opening ${fmt(a.opening_balance,a.currency_code)}</span><span>${a.is_active?"Active":"Archived"}</span>`,`<button data-delete-account="${a.id}" class="danger">Delete</button>`)).join("")||'<div class="mm-empty-state">Add your first account to start tracking balances.</div>';
    $("debts-list").innerHTML=state.debts.map(d=>card(d.name,`${d.interest_rate?`${d.interest_rate}% interest · `:""}${d.due_date?`Due ${dateLabel(d.due_date)}`:"No due date"}`,fmt(d.current_balance,d.currency_code),`<span>Original ${fmt(d.original_amount,d.currency_code)}</span><span>Minimum ${fmt(d.minimum_payment,d.currency_code)}</span>`,`<button data-delete-debt="${d.id}" class="danger">Delete</button>`)).join("")||'<div class="mm-empty-state">No debts recorded. Add a debt only if you have one to track.</div>';
  }
  function renderAll(){renderMetrics();renderChart();renderBudgetPreview();renderRecent();renderGoalsPreview();renderTransactions();renderCards();}
  async function insert(table,payload,message){const {error}=await db.from(table).insert({...payload,user_id:state.user.id});if(error)throw error;toast(message);await loadAll();}
  async function remove(table,id,message){if(!confirm("Delete this record? This cannot be undone."))return;const {error}=await db.from(table).delete().eq("id",id);if(error)throw error;toast(message);await loadAll();}
  function openTransaction(){
    if(!state.accounts.length){toast("Add an account first so every transaction has a destination.");switchTab("accounts");show("account-dialog");return;}
    state.editingTransaction=null;$("transaction-form").reset();$("tx-date").value=today();$("tx-currency").value=state.accounts[0]?.currency_code||"KES";populateSelects();$("transaction-dialog-title").textContent="Add transaction";show("transaction-dialog");
  }
  function bindForms(){
    $("tx-type").addEventListener("change",populateSelects);
    $("transaction-form").addEventListener("submit",async e=>{e.preventDefault();try{const payload={transaction_type:$("tx-type").value,amount:Number($("tx-amount").value),title:$("tx-title").value.trim(),category_id:$("tx-category").value||null,account_id:$("tx-account").value,transaction_date:$("tx-date").value,currency_code:$("tx-currency").value.trim().toUpperCase(),merchant:$("tx-merchant").value.trim()||null,notes:$("tx-notes").value.trim()||null};if(!(payload.amount>0))throw new Error("Enter an amount greater than zero.");const selectedAccount=state.accounts.find(a=>a.id===payload.account_id);if(selectedAccount && selectedAccount.currency_code!==payload.currency_code)throw new Error("Transaction currency must match the selected account currency. Choose an account with the same currency.");await insert("money_transactions",payload,"Transaction saved.");close("transaction-dialog");}catch(err){toast(err.message||"Could not save transaction.");}});
    $("account-form").addEventListener("submit",async e=>{e.preventDefault();try{await insert("money_accounts",{name:$("account-name").value.trim(),account_type:$("account-type").value,currency_code:$("account-currency").value.trim().toUpperCase(),opening_balance:Number($("account-opening").value),institution:$("account-institution").value.trim()||null,is_active:true},"Account added.");close("account-dialog");$("account-form").reset();$("account-currency").value="KES";}catch(err){toast(err.message);}});
    $("budget-form").addEventListener("submit",async e=>{e.preventDefault();try{await insert("money_budgets",{category_id:$("budget-category").value,amount:Number($("budget-amount").value),month:$("budget-month").value+"-01",currency_code:$("budget-currency").value.trim().toUpperCase()},"Budget saved.");close("budget-dialog");}catch(err){toast(err.message);}});
    $("goal-form").addEventListener("submit",async e=>{e.preventDefault();try{const target=Number($("goal-target").value),saved=Number($("goal-saved").value);if(target<=0||saved<0)throw new Error("Enter valid goal amounts.");await insert("money_savings_goals",{name:$("goal-name").value.trim(),target_amount:target,saved_amount:saved,currency_code:$("goal-currency").value.trim().toUpperCase(),target_date:$("goal-date").value||null,status:"active"},"Savings goal created.");close("goal-dialog");}catch(err){toast(err.message);}});
    $("recurring-form").addEventListener("submit",async e=>{e.preventDefault();try{await insert("money_recurring_items",{name:$("recurring-name").value.trim(),item_type:$("recurring-type").value,amount:Number($("recurring-amount").value),frequency:$("recurring-frequency").value,next_due_date:$("recurring-date").value,currency_code:$("recurring-currency").value.trim().toUpperCase(),is_active:true},"Recurring item saved.");close("recurring-dialog");}catch(err){toast(err.message);}});
    $("debt-form").addEventListener("submit",async e=>{e.preventDefault();try{const original=Number($("debt-original").value),balance=Number($("debt-balance").value);if(original<=0||balance<0||balance>original)throw new Error("Current balance must be between zero and the original amount.");await insert("money_debts",{name:$("debt-name").value.trim(),original_amount:original,current_balance:balance,interest_rate:Number($("debt-interest").value)||0,minimum_payment:Number($("debt-minimum").value)||0,due_date:$("debt-date").value||null,currency_code:$("debt-currency").value.trim().toUpperCase()},"Debt record saved.");close("debt-dialog");}catch(err){toast(err.message);}});
  }
  function switchTab(name){
    document.querySelectorAll(".mm-tab").forEach(b=>{const active=b.dataset.tab===name;b.classList.toggle("active",active);b.setAttribute("aria-selected",String(active));});
    document.querySelectorAll(".mm-tab-panel").forEach(p=>p.classList.toggle("active",p.dataset.panel===name));
  }
  function exportCSV(){
    const headers=["Date","Type","Description","Category","Account","Amount","Currency","Merchant","Notes"];
    const lines=[headers,...state.transactions.map(t=>[t.transaction_date,t.transaction_type,t.title,categoryName(t.category_id),accountName(t.account_id),t.amount,t.currency_code,t.merchant||"",t.notes||""])];
    const csv=lines.map(row=>row.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");
    const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`lifetrack-transactions-${today()}.csv`;a.click();URL.revokeObjectURL(url);toast("CSV export prepared.");
  }
  function bindActions(){
    $("add-transaction-open").addEventListener("click",openTransaction);$("add-transaction-open-2").addEventListener("click",openTransaction);
    $("add-account-open").addEventListener("click",()=>show("account-dialog"));$("add-budget-open").addEventListener("click",()=>{$("budget-month").value=today().slice(0,7);show("budget-dialog");});
    $("add-goal-open").addEventListener("click",()=>show("goal-dialog"));$("add-recurring-open").addEventListener("click",()=>{$("recurring-date").value=today();show("recurring-dialog");});$("add-debt-open").addEventListener("click",()=>show("debt-dialog"));
    $("export-csv").addEventListener("click",exportCSV);$("period-select").addEventListener("change",e=>{state.period=e.target.value;renderMetrics();});
    ["transaction-search","transaction-type-filter","transaction-month-filter"].forEach(id=>$(id).addEventListener(id==="transaction-search"?"input":"change",renderTransactions));
    document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
    document.querySelectorAll("[data-tab-link]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tabLink)));
    document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>close(b.dataset.close)));
    document.addEventListener("click",async e=>{
      const target=e.target.closest("button");if(!target)return;
      try{
        if(target.dataset.deleteTransaction)await remove("money_transactions",target.dataset.deleteTransaction,"Transaction deleted.");
        if(target.dataset.deleteBudget)await remove("money_budgets",target.dataset.deleteBudget,"Budget deleted.");
        if(target.dataset.deleteGoal)await remove("money_savings_goals",target.dataset.deleteGoal,"Goal deleted.");
        if(target.dataset.deleteRecurring)await remove("money_recurring_items",target.dataset.deleteRecurring,"Recurring item deleted.");
        if(target.dataset.deleteAccount)await remove("money_accounts",target.dataset.deleteAccount,"Account deleted.");
        if(target.dataset.deleteDebt)await remove("money_debts",target.dataset.deleteDebt,"Debt deleted.");
        if(target.dataset.toggleRecurring){const item=state.recurring.find(r=>r.id===target.dataset.toggleRecurring);const {error}=await db.from("money_recurring_items").update({is_active:!item.is_active}).eq("id",item.id);if(error)throw error;await loadAll();toast("Recurring item updated.");}
        if(target.dataset.addGoal){const goal=state.goals.find(g=>g.id===target.dataset.addGoal);const amount=Number(prompt(`How much are you adding to ${goal.name}?`));if(!Number.isFinite(amount)||amount<=0)return;const {error}=await db.from("money_savings_goals").update({saved_amount:Number(goal.saved_amount)+amount}).eq("id",goal.id);if(error)throw error;await loadAll();toast("Savings progress updated.");}
      }catch(err){toast(err.message||"Action could not be completed.");}
    });
  }
  async function boot(user){
    state.user=user;state.plan=String(user.subscription?.plan||"").toLowerCase();
    if(!activePro(user)){proLock();return;}
    setAccountIdentity();initTheme();initNavigation();bindForms();bindActions();
    try{await loadAll();}catch(err){console.error("Money Manager load error:",err);$("money-loading").hidden=true;alertBox(`Money Manager could not load its records. ${err.message||"Check the database setup and Pro access policies."}`);}
  }
  if(!db){$("money-loading").hidden=true;alertBox("LifeTrack database client is unavailable. Check that the Supabase library loads before supabase.js.");return;}
  document.addEventListener("lifetrack:ready",event=>boot(event.detail),{once:true});
  if(window.lifeTrackUser)boot(window.lifeTrackUser);
  window.addEventListener("online",()=>{if(state.user)loadAll().catch(err=>alertBox(err.message));});
})();