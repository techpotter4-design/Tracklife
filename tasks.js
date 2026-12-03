/* LifeTrack Tasks & Responsibilities — integrated activity module.
   Reuses the shared auth guard, Supabase client, subscription row and dashboard design.
   Core task records remain in public.lifetrack_tasks. Advanced metadata is optional
   and is stored in public.lifetrack_task_extensions after tasks.sql is applied.
*/
(() => {
  "use strict";

  const db = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);
  const state = {
    user: null, plan: "standard", subscription: null, tasks: [], extensions: new Map(),
    view: "list", month: new Date(), chart: null, busy: false,
    advancedStorageReady: false, analyticsReady: false, reminderTimer: null, focusTimer: null,
    focusSeconds: 25 * 60, toastTimer: null
  };
  const planRank = { standard: 1, advanced: 2, premium: 3 };
  const planName = plan => plan === "premium" ? "Premium" : plan === "advanced" ? "Advanced" : "Standard";
  const allowed = plan => planRank[state.plan] >= planRank[plan];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const todayKey = () => dateKey(new Date());
  const localDate = value => {
    if (!value) return "—";
    const d = new Date(`${value}T12:00:00`);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  };
  const localDateTimeInput = value => {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}T${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
  };
  const extFor = id => state.extensions.get(id) || {};

  function toast(message) {
    const el = $("task-toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }
  function alertBox(message, type = "info") {
    const el = $("task-alert");
    el.hidden = !message;
    el.className = `task-alert${type === "error" ? " error" : type === "success" ? " success" : ""}`;
    el.textContent = message || "";
  }
  function setText(id, value) { const el = $(id); if (el) el.textContent = value; }

  function applyTheme() {
    const theme = localStorage.getItem("lifetrack-theme") || "light";
    document.body.classList.toggle("dark-theme", theme === "dark");
    document.querySelectorAll(".theme-icon").forEach(el => el.textContent = theme === "dark" ? "☀" : "◐");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#101521" : "#f4f6fb";
  }
  function initTheme() {
    applyTheme();
    $("task-theme-toggle")?.addEventListener("click", () => {
      const next = document.body.classList.contains("dark-theme") ? "light" : "dark";
      localStorage.setItem("lifetrack-theme", next);
      applyTheme();
      if (state.chart) renderAnalyticsChart(state.lastAnalytics || {});
    });
  }
  function initNavigation() {
    const sidebar = $("sidebar"), overlay = $("sidebar-overlay"), menu = $("menu-toggle");
    const close = () => { sidebar?.classList.remove("open"); overlay?.classList.remove("show"); menu?.setAttribute("aria-expanded","false"); };
    menu?.addEventListener("click", () => {
      const open = !sidebar.classList.contains("open");
      sidebar.classList.toggle("open", open); overlay.classList.toggle("show", open);
      menu.setAttribute("aria-expanded", String(open));
    });
    overlay?.addEventListener("click", close);
    document.querySelectorAll(".sidebar .nav-link").forEach(link => link.addEventListener("click", close));
    document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
  }
  function initConnectionStatus() {
    const update = () => {
      const online = navigator.onLine;
      setText("connection-label", online ? "Online" : "Offline");
      const dot = $("sync-dot");
      if (dot) dot.style.background = online ? "#22b987" : "#d99b38";
    };
    window.addEventListener("online", () => { update(); if (state.user) loadTasks().catch(() => {}); });
    window.addEventListener("offline", update);
    update();
  }
  function initDate() {
    const now = new Date();
    setText("today-weekday", now.toLocaleDateString(undefined,{weekday:"long"}).toUpperCase());
    setText("today-date", now.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}));
    setText("today-timezone", Intl.DateTimeFormat().resolvedOptions().timeZone || "Device local time");
    if ($("task-date")) $("task-date").value = todayKey();
  }
  function isSubscriptionValid(subscription) {
    if (!subscription || subscription.status !== "active") return false;
    const now = Date.now();
    const start = subscription.starts_at ? new Date(subscription.starts_at).getTime() : null;
    const end = subscription.ends_at ? new Date(subscription.ends_at).getTime() : null;
    return (start === null || (Number.isFinite(start) && start <= now)) && (end === null || (Number.isFinite(end) && end > now));
  }
  function normalizePlan(value) {
    const p = String(value || "standard").toLowerCase();
    return p === "pro" || p === "premium" ? "premium" : p === "advanced" ? "advanced" : "standard";
  }
  async function loadProfile(userData) {
    try {
      const { data, error } = await db.from("profiles").select("username,email").eq("id",userData.id).maybeSingle();
      if (error) throw error;
      const display = data?.username || userData.email?.split("@")[0] || "Your account";
      setText("sidebar-user-name", display);
      const initials = display.trim().split(/\s+/).slice(0,2).map(x => x[0]).join("").toUpperCase() || "U";
      setText("profile-avatar", initials); setText("topbar-avatar", initials);
    } catch (error) {
      console.warn("LifeTrack task profile could not be loaded:", error.message);
      setText("sidebar-user-name", userData.email?.split("@")[0] || "Your account");
    }
    setText("sidebar-user-plan", `${planName(state.plan)} member`);
    setText("subscription-plan", planName(state.plan));
    const expiry = state.subscription?.ends_at;
    setText("subscription-expiry", expiry ? `Active until ${new Date(expiry).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"})}` : "Subscription active");
    setText("plan-status", "ACTIVE");
  }
  function showApp() {
    $("task-loading").hidden = true;
    $("task-shell").classList.add("ready");
  }

  const featureCatalog = [
    {name:"Create, edit and complete tasks",plan:"standard",detail:"Capture responsibilities, update their status and keep a reliable personal task list."},
    {name:"Due dates, priorities and categories",plan:"standard",detail:"Set deadlines, choose urgency and organise work into personal categories."},
    {name:"Search, filters and task history",plan:"standard",detail:"Find tasks by keyword, status, priority or due date and review completed work."},
    {name:"Daily progress overview",plan:"standard",detail:"See total tasks, completed work, in-progress items and overdue responsibilities."},
    {name:"Checklists and subtasks",plan:"advanced",detail:"Break larger responsibilities into smaller steps and track each step."},
    {name:"Recurring tasks",plan:"advanced",detail:"Create the next daily, weekly or monthly occurrence when a task is completed."},
    {name:"Board and calendar views",plan:"advanced",detail:"Organise tasks by workflow status or see deadlines across a monthly calendar."},
    {name:"Reminders and estimated duration",plan:"advanced",detail:"Set a browser reminder and estimate how long a task should take. Browser reminders require this page to remain open."},
    {name:"Labels, time blocks and dependency notes",plan:"advanced",detail:"Add labels, reserve time and keep private notes about blockers or delegated responsibility."},
    {name:"Focus timer and CSV export",plan:"advanced",detail:"Run a focused work interval and export your own task records."},
    {name:"Productivity analytics and trends",plan:"premium",detail:"Review verified completion trends and task volume using your own saved history."},
    {name:"Unified LifeTrack AI Coach (platform-wide)",plan:"premium",detail:"The unified AI Coach is a platform-wide Premium capability, not a separate task chatbot. It is not activated by this Tasks module until the platform AI Coach is enabled.",planned:true}
  ];
  function renderPlanAccess() {
    setText("plan-access-summary", `${planName(state.plan)} is active on this account. Features above your plan remain visible but cannot be opened or saved.`);
    const host = $("plan-feature-list");
    host.innerHTML = featureCatalog.map((feature,index) => {
      const accessible = allowed(feature.plan);
      const setupNeeded = (feature.plan === "advanced" && state.plan !== "standard" && !state.advancedStorageReady && /Checklists|Recurring|Reminders|Labels/.test(feature.name)) || (feature.plan === "premium" && feature.name.includes("analytics") && state.plan === "premium" && !state.analyticsReady);
      const stateText = feature.planned ? "PLATFORM FEATURE" : setupNeeded ? "SETUP / CHECK" : accessible ? "INCLUDED" : `REQUIRES ${planName(feature.plan).toUpperCase()}`;
      const stateClass = !feature.planned && accessible && !setupNeeded ? "available" : "locked";
      return `<div class="plan-feature-row"><div class="plan-feature-copy"><strong>${esc(feature.name)}</strong><small>${esc(feature.detail)}</small></div><span class="access-state ${stateClass}">${stateText}</span><button type="button" class="button button-quiet feature-info-button" data-feature-index="${index}" aria-label="Information about ${esc(feature.name)}">Details</button></div>`;
    }).join("");
    host.querySelectorAll("[data-feature-index]").forEach(button => button.addEventListener("click", () => showFeatureInfo(featureCatalog[Number(button.dataset.featureIndex)])));
  }
  function showFeatureInfo(feature) {
    const dialog = $("feature-dialog");
    if (!dialog || !feature) return;
    const access = allowed(feature.plan);
    setText("feature-dialog-tier", `${planName(feature.plan).toUpperCase()} FEATURE`);
    setText("feature-dialog-title", feature.name);
    let copy = feature.detail;
    if (feature.planned) { copy += " The platform-wide AI Coach is not activated through this task page; this card is informational and does not claim that AI functionality is live."; if (!access) copy += " It is a Premium-only platform feature."; }
    else if (!access) copy += ` Upgrade to ${planName(feature.plan)} to unlock this tool. Your current plan cannot read or write its restricted data.`;
    else if (feature.plan === "premium" && feature.name.includes("analytics") && !state.analyticsReady) copy += " Premium access is included, but the database analytics function has not yet been verified. Apply tasks.sql and open Analytics to complete the setup check.";
    else if (feature.plan === "advanced" && !state.advancedStorageReady && /Checklists|Recurring|Reminders|Labels/.test(feature.name)) copy += " The Advanced storage migration has not been applied yet, so this data cannot sync until the database setup is complete.";
    else copy += " This feature is included in your current plan.";
    setText("feature-dialog-copy", copy);
    setText("dialog-current-plan", planName(state.plan));
    setText("dialog-required-plan", planName(feature.plan));
    const link = dialog.querySelector(".dialog-actions a");
    if (link) link.hidden = access;
    const dismiss = $("dialog-dismiss"); if (dismiss) dismiss.textContent = access ? "Close" : "Maybe later";
    if (typeof dialog.showModal === "function") dialog.showModal(); else toast(copy);
  }
  function showAppError(message) {
    alertBox(message,"error");
    $("task-list").innerHTML = `<div class="empty-state">${esc(message)}</div>`;
    showApp();
  }

  async function loadEntitlements(userData) {
    const subscription = userData.subscription || null;
    if (!isSubscriptionValid(subscription)) throw new Error("Your active subscription could not be verified. Please renew or contact support before using Tasks.");
    state.subscription = subscription;
    state.plan = normalizePlan(subscription.plan || userData.plan);
    await loadProfile(userData);
    renderPlanAccess();
    const advancedAllowed = allowed("advanced");
    $("advanced-fields-lock").hidden = advancedAllowed;
    $("focus-lock").hidden = advancedAllowed;
    $("advanced-fields").querySelectorAll("input,textarea,select").forEach(input => { input.disabled = !advancedAllowed; });
    $("focus-minutes").disabled = !advancedAllowed;
    ["focus-start","focus-pause","focus-reset"].forEach(id => { $(id).disabled = !advancedAllowed; });
    $("premium-coach-card").classList.toggle("premium-member", state.plan === "premium");
  }

  async function loadExtensions() {
    state.extensions.clear();
    state.advancedStorageReady = false;
    if (!allowed("advanced")) return;
    const { data, error } = await db.from("lifetrack_task_extensions").select("*").eq("user_id",state.user.id);
    if (error) {
      console.warn("Advanced task extension table unavailable:",error.message);
      setText("extension-status","Advanced storage is not installed yet. Standard task management still works. Apply tasks.sql before saving checklists, recurrence, reminders, labels or time-block details.");
      $("extension-status").classList.add("setup-warning");
      $("advanced-fields-lock").hidden = false;
      $("advanced-fields").querySelectorAll("input,textarea,select").forEach(input => { input.disabled = true; });
      state.advancedStorageReady = false;
      return;
    }
    state.advancedStorageReady = true;
    (data || []).forEach(row => state.extensions.set(row.task_id,row));
    setText("extension-status","Advanced details sync to your account after the database extension is installed.");
    $("extension-status").classList.remove("setup-warning");
    $("advanced-fields-lock").hidden = true;
    $("advanced-fields").querySelectorAll("input,textarea,select").forEach(input => { input.disabled = false; });
    renderPlanAccess();
  }
  async function loadTasks() {
    if (!state.user || !navigator.onLine) {
      if (!navigator.onLine) {
        alertBox("You are offline. This release does not store new task entries for later synchronization. Reconnect to load your saved cloud records.");
        if (!state.tasks.length) $("task-list").innerHTML = `<div class="empty-state">You are offline and no local task cache is available. Reconnect to load your saved tasks. Do not treat an unsent entry as saved.</div>`;
        renderStats();
      }
      return;
    }
    const { data, error } = await db.from("lifetrack_tasks").select("*").eq("user_id",state.user.id).order("task_date",{ascending:true}).order("created_at",{ascending:false}).limit(1000);
    if (error) throw error;
    state.tasks = data || [];
    await loadExtensions();
    renderAll();
  }

  function filteredTasks() {
    const query = $("task-search").value.trim().toLowerCase();
    const status = $("filter-status").value, priority = $("filter-priority").value, date = $("filter-date").value;
    const today = todayKey(), end = new Date(); end.setDate(end.getDate()+7); const endKey = dateKey(end);
    return state.tasks.filter(task => {
      const text = `${task.title||""} ${task.description||""} ${task.category||""}`.toLowerCase();
      if (query && !text.includes(query)) return false;
      if (status !== "all" && task.status !== status) return false;
      if (priority !== "all" && task.priority !== priority) return false;
      if (date === "today" && task.task_date !== today) return false;
      if (date === "week" && (task.task_date < today || task.task_date > endKey)) return false;
      if (date === "overdue" && !(task.task_date < today && task.status !== "completed")) return false;
      return true;
    });
  }
  function taskCard(task) {
    const ext = extFor(task.id), done = task.status === "completed";
    const checklist = Array.isArray(ext.checklist) ? ext.checklist : [];
    const overdue = !done && task.task_date < todayKey();
    const checklistHtml = checklist.length ? `<div class="subtask-list">${checklist.map((item,index) => `<label class="subtask-row"><input type="checkbox" data-check-task="${esc(task.id)}" data-check-index="${index}" ${item.done?"checked":""}><span>${esc(item.text)}</span></label>`).join("")}</div>` : "";
    const labels = Array.isArray(ext.labels) ? ext.labels : [];
    return `<article class="task-item${done?" is-complete":""}">
      <input class="task-check" type="checkbox" data-complete-task="${esc(task.id)}" ${done?"checked":""} aria-label="Mark ${esc(task.title)} complete">
      <div class="task-copy"><strong>${esc(task.title)}</strong><p>${esc(task.description||"No description added")}</p>
        <div class="task-meta"><span class="task-pill ${esc(task.priority)}">${esc(task.priority||"normal")} priority</span><span class="task-pill">${esc(task.category||"Uncategorised")}</span><span class="task-pill">${esc(localDate(task.task_date))}${task.due_time?` · ${esc(task.due_time.slice(0,5))}`:""}</span><span class="task-pill ${done?"completed":""}">${esc(String(task.status||"pending").replaceAll("_"," "))}</span>${overdue?'<span class="task-pill overdue">Overdue</span>':""}${labels.map(label=>`<span class="task-pill">#${esc(label)}</span>`).join("")}</div>
        ${checklistHtml}
      </div><div class="task-actions"><button type="button" data-edit-task="${esc(task.id)}">Edit</button><button type="button" class="delete-task" data-delete-task="${esc(task.id)}">Delete</button></div>
    </article>`;
  }
  function renderList() {
    const list = filteredTasks();
    setText("task-count",`${list.length} ${list.length===1?"TASK":"TASKS"}`);
    $("task-list").innerHTML = list.length ? list.map(taskCard).join("") : `<div class="empty-state">${state.tasks.length?"No tasks match these filters. Try changing your search or filters.":"Your task list is ready. Create your first task to get started."}</div>`;
  }
  function renderBoard() {
    const groups = [
      ["pending","board-pending","board-pending-count"],
      ["in_progress","board-progress","board-progress-count"],
      ["completed","board-completed","board-completed-count"]
    ];
    groups.forEach(([status,host,count]) => {
      const rows = state.tasks.filter(task => task.status === status);
      setText(count,String(rows.length));
      $(host).innerHTML = rows.length ? rows.map(task => `<article class="board-card"><strong>${esc(task.title)}</strong><small>${esc(localDate(task.task_date))} · ${esc(task.priority||"normal")} priority</small><button type="button" data-board-next="${esc(task.id)}">${status==="pending"?"Start task":status==="in_progress"?"Mark complete":"Reopen"}</button></article>`).join("") : `<p class="field-help">No tasks in this column.</p>`;
    });
  }
  function renderCalendar() {
    const year = state.month.getFullYear(), month = state.month.getMonth();
    setText("calendar-month",state.month.toLocaleDateString(undefined,{month:"long",year:"numeric"}));
    const first = new Date(year,month,1), start = first.getDay(), days = new Date(year,month+1,0).getDate();
    const previousDays = new Date(year,month,0).getDate();
    const cells = [];
    ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].forEach(day => cells.push(`<div class="calendar-cell"><b>${day}</b></div>`));
    for (let i=0;i<start;i++) cells.push(`<div class="calendar-cell is-other"><b>${previousDays-start+i+1}</b></div>`);
    for (let day=1;day<=days;day++) {
      const key = dateKey(new Date(year,month,day));
      const rows = state.tasks.filter(task=>task.task_date===key);
      cells.push(`<div class="calendar-cell${key===todayKey()?" is-today":""}"><b>${day}</b>${rows.slice(0,3).map(task=>`<small title="${esc(task.title)}">${esc(task.title)}</small>`).join("")}${rows.length>3?`<small>+${rows.length-3} more</small>`:""}</div>`);
    }
    const total = cells.length-7;
    const trailing = (7-(total%7))%7;
    for(let i=1;i<=trailing;i++) cells.push(`<div class="calendar-cell is-other"><b>${i}</b></div>`);
    $("calendar-grid").innerHTML = cells.join("");
  }
  function renderHistory() {
    const rows = state.tasks.filter(task=>task.status==="completed").sort((a,b)=>new Date(b.completed_at||b.updated_at)-new Date(a.completed_at||a.updated_at)).slice(0,12);
    $("completed-history").innerHTML = rows.length ? rows.map(task=>`<div class="history-row"><strong>${esc(task.title)}</strong><span>${task.completed_at?`Completed ${esc(new Date(task.completed_at).toLocaleDateString())}`:"Completed"}</span></div>`).join("") : `<div class="empty-state">Completed tasks will appear here after you finish them.</div>`;
  }
  function renderStats() {
    const total=state.tasks.length, completed=state.tasks.filter(t=>t.status==="completed").length;
    const progress=state.tasks.filter(t=>t.status==="in_progress").length;
    const overdue=state.tasks.filter(t=>t.status!=="completed"&&t.task_date<todayKey()).length;
    const todayTasks=state.tasks.filter(t=>t.task_date===todayKey()), todayDone=todayTasks.filter(t=>t.status==="completed").length;
    const percent=todayTasks.length?Math.round(todayDone/todayTasks.length*100):0;
    setText("metric-total",String(total));setText("metric-completed",String(completed));setText("metric-progress",String(progress));setText("metric-overdue",String(overdue));
    setText("metric-completed-note",`${total?Math.round(completed/total*100):0}% of all saved tasks`);
    setText("today-progress-value",`${percent}%`);$("today-progress-bar").style.width=`${percent}%`;
    setText("today-progress-caption",todayTasks.length?`${todayDone} of ${todayTasks.length} tasks scheduled for today are complete.`:"No tasks scheduled for today yet.");
  }
  function renderAll() { renderStats();renderList();renderBoard();renderCalendar();renderHistory(); }

  function setView(view) {
    const required = view === "analytics" ? "premium" : view === "board" || view === "calendar" ? "advanced" : "standard";
    if (!allowed(required)) {
      const feature = featureCatalog.find(item => (view==="analytics"&&item.name.includes("analytics")) || (view==="board"&&item.name.includes("Board")) || (view==="calendar"&&item.name.includes("Board")));
      showFeatureInfo(feature || {name:`${view[0].toUpperCase()+view.slice(1)} view`,plan:required,detail:"This view is available on a higher LifeTrack plan."});
      return;
    }
    state.view=view;
    document.querySelectorAll(".task-view-tab").forEach(button=>{
      const active=button.dataset.view===view;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));
    });
    ["list","board","calendar","analytics"].forEach(name=>$(name+"-view").hidden=name!==view);
    if(view==="analytics") loadAnalytics();
  }

  function resetForm() {
    $("task-form").reset();$("task-id").value="";$("task-date").value=todayKey();$("task-priority").value="normal";$("task-category").value="Personal";$("task-status").value="pending";$("task-recurrence").value="none";
    setText("task-form-title","Create a task");setText("save-task","Save task");$("cancel-edit").hidden=true;setText("form-feedback","");
  }
  function editTask(id) {
    const task=state.tasks.find(item=>item.id===id);if(!task)return;
    const ext=extFor(id);
    $("task-id").value=task.id;$("task-title").value=task.title||"";$("task-description").value=task.description||"";$("task-date").value=task.task_date||todayKey();$("task-time").value=task.due_time||"";$("task-priority").value=task.priority||"normal";$("task-category").value=task.category||"Personal";$("task-status").value=task.status||"pending";
    if(allowed("advanced")&&state.advancedStorageReady){
      $("task-checklist").value=(ext.checklist||[]).map(item=>item.text).join("\n");$("task-labels").value=(ext.labels||[]).join(", ");$("task-recurrence").value=ext.recurrence||"none";$("task-estimate").value=ext.estimated_minutes||"";$("task-reminder").value=localDateTimeInput(ext.reminder_at);$("task-waiting-for").value=ext.waiting_for||"";$("task-delegated-to").value=ext.delegated_to||"";$("task-block-start").value=localDateTimeInput(ext.time_block_start);$("task-block-end").value=localDateTimeInput(ext.time_block_end);
    }
    setText("task-form-title","Edit task");setText("save-task","Update task");$("cancel-edit").hidden=false;$("task-editor").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function advancedPayload(taskId) {
    const start = $("task-block-start").value, end = $("task-block-end").value;
    if (start && end && new Date(end).getTime() <= new Date(start).getTime()) throw new Error("The time block end must be later than its start.");
    const previous = extFor(taskId).checklist || [];
    const checklist = $("task-checklist").value.split("\n").map(text=>text.trim()).filter(Boolean).map(text=>({text,done:Boolean(previous.find(item=>item.text===text)?.done)}));
    return {
      task_id:taskId,user_id:state.user.id,checklist,recurrence:$("task-recurrence").value,
      estimated_minutes:$("task-estimate").value ? Number($("task-estimate").value) : null,
      reminder_at:$("task-reminder").value ? new Date($("task-reminder").value).toISOString() : null,
      reminder_sent_at:null,
      labels:$("task-labels").value.split(",").map(x=>x.trim()).filter(Boolean),
      waiting_for:$("task-waiting-for").value.trim()||null,
      delegated_to:$("task-delegated-to").value.trim()||null,
      time_block_start:start?new Date(start).toISOString():null,
      time_block_end:end?new Date(end).toISOString():null,
      updated_at:new Date().toISOString()
    };
  }
  async function saveTask(event) {
    event.preventDefault();if(state.busy)return;
    if(!navigator.onLine)return toast("You are offline. Reconnect before saving so the task is confirmed in your account.");
    const title=$("task-title").value.trim();if(!title)return toast("Enter a task title.");
    if(allowed("advanced")&&state.advancedStorageReady){
      try { if($("task-block-start").value&&$("task-block-end").value&&new Date($("task-block-end").value)<=new Date($("task-block-start").value)) throw new Error("The time block end must be later than its start."); }
      catch(error){return toast(error.message);}
    }
    const status=$("task-status").value;
    const payload={user_id:state.user.id,title,description:$("task-description").value.trim()||null,task_date:$("task-date").value,due_time:$("task-time").value||null,priority:$("task-priority").value,status,category:$("task-category").value.trim()||"Personal",completed_at:status==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()};
    state.busy=true;$("save-task").disabled=true;setText("form-feedback","Saving securely…");
    try{
      const id=$("task-id").value;let saved;
      if(id){const {data,error}=await db.from("lifetrack_tasks").update(payload).eq("id",id).eq("user_id",state.user.id).select().single();if(error)throw error;saved=data;}
      else{const {data,error}=await db.from("lifetrack_tasks").insert(payload).select().single();if(error)throw error;saved=data;}
      if(allowed("advanced")&&state.advancedStorageReady){
        const ext=advancedPayload(saved.id);
        const {error:extensionError}=await db.from("lifetrack_task_extensions").upsert(ext,{onConflict:"task_id"});
        if(extensionError)throw new Error(`The task was saved, but its Advanced details were not. ${extensionError.message}`);
      } else if(allowed("advanced")&&!state.advancedStorageReady) {
        const hasAdvancedInput=Boolean($("task-checklist").value.trim()||$("task-labels").value.trim()||$("task-reminder").value||$("task-estimate").value||$("task-waiting-for").value.trim()||$("task-delegated-to").value.trim()||$("task-block-start").value||$("task-block-end").value||$("task-recurrence").value!=="none");
        if(hasAdvancedInput) toast("Your core task was saved. Advanced details are waiting for the tasks.sql database setup.");
      }
      resetForm();await loadTasks();toast(id?"Task updated.":"Task created.");
    }catch(error){console.error("LifeTrack task save failed:",error);setText("form-feedback","");toast(error.message||"We could not save this task.");}
    finally{state.busy=false;$("save-task").disabled=false;setText("form-feedback","");}
  }
  async function updateStatus(id,status) {
    const task=state.tasks.find(item=>item.id===id);if(!task)return;
    if(!navigator.onLine)return toast("Reconnect before changing a saved task.");
    const wasComplete=task.status==="completed";
    const {error}=await db.from("lifetrack_tasks").update({status,completed_at:status==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",state.user.id);
    if(error)return toast(error.message);
    if(status==="completed"&&!wasComplete)await createNextRecurring(task);
    await loadTasks();toast(status==="completed"?"Task completed.":"Task status updated.");
  }
  async function createNextRecurring(task) {
    if(!state.advancedStorageReady||!allowed("advanced"))return;
    const ext=extFor(task.id),frequency=ext.recurrence;
    if(!frequency||frequency==="none")return;
    const next=new Date(`${task.task_date}T12:00:00`);
    if(frequency==="daily")next.setDate(next.getDate()+1);
    if(frequency==="weekly")next.setDate(next.getDate()+7);
    if(frequency==="monthly")next.setMonth(next.getMonth()+1);
    const {data:newTask,error}=await db.from("lifetrack_tasks").insert({user_id:state.user.id,title:task.title,description:task.description,task_date:dateKey(next),due_time:task.due_time,priority:task.priority,status:"pending",category:task.category}).select().single();
    if(error){console.warn("Next recurring task was not created:",error.message);return;}
    const copied={...ext,task_id:newTask.id,user_id:state.user.id,checklist:(ext.checklist||[]).map(item=>({...item,done:false})),reminder_at:null,reminder_sent_at:null,updated_at:new Date().toISOString()};delete copied.id;
    const {error:copyError}=await db.from("lifetrack_task_extensions").upsert(copied,{onConflict:"task_id"});
    if(copyError)console.warn("Recurring task created without copied Advanced details:",copyError.message);
  }
  async function toggleChecklist(id,index,checked) {
    const current=extFor(id);const checklist=[...(current.checklist||[])];if(!checklist[index])return;
    checklist[index]={...checklist[index],done:checked};
    const payload={...current,task_id:id,user_id:state.user.id,checklist,updated_at:new Date().toISOString()};delete payload.id;delete payload.created_at;
    const {error}=await db.from("lifetrack_task_extensions").upsert(payload,{onConflict:"task_id"});
    if(error)return toast(error.message);
    state.extensions.set(id,{...current,checklist});renderList();
  }
  async function deleteTask(id) {
    const task=state.tasks.find(item=>item.id===id);if(!task)return;
    if(!confirm(`Delete “${task.title}” permanently?`))return;
    const {error}=await db.from("lifetrack_tasks").delete().eq("id",id).eq("user_id",state.user.id);
    if(error)return toast(error.message);
    await loadTasks();toast("Task deleted.");
  }
  function exportCSV() {
    if(!allowed("advanced"))return showFeatureInfo(featureCatalog.find(item=>item.name.includes("CSV")));
    const columns=["Title","Description","Due date","Due time","Priority","Status","Category","Created at"];
    const rows=[columns,...state.tasks.map(task=>[task.title,task.description,task.task_date,task.due_time,task.priority,task.status,task.category,task.created_at])];
    const csv=rows.map(row=>row.map(value=>`"${String(value??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download=`lifetrack-tasks-${todayKey()}.csv`;document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
  }
  function initReminderWatcher() {
    clearInterval(state.reminderTimer);if(!allowed("advanced")||!state.advancedStorageReady)return;
    const check=()=>{
      const now=Date.now();
      for(const [id,ext] of state.extensions){
        if(ext.reminder_at&&!ext.reminder_sent_at&&new Date(ext.reminder_at).getTime()<=now){
          const task=state.tasks.find(item=>item.id===id),title=task?.title||"Task reminder";
          toast(`Reminder: ${title}`);
          if("Notification" in window&&Notification.permission==="granted")new Notification("LifeTrack reminder",{body:title});
          const sent=new Date().toISOString();ext.reminder_sent_at=sent;
          db.from("lifetrack_task_extensions").update({reminder_sent_at:sent}).eq("task_id",id).eq("user_id",state.user.id).then(({error})=>{if(error)console.warn("Reminder receipt could not be saved:",error.message);});
        }
      }
    };
    check();state.reminderTimer=setInterval(check,30000);
  }
  async function enableNotifications() {
    if(!allowed("advanced"))return showFeatureInfo(featureCatalog.find(item=>item.name.includes("Reminders")));
    if(!("Notification" in window))return toast("This browser does not support desktop notifications. In-page reminders still work while Tasks is open.");
    const permission=await Notification.requestPermission();
    toast(permission==="granted"?"Browser reminders enabled.":"Browser notifications were not enabled. In-page reminders can still appear while Tasks is open.");
  }

  function paintFocus() {
    const minutes=Math.floor(state.focusSeconds/60),seconds=state.focusSeconds%60;
    setText("focus-clock",`${String(minutes).padStart(2,"0")}:${String(seconds).padStart(2,"0")}`);
  }
  function saveFocusState() {
    if(!state.user)return;
    localStorage.setItem(`lifetrack:task-focus:${state.user.id}`,String(state.focusSeconds));
  }
  function initFocus() {
    const saved=Number(localStorage.getItem(`lifetrack:task-focus:${state.user.id}`));
    if(Number.isFinite(saved)&&saved>0)state.focusSeconds=saved;
    paintFocus();
    $("focus-start").addEventListener("click",()=>{
      if(!allowed("advanced"))return showFeatureInfo({name:"Focus timer",plan:"advanced",detail:"A focus interval timer for structured work sessions."});
      if(state.focusTimer)return;
      if(state.focusSeconds<=0)state.focusSeconds=Math.max(1,Math.min(180,Number($("focus-minutes").value)||25))*60;
      state.focusTimer=setInterval(()=>{state.focusSeconds=Math.max(0,state.focusSeconds-1);paintFocus();saveFocusState();if(state.focusSeconds===0){clearInterval(state.focusTimer);state.focusTimer=null;setText("focus-status","Session complete. Take a short break before your next task.");toast("Focus session complete.");}},1000);
      setText("focus-status","Focus session running on this device.");
    });
    $("focus-pause").addEventListener("click",()=>{clearInterval(state.focusTimer);state.focusTimer=null;setText("focus-status","Session paused.");saveFocusState();});
    $("focus-reset").addEventListener("click",()=>{clearInterval(state.focusTimer);state.focusTimer=null;state.focusSeconds=Math.max(1,Math.min(180,Number($("focus-minutes").value)||25))*60;paintFocus();saveFocusState();setText("focus-status","Timer reset and ready.");});
    $("focus-minutes").addEventListener("change",()=>{if(!state.focusTimer){state.focusSeconds=Math.max(1,Math.min(180,Number($("focus-minutes").value)||25))*60;paintFocus();saveFocusState();}});
  }

  async function loadAnalytics() {
    if(!allowed("premium"))return showFeatureInfo(featureCatalog.find(item=>item.name.includes("analytics")));
    setText("analytics-note","Checking Premium entitlement and reading your task history…");
    const {data,error}=await db.rpc("get_premium_task_analytics");
    if(error){state.analyticsReady=false;renderPlanAccess();console.error("Premium task analytics unavailable:",error);setText("analytics-note","Premium analytics could not be verified. Confirm that tasks.sql has been applied and the Premium subscription is active.");$("analytics-empty").textContent="No verified analytics response is available yet.";return;}
    state.analyticsReady=true;renderPlanAccess();
    state.lastAnalytics=data||{};
    const total=Number(data?.total||0),completed=Number(data?.completed||0);
    setText("analytics-rate",`${total?Math.round(completed/total*100):0}%`);setText("analytics-month",String(data?.month_total||0));setText("analytics-average",String(data?.daily_average||0));
    setText("analytics-note","These figures are calculated from your own saved task records. They are not predictions or AI-generated scores.");
    renderAnalyticsChart(data||{});
  }
  function renderAnalyticsChart(data) {
    const points=Array.isArray(data.last_7_days)?data.last_7_days:[];
    const hasData=points.some(point=>Number(point.completed)>0);
    $("analytics-empty").hidden=hasData;
    if(!window.Chart){$("analytics-empty").hidden=false;$("analytics-empty").textContent="The chart library did not load. Your analytics figures remain available above.";return;}
    const dark=document.body.classList.contains("dark-theme");
    state.chart?.destroy();
    state.chart=new Chart($("task-analytics-chart"),{type:"bar",data:{labels:points.map(point=>new Date(`${point.date}T12:00:00`).toLocaleDateString(undefined,{weekday:"short"})),datasets:[{label:"Completed tasks",data:points.map(point=>Number(point.completed||0)),backgroundColor:dark?"#9b91ff":"#6657e8",borderRadius:6,maxBarThickness:34}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{enabled:true}},scales:{x:{grid:{display:false},ticks:{color:dark?"#a0acc0":"#778197"}},y:{beginAtZero:true,ticks:{precision:0,color:dark?"#a0acc0":"#778197"},grid:{color:dark?"#2b3648":"#e8ebf2"}}}}});
  }

  function bindEvents() {
    $("task-form").addEventListener("submit",saveTask);
    $("cancel-edit").addEventListener("click",resetForm);
    ["task-search","filter-status","filter-priority","filter-date"].forEach(id=>$(id).addEventListener(id==="task-search"?"input":"change",renderList));
    $("task-list").addEventListener("click",event=>{
      const edit=event.target.closest("[data-edit-task]"),remove=event.target.closest("[data-delete-task]");
      if(edit)editTask(edit.dataset.editTask);if(remove)deleteTask(remove.dataset.deleteTask);
    });
    $("task-list").addEventListener("change",event=>{
      const complete=event.target.closest("[data-complete-task]"),check=event.target.closest("[data-check-task]");
      if(complete)updateStatus(complete.dataset.completeTask,complete.checked?"completed":"pending");
      if(check)toggleChecklist(check.dataset.checkTask,Number(check.dataset.checkIndex),check.checked);
    });
    $("board-view").addEventListener("click",event=>{
      const button=event.target.closest("[data-board-next]");if(!button)return;
      const task=state.tasks.find(item=>item.id===button.dataset.boardNext);if(!task)return;
      updateStatus(task.id,task.status==="pending"?"in_progress":task.status==="in_progress"?"completed":"pending");
    });
    document.querySelectorAll(".task-view-tab").forEach(button=>button.addEventListener("click",()=>setView(button.dataset.view)));
    $("calendar-prev").addEventListener("click",()=>{state.month.setMonth(state.month.getMonth()-1);renderCalendar();});
    $("calendar-next").addEventListener("click",()=>{state.month.setMonth(state.month.getMonth()+1);renderCalendar();});
    $("export-tasks").addEventListener("click",()=>allowed("advanced")?exportCSV():showFeatureInfo(featureCatalog.find(item=>item.name.includes("CSV"))));
    document.querySelectorAll("[data-upgrade-feature]").forEach(button=>button.addEventListener("click",()=>{
      const required=button.dataset.upgradeFeature;
      showFeatureInfo({name:required==="premium"?"Premium tools":"Advanced task tools",plan:required,detail:"This group includes additional planning and productivity features that are not part of your current subscription."});
    }));
    $("dialog-dismiss").addEventListener("click",()=>$("feature-dialog").close());
    $("feature-dialog").addEventListener("click",event=>{if(event.target===$("feature-dialog"))$("feature-dialog").close();});
    $("extension-status").addEventListener("click",()=>{});
    $("enable-notifications").addEventListener("click",enableNotifications);
    $("coach-info").addEventListener("click",()=>showFeatureInfo(featureCatalog.find(item=>item.planned)));
  }

  async function initialize(userData) {
    if(!userData?.id||!db||state.user)return;
    state.user=userData;
    try{
      await loadEntitlements(userData);
      initTheme();initNavigation();initConnectionStatus();initDate();bindEvents();initFocus();
      await loadTasks();
      initReminderWatcher();
      if(allowed("advanced")&&!state.advancedStorageReady)alertBox("Your core Tasks workspace is ready. The Advanced task extension has not been installed in the database yet, so Advanced checklists, recurring rules, reminders and time-block details remain unavailable until tasks.sql is applied.");
      else alertBox("");
      showApp();
    }catch(error){
      console.error("LifeTrack Tasks initialisation failed:",error);
      showAppError(error.message||"LifeTrack could not load your task workspace. Refresh and try again.");
    }
  }

  document.addEventListener("lifetrack:ready",event=>initialize(event.detail));
  if(window.lifeTrackUser)initialize(window.lifeTrackUser);
})();
