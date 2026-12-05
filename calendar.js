/* LifeTrack unified calendar — Supabase-backed scheduling */
(() => {
  "use strict";

  const TABLES = { events: "life_calendar_events", tasks: "lifetrack_tasks", subscriptions: "subscriptions" };
  const RANK = { standard: 1, advanced: 2, pro: 3 };
  const PLAN_NAME = { standard: "Standard", advanced: "Advanced", pro: "Pro" };
  const state = {
    db: null, user: null, plan: "standard", subscription: null,
    events: [], tasks: [], date: new Date(), selected: new Date(),
    view: "month", search: "", category: "all", source: "all",
    hideCompleted: true, editingId: null, initialized: false, bound: false,
    notificationTimers: []
  };
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const arr = value => Array.isArray(value) ? value : [];
  const pad = value => String(value).padStart(2, "0");
  const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
  const parseLocal = value => {
    if (!value) return null;
    const [y,m,d] = value.split("-").map(Number);
    const result = new Date(y,m-1,d);
    return Number.isNaN(result.getTime()) ? null : result;
  };
  const parseDate = value => {
    if (!value) return null;
    const result = new Date(value);
    return Number.isNaN(result.getTime()) ? null : result;
  };
  const fmt = (date, options={}) => date ? new Intl.DateTimeFormat(undefined,options).format(date) : "—";
  const sameDay = (a,b) => a && b && a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const setText = (id,value) => { if ($(id)) $(id).textContent = value ?? ""; };
  const hasPlan = plan => (RANK[state.plan] || 0) >= (RANK[plan] || 99);

  function status(message, error=false) {
    setText("connection-label",message);
    $("sync-dot")?.classList.toggle("is-error",error);
    if ($("calendar-alert")) {
      $("calendar-alert").hidden = !error;
      $("calendar-alert").textContent = error ? message : "";
    }
  }
  function toast(message) {
    const el=$("calendar-toast"); if(!el)return;
    el.textContent=message;el.classList.add("show");
    clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3000);
  }
  function requirePlan(plan,feature) {
    if (hasPlan(plan)) return true;
    toast(`${feature} requires the ${PLAN_NAME[plan]} plan.`);
    return false;
  }
  function normalizePlan(value) {
    const p=String(value||"standard").toLowerCase();
    return p==="pro"||p==="premium"?"pro":p==="advanced"?"advanced":"standard";
  }
  function subscriptionValid(sub) {
    if(!sub||sub.status!=="active")return false;
    const now=Date.now();
    const start=sub.starts_at?new Date(sub.starts_at).getTime():null;
    const end=sub.ends_at?new Date(sub.ends_at).getTime():null;
    return (start===null||(Number.isFinite(start)&&start<=now))&&(end===null||(Number.isFinite(end)&&end>now));
  }

  async function getUser() {
    if(window.lifeTrackUser?.id)return window.lifeTrackUser;
    const {data,error}=await state.db.auth.getUser();
    if(error)throw error;
    if(!data?.user?.id)throw new Error("Your session is missing. Please sign in again.");
    window.lifeTrackUser=data.user;
    return data.user;
  }
  async function getSubscription() {
    const fromGuard=window.lifeTrackUser?.subscription;
    if(subscriptionValid(fromGuard)) {
      state.subscription=fromGuard;
      state.plan=normalizePlan(fromGuard.plan);
      return;
    }
    const {data,error}=await state.db.from(TABLES.subscriptions)
      .select("id,user_id,plan,status,starts_at,ends_at,created_at")
      .eq("user_id",state.user.id).eq("status","active")
      .order("created_at",{ascending:false}).limit(10);
    if(error)throw error;
    const active=arr(data).find(subscriptionValid);
    if(!active)throw new Error("No valid active subscription was found. Please renew or contact support.");
    state.subscription=active;state.plan=normalizePlan(active.plan);
  }
  function applyProfile() {
    const meta=state.user.user_metadata||{};
    const name=meta.full_name||meta.name||state.user.email?.split("@")[0]||"LifeTrack User";
    const initial=name.trim().charAt(0).toUpperCase()||"U";
    setText("sidebar-user-name",name);setText("sidebar-user-plan",`${PLAN_NAME[state.plan]} member`);
    setText("subscription-plan",PLAN_NAME[state.plan]);setText("plan-status","ACTIVE");
    setText("profile-avatar",initial);setText("topbar-avatar",initial);
    setText("subscription-expiry",state.subscription.ends_at?`Expires ${fmt(parseDate(state.subscription.ends_at),{day:"numeric",month:"short",year:"numeric"})}`:"Active subscription");
    setText("calendar-current-plan",`${PLAN_NAME[state.plan]} subscription`);
    setText("calendar-plan-description",state.plan==="standard"?"Core calendar and personal scheduling.":state.plan==="advanced"?"Advanced planning, recurring events and calendar filters.":"Full planning tools and time intelligence.");
    const now=new Date();
    setText("today-weekday",fmt(now,{weekday:"long"}).toUpperCase());
    setText("today-date",fmt(now,{day:"numeric",month:"short",year:"numeric"}));
    setText("today-zone",Intl.DateTimeFormat().resolvedOptions().timeZone||"Local device time");
    $$("[data-required-plan]").forEach(el=>{
      const required=el.dataset.requiredPlan==="premium"?"pro":el.dataset.requiredPlan;
      const allowed=hasPlan(required);
      el.classList.toggle("is-locked",!allowed);
      el.setAttribute("aria-disabled",String(!allowed));
      if(el.matches("button,input,select,textarea"))el.disabled=!allowed;
      el.querySelectorAll?.("button,input,select,textarea").forEach(control=>{control.disabled=!allowed;});
    });
  }

  async function loadEvents() {
    const {data,error}=await state.db.from(TABLES.events).select("*").eq("user_id",state.user.id)
      .order("starts_at",{ascending:true}).limit(1000);
    if(error)throw new Error(`Calendar events: ${error.message}`);
    state.events=arr(data);
  }
  async function loadTasks() {
    const year=state.date.getFullYear();
    const {data,error}=await state.db.from(TABLES.tasks).select("*").eq("user_id",state.user.id)
      .gte("due_date",`${year}-01-01`).lt("due_date",`${year+1}-01-01`);
    if(error){console.warn("[LifeTrack Calendar] Task integration unavailable:",error.message);state.tasks=[];return;}
    state.tasks=arr(data);
  }
  async function refresh() {
    await Promise.all([loadEvents(),loadTasks()]);
    render();status(navigator.onLine?"Synced":"Offline");
  }
  function eventDate(item){return parseDate(item.starts_at);}
  function taskDate(item){return parseLocal(item.due_date||item.deadline||item.target_date);}
  function expandEvents() {
    return state.events.flatMap(event=>{
      const first=eventDate(event);if(!first)return [];
      const frequency=event.recurrence_frequency||"none";
      if(frequency==="none"||!event.recurrence_until)return [{...event,itemType:"event",displayDate:first}];
      const until=parseLocal(event.recurrence_until);if(!until||until<first)return [{...event,itemType:"event",displayDate:first}];
      const originalEnd=parseDate(event.ends_at);
      const duration=originalEnd?originalEnd.getTime()-first.getTime():0;
      const occurrences=[];let cursor=new Date(first);let count=0;
      while(cursor<=until&&count++<370) {
        const start=new Date(cursor);const end=new Date(start.getTime()+duration);
        occurrences.push({...event,itemType:"event",displayDate:start,starts_at:start.toISOString(),ends_at:end.toISOString()});
        if(frequency==="daily")cursor.setDate(cursor.getDate()+1);
        else if(frequency==="weekly")cursor.setDate(cursor.getDate()+7);
        else if(frequency==="monthly"){
          const day=cursor.getDate();cursor.setDate(1);cursor.setMonth(cursor.getMonth()+1);
          cursor.setDate(Math.min(day,new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate()));
        } else break;
      }
      return occurrences;
    });
  }
  function allItems() {
    const events=expandEvents();
    const tasks=state.tasks.map(task=>({...task,itemType:"task",displayDate:taskDate(task),title:task.title||task.name||"Task deadline"})).filter(task=>task.displayDate);
    return [...events,...tasks].filter(item=>{
      if(!item.displayDate)return false;
      if(state.source!=="all"&&state.source!==item.itemType)return false;
      if(item.itemType==="task"&&state.hideCompleted&&["completed","done"].includes(String(item.status||"").toLowerCase()))return false;
      if(state.category!=="all"&&String(item.category||"").toLowerCase()!==state.category)return false;
      const hay=`${item.title||""} ${item.location||""} ${item.description||""}`.toLowerCase();
      return !state.search||hay.includes(state.search);
    });
  }
  function itemsFor(date){return allItems().filter(item=>sameDay(item.displayDate,date)).sort((a,b)=>a.displayDate-b.displayDate);}
  function renderItem(item) {
    const isEvent=item.itemType==="event";
    const time=isEvent?(item.all_day?"All day":fmt(eventDate(item),{hour:"2-digit",minute:"2-digit"})):"Task deadline";
    const editable=isEvent?`data-edit-event="${esc(item.id)}"`:"";
    return `<div class="calendar-item ${item.itemType}" ${editable}><strong>${esc(item.title)}</strong><small>${esc(time)}</small></div>`;
  }
  function renderMonth() {
    const host=$("calendar-month-grid");if(!host)return;
    const y=state.date.getFullYear(),m=state.date.getMonth(),first=new Date(y,m,1);
    const start=new Date(y,m,1-first.getDay());
    let html=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=>`<div class="calendar-weekday">${day}</div>`).join("");
    for(let i=0;i<42;i++){
      const d=new Date(start);d.setDate(start.getDate()+i);
      const items=itemsFor(d);
      const cls=["calendar-day-cell",d.getMonth()!==m?"other-month":"",sameDay(d,new Date())?"today":"",sameDay(d,state.selected)?"selected":""].filter(Boolean).join(" ");
      html+=`<button type="button" class="${cls}" data-select-date="${dateKey(d)}"><span class="calendar-day-number">${d.getDate()}</span><span class="calendar-day-items">${items.slice(0,3).map(item=>`<span class="calendar-event-chip ${item.itemType}">${esc(item.title)}</span>`).join("")}</span>${items.length>3?`<small>+${items.length-3} more</small>`:""}</button>`;
    }
    host.innerHTML=html;
  }
  function renderWeek() {
    const host=$("calendar-week-grid");if(!host)return;
    const start=new Date(state.selected);start.setDate(start.getDate()-start.getDay());
    host.innerHTML=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);const items=itemsFor(d);return `<section class="calendar-week-column"><button class="calendar-week-day" data-select-date="${dateKey(d)}" type="button"><span>${fmt(d,{weekday:"short"})}</span><strong>${d.getDate()}</strong></button><div class="calendar-week-items">${items.length?items.map(renderItem).join(""):'<p class="calendar-empty-state">No items</p>'}</div></section>`;}).join("");
  }
  function renderDay() {
    const host=$("calendar-day-grid");if(!host)return;
    const items=itemsFor(state.selected);host.innerHTML=`<h3>${fmt(state.selected,{dateStyle:"full"})}</h3>${items.length?items.map(renderItem).join(""):'<div class="calendar-empty-state">Nothing scheduled for this day.</div>'}`;
  }
  function renderAgenda() {
    const host=$("calendar-agenda-list");if(!host)return;
    const items=allItems().filter(item=>item.displayDate.getFullYear()===state.date.getFullYear()&&item.displayDate.getMonth()===state.date.getMonth());
    host.innerHTML=items.length?items.map(item=>`<div class="upcoming-row">${renderItem(item)}<small>${fmt(item.displayDate,{dateStyle:"medium"})}</small></div>`).join(""):'<div class="calendar-empty-state">No agenda items this month.</div>';
  }
  function renderSelected() {
    setText("selected-day-heading",fmt(state.selected,{dateStyle:"full"}));
    const host=$("selected-day-events");if(!host)return;
    const items=itemsFor(state.selected);
    host.innerHTML=items.length?items.map(renderItem).join(""):'<div class="calendar-empty-state">Nothing scheduled for this day.</div>';
  }
  function renderUpcoming() {
    const today=new Date();today.setHours(0,0,0,0);
    const items=allItems().filter(item=>item.displayDate>=today).sort((a,b)=>a.displayDate-b.displayDate).slice(0,6);
    setText("upcoming-count",`${items.length} ITEMS`);
    $("upcoming-events").innerHTML=items.length?items.map(item=>`<div class="upcoming-row"><span class="upcoming-date">${fmt(item.displayDate,{day:"2-digit",month:"short"})}</span><span><strong>${esc(item.title)}</strong><small>${item.itemType==="event"?(item.all_day?"All day":fmt(eventDate(item),{hour:"2-digit",minute:"2-digit"})):"Task deadline"}</small></span></div>`).join(""):'<div class="calendar-empty-state">No upcoming items.</div>';
  }
  function renderMetrics() {
    const y=state.date.getFullYear(),m=state.date.getMonth();
    const events=allItems().filter(item=>item.itemType==="event"&&item.displayDate.getFullYear()===y&&item.displayDate.getMonth()===m);
    const tasks=state.tasks.filter(task=>{const d=taskDate(task);return d&&d.getFullYear()===y&&d.getMonth()===m;});
    const minutes=events.reduce((sum,event)=>{const start=eventDate(event),end=parseDate(event.ends_at);return start&&end&&end>start?sum+(end-start)/60000:sum;},0);
    setText("stat-month-events",events.length);setText("stat-task-count",tasks.length);setText("stat-hours",(minutes/60).toFixed(1));
    if(hasPlan("pro")) {
      let clashes=0;
      events.forEach((a,i)=>events.slice(i+1).forEach(b=>{const as=eventDate(a),ae=parseDate(a.ends_at),bs=eventDate(b),be=parseDate(b.ends_at);if(as&&ae&&bs&&be&&as<be&&bs<ae)clashes++;}));
      setText("stat-conflicts",clashes);
    } else setText("stat-conflicts","Pro");
    $("time-block-summary").innerHTML=hasPlan("pro")?(events.filter(event=>event.is_time_block).map(event=>`<p>${esc(event.title)} · ${fmt(eventDate(event),{dateStyle:"medium"})}</p>`).join("")||"No saved time blocks."):"Available on Pro";
    const reminders=state.events.filter(event=>event.reminder_minutes!=null);
    $("reminder-summary").textContent=reminders.length?`${reminders.length} event reminder(s) saved.`:"No reminders scheduled.";
  }
  function render() {
    setText("calendar-heading",`${state.view[0].toUpperCase()+state.view.slice(1)} schedule`);
    let period=fmt(state.date,{month:"long",year:"numeric"});
    if(state.view==="day")period=fmt(state.selected,{dateStyle:"full"});
    if(state.view==="week"){const a=new Date(state.selected);a.setDate(a.getDate()-a.getDay());const b=new Date(a);b.setDate(b.getDate()+6);period=`${fmt(a,{day:"numeric",month:"short"})} – ${fmt(b,{day:"numeric",month:"short",year:"numeric"})}`;}
    setText("calendar-period-label",period);
    $$("[data-view-panel]").forEach(el=>el.hidden=el.dataset.viewPanel!==state.view);
    $$("[data-calendar-view]").forEach(el=>{const active=el.dataset.calendarView===state.view;el.classList.toggle("active",active);el.setAttribute("aria-pressed",String(active));});
    if(state.view==="month")renderMonth();if(state.view==="week")renderWeek();if(state.view==="day")renderDay();if(state.view==="agenda")renderAgenda();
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
    if(state.view==="day"||state.view==="week")state.date=new Date(state.selected);
    else state.selected=new Date(state.date.getFullYear(),state.date.getMonth(),1);
    render();
  }
  function openDialog(id){const dialog=$(id);if(dialog&&!dialog.open)dialog.showModal();}
  function closeDialog(id){const dialog=$(id);if(dialog?.open)dialog.close();}
  function resetEventForm() {
    $("event-form").reset();state.editingId=null;
    setText("event-dialog-title","Create an event");setText("save-event","Save event");setText("event-form-feedback","");
    $("event-date").value=dateKey(state.selected);$("event-start-time").value="09:00";$("event-end-time").value="10:00";
    $("event-all-day").checked=false;$("event-start-time").disabled=false;$("event-end-time").disabled=false;
    $("event-recurrence").value="none";$("event-repeat-until").value="";$("event-reminder").value="";
    $("delete-event").hidden=true;
  }
  function openEvent(record=null) {
    resetEventForm();
    if(record) {
      state.editingId=record.id;setText("event-dialog-title","Edit event");setText("save-event","Update event");
      const start=eventDate(record),end=parseDate(record.ends_at);
      $("event-id").value=record.id;$("event-title").value=record.title||"";$("event-date").value=start?dateKey(start):dateKey(state.selected);
      $("event-start-time").value=start?`${pad(start.getHours())}:${pad(start.getMinutes())}`:"09:00";
      $("event-end-time").value=end?`${pad(end.getHours())}:${pad(end.getMinutes())}`:"10:00";
      $("event-category").value=record.category||"personal";$("event-location").value=record.location||"";$("event-description").value=record.description||"";
      $("event-all-day").checked=Boolean(record.all_day);$("event-start-time").disabled=Boolean(record.all_day);$("event-end-time").disabled=Boolean(record.all_day);
      $("event-recurrence").value=record.recurrence_frequency||"none";$("event-repeat-until").value=record.recurrence_until||"";
      $("event-reminder").value=record.reminder_minutes==null?"":String(record.reminder_minutes);$("delete-event").hidden=false;
    }
    openDialog("event-dialog");
  }
  function dateTime(date,time) {
    const d=parseLocal(date);if(!d)return null;
    const [hours,minutes]=time.split(":").map(Number);d.setHours(hours,minutes,0,0);return d;
  }
  async function saveEvent(event) {
    event.preventDefault();
    const allDay=$("event-all-day").checked;
    const start=allDay?parseLocal($("event-date").value):dateTime($("event-date").value,$("event-start-time").value);
    const end=allDay?new Date(parseLocal($("event-date").value)?.getTime()+86400000):dateTime($("event-date").value,$("event-end-time").value);
    const recurrence=$("event-recurrence").value,repeatUntil=$("event-repeat-until").value||null;
    const reminder=$("event-reminder").value===""?null:Number($("event-reminder").value);
    if(!start||!end||end<=start){setText("event-form-feedback","End time must be later than start time.");return;}
    if(recurrence!=="none"&&!repeatUntil){setText("event-form-feedback","Choose an end date for this repeating event.");return;}
    if(repeatUntil&&parseLocal(repeatUntil)<start){setText("event-form-feedback","Repeat-until date cannot be before the event date.");return;}
    if(recurrence!=="none"&&!requirePlan("advanced","Recurring events"))return;
    if(reminder!==null&&!requirePlan("advanced","Event reminders"))return;
    const payload={user_id:state.user.id,title:$("event-title").value.trim(),description:$("event-description").value.trim()||null,category:$("event-category").value,color:"violet",starts_at:start.toISOString(),ends_at:end.toISOString(),all_day:allDay,location:$("event-location").value.trim()||null,recurrence_frequency:recurrence,recurrence_until:recurrence==="none"?null:repeatUntil,reminder_minutes:reminder,is_time_block:false};
    const button=$("save-event");button.disabled=true;setText("save-event",state.editingId?"Updating...":"Saving...");
    try {
      let result;
      if(state.editingId)result=await state.db.from(TABLES.events).update(payload).eq("id",state.editingId).eq("user_id",state.user.id).select().single();
      else result=await state.db.from(TABLES.events).insert(payload).select().single();
      if(result.error)throw result.error;
      closeDialog("event-dialog");state.editingId=null;await refresh();toast("Event saved.");
    } catch(error){setText("event-form-feedback",error.message||"Could not save event.");}
    finally{button.disabled=false;setText("save-event","Save event");}
  }
  async function deleteEvent() {
    if(!state.editingId||!window.confirm("Delete this event and its entire repeating series?"))return;
    try {
      const {error}=await state.db.from(TABLES.events).delete().eq("id",state.editingId).eq("user_id",state.user.id);
      if(error)throw error;
      closeDialog("event-dialog");state.editingId=null;await refresh();toast("Event deleted.");
    } catch(error){setText("event-form-feedback",error.message||"Could not delete event.");}
  }
  async function saveTimeBlock(event) {
    event.preventDefault();if(!requirePlan("pro","Time blocking"))return;
    const start=dateTime($("time-block-date").value,$("time-block-start").value),end=dateTime($("time-block-date").value,$("time-block-end").value);
    if(!start||!end||end<=start){setText("time-block-feedback","End time must be later than start time.");return;}
    const payload={user_id:state.user.id,title:$("time-block-title-input").value.trim(),category:"other",color:"violet",starts_at:start.toISOString(),ends_at:end.toISOString(),all_day:false,recurrence_frequency:"none",recurrence_until:null,reminder_minutes:null,is_time_block:true};
    try {const {error}=await state.db.from(TABLES.events).insert(payload);if(error)throw error;closeDialog("time-block-dialog");await refresh();toast("Time block saved.");}
    catch(error){setText("time-block-feedback",error.message||"Could not save time block.");}
  }
  async function enableBrowserReminders() {
    if(!("Notification" in window)){toast("This browser does not support notifications.");return;}
    const permission=await Notification.requestPermission();
    if(permission!=="granted"){toast("Notification permission was not granted.");return;}
    state.notificationTimers.forEach(timer=>clearTimeout(timer));state.notificationTimers=[];
    const now=Date.now();
    state.events.forEach(event=>{
      if(event.reminder_minutes==null)return;
      const start=eventDate(event);if(!start)return;
      const fireAt=start.getTime()-Number(event.reminder_minutes)*60000,delay=fireAt-now;
      if(delay<0||delay>2147480000)return;
      state.notificationTimers.push(setTimeout(()=>new Notification("LifeTrack reminder",{body:event.title||"Upcoming event"}),delay));
    });
    toast("Browser reminders enabled while this page remains open.");
  }
  function exportICS() {
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//LifeTrack//Calendar//EN"];
    const clean=value=>String(value||"").replace(/\\/g,"\\\\").replace(/,/g,"\\,").replace(/;/g,"\\;").replace(/\n/g,"\\n");
    const stamp=date=>date.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
    state.events.forEach(event=>{
      const start=eventDate(event),end=parseDate(event.ends_at);if(!start||!end)return;
      lines.push("BEGIN:VEVENT",`UID:${clean(event.id)}@lifetrack`,`DTSTAMP:${stamp(new Date())}`,`DTSTART:${stamp(start)}`,`DTEND:${stamp(end)}`,`SUMMARY:${clean(event.title)}`,`DESCRIPTION:${clean(event.description)}`,"END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    const url=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=`lifetrack-calendar-${dateKey(new Date())}.ics`;link.click();URL.revokeObjectURL(url);
  }
  function bind() {
    if(state.bound)return;state.bound=true;
    $("calendar-prev").addEventListener("click",()=>movePeriod(-1));$("calendar-next").addEventListener("click",()=>movePeriod(1));
    $("today-button").addEventListener("click",()=>{state.date=new Date();state.selected=new Date();render();});
    $("add-event-top").addEventListener("click",()=>{resetEventForm();openDialog("event-dialog");});
    $("add-event-selected").addEventListener("click",()=>{resetEventForm();openDialog("event-dialog");});
    $("event-form").addEventListener("submit",saveEvent);$("delete-event").addEventListener("click",deleteEvent);
    $("cancel-event").addEventListener("click",()=>closeDialog("event-dialog"));$("close-event-dialog").addEventListener("click",()=>closeDialog("event-dialog"));
    $("event-all-day").addEventListener("change",event=>{$("event-start-time").disabled=event.target.checked;$("event-end-time").disabled=event.target.checked;});
    $("add-time-block").addEventListener("click",()=>{if(!requirePlan("pro","Time blocking"))return;$("time-block-form").reset();$("time-block-date").value=dateKey(state.selected);openDialog("time-block-dialog");});
    $("time-block-form").addEventListener("submit",saveTimeBlock);$("cancel-time-block").addEventListener("click",()=>closeDialog("time-block-dialog"));$("close-time-block-dialog").addEventListener("click",()=>closeDialog("time-block-dialog"));
    $("enable-calendar-notifications").addEventListener("click",enableBrowserReminders);
    $("print-calendar").addEventListener("click",()=>window.print());$("export-calendar").addEventListener("click",exportICS);
    $$("[data-calendar-view]").forEach(button=>button.addEventListener("click",()=>changeView(button.dataset.calendarView)));
    ["calendar-month-grid","calendar-week-grid","calendar-day-grid"].forEach(id=>$(id).addEventListener("click",event=>{
      const button=event.target.closest("[data-select-date]");if(button){state.selected=parseLocal(button.dataset.selectDate);state.date=new Date(state.selected);render();}
      const edit=event.target.closest("[data-edit-event]");if(edit){const record=state.events.find(item=>String(item.id)===edit.dataset.editEvent);if(record)openEvent(record);}
    }));
    ["selected-day-events","upcoming-events","calendar-agenda-list","calendar-week-grid","calendar-day-grid"].forEach(id=>$(id).addEventListener("click",event=>{
      const edit=event.target.closest("[data-edit-event]");if(edit){const record=state.events.find(item=>String(item.id)===edit.dataset.editEvent);if(record)openEvent(record);}
    }));
    $("calendar-search").addEventListener("input",event=>{state.search=event.target.value.toLowerCase().trim();render();});
    $("filter-category").addEventListener("change",event=>{state.category=event.target.value;render();});
    $("filter-source").addEventListener("change",event=>{state.source=event.target.value==="events"?"event":event.target.value==="tasks"?"task":"all";render();});
    $("hide-completed").addEventListener("change",event=>{state.hideCompleted=event.target.checked;render();});
    $("calendar-theme-toggle").addEventListener("click",()=>{
      const dark=!document.body.classList.contains("dark-mode");
      document.body.classList.toggle("dark-mode",dark);document.documentElement.classList.toggle("dark-mode",dark);
      try{localStorage.setItem("lifetrack-theme",dark?"dark":"light");}catch(_){}
    });
    $("menu-toggle").addEventListener("click",()=>{
      const open=$("sidebar").classList.toggle("open");$("sidebar-overlay").classList.toggle("active",open);
      $("menu-toggle").setAttribute("aria-expanded",String(open));
    });
    $("sidebar-overlay").addEventListener("click",()=>{$("sidebar").classList.remove("open");$("sidebar-overlay").classList.remove("active");$("menu-toggle").setAttribute("aria-expanded","false");});
    $("logout-button").addEventListener("click",async()=>{
      const {error}=await state.db.auth.signOut();if(error){toast(error.message);return;}window.location.href="auth.html";
    });
  }
  async function start() {
    if(state.initialized)return;
    try {
      state.db=window.lifeTrackSupabase;
      if(!state.db)throw new Error("Supabase client is missing. Ensure supabase.js loads before calendar.js.");
      status("Verifying account");state.user=await getUser();
      status("Checking subscription");await getSubscription();
      applyProfile();bind();
      status("Loading calendar");await refresh();
      state.initialized=true;
    } catch(error) {
      console.error("[LifeTrack Calendar]",error);status(error.message||"Calendar could not be loaded.",true);
      if(/session|sign in|account/i.test(error.message||""))setTimeout(()=>{window.location.href="auth.html";},2500);
    }
  }
  function init() {
    try{const dark=localStorage.getItem("lifetrack-theme")==="dark";document.body.classList.toggle("dark-mode",dark);document.documentElement.classList.toggle("dark-mode",dark);}catch(_){}
    if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
    document.addEventListener("lifetrack:ready",()=>{if(!state.initialized)start();});
    window.addEventListener("online",()=>{if(state.user)refresh().catch(error=>status(error.message,true));});
    window.addEventListener("offline",()=>status("Offline",true));
  }
  init();
})();
