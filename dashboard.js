/* LifeTrack customer dashboard v2
   Uses only verified existing tables. No database writes. */
(() => {
  "use strict";

  const supabase = window.lifeTrackSupabase;
  const $ = (id) => document.getElementById(id);
  let user = null;
  let chart = null;
  let notificationRows = [];

  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  const safeDate = (value, options = { day: "numeric", month: "short" }) => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-KE", options);
  };
  const dateKey = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const planName = (plan) => {
    const p = String(plan || "standard").toLowerCase();
    return p === "pro" || p === "premium" ? "Premium" : p.charAt(0).toUpperCase() + p.slice(1);
  };
  const initials = (name) => (String(name || "U").trim().split(/\s+/).map(x => x[0]).slice(0,2).join("").toUpperCase() || "U");

  function applyTheme(theme) {
    const dark = theme === "dark";
    document.body.classList.toggle("dark-theme", dark);
    localStorage.setItem("lifetrack-theme", dark ? "dark" : "light");
    document.querySelectorAll(".theme-icon").forEach(el => el.textContent = dark ? "☀" : "◐");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? "#101521" : "#f4f6fb";
    if (chart) updateChartTheme();
  }
  function initTheme() {
    applyTheme(localStorage.getItem("lifetrack-theme") || "light");
    document.querySelectorAll(".theme-toggle").forEach(btn => {
      btn.addEventListener("click", () => applyTheme(document.body.classList.contains("dark-theme") ? "light" : "dark"));
    });
  }
  function updateChartTheme() {
    if (!chart) return;
    const dark = document.body.classList.contains("dark-theme");
    chart.options.scales.x.ticks.color = dark ? "#9eabc0" : "#8993a6";
    chart.options.scales.y.ticks.color = dark ? "#9eabc0" : "#8993a6";
    chart.options.scales.x.grid.color = dark ? "#2b3648" : "#edf0f5";
    chart.options.scales.y.grid.color = dark ? "#2b3648" : "#edf0f5";
    chart.update("none");
  }
  function initNavigation() {
    const sidebar = $("sidebar");
    const overlay = $("sidebar-overlay");
    const close = () => { sidebar?.classList.remove("open"); overlay?.classList.remove("show"); };
    $("menu-toggle")?.addEventListener("click", () => {
      sidebar?.classList.toggle("open");
      overlay?.classList.toggle("show");
    });
    overlay?.addEventListener("click", close);
    document.querySelectorAll(".nav-link").forEach(link => {
      if (link.getAttribute("href")?.startsWith("#")) {
        link.addEventListener("click", close);
      }
    });
  }
  function initConnectionStatus() {
    const update = () => {
      const online = navigator.onLine;
      setText("connection-label", online ? "Online" : "Offline");
      const dot = document.querySelector(".sync-dot");
      if (dot) dot.style.background = online ? "#22b987" : "#d99b38";
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    update();
  }
  function showApp() {
    $("app-loading")?.remove();
    $("app-container")?.classList.add("ready");
  }
  function initDate() {
    const now = new Date();
    const hour = now.getHours();
    setText("greeting-period", hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening");
    setText("current-day", now.toLocaleDateString("en-KE", { weekday: "long" }).toUpperCase());
    setText("current-date", now.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }));
    setText("footer-year", `© ${now.getFullYear()} Potter Tech Creation`);
  }
  function initProfile(userData) {
    const subscription = userData.subscription || {};
    const profileQuery = supabase.from("profiles").select("username,email").eq("id", userData.id).maybeSingle();
    return profileQuery.then(({ data, error }) => {
      if (error) throw error;
      const display = data?.username || userData.email?.split("@")[0] || "there";
      setText("welcome-user-name", display);
      setText("sidebar-user-name", display);
      setText("profile-avatar", initials(display));
      setText("topbar-avatar", initials(display));
      const plan = planName(subscription.plan || userData.plan);
      setText("sidebar-user-plan", `${plan} member`);
      setText("subscription-plan", plan);
      const expiry = subscription.ends_at;
      setText("subscription-expiry", expiry ? `Renews / expires ${safeDate(expiry, {day:"numeric",month:"short",year:"numeric"})}` : "Subscription active");
      if (expiry && new Date(expiry).getTime() < Date.now()) setText("plan-status", "CHECK PLAN");
    });
  }
  function setProgress(id, value) {
    const el = $(id);
    if (el) el.style.width = `${Math.max(0, Math.min(100, value))}%`;
  }
  function renderTasks(tasks) {
    const today = dateKey(new Date());
    const todays = tasks.filter(t => t.task_date === today);
    const completed = todays.filter(t => t.status === "completed").length;
    setText("tasks-completed", `${completed}`);
    setText("tasks-total", `${todays.length}`);
    setText("tasks-footnote", todays.length ? `${Math.round(completed / todays.length * 100)}% completed today` : "No tasks scheduled today");
    setProgress("tasks-progress", todays.length ? completed / todays.length * 100 : 0);

    const pending = tasks.filter(t => t.status !== "completed")
      .sort((a,b) => {
        const da = a.task_date || "9999-12-31", db = b.task_date || "9999-12-31";
        return da.localeCompare(db) || ({high:0,medium:1,low:2}[a.priority] ?? 3) - ({high:0,medium:1,low:2}[b.priority] ?? 3);
      }).slice(0,4);
    const host = $("task-preview-list");
    if (!host) return;
    if (!pending.length) {
      host.innerHTML = `<div class="empty-state">${tasks.length ? "All recorded tasks are complete. Nice work." : "No task records yet. Add your first task in the task planner."}</div>`;
      return;
    }
    host.innerHTML = pending.map(t => `
      <div class="task-row">
        <span class="task-mark">${t.status === "in_progress" ? "◷" : "○"}</span>
        <div class="task-row-copy"><strong>${escapeHtml(t.title || "Untitled task")}</strong><small>${t.task_date ? `Due ${safeDate(t.task_date)}` : "No date set"}${t.due_time ? ` · ${escapeHtml(t.due_time.slice(0,5))}` : ""}</small></div>
        <span class="priority-pill ${escapeAttr(t.priority || "")}">${escapeHtml(t.priority || "normal")}</span>
      </div>`).join("");
  }
  function renderHabits(habits, logs) {
    const active = habits.filter(h => h.status === "active");
    const today = dateKey(new Date());
    const loggedIds = new Set(logs.filter(l => l.log_date === today && l.status === "completed").map(l => l.habit_id));
    const done = active.filter(h => loggedIds.has(h.id)).length;
    setText("habits-completed", `${done}`);
    setText("habits-total", `${active.length}`);
    setText("habits-footnote", active.length ? `${Math.round(done / active.length * 100)}% completed today` : "No active habits yet");
    setProgress("habits-progress", active.length ? done / active.length * 100 : 0);
  }
  function renderGoals(goals) {
    const active = goals.filter(g => g.status === "active");
    setText("active-goals", `${active.length}`);
    setText("goals-footnote", goals.length ? `${goals.filter(g => g.status === "completed").length} completed overall` : "No saved goals yet");
    const host = $("goals-preview");
    if (!host) return;
    if (!active.length) {
      host.innerHTML = `<div class="empty-state">${goals.length ? "No active goals right now." : "Your goals table is ready, but the dedicated Goals page is still being built. No goal figures are being invented."}</div>`;
      return;
    }
    host.innerHTML = active.slice(0,3).map(g => {
      const progress = Math.max(0, Math.min(100, Number(g.progress_percent) || 0));
      return `<article class="goal-card"><strong>${escapeHtml(g.title)}</strong><p>${g.due_date ? `Target ${safeDate(g.due_date)}` : "No target date set"}</p><div class="goal-progress"><span style="width:${progress}%"></span></div><div class="goal-meta"><span>Progress</span><b>${Math.round(progress)}%</b></div></article>`;
    }).join("");
  }
  function renderNotifications(rows) {
    const unread = rows.filter(n => !n.read_at).length;
    setText("unread-notifications", `${unread}`);
    setText("notification-count", unread > 99 ? "99+" : `${unread}`);
    document.querySelector("#notification-dot")?.classList.toggle("show", unread > 0);
  }
  function buildChart(tasks, logs) {
    const canvas = $("activity-chart");
    if (!canvas || !window.Chart) {
      $("chart-empty").style.display = "flex";
      setText("chart-empty", "Chart library unavailable. Your activity records are still loading normally.");
      return;
    }
    const days = [];
    const taskCounts = [];
    const habitCounts = [];
    const today = startOfDay(new Date());
    for (let i = 6; i >= 0; i--) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      const key = dateKey(day);
      days.push(day.toLocaleDateString("en-KE", {weekday:"short"}));
      taskCounts.push(tasks.filter(t => t.status === "completed" && t.completed_at && dateKey(new Date(t.completed_at)) === key).length);
      habitCounts.push(logs.filter(l => l.status === "completed" && l.log_date === key).length);
    }
    const hasData = taskCounts.some(Boolean) || habitCounts.some(Boolean);
    $("chart-empty").style.display = hasData ? "none" : "flex";
    chart?.destroy();
    chart = new Chart(canvas, {
      type:"line",
      data:{labels:days,datasets:[
        {label:"Tasks completed",data:taskCounts,borderColor:"#7568e8",backgroundColor:"#7568e81c",fill:true,tension:.38,borderWidth:2.5,pointRadius:3,pointHoverRadius:5},
        {label:"Habits logged",data:habitCounts,borderColor:"#20a783",backgroundColor:"#20a78314",fill:true,tension:.38,borderWidth:2.5,pointRadius:3,pointHoverRadius:5}
      ]},
      options:{responsive:true,maintainAspectRatio:false,interaction:{mode:"index",intersect:false},plugins:{legend:{display:false},tooltip:{backgroundColor:"#171d31",padding:10,titleFont:{size:10},bodyFont:{size:10},cornerRadius:8}},scales:{x:{grid:{display:false},ticks:{color:"#8993a6",font:{size:9}}},y:{beginAtZero:true,ticks:{precision:0,color:"#8993a6",font:{size:9}},grid:{color:"#edf0f5"},border:{display:false}}}}
    });
    updateChartTheme();
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function escapeAttr(value) { return escapeHtml(value).replace(/`/g,"&#96;"); }

  async function loadDashboardData() {
    const uid = user.id;
    const today = dateKey(new Date());
    const weekStart = new Date(); weekStart.setDate(weekStart.getDate()-6);
    const weekKey = dateKey(weekStart);

    const [tasksRes, habitsRes, logsRes, goalsRes, notificationsRes] = await Promise.all([
      supabase.from("lifetrack_tasks").select("id,title,task_date,due_time,priority,status,completed_at,created_at").eq("user_id",uid).order("updated_at",{ascending:false}).limit(500),
      supabase.from("habits").select("id,name,status,frequency").eq("user_id",uid).eq("status","active").limit(200),
      supabase.from("habit_logs").select("id,habit_id,log_date,status,created_at").eq("user_id",uid).gte("log_date",weekKey).limit(500),
      supabase.from("goals").select("id,title,status,progress_percent,due_date,updated_at").eq("user_id",uid).limit(200),
      supabase.from("notification_recipients").select("id,read_at,created_at,notification:notifications!notification_recipients_notification_id_fkey(id,title,message,category,is_urgent,created_at,sent_at)").eq("user_id",uid).order("created_at",{ascending:false}).limit(100)
    ]);
    const errors = [tasksRes,habitsRes,logsRes,goalsRes,notificationsRes].filter(r => r.error);
    if (errors.length) console.warn("Some dashboard data sources could not be loaded:", errors.map(x=>x.error.message));
    const tasks = tasksRes.data || [];
    const habits = habitsRes.data || [];
    const logs = logsRes.data || [];
    const goals = goalsRes.data || [];
    notificationRows = (notificationsRes.data || []).filter(row => row.notification).map(row => ({...row,...row.notification}));
    renderTasks(tasks);
    renderHabits(habits,logs);
    renderGoals(goals);
    renderNotifications(notificationRows);
    buildChart(tasks,logs);
    if (errors.length) setText("data-note","Some sections could not be refreshed. Check your connection or account permissions; unavailable figures are not estimated.");
    else setText("data-note","Figures are read from your own saved LifeTrack records. No placeholder balances or invented progress are displayed.");
  }
  async function initialize(userData) {
    if (!userData || !userData.id || !supabase || window.__lifeTrackDashboardStarted) return;
    window.__lifeTrackDashboardStarted = true;
    user = userData;
    try {
      initTheme();
      initNavigation();
      initConnectionStatus();
      initDate();
      await initProfile(userData);
      await loadDashboardData();
      showApp();
    } catch (error) {
      console.error("LifeTrack dashboard initialisation:", error);
      setText("data-note","We could not load all account information. Refresh the page and try again.");
      showApp();
    }
  }
  document.addEventListener("lifetrack:ready", event => initialize(event.detail));
  if (window.lifeTrackUser) initialize(window.lifeTrackUser);
})();
