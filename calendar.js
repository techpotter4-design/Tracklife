(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const db = window.lifeTrackSupabase;
  const TABLE = "life_calendar_events";
  const state = {
    user: null, plan: "standard", events: [], tasks: [], view: "month",
    cursor: new Date(), selected: new Date(), chart: null, busy: false, premiumInsightsVerified: false,
    remindersSeen: new Set(), reminderTimer: null, currentPeriodStart: null
  };
  const categoryNames = {personal:"Personal",work:"Work",study:"Study",health:"Health",family:"Family",finance:"Finance",travel:"Travel",other:"Other"};
  const tierRank = {standard:1,advanced:2,pro:3,premium:3};
  const planName = (p) => p === "pro" || p === "premium" ? "Premium" : p === "advanced" ? "Advanced" : "Standard";
  const allowed = (required) => (tierRank[state.plan] || 1) >= (tierRank[required] || 1);
  const pad = (n) => String(n).padStart(2,"0");
  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const startOfDay = (d) => new Date(d.getFullYear(),d.getMonth(),d.getDate());
  const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
  const startOfWeek = (d) => { const x=startOfDay(d); x.setDate(x.getDate()-(x.getDay()+6)%7); return x; };
  const endOfMonth = (d) => new Date(d.getFullYear(),d.getMonth()+1,0);
  const sameDay = (a,b) => dateKey(a)===dateKey(b);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const fromInput = (v) => new Date(v);
  const fmtTime = (v, allDay=false) => allDay ? "All day" : new Date(v).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
  const fmtDate = (d, opts={weekday:"short",month:"short",day:"numeric"}) => new Date(d).toLocaleDateString(undefined,opts);
  const monthLabel = (d) => d.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const durationHours = (a,b) => Math.max(0,(new Date(b)-new Date(a))/3600000);
  const eventStart = (item) => new Date(item.starts_at);
  const eventEnd = (item) => new Date(item.ends_at);
  const toast = (message) => { const el=$("calendar-toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3200); };
  const alertBox = (message,type="") => { const el=$("calendar-alert");el.textContent=message;el.className=`calendar-alert ${type}`;el.hidden=!message; };
  const setText = (id,value) => { const el=$(id); if(el)el.textContent=value; };

  function showApp(){ $("calendar-loading").hidden=true; $("calendar-shell").classList.add("ready"); }
  function showError(message){ alertBox(message,"error"); showApp(); }
  function showFeature(required,title,detail){
    setText("calendar-feature-title",title || `${planName(required)} feature`);
    setText("calendar-feature-copy",detail || `This feature requires the ${planName(required)} plan. Your current subscription is ${planName(state.plan)}.`);
    setText("calendar-current-plan",planName(state.plan));setText("calendar-required-plan",planName(required));
    $("calendar-feature-dialog").showModal();
  }

  function initTheme(){
    const saved=localStorage.getItem("lifetrack-theme") || localStorage.getItem("theme");
    if(saved==="dark" || (!saved && window.matchMedia?.("(prefers-color-scheme: dark)").matches))document.body.classList.add("dark-theme");
    $("calendar-theme-toggle").addEventListener("click",()=>{document.body.classList.toggle("dark-theme");localStorage.setItem("lifetrack-theme",document.body.classList.contains("dark-theme")?"dark":"light");renderInsights();});
  }
  function initNavigation(){
    const sidebar=$("sidebar"),overlay=$("sidebar-overlay"),button=$("menu-toggle");
    const close=()=>{sidebar.classList.remove("open");overlay.classList.remove("show");button.setAttribute("aria-expanded","false");};
    button.addEventListener("click",()=>{const open=!sidebar.classList.contains("open");sidebar.classList.toggle("open",open);overlay.classList.toggle("show",open);button.setAttribute("aria-expanded",String(open));});
    overlay.addEventListener("click",close);sidebar.querySelectorAll("a").forEach(a=>a.addEventListener("click",close));
    const user=state.user||{};const email=user.email||"Your account";const label=user.user_metadata?.full_name||user.user_metadata?.name||email.split("@")[0]||"Your account";
    setText("sidebar-user-name",label);setText("profile-avatar",label.charAt(0).toUpperCase());setText("topbar-avatar",label.charAt(0).toUpperCase());
    setText("sidebar-user-plan",`${planName(state.plan)} plan`);setText("subscription-plan",planName(state.plan));setText("plan-status","ACTIVE");
    const expiry=user.subscription?.ends_at;setText("subscription-expiry",expiry?`Renews / ends ${new Date(expiry).toLocaleDateString()}`:"Active subscription");
  }
  function initDate(){const now=new Date();setText("today-weekday",now.toLocaleDateString(undefined,{weekday:"long"}).toUpperCase());setText("today-date",now.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}));setText("today-zone",Intl.DateTimeFormat().resolvedOptions().timeZone||"Local device time");}
  function initConnection(){const dot=$("sync-dot"),label=$("connection-label");const paint=()=>{const online=navigator.onLine;dot.style.background=online?"#159b78":"#c18a2c";label.textContent=online?"Connected":"Offline";};window.addEventListener("online",paint);window.addEventListener("offline",paint);paint();}

  async function loadData(){
    const {data:events,error:eventError}=await db.from(TABLE).select("*").order("starts_at",{ascending:true}).limit(1000);
    if(eventError)throw new Error(eventError.message.includes("does not exist")||eventError.code==="PGRST205"?"Calendar storage is not installed yet. Apply calendar.sql in the Supabase SQL Editor, then ensure life_calendar_events is exposed through the Data API.":`Calendar events could not be loaded: ${eventError.message}`);
    state.events=events||[];
    const {data:tasks,error:taskError}=await db.from("lifetrack_tasks").select("id,title,description,task_date,due_time,priority,status,category").order("task_date",{ascending:true}).limit(1000);
    if(taskError){console.warn("Calendar task overlay unavailable:",taskError);state.tasks=[];alertBox("Your personal calendar is ready, but task deadlines could not be read. Check the existing lifetrack_tasks permissions and refresh.");}
    else state.tasks=tasks||[];
    renderAll();
    await verifyPremiumInsights();
  }
  function expandEvents(from,to){
    const out=[];
    for(const event of state.events){
      const base=eventStart(event),finish=eventEnd(event),freq=event.recurrence_frequency||"none";
      if(freq==="none") { if(finish>=from&&base<=to)out.push({...event,_occurrence:base,_occurrenceEnd:finish,_series:false});continue; }
      const until=event.recurrence_until?new Date(`${event.recurrence_until}T23:59:59`):addDays(base,365);
      const limit=new Date(Math.min(until.getTime(),to.getTime()));
      let cursor=new Date(base),guard=0;
      if(freq==="daily"&&cursor<from){const skip=Math.max(0,Math.floor((from-cursor)/86400000)-1);cursor=addDays(cursor,skip);}
      else if(freq==="weekly"&&cursor<from){const skip=Math.max(0,Math.floor((from-cursor)/(7*86400000))-1);cursor=addDays(cursor,skip*7);}
      else if(freq==="monthly"&&cursor<from){const months=(from.getFullYear()-cursor.getFullYear())*12+from.getMonth()-cursor.getMonth();const skip=Math.max(0,months-1);const day=base.getDate();cursor=new Date(base.getFullYear(),base.getMonth()+skip,1);cursor.setDate(Math.min(day,new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate()));}
      while(cursor<=limit&&guard++<500){
        const occurrenceEnd=new Date(cursor.getTime()+(finish-base));
        if(occurrenceEnd>=from)out.push({...event,_occurrence:new Date(cursor),_occurrenceEnd:occurrenceEnd,_series:true});
        if(freq==="daily")cursor.setDate(cursor.getDate()+1);
        else if(freq==="weekly")cursor.setDate(cursor.getDate()+7);
        else if(freq==="monthly"){const day=base.getDate();cursor.setMonth(cursor.getMonth()+1,1);cursor.setDate(Math.min(day,new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate()));}
        else break;
      }
    }
    return out;
  }
  function visibleRange(){
    if(state.view==="week"){const s=startOfWeek(state.selected);return [s,addDays(s,7)];}
    if(state.view==="day"){const s=startOfDay(state.selected);return [s,addDays(s,1)];}
    if(state.view==="agenda"){const s=new Date(state.cursor.getFullYear(),state.cursor.getMonth(),1);return [s,new Date(state.cursor.getFullYear(),state.cursor.getMonth()+1,1)];}
    const s=new Date(state.cursor.getFullYear(),state.cursor.getMonth(),1);return [startOfWeek(s),addDays(startOfWeek(new Date(state.cursor.getFullYear(),state.cursor.getMonth()+1,0)),7)];
  }
  function getItems(from,to,applyFilters=true){
    const [rangeStart,rangeEnd]=[from,to];let items=[];
    const source=$("filter-source")?.value||"all";const search=($("calendar-search")?.value||"").trim().toLowerCase();const cat=$("filter-category")?.value||"all";
    if(source!=="tasks")items=items.concat(expandEvents(rangeStart,rangeEnd).map(e=>({...e,_kind:"event",_date:e._occurrence})));
    if(source!=="events")items=items.concat(state.tasks.filter(t=>{const d=new Date(`${t.task_date}T12:00:00`);return d>=rangeStart&&d<rangeEnd&&(!$("hide-completed").checked||t.status!=="completed");}).map(t=>({...t,_kind:"task",_date:new Date(`${t.task_date}T12:00:00`)})));
    if(applyFilters){items=items.filter(i=>{if(cat!=="all"&&i._kind==="event"&&i.category!==cat)return false;if(cat!=="all"&&i._kind==="task"&&(i.category||"other")!==cat)return false;if(search){const text=[i.title,i.description,i.location,i.category].join(" ").toLowerCase();if(!text.includes(search))return false;}return true;});}
    return items.sort((a,b)=>a._date-b._date||((a._kind==="task"?a.due_time||"23:59":a._date.toISOString().slice(11,16))>((b._kind==="task"?b.due_time||"23:59":b._date.toISOString().slice(11,16)))?1:-1));
  }
  function overlaps(items){
    const timed=items.filter(i=>i._kind==="event"&&!i.all_day).sort((a,b)=>a._date-b._date);const conflict=new Set();
    for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length;j++){if(timed[j]._date>=timed[i]._occurrenceEnd)break;if(timed[j]._date<timed[i]._occurrenceEnd&&timed[i]._occurrence<timed[j]._occurrenceEnd){conflict.add(timed[i].id);conflict.add(timed[j].id);}}
    return conflict;
  }
  function itemTime(item){if(item._kind==="task")return item.due_time?item.due_time.slice(0,5):"Deadline";return item.all_day?"All day":fmtTime(item._occurrence);}
  function itemTitle(item){return item.title||"Untitled";}
  function itemMeta(item){if(item._kind==="task")return `Task deadline · ${item.priority||"normal"} priority`;return `${categoryNames[item.category]||"Event"}${item.location?` · ${item.location}`:""}${item._series?" · recurring":""}`;}
  function itemClass(item,conflicts){if(item._kind==="task")return "task-chip";const color=`color-${item.color||"violet"}`;return `${item.is_time_block?"block-chip":color} ${conflicts.has(item.id)?"conflict-chip":""}`;}
  function renderAll(){renderHeader();renderMonth();renderTimeline();renderAgenda();renderSelectedDay();renderUpcoming();renderStats();renderCapacity();renderInsights();const [from,to]=visibleRange();const visible=getItems(from,to);$("calendar-empty-filter").hidden=visible.length>0;setText("calendar-record-count",`${state.events.length} saved events · ${state.tasks.length} task deadlines loaded`);setText("calendar-timezone-note",`Times shown in ${Intl.DateTimeFormat().resolvedOptions().timeZone||"your device's local time zone"}.`);}
  function renderHeader(){
    let label=monthLabel(state.cursor);
    if(state.view==="week"){const s=startOfWeek(state.selected),e=addDays(s,6);label=`${fmtDate(s,{month:"short",day:"numeric"})} – ${fmtDate(e,{month:"short",day:"numeric",year:"numeric"})}`;}
    if(state.view==="day")label=fmtDate(state.selected,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
    setText("calendar-period-label",label);setText("calendar-heading",state.view==="month"?"Monthly overview":state.view==="agenda"?"Agenda view":state.view==="week"?"Weekly schedule":"Daily schedule");
    document.querySelectorAll("[data-calendar-view]").forEach(b=>b.classList.toggle("active",b.dataset.calendarView===state.view));
    $("calendar-month-view").hidden=state.view!=="month";$("calendar-timeline-view").hidden=!(state.view==="week"||state.view==="day");$("calendar-agenda-view").hidden=state.view!=="agenda";
  }
  function renderMonth(){
    const first=new Date(state.cursor.getFullYear(),state.cursor.getMonth(),1),gridStart=startOfWeek(first),items=getItems(gridStart,addDays(gridStart,42));const conflicts=overlaps(items);const grid=$("month-grid");grid.innerHTML="";
    for(let i=0;i<42;i++){
      const day=addDays(gridStart,i),key=dateKey(day),dayItems=items.filter(x=>sameDay(x._date,day));const cell=document.createElement("div");cell.className=`month-cell${day.getMonth()!==state.cursor.getMonth()?" outside":""}${sameDay(day,new Date())?" today":""}${sameDay(day,state.selected)?" selected":""}`;cell.dataset.selectDate=key;cell.setAttribute("role","button");cell.setAttribute("tabindex","0");cell.setAttribute("aria-label",`${fmtDate(day,{weekday:"long",month:"long",day:"numeric"})}, ${dayItems.length} items`);
      const number=document.createElement("div");number.className="day-number";number.textContent=day.getDate();cell.append(number);
      const list=document.createElement("div");list.className="month-items";
      dayItems.slice(0,3).forEach(item=>{const b=document.createElement("button");b.type="button";b.className=`calendar-item-chip ${itemClass(item,conflicts)}`;b.dataset.openItem=item._kind==="task"?`task:${item.id}`:`event:${item.id}`;const time=itemTime(item);b.innerHTML=`<span class="chip-time">${esc(time)}</span><span>${esc(itemTitle(item))}</span>`;list.append(b);});
      if(dayItems.length>3){const more=document.createElement("div");more.className="more-items";more.textContent=`+${dayItems.length-3} more`;list.append(more);}cell.append(list);grid.append(cell);
    }
  }
  function renderTimeline(){
    if(state.view!=="week"&&state.view!=="day")return;const start=state.view==="week"?startOfWeek(state.selected):startOfDay(state.selected);const days=state.view==="week"?7:1;const items=getItems(start,addDays(start,days));const conflicts=overlaps(items);const root=$("calendar-timeline-view");root.innerHTML="";
    for(let i=0;i<days;i++){const day=addDays(start,i),daily=items.filter(x=>sameDay(x._date,day));const wrap=document.createElement("section");wrap.className="timeline-day";wrap.innerHTML=`<div class="timeline-day-label">${esc(fmtDate(day,{weekday:"short"}))}<strong>${day.getDate()}</strong></div><div class="timeline-day-items"></div>`;const list=wrap.querySelector(".timeline-day-items");if(!daily.length)list.innerHTML='<div class="calendar-empty-state">No commitments scheduled.</div>';daily.forEach(item=>{const b=document.createElement("button");b.type="button";b.className="timeline-entry";b.dataset.openItem=item._kind==="task"?`task:${item.id}`:`event:${item.id}`;b.innerHTML=`<i class="item-rail ${item._kind==="task"?"task":item.is_time_block?"block":`color-${item.color||"violet"}`}"></i><span>${esc(itemTime(item))}</span><strong>${esc(itemTitle(item))}${conflicts.has(item.id)?" · clash":""}</strong>`;list.append(b);});root.append(wrap);}
  }
  function renderAgenda(){if(state.view!=="agenda")return;const [from,to]=visibleRange(),items=getItems(from,to);const root=$("calendar-agenda-view");root.innerHTML="";const days=[...new Set(items.map(i=>dateKey(i._date)))];if(!days.length){root.innerHTML='<div class="calendar-empty-state">Nothing is scheduled in this period. Add an event or review your task deadlines.</div>';return;}days.forEach(key=>{const day=new Date(`${key}T12:00:00`),group=document.createElement("section");group.className="agenda-group";group.innerHTML=`<div class="agenda-date">${esc(fmtDate(day,{weekday:"short"}))}<strong>${day.getDate()}</strong></div><div class="agenda-items"></div>`;const list=group.querySelector(".agenda-items");items.filter(i=>sameDay(i._date,day)).forEach(item=>{const b=document.createElement("button");b.type="button";b.className="agenda-entry";b.dataset.openItem=item._kind==="task"?`task:${item.id}`:`event:${item.id}`;b.innerHTML=`<i class="item-rail ${item._kind==="task"?"task":item.is_time_block?"block":`color-${item.color||"violet"}`}"></i><div><strong>${esc(itemTime(item))} · ${esc(itemTitle(item))}</strong><p>${esc(itemMeta(item))}</p></div>`;list.append(b);});root.append(group);});}
  function renderSelectedDay(){const day=startOfDay(state.selected),end=addDays(day,1),items=getItems(day,end);setText("selected-day-title",fmtDate(day,{weekday:"long",month:"short",day:"numeric"}));setText("selected-day-caption",sameDay(day,new Date())?"Your commitments for today.":"Your commitments for this date.");setText("selected-day-count",`${items.length} ITEMS`);const root=$("selected-day-list");root.innerHTML="";if(!items.length){root.innerHTML='<div class="calendar-empty-state">Nothing scheduled. Keep the space open or add a commitment.</div>';return;}const conflicts=overlaps(items);items.forEach(item=>{const row=document.createElement("div");row.className="day-item";row.innerHTML=`<i class="item-rail ${item._kind==="task"?"task":item.is_time_block?"block":`color-${item.color||"violet"}`}"></i><div><strong>${esc(itemTitle(item))}</strong><p>${esc(itemTime(item))} · ${esc(itemMeta(item))}${conflicts.has(item.id)?" · Potential overlap":""}</p></div><button class="item-action" type="button" data-open-item="${item._kind}:${item.id}">${item._kind==="task"?"Open":"Edit"}</button>`;root.append(row);});}
  function renderUpcoming(){const now=startOfDay(new Date()),items=getItems(now,addDays(now,7)).slice(0,10),root=$("upcoming-list");root.innerHTML="";if(!items.length){root.innerHTML='<div class="calendar-empty-state">No upcoming commitments in the next seven days.</div>';return;}items.forEach(item=>{const row=document.createElement("div");row.className="upcoming-item";row.innerHTML=`<i class="item-rail ${item._kind==="task"?"task":item.is_time_block?"block":`color-${item.color||"violet"}`}"></i><div><strong>${esc(itemTitle(item))}</strong><p>${esc(fmtDate(item._date,{weekday:"short",month:"short",day:"numeric"}))} · ${esc(itemTime(item))}</p></div><button class="item-action" type="button" data-open-item="${item._kind}:${item.id}">Open</button>`;root.append(row);});}
  function monthItems(applyFilters=true){const from=new Date(state.cursor.getFullYear(),state.cursor.getMonth(),1),to=new Date(state.cursor.getFullYear(),state.cursor.getMonth()+1,1);return getItems(from,to,applyFilters);}
  function renderStats(){const items=monthItems(),events=items.filter(i=>i._kind==="event"),tasks=items.filter(i=>i._kind==="task");setText("stat-month-events",events.length);setText("stat-task-count",tasks.length);const hours=events.reduce((sum,e)=>sum+(e.all_day?0:durationHours(e._occurrence,e._occurrenceEnd)),0);setText("stat-hours",`${hours.toFixed(1)}h`);setText("stat-conflicts",overlaps(events).size);}
  function renderCapacity(){const [from,to]=[startOfDay(state.selected),addDays(startOfDay(state.selected),1)];const events=getItems(from,to,false).filter(i=>i._kind==="event"&&!i.all_day);const hours=events.reduce((s,e)=>s+durationHours(e._occurrence,e._occurrenceEnd),0);setText("capacity-hours",`${hours.toFixed(1)} / 24h`);$("capacity-fill").style.width=`${Math.min(100,hours/24*100)}%`;setText("capacity-note",hours>12?"This is a heavily booked day. Check travel, breaks and recovery time before adding more.":hours>7?"A substantial part of the day is allocated. Leave transition time between commitments.":"There is still room in this day. Protect some of it for focused work or rest.");$("capacity-lock").hidden=allowed("advanced");}
  async function verifyPremiumInsights(){
    if(!allowed("pro")){state.premiumInsightsVerified=false;renderInsights();return;}
    try{const {data,error}=await db.rpc("can_view_premium_calendar_insights");if(error)throw error;state.premiumInsightsVerified=data===true;}
    catch(error){state.premiumInsightsVerified=false;console.warn("Premium calendar insight entitlement could not be verified:",error);}
    renderInsights();
  }
  function renderInsights(){
    const premium=allowed("pro")&&state.premiumInsightsVerified;$("insights-lock").hidden=premium;if(!premium){["insight-busiest","insight-category","insight-free","insight-conflict"].forEach(id=>setText(id,allowed("pro")?"Verifying":"Locked"));return;}
    const items=monthItems(false).filter(i=>i._kind==="event"&&!i.all_day);const hoursByDay={},cats={};let total=0;items.forEach(i=>{const h=durationHours(i._occurrence,i._occurrenceEnd);total+=h;hoursByDay[dateKey(i._occurrence)]=(hoursByDay[dateKey(i._occurrence)]||0)+h;cats[i.category||"other"]=(cats[i.category||"other"]||0)+h;});
    const busiest=Object.entries(hoursByDay).sort((a,b)=>b[1]-a[1])[0];setText("insight-busiest",busiest?fmtDate(new Date(`${busiest[0]}T12:00:00`),{weekday:"short",month:"short",day:"numeric"}):"No data");setText("insight-busiest-note",busiest?`${busiest[1].toFixed(1)} scheduled hours`:"Add timed events to reveal patterns.");
    const category=Object.entries(cats).sort((a,b)=>b[1]-a[1])[0];setText("insight-category",category?categoryNames[category[0]]||category[0]:"No data");setText("insight-category-note",category?`${category[1].toFixed(1)} hours allocated`:"Category mix will appear here.");
    const [weekStart,weekEnd]=[startOfWeek(state.selected),addDays(startOfWeek(state.selected),7)];const weekItems=getItems(weekStart,weekEnd).filter(i=>i._kind==="event"&&!i.all_day);const weekHours=weekItems.reduce((s,i)=>s+durationHours(i._occurrence,i._occurrenceEnd),0);setText("insight-free",`${Math.max(0,168-weekHours).toFixed(1)}h`);setText("insight-free-note",`${weekHours.toFixed(1)} of 168 weekly hours booked; this is not a sleep or availability estimate.`);
    const clashCount=overlaps(items).size;setText("insight-conflict",String(clashCount));setText("insight-conflict-note",clashCount?"Review overlapping timed events.":"No overlapping timed events detected in this month.");
    setText("chart-period-tag",monthLabel(state.cursor).toUpperCase());
    if(!window.Chart){$("chart-fallback").hidden=false;return;}const dark=document.body.classList.contains("dark-theme"),labels=Object.keys(cats).map(k=>categoryNames[k]||k),values=Object.values(cats);state.chart?.destroy();state.chart=new Chart($("calendar-insights-chart"),{type:"doughnut",data:{labels,datasets:[{data:values,backgroundColor:["#6657e8","#3478d4","#159b78","#c18a2c","#c75f85","#8b74c9","#5b9baf","#8a95a8"],borderWidth:2,borderColor:dark?"#171f2e":"#ffffff"}]},options:{responsive:true,maintainAspectRatio:false,cutout:"64%",plugins:{legend:{position:"right",labels:{color:dark?"#a0acc0":"#778197",boxWidth:9,font:{size:9},padding:12}},tooltip:{callbacks:{label:(ctx)=>`${ctx.label}: ${Number(ctx.raw).toFixed(1)} hours`}}}}});
  }

  function openEventDialog(event=null,day=state.selected){
    if(event&&!allowed("advanced")&&(event.recurrence_frequency!=="none"||event.reminder_minutes!=null||event.is_time_block)){showFeature("advanced","Advanced event details","This event contains recurring, reminder or protected-time settings. Upgrade to Advanced or Premium to edit those scheduling details without losing them.");return;}
    const form=$("event-form");form.reset();$("event-id").value=event?.id||"";setText("event-dialog-title",event?"Edit event":"Add an event");$("event-title").value=event?.title||"";$("event-category").value=event?.category||"personal";$("event-color").value=event?.color||"violet";$("event-description").value=event?.description||"";$("event-location").value=event?.location||"";
    const base=event?eventStart(event):new Date(day.getFullYear(),day.getMonth(),day.getDate(),9,0);const end=event?eventEnd(event):new Date(base.getTime()+3600000);const allDay=!!event?.all_day;$("event-all-day").checked=allDay;$("event-start").type=allDay?"date":"datetime-local";$("event-end").type=allDay?"date":"datetime-local";$("event-start").value=allDay?dateKey(base):localInput(base);$("event-end").value=allDay?dateKey(addDays(end,-1)):localInput(end);
    $("event-repeat").value=event?.recurrence_frequency||"none";$("event-repeat-until").value=event?.recurrence_until||"";$("event-reminder").value=event?.reminder_minutes==null?"none":String(event.reminder_minutes);$("event-time-block").value=event?.is_time_block?"yes":"no";
    $("delete-event").hidden=!event;$("event-form-feedback").textContent="";$("event-advanced-lock").hidden=allowed("advanced");$("advanced-event-fields").style.opacity="1";$("advanced-event-fields").style.pointerEvents="auto";
    $("event-dialog").showModal();
  }
  async function saveEvent(ev){ev.preventDefault();if(state.busy)return;const title=$("event-title").value.trim();let start=fromInput($("event-start").value),end=fromInput($("event-end").value);if(!title){setText("event-form-feedback","Enter an event title.");return;}
    const id=$("event-id").value,allDay=$("event-all-day").checked;
    if(allDay){
      const startParts=$("event-start").value.split("-").map(Number),endParts=$("event-end").value.split("-").map(Number);
      if(startParts.length!==3||endParts.length!==3){setText("event-form-feedback","Choose a valid start and end date.");return;}
      start=new Date(startParts[0],startParts[1]-1,startParts[2],0,0,0);
      const inclusiveEnd=new Date(endParts[0],endParts[1]-1,endParts[2],0,0,0);
      if(inclusiveEnd<start){setText("event-form-feedback","The end date cannot be before the start date.");return;}
      end=addDays(inclusiveEnd,1);
    }
    if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start){setText("event-form-feedback","End time must be after start time.");return;}
    const frequency=allowed("advanced")?$("event-repeat").value:"none",until=allowed("advanced")?$("event-repeat-until").value||null:null,isBlock=allowed("advanced")&&$("event-time-block").value==="yes",reminder=allowed("advanced")&&$("event-reminder").value!=="none"?Number($("event-reminder").value):null;
    if(frequency!=="none"&&(!until||new Date(`${until}T23:59:59`)<start)){setText("event-form-feedback","Choose a repeat-until date on or after the first event.");return;}
    const payload={user_id:state.user.id,title,description:$("event-description").value.trim()||null,category:$("event-category").value,color:$("event-color").value,starts_at:start.toISOString(),ends_at:end.toISOString(),all_day:allDay,location:$("event-location").value.trim()||null,recurrence_frequency:frequency,recurrence_until:frequency==="none"?null:until,reminder_minutes:reminder,is_time_block:isBlock};
    state.busy=true;$("save-event").disabled=true;setText("event-form-feedback","Saving securely…");
    try{let result;if(id)result=await db.from(TABLE).update(payload).eq("id",id).select().single();else result=await db.from(TABLE).insert(payload).select().single();if(result.error)throw result.error;$("event-dialog").close();toast(id?"Event updated.":"Event saved to your private calendar.");await loadData();}
    catch(error){console.error("Calendar save failed:",error);setText("event-form-feedback",error.message||"Could not save this event. Check the database migration and subscription access.");}
    finally{state.busy=false;$("save-event").disabled=false;}
  }
  async function deleteEvent(){const id=$("event-id").value;if(!id||!confirm("Delete this event and its recurring series? This cannot be undone."))return;state.busy=true;$("delete-event").disabled=true;try{const {error}=await db.from(TABLE).delete().eq("id",id);if(error)throw error;$("event-dialog").close();toast("Event deleted.");await loadData();}catch(error){setText("event-form-feedback",error.message||"Could not delete this event.");}finally{state.busy=false;$("delete-event").disabled=false;}}
  function openItem(key){const [kind,id]=key.split(":");if(kind==="task"){window.location.href="tasks.html";return;}const event=state.events.find(e=>e.id===id);if(event)openEventDialog(event);}
  function shiftPeriod(direction){if(state.view==="week")state.selected=addDays(state.selected,direction*7);else if(state.view==="day")state.selected=addDays(state.selected,direction);else state.cursor=new Date(state.cursor.getFullYear(),state.cursor.getMonth()+direction,1);renderAll();}
  function setView(view){if((view==="week"||view==="day")&&!allowed("advanced")){showFeature("advanced",`${view[0].toUpperCase()+view.slice(1)} view`,"Weekly and daily timeline views are part of Advanced and Premium. The Standard monthly calendar and agenda remain available.");return;}state.view=view;renderAll();}
  function exportICS(){const [from,to]=visibleRange(),items=getItems(from,to).filter(i=>i._kind==="event");if(!items.length){toast("There are no personal events in this view to export.");return;}const stamp=(d)=>new Date(d).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z"),icsDate=(d)=>dateKey(d).replace(/-/g,"");const escapeICS=(v)=>String(v||"").replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Potter Tech Creation//LifeTrack Calendar//EN","CALSCALE:GREGORIAN"];items.forEach(e=>{lines.push("BEGIN:VEVENT",`UID:${e.id}-${dateKey(e._occurrence)}@lifetrack`,`DTSTAMP:${stamp(new Date())}`);if(e.all_day){lines.push(`DTSTART;VALUE=DATE:${icsDate(e._occurrence)}`,`DTEND;VALUE=DATE:${icsDate(e._occurrenceEnd)}`);}else{lines.push(`DTSTART:${stamp(e._occurrence)}`,`DTEND:${stamp(e._occurrenceEnd)}`);}lines.push(`SUMMARY:${escapeICS(e.title)}`,`DESCRIPTION:${escapeICS(e.description)}`,`LOCATION:${escapeICS(e.location)}`,"END:VEVENT");});lines.push("END:VCALENDAR");const blob=new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`lifetrack-calendar-${dateKey(from)}.ics`;a.click();URL.revokeObjectURL(url);toast("Calendar export prepared.");}
  function saveReviewNote(){try{localStorage.setItem(`lifetrack-calendar-review-${state.user.id}`,$("planning-review-note").value);setText("review-note-status","Saved on this browser and device only. It is not synced to your account.");toast("Planning note saved on this device.");}catch(e){setText("review-note-status","This browser could not save the note. Check available storage.");}}
  function loadReviewNote(){try{$("planning-review-note").value=localStorage.getItem(`lifetrack-calendar-review-${state.user.id}`)||"";}catch(e){}}
  function checkReminders(){if(!allowed("advanced"))return;const now=Date.now(),occurrences=expandEvents(new Date(now-86400000),new Date(now+172800000));for(const e of occurrences){if(e.reminder_minutes==null)continue;const key=`${e.id}:${e._occurrence.toISOString()}`;const trigger=e._occurrence.getTime()-Number(e.reminder_minutes)*60000;if(trigger<=now&&trigger>now-60000&&!state.remindersSeen.has(key)){state.remindersSeen.add(key);toast(`Reminder: ${e.title} is coming up.`);if("Notification" in window&&Notification.permission==="granted")new Notification("LifeTrack reminder",{body:e.title});}}}
  function requestReminders(){if(!allowed("advanced")){showFeature("advanced","In-page reminders","Reminder checks are included with Advanced and Premium.");return;}if(!("Notification" in window)){toast("This browser does not support notifications.");return;}Notification.requestPermission().then(p=>toast(p==="granted"?"Browser notification permission granted.":"Browser notifications were not enabled."));}
  function bindEvents(){
    $("add-event-top").addEventListener("click",()=>openEventDialog(null,state.selected));$("add-selected-day").addEventListener("click",()=>openEventDialog(null,state.selected));
    $("calendar-prev").addEventListener("click",()=>shiftPeriod(-1));$("calendar-next").addEventListener("click",()=>shiftPeriod(1));$("today-button").addEventListener("click",()=>{state.cursor=new Date();state.selected=new Date();renderAll();});
    document.querySelectorAll("[data-calendar-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.calendarView)));
    ["calendar-search","filter-category","filter-source","hide-completed"].forEach(id=>$(id).addEventListener(id==="calendar-search"?"input":"change",renderAll));
    $("month-grid").addEventListener("click",e=>{const item=e.target.closest("[data-open-item]");if(item){e.stopPropagation();openItem(item.dataset.openItem);return;}const cell=e.target.closest("[data-select-date]");if(cell){state.selected=new Date(`${cell.dataset.selectDate}T12:00:00`);renderAll();}});
    $("month-grid").addEventListener("keydown",e=>{const cell=e.target.closest("[data-select-date]");if(cell&&(e.key==="Enter"||e.key===" ")){e.preventDefault();state.selected=new Date(`${cell.dataset.selectDate}T12:00:00`);renderAll();}});
    ["calendar-timeline-view","calendar-agenda-view","selected-day-list","upcoming-list"].forEach(id=>$(id).addEventListener("click",e=>{const item=e.target.closest("[data-open-item]");if(item)openItem(item.dataset.openItem);}));
    $("event-form").addEventListener("submit",saveEvent);$("close-event-dialog").addEventListener("click",()=>$("event-dialog").close());$("cancel-event").addEventListener("click",()=>$("event-dialog").close());$("delete-event").addEventListener("click",deleteEvent);$("dismiss-feature-dialog").addEventListener("click",()=>$("calendar-feature-dialog").close());
    $("event-all-day").addEventListener("change",()=>{const all=$("event-all-day").checked;$("event-start").type=all?"date":"datetime-local";$("event-end").type=all?"date":"datetime-local";if(all){$("event-start").value=$("event-start").value.slice(0,10);$("event-end").value=$("event-end").value.slice(0,10);}else{const d=new Date(`${$("event-start").value}T09:00:00`);$("event-start").value=localInput(d);$("event-end").value=localInput(new Date(d.getTime()+3600000));}});
    $("export-calendar").addEventListener("click",exportICS);$("print-calendar").addEventListener("click",()=>window.print());$("save-review-note").addEventListener("click",saveReviewNote);$("enable-reminders").addEventListener("click",requestReminders);
  }
  async function initialize(user){if(!user?.id||!db||state.user)return;state.user=user;state.plan=user.subscription?.plan||user.plan||"standard";if(state.plan==="premium")state.plan="pro";try{initTheme();initNavigation();initDate();initConnection();bindEvents();loadReviewNote();if(!allowed("advanced")){$("capacity-lock").hidden=false;}await loadData();if(allowed("advanced")){state.reminderTimer=setInterval(checkReminders,30000);checkReminders();}showApp();}catch(error){console.error("Calendar initialization failed:",error);showError(error.message||"Calendar could not be initialized. Refresh and try again.");}}
  document.addEventListener("lifetrack:ready",e=>initialize(e.detail));if(window.lifeTrackUser)initialize(window.lifeTrackUser);
})();
