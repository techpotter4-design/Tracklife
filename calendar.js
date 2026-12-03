/* LifeTrack Calendar — loader-free startup and calendar interactions */
(() => {
  "use strict";

  const TABLES = { events: "life_calendar_events", tasks: "lifetrack_tasks", subscriptions: "subscriptions" };
  const LEVEL = { standard: 1, advanced: 2, pro: 3 };
  const PLAN = { standard: "Standard", advanced: "Advanced", pro: "Pro" };
  const state = {
    db: null, user: null, plan: null, subscription: null,
    events: [], tasks: [], date: new Date(), selected: new Date(),
    view: "month", search: "", category: "all", source: "all",
    hideCompleted: true, editingId: null, bound: false, ready: false
  };
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const arr = value => Array.isArray(value) ? value : [];
  const pad = value => String(value).padStart(2, "0");
  const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
  const parseDate = value => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
  const parseLocal = value => { if (!value) return null; const [y,m,d] = value.split("-").map(Number); return new Date(y,m-1,d); };
  const fmt = (date, options={}) => date ? new Intl.DateTimeFormat(undefined,options).format(date) : "—";
  const sameDay = (a,b) => a && b && a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const text = (id,value) => { if ($(id)) $(id).textContent = value ?? ""; };

  function status(message, error=false) {
    text("connection-label", message);
    $("sync-dot")?.classList.toggle("is-error", error);
    if ($("calendar-alert")) {
      $("calendar-alert").hidden = !error;
      $("calendar-alert").textContent = error ? message : "";
    }
  }
  function toast(message) {
    const el=$("calendar-toast"); if(!el) return;
    el.textContent=message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2800);
  }
  function withTimeout(promise, ms, label) {
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label)),ms);})]).finally(()=>clearTimeout(timer));
  }
  function hasPlan(plan) { return (LEVEL[state.plan]||0)>=(LEVEL[plan]||99); }
  function requirePlan(plan,feature) {
    if(hasPlan(plan)) return true;
    toast(`${feature} requires the ${PLAN[plan]} plan.`);
    return false;
  }

  async function getUser() {
    if(window.lifeTrackUser?.id) return window.lifeTrackUser;
    const {data,error}=await withTimeout(state.db.auth.getUser(),15000,"Account verification timed out. Check your connection and refresh.");
    if(error) throw error;
    if(!data?.user?.id) throw new Error("Your session is missing. Please sign in again.");
    window.lifeTrackUser=data.user;
    return data.user;
  }
  async function getSubscription() {
    const {data,error}=await withTimeout(state.db.from(TABLES.subscriptions)
      .select("id,user_id,plan,status,starts_at,ends_at,created_at")
      .eq("user_id",state.user.id).eq("status","active")
      .order("created_at",{ascending:false}).limit(10),15000,"Subscription check timed out.");
    if(error) throw error;
    const now=Date.now();
    const active=arr(data).find(row=>{
      const start=row.starts_at?new Date(row.starts_at).getTime():0;
      const end=row.ends_at?new Date(row.ends_at).getTime():Infinity;
      return LEVEL[row.plan] && start<=now && end>now;
    });
    if(!active) throw new Error("No active subscription found. Please check your plan or contact support.");
    state.subscription=active; state.plan=active.plan;
  }
  function applyProfile() {
    const meta=state.user.user_metadata||{};
    const name=meta.full_name||meta.name||state.user.email?.split("@")[0]||"LifeTrack User";
    const initial=name.trim().charAt(0).toUpperCase()||"U";
    text("sidebar-user-name",name); text("sidebar-user-plan",PLAN[state.plan]);
    text("subscription-plan",PLAN[state.plan]); text("plan-status","ACTIVE");
    text("profile-avatar",initial); text("topbar-avatar",initial);
    text("subscription-expiry",state.subscription.ends_at?`Expires ${fmt(parseDate(state.subscription.ends_at),{day:"numeric",month:"short",year:"numeric"})}`:"Active subscription");
    text("calendar-current-plan",`${PLAN[state.plan]} subscription active`);
    text("calendar-plan-description","Your calendar features follow your active subscription.");
    const today=new Date();
    text("today-weekday",fmt(today,{weekday:"long"}).toUpperCase());
    text("today-date",fmt(today,{day:"numeric",month:"short",year:"numeric"}));
    text("today-zone",Intl.DateTimeFormat().resolvedOptions().timeZone||"Local device time");
    $$("[data-required-plan]").forEach(el=>{
      const allowed=hasPlan(el.dataset.requiredPlan==="premium"?"pro":el.dataset.requiredPlan);
      el.classList.toggle("is-locked",!allowed);
      if(el.matches("button,input,select,textarea")) el.disabled=!allowed;
      el.setAttribute("aria-disabled",String(!allowed));
    });
  }
  async function loadEvents() {
    const year=state.date.getFullYear();
    const {data,error}=await state.db.from(TABLES.events).select("*").eq("user_id",state.user.id)
      .gte("starts_at",`${year}-01-01T00:00:00`).lt("starts_at",`${year+1}-01-01T00:00:00`)
      .order("starts_at",{ascending:true});
    if(error) throw new Error(`Events: ${error.message}`);
    state.events=arr(data);
  }
  async function loadTasks() {
    const year=state.date.getFullYear();
    const {data,error}=await state.db.from(TABLES.tasks).select("*").eq("user_id",state.user.id)
      .gte("due_date",`${year}-01-01`).lt("due_date",`${year+1}-01-01`);
    if(error) { console.warn("[Calendar] Tasks unavailable:",error.message); state.tasks=[]; return; }
    state.tasks=arr(data);
  }
  async function refresh() {
    await withTimeout(Promise.all([loadEvents(),loadTasks()]),20000,"Calendar data timed out. Check your connection and refresh.");
    render(); status("Synced");
  }
  function eventDate(item) { return parseDate(item.starts_at); }
  function taskDate(item) { return parseLocal(item.due_date||item.deadline||item.target_date); }
  function allItems() {
    const events=arr(state.events).map(e=>({...e,itemType:"event",displayDate:eventDate(e)})).filter(e=>e.displayDate);
    const tasks=arr(state.tasks).map(t=>({...t,itemType:"task",displayDate:taskDate(t),title:t.title||t.name||"Task deadline"})).filter(t=>t.displayDate);
    return [...events,...tasks].filter(item=>{
      if(state.source!=="all" && state.source!==item.itemType) return false;
      if(item.itemType==="task" && state.hideCompleted && ["completed","done"].includes(String(item.status||"").toLowerCase())) return false;
      if(state.category!=="all" && item.category!==state.category) return false;
      const hay=`${item.title||""} ${item.location||""} ${item.description||""}`.toLowerCase();
      return !state.search||hay.includes(state.search);
    });
  }
  function itemsFor(date) { return allItems().filter(item=>sameDay(item.displayDate,date)).sort((a,b)=>a.displayDate-b.displayDate); }
  function renderItem(item) {
    const time=item.itemType==="event"?fmt(eventDate(item),{hour:"2-digit",minute:"2-digit"}):"Task deadline";
    return `<div class="calendar-item ${item.itemType}" ${item.itemType==="event"?`data-edit-event="${esc(item.id)}"`:""}><strong>${esc(item.title)}</strong><small>${esc(time)}</small></div>`;
  }
  function renderMonth() {
    const host=$("calendar-month-grid"); if(!host)return;
    const y=state.date.getFullYear(),m=state.date.getMonth(),first=new Date(y,m,1);
    const start=new Date(y,m,1-first.getDay());
    let html=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=>`<div class="calendar-weekday">${day}</div>`).join("");
    for(let i=0;i<42;i++){
      const d=new Date(start); d.setDate(start.getDate()+i);
      const items=itemsFor(d);
      const cls=["calendar-day-cell",d.getMonth()!==m?"other-month":"",sameDay(d,new Date())?"today":"",sameDay(d,state.selected)?"selected":""].filter(Boolean).join(" ");
      html+=`<button type="button" class="${cls}" data-select-date="${dateKey(d)}"><span class="calendar-day-number">${d.getDate()}</span><span class="calendar-day-items">${items.slice(0,3).map(item=>`<span class="calendar-event-chip ${item.itemType}">${esc(item.title)}</span>`).join("")}</span>${items.length>3?`<small>+${items.length-3} more</small>`:""}</button>`;
    }
    host.innerHTML=html;
  }
  function renderWeek() {
    const host=$("calendar-week-grid"); if(!host)return;
    const start=new Date(state.selected); start.setDate(start.getDate()-start.getDay());
    host.innerHTML=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);const items=itemsFor(d);return `<section class="calendar-week-column"><button class="calendar-week-day" data-select-date="${dateKey(d)}" type="button"><span>${fmt(d,{weekday:"short"})}</span><strong>${d.getDate()}</strong></button><div class="calendar-week-items">${items.length?items.map(renderItem).join(""):'<p class="calendar-empty-state">No items</p>'}</div></section>`}).join("");
  }
  function renderDay() {
    const host=$("calendar-day-grid"); if(!host)return;
    const items=itemsFor(state.selected); host.innerHTML=`<h3>${fmt(state.selected,{dateStyle:"full"})}</h3>${items.length?items.map(renderItem).join(""):'<div class="calendar-empty-state">Nothing scheduled for this day.</div>'}`;
  }
  function renderAgenda() {
    const host=$("calendar-agenda-list"); if(!host)return;
    const items=allItems().filter(i=>i.displayDate.getFullYear()===state.date.getFullYear()&&i.displayDate.getMonth()===state.date.getMonth());
    host.innerHTML=items.length?items.map(item=>`<div class="upcoming-row">${renderItem(item)}<small>${fmt(item.displayDate,{dateStyle:"medium"})}</small></div>`).join(""):'<div class="calendar-empty-state">No agenda items this month.</div>';
  }
  function renderSelected() {
    text("selected-day-heading",fmt(state.selected,{dateStyle:"full"}));
    const host=$("selected-day-events"); if(!host)return;
    const items=itemsFor(state.selected);
    host.innerHTML=items.length?items.map(renderItem).join(""):'<div class="calendar-empty-state">Nothing scheduled for this day.</div>';
  }
  function renderUpcoming() {
    const items=allItems().filter(i=>i.displayDate>=new Date(new Date().setHours(0,0,0,0))).sort((a,b)=>a.displayDate-b.displayDate).slice(0,6);
    text("upcoming-count",`${items.length} ITEMS`);
    $("upcoming-events").innerHTML=items.length?items.map(i=>`<div class="upcoming-row" ${i.itemType==="event"?`data-edit-event="${esc(i.id)}"`:""}><span class="upcoming-date">${fmt(i.displayDate,{day:"2-digit",month:"short"})}</span><span><strong>${esc(i.title)}</strong><small>${i.itemType==="event"?fmt(eventDate(i),{hour:"2-digit",minute:"2-digit"}):"Task deadline"}</small></span></div>`).join(""):'<div class="calendar-empty-state">No upcoming items.</div>';
  }
  function renderMetrics() {
    const y=state.date.getFullYear(),m=state.date.getMonth();
    const events=arr(state.events).filter(e=>{const d=eventDate(e);return d&&d.getFullYear()===y&&d.getMonth()===m;});
    const tasks=arr(state.tasks).filter(t=>{const d=taskDate(t);return d&&d.getFullYear()===y&&d.getMonth()===m;});
    const minutes=events.reduce((sum,e)=>{const a=eventDate(e),b=parseDate(e.ends_at);return a&&b&&b>a?sum+(b-a)/60000:sum;},0);
    text("stat-month-events",events.length);text("stat-task-count",tasks.length);text("stat-hours",(minutes/60).toFixed(1));
    if(hasPlan("pro")) {
      let clashes=0; events.forEach((a,i)=>events.slice(i+1).forEach(b=>{const as=eventDate(a),ae=parseDate(a.ends_at),bs=eventDate(b),be=parseDate(b.ends_at);if(as&&ae&&bs&&be&&as<be&&bs<ae)clashes++;}));
      text("stat-conflicts",clashes);
    } else text("stat-conflicts","Pro");
    $("time-block-summary").innerHTML=hasPlan("pro")?(events.filter(e=>e.is_time_block).map(e=>`<p>${esc(e.title)} · ${fmt(eventDate(e),{dateStyle:"medium"})}</p>`).join("")||"No saved time blocks."):"Available on Pro";
    $("reminder-summary").innerHTML=hasPlan("pro")?(events.filter(e=>e.reminder_minutes!=null).map(e=>`<p>${esc(e.title)} · ${e.reminder_minutes} min before</p>`).join("")||"No reminders saved."):"Available on Pro";
  }
  function render() {
    const view=state.view; text("calendar-heading",`${view[0].toUpperCase()+view.slice(1)} schedule`);
    let period=fmt(state.date,{month:"long",year:"numeric"});
    if(view==="day")period=fmt(state.selected,{dateStyle:"full"});
    if(view==="week"){const a=new Date(state.selected);a.setDate(a.getDate()-a.getDay());const b=new Date(a);b.setDate(b.getDate()+6);period=`${fmt(a,{day:"numeric",month:"short"})} – ${fmt(b,{day:"numeric",month:"short",year:"numeric"})}`;}
    text("calendar-period-label",period);
    $$("[data-view-panel]").forEach(el=>el.hidden=el.dataset.viewPanel!==view);
    $$("[data-calendar-view]").forEach(el=>{const active=el.dataset.calendarView===view;el.classList.toggle("active",active);el.setAttribute("aria-pressed",String(active));});
    if(view==="month")renderMonth();if(view==="week")renderWeek();if(view==="day")renderDay();if(view==="agenda")renderAgenda();
    renderSelected();renderUpcoming();renderMetrics();
  }
  function changeView(view) {
    if(!["month","week","day","agenda"].includes(view))return;
    if(["week","day"].includes(view)&&!requirePlan("advanced",`${view} view`))return;
    state.view=view;render();
  }
  function movePeriod(delta) {
    if(state.view==="day")state.selected.setDate(state.selected.getDate()+delta);
    else if(state.view==="week")state.selected.setDate(state.selected.getDate()+delta*7);
    else state.date.setMonth(state.date.getMonth()+delta);
    if(state.view!=="month"&&state.view!=="agenda")state.date=new Date(state.selected);
    else state.selected=new Date(state.date.getFullYear(),state.date.getMonth(),1);
    render();
  }
  function openDialog(id){const d=$(id);if(d&&!d.open)d.showModal();}
  function closeDialog(id){const d=$(id);if(d?.open)d.close();}
  function resetForm() {
    $("event-form").reset();state.editingId=null;text("event-dialog-title","Create an event");text("save-event","Save event");text("event-form-feedback","");
    $("event-date").value=dateKey(state.selected);$("event-start-time").value="09:00";$("event-end-time").value="10:00";$("event-id").value="";
  }
  function openEvent(record=null) {
    resetForm();
    if(record){state.editingId=record.id;text("event-dialog-title","Edit event");text("save-event","Update event");const a=eventDate(record),b=parseDate(record.ends_at);
      $("event-id").value=record.id;$("event-title").value=record.title||"";$("event-date").value=a?dateKey(a):dateKey(state.selected);
      $("event-start-time").value=a?`${pad(a.getHours())}:${pad(a.getMinutes())}`:"09:00";$("event-end-time").value=b?`${pad(b.getHours())}:${pad(b.getMinutes())}`:"10:00";
      $("event-category").value=record.category||"personal";$("event-location").value=record.location||"";$("event-description").value=record.description||"";
    }
    openDialog("event-dialog");
  }
  function dateTime(date,time){const d=parseLocal(date);if(!d)return null;const [h,m]=time.split(":").map(Number);d.setHours(h,m,0,0);return d;}
  async function saveEvent(e) {
    e.preventDefault();const start=dateTime($("event-date").value,$("event-start-time").value),end=dateTime($("event-date").value,$("event-end-time").value);
    if(!start||!end||end<=start){text("event-form-feedback","End time must be later than start time.");return;}
    const payload={user_id:state.user.id,title:$("event-title").value.trim(),description:$("event-description").value.trim()||null,category:$("event-category").value,color:"violet",starts_at:start.toISOString(),ends_at:end.toISOString(),all_day:false,location:$("event-location").value.trim()||null,recurrence_frequency:"none",recurrence_until:null,reminder_minutes:null,is_time_block:false};
    const button=$("save-event");button.disabled=true;text("save-event",state.editingId?"Updating...":"Saving...");
    try {
      let result;
      if(state.editingId)result=await state.db.from(TABLES.events).update(payload).eq("id",state.editingId).eq("user_id",state.user.id).select().single();
      else result=await state.db.from(TABLES.events).insert(payload).select().single();
      if(result.error)throw result.error;
      closeDialog("event-dialog");await refresh();toast(state.editingId?"Event updated.":"Event saved.");state.editingId=null;
    } catch(error){text("event-form-feedback",error.message||"Could not save event.");}
    finally{button.disabled=false;text("save-event",state.editingId?"Update event":"Save event");}
  }
  async function saveTimeBlock(e) {
    e.preventDefault();if(!requirePlan("pro","Time blocking"))return;
    const start=dateTime($("time-block-date").value,$("time-block-start").value),end=dateTime($("time-block-date").value,$("time-block-end").value);
    if(!start||!end||end<=start){text("time-block-feedback","End time must be later than start time.");return;}
    const payload={user_id:state.user.id,title:$("time-block-title-input").value.trim(),category:"other",color:"violet",starts_at:start.toISOString(),ends_at:end.toISOString(),all_day:false,recurrence_frequency:"none",reminder_minutes:null,is_time_block:true};
    try{const {error}=await state.db.from(TABLES.events).insert(payload);if(error)throw error;closeDialog("time-block-dialog");await refresh();toast("Time block saved.");}
    catch(error){text("time-block-feedback",error.message||"Could not save time block.");}
  }
  function exportICS() {
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//LifeTrack//Calendar//EN"];
    const clean=v=>String(v||"").replace(/\\/g,"\\\\").replace(/,/g,"\\,").replace(/;/g,"\\;").replace(/\n/g,"\\n");
    const stamp=d=>d.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
    arr(state.events).forEach(e=>{const a=eventDate(e),b=parseDate(e.ends_at);if(!a||!b)return;lines.push("BEGIN:VEVENT",`UID:${clean(e.id)}@lifetrack`,`DTSTAMP:${stamp(new Date())}`,`DTSTART:${stamp(a)}`,`DTEND:${stamp(b)}`,`SUMMARY:${clean(e.title)}`,`DESCRIPTION:${clean(e.description)}`,"END:VEVENT");});
    lines.push("END:VCALENDAR");const url=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download=`lifetrack-calendar-${dateKey(new Date())}.ics`;a.click();URL.revokeObjectURL(url);
  }
  function bind() {
    if(state.bound)return;state.bound=true;
    $("calendar-prev").addEventListener("click",()=>movePeriod(-1));$("calendar-next").addEventListener("click",()=>movePeriod(1));
    $("today-button").addEventListener("click",()=>{state.date=new Date();state.selected=new Date();render();});
    $("add-event-top").addEventListener("click",()=>openEvent());$("add-event-selected").addEventListener("click",()=>openEvent());
    $("event-form").addEventListener("submit",saveEvent);$("cancel-event").addEventListener("click",()=>closeDialog("event-dialog"));$("close-event-dialog").addEventListener("click",()=>closeDialog("event-dialog"));
    $("add-time-block").addEventListener("click",()=>{if(!requirePlan("pro","Time blocking"))return;$("time-block-form").reset();$("time-block-date").value=dateKey(state.selected);openDialog("time-block-dialog");});
    $("time-block-form").addEventListener("submit",saveTimeBlock);$("cancel-time-block").addEventListener("click",()=>closeDialog("time-block-dialog"));$("close-time-block-dialog").addEventListener("click",()=>closeDialog("time-block-dialog"));
    $("print-calendar").addEventListener("click",()=>window.print());$("export-calendar").addEventListener("click",exportICS);
    $$("[data-calendar-view]").forEach(b=>b.addEventListener("click",()=>changeView(b.dataset.calendarView)));
    ["calendar-month-grid","calendar-week-grid","calendar-day-grid"].forEach(id=>$(id).addEventListener("click",e=>{const b=e.target.closest("[data-select-date]");if(b){state.selected=parseLocal(b.dataset.selectDate);state.date=new Date(state.selected);render();}}));
    ["selected-day-events","upcoming-events","calendar-agenda-list","calendar-week-grid","calendar-day-grid"].forEach(id=>$(id).addEventListener("click",e=>{const b=e.target.closest("[data-edit-event]");if(b){const record=state.events.find(x=>String(x.id)===b.dataset.editEvent);if(record)openEvent(record);}}));
    $("calendar-search").addEventListener("input",e=>{state.search=e.target.value.toLowerCase().trim();render();});
    $("filter-category").addEventListener("change",e=>{state.category=e.target.value;render();});
    $("filter-source").addEventListener("change",e=>{state.source=e.target.value==="events"?"event":e.target.value==="tasks"?"task":"all";render();});
    $("hide-completed").addEventListener("change",e=>{state.hideCompleted=e.target.checked;render();});
    $("calendar-theme-toggle").addEventListener("click",()=>{document.body.classList.toggle("dark-mode");document.documentElement.classList.toggle("dark-mode");});
    $("menu-toggle").addEventListener("click",()=>{const open=$("sidebar").classList.toggle("open");$("sidebar-overlay").classList.toggle("active",open);$("menu-toggle").setAttribute("aria-expanded",String(open));});
    $("sidebar-overlay").addEventListener("click",()=>{$("sidebar").classList.remove("open");$("sidebar-overlay").classList.remove("active");$("menu-toggle").setAttribute("aria-expanded","false");});
    $("logout-button").addEventListener("click",async()=>{const {error}=await state.db.auth.signOut();if(error){toast(error.message);return;}location.href="auth.html";});
  }
  async function start() {
    if(state.ready)return;
    status("Connecting");
    try {
      state.db=window.lifeTrackSupabase;
      if(!state.db)throw new Error("Supabase client is missing. Check supabase.js is loaded before calendar.js.");
      status("Verifying account");state.user=await getUser();
      status("Checking subscription");await getSubscription();
      applyProfile();bind();
      status("Loading calendar");await refresh();
      state.ready=true;
    } catch(error) {
      console.error("[LifeTrack Calendar]",error);
      status(error.message||"Calendar could not be loaded. Refresh and try again.",true);
      if(/session|sign in|account/i.test(error.message||""))setTimeout(()=>{location.href="auth.html";},2500);
    }
  }
  function init() {
    if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
    document.addEventListener("lifetrack:ready",()=>{if(!state.ready)start();});
  }
  init();
})();
