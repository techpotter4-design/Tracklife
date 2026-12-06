/* LifeTrack Habits & Routines
   Standard features use the existing core tables. Paid feature previews are gated
   in the interface and the accompanying SQL migration adds RLS-protected storage.
*/
(() => {
  "use strict";

  const db = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);
  const state = {
    user: null, plan: "standard", subscription: null, habits: [], routines: [],
    habitLogs: [], routineItems: [], routineLogs: [], filter: "today",
    featurePreview: "standard", busy: false
  };
  const planRank = { standard: 1, advanced: 2, pro: 3 };
  const planTitle = plan => ({standard:"Standard",advanced:"Advanced",pro:"Pro"})[plan] || "Standard";
  const normalizePlan = value => {
    const p = String(value || "standard").toLowerCase();
    return p === "premium" || p === "pro" ? "pro" : p === "advanced" ? "advanced" : "standard";
  };
  const allowed = required => planRank[state.plan] >= planRank[required];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const dateOffset = days => {
    const d = new Date();
    d.setDate(d.getDate()+days);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const dayIndex = () => new Date().getDay();
  const dateLabel = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}) : "—";
  const toast = message => {
    const node=$("habits-toast"); if(!node)return;
    node.textContent=message; node.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer=setTimeout(()=>node.classList.remove("show"),3200);
  };
  const alertMessage = (message, error=false) => {
    const node=$("habits-alert"); if(!node)return;
    node.hidden=!message; node.textContent=message || "";
    node.style.borderColor=error?"#d995a2":"";
  };
  const setText = (id,value) => { const node=$(id); if(node)node.textContent=value; };
  const openDialog = id => { const d=$(id); if(d && !d.open)d.showModal(); };
  const closeDialog = id => { const d=$(id); if(d?.open)d.close(); };

  function applyTheme(){
    const theme=localStorage.getItem("lifetrack-theme") || "light";
    document.body.classList.toggle("dark-theme",theme==="dark");
    document.querySelectorAll(".theme-icon").forEach(el=>el.textContent=theme==="dark"?"☀":"◐");
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.content=theme==="dark"?"#101521":"#f4f6fb";
  }
  function initTheme(){
    applyTheme();
    $("habits-theme-toggle")?.addEventListener("click",()=>{
      localStorage.setItem("lifetrack-theme",document.body.classList.contains("dark-theme")?"light":"dark");
      applyTheme();
    });
  }
  function initNavigation(){
    const sidebar=$("sidebar"),overlay=$("sidebar-overlay"),menu=$("menu-toggle");
    const close=()=>{sidebar?.classList.remove("open");overlay?.classList.remove("show");menu?.setAttribute("aria-expanded","false");};
    menu?.addEventListener("click",()=>{
      const open=!sidebar.classList.contains("open");
      sidebar.classList.toggle("open",open);overlay.classList.toggle("show",open);
      menu.setAttribute("aria-expanded",String(open));
    });
    overlay?.addEventListener("click",close);
    document.querySelectorAll(".sidebar .nav-link").forEach(a=>a.addEventListener("click",close));
    document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.querySelectorAll("dialog[open]").forEach(d=>d.close());close();}});
  }
  function initConnectivity(){
    const update=()=>{
      setText("connection-label",navigator.onLine?"Online":"Offline");
      const dot=$("sync-dot");if(dot)dot.style.background=navigator.onLine?"#22b987":"#d99b38";
    };
    window.addEventListener("online",()=>{update();if(state.user)loadAll().catch(showError);});
    window.addEventListener("offline",update);update();
  }
  function validSubscription(sub){
    if(!sub || sub.status!=="active")return false;
    const now=Date.now();
    const start=sub.starts_at?new Date(sub.starts_at).getTime():null;
    const end=sub.ends_at?new Date(sub.ends_at).getTime():null;
    return (start===null || (Number.isFinite(start)&&start<=now)) &&
      (end===null || (Number.isFinite(end)&&end>now));
  }
  async function loadProfile(user){
    let profile=null;
    try{
      const {data,error}=await db.from("profiles").select("username,email").eq("id",user.id).maybeSingle();
      if(error)throw error;profile=data;
    }catch(error){console.warn("Profile details unavailable:",error.message);}
    const name=profile?.username || user.email?.split("@")[0] || "Your account";
    const initials=name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase() || "U";
    setText("sidebar-user-name",name);setText("profile-avatar",initials);setText("topbar-avatar",initials);
    setText("sidebar-user-plan",`${planTitle(state.plan)} member`);
    setText("subscription-plan",planTitle(state.plan));
    setText("subscription-expiry",state.subscription?.ends_at?`Active until ${dateLabel(state.subscription.ends_at.slice(0,10))}`:"Subscription active");
    setText("plan-status","ACTIVE");
    setText("hero-plan-name",`${state.plan.toUpperCase()} PLAN`);
    setText("hero-plan-caption",`Your ${planTitle(state.plan)} membership is active.`);
  }
  function showApp(){
  const shell = $("habits-shell");
  if (shell) {
    shell.classList.add("ready");
    shell.style.display = "block";
    shell.style.opacity = "1";
    shell.style.visibility = "visible";
  }
  }
  async function loadAll(){
    if(!state.user)throw new Error("Your account session is not ready.");
    const uid=state.user.id;
    const [habits,routines,habitLogs,routineItems,routineLogs]=await Promise.all([
      db.from("habits").select("*").eq("user_id",uid).order("created_at",{ascending:false}),
      db.from("routines").select("*").eq("user_id",uid).order("created_at",{ascending:false}),
      db.from("habit_logs").select("*").eq("user_id",uid).gte("log_date",dateOffset(-89)).lte("log_date",today()).order("log_date",{ascending:false}),
      db.from("routine_items").select("*").eq("user_id",uid).order("position",{ascending:true}),
      db.from("routine_item_logs").select("*").eq("user_id",uid).eq("log_date",today())
    ]);
    for(const result of [habits,routines,habitLogs,routineItems,routineLogs])if(result.error)throw result.error;
    state.habits=habits.data||[];state.routines=routines.data||[];
    state.habitLogs=habitLogs.data||[];state.routineItems=routineItems.data||[];state.routineLogs=routineLogs.data||[];
    renderAll();
  }
  function isScheduled(habit,date=new Date()){
    const index=date.getDay();
    if(habit.frequency==="daily")return true;
    if(habit.frequency==="weekdays")return index>=1&&index<=5;
    if(habit.frequency==="weekends")return index===0||index===6;
    if(habit.frequency==="weekly")return Array.isArray(habit.weekdays)&&habit.weekdays.includes(index);
    return true;
  }
  function logFor(habitId,date=today()){
    return state.habitLogs.find(log=>log.habit_id===habitId&&log.log_date===date);
  }
  function habitCompletion(habit,date=today()){
    const log=logFor(habit.id,date);
    return Boolean(log && log.status==="completed");
  }
  function streakFor(habit){
    let streak=0;
    const cursor=new Date();
    for(let i=0;i<365;i++){
      const key=`${cursor.getFullYear()}-${String(cursor.getMonth()+1).padStart(2,"0")}-${String(cursor.getDate()).padStart(2,"0")}`;
      if(cursor>=new Date(`${habit.start_date}T00:00:00`) && isScheduled(habit,cursor)){
        const log=logFor(habit.id,key);
        if(log?.status==="completed")streak++;
        else if(key!==today())break;
        else if(log?.status!=="completed")break;
      }
      cursor.setDate(cursor.getDate()-1);
    }
    return streak;
  }
  function renderAll(){
    renderHabits();renderRoutines();renderMetrics();renderInsights();renderPlanFeatures();
    updateLockedFields();
  }
  function renderHabits(){
    const host=$("habit-list");
    const query=$("habit-search").value.trim().toLowerCase();
    let rows=state.habits.filter(h=>!query || `${h.name} ${h.description||""} ${h.category}`.toLowerCase().includes(query));
    if(state.filter==="today")rows=rows.filter(h=>h.status==="active"&&isScheduled(h));
    if(state.filter==="completed")rows=rows.filter(h=>habitCompletion(h.id));
    if(state.filter==="archived")rows=rows.filter(h=>h.status==="archived");
    if(state.filter==="all")rows=rows.filter(h=>h.status!=="archived");
    if(!rows.length){
      host.innerHTML=`<div class="hb-empty">${state.filter==="today"?"No habits scheduled for today. Add a habit or check your selected days.":"No habits match this view yet."}</div>`;
      return;
    }
    host.innerHTML=rows.map(h=>{
      const complete=habitCompletion(h.id);
      const log=logFor(h.id);
      const streak=streakFor(h);
      const schedule=h.frequency==="weekly"?"Selected days":h.frequency==="weekdays"?"Weekdays":h.frequency==="weekends"?"Weekends":"Daily";
      const archived=h.status==="archived";
      return `<article class="hb-habit-card ${complete?"is-complete":""}">
        <div class="hb-habit-main"><span class="hb-habit-symbol">${categoryIcon(h.category)}</span><div class="hb-habit-copy">
          <strong>${esc(h.name)}</strong><p>${esc(h.description||"Keep showing up, one step at a time.")}</p>
          <div class="hb-meta"><span>${esc(h.category)}</span><span>${schedule}</span><span>Target: ${esc(h.target_value)} ${esc(h.target_unit)}</span><span>${streak} day streak</span>${log?.status==="partial"?`<span>Partial: ${esc(log.amount)}</span>`:""}</div>
        </div></div>
        <div class="hb-habit-actions">
          ${!archived?`<button class="hb-mini-button primary" type="button" data-action="checkin" data-id="${h.id}">${complete?"Update check-in":"Log progress"}</button>`:""}
          <button class="hb-mini-button" type="button" data-action="edit-habit" data-id="${h.id}">Edit</button>
          <button class="hb-mini-button" type="button" data-action="archive-habit" data-id="${h.id}">${archived?"Restore":"Archive"}</button>
        </div></article>`;
    }).join("");
  }
  function categoryIcon(category){
    return ({"Health & fitness":"＋","Learning":"▤","Work & career":"↗","Finance":"◇","Wellbeing":"◌","Relationships":"♡","Personal growth":"✦","Other":"◎"})[category]||"✦";
  }
  function renderRoutines(){
    const host=$("routine-list");
    const rows=state.routines.filter(r=>r.status==="active");
    if(!rows.length){host.innerHTML='<div class="hb-empty">No active routines yet. Create a morning, afternoon or evening sequence.</div>';return;}
    host.innerHTML=rows.map(r=>{
      const items=state.routineItems.filter(i=>i.routine_id===r.id&&i.is_active!==false).sort((a,b)=>a.position-b.position);
      const logs=state.routineLogs.filter(l=>l.routine_id===r.id);
      const done=items.filter(i=>logs.some(l=>l.routine_item_id===i.id&&l.is_completed)).length;
      const percent=items.length?Math.round(done/items.length*100):0;
      return `<article class="hb-routine-card">
        <div class="hb-routine-top"><div><h3>${esc(r.name)}</h3><p>${esc(r.description||`${r.period} routine`)} · ${esc(r.period)}${r.start_time?` · ${esc(r.start_time.slice(0,5))}`:""}</p></div><span class="hb-tier-label">${percent}%</span></div>
        <div class="hb-routine-steps-list">${items.length?items.map(item=>{
          const checked=logs.some(l=>l.routine_item_id===item.id&&l.is_completed);
          return `<label class="hb-routine-step ${checked?"done":""}"><input type="checkbox" data-action="routine-step" data-routine-id="${r.id}" data-item-id="${item.id}" ${checked?"checked":""}><span>${esc(item.title)}</span>${item.estimated_minutes?`<small>${item.estimated_minutes}m</small>`:""}</label>`;
        }).join(""):'<span class="hb-empty-inline">Add steps to this routine.</span>'}</div>
        <div class="hb-routine-foot"><span>${done} of ${items.length} steps completed today</span><div><button class="hb-mini-button" type="button" data-action="edit-routine" data-id="${r.id}">Edit</button> <button class="hb-mini-button" type="button" data-action="archive-routine" data-id="${r.id}">Archive</button></div></div>
      </article>`;
    }).join("");
  }
  function renderMetrics(){
    const active=state.habits.filter(h=>h.status==="active");
    const scheduled=active.filter(h=>isScheduled(h));
    const completed=scheduled.filter(h=>habitCompletion(h.id)).length;
    const routines=state.routines.filter(r=>r.status==="active").length;
    setText("metric-active",active.length);setText("metric-completed",completed);
    setText("metric-rate",`${scheduled.length?Math.round(completed/scheduled.length*100):0}%`);
    setText("metric-routines",routines);setText("metric-completed-note",`${scheduled.length} scheduled today`);
    setText("today-label",new Date().toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"}).toUpperCase());
  }
  function renderInsights(){
    const from=dateOffset(-29);
    const recent=state.habitLogs.filter(l=>l.log_date>=from&&l.status==="completed");
    const scheduled=state.habits.filter(h=>h.status==="active").reduce((sum,h)=>{
      let count=0;for(let i=0;i<30;i++){const d=new Date();d.setDate(d.getDate()-i);if(d>=new Date(`${h.start_date}T00:00:00`)&&isScheduled(h,d))count++;}
      return sum+count;
    },0);
    const rate=scheduled?Math.round(recent.length/scheduled*100):0;
    setText("month-rate",`${Math.min(rate,100)}%`);
    const bars=[];
    for(let i=6;i>=0;i--){
      const key=dateOffset(-i);
      const count=state.habitLogs.filter(l=>l.log_date===key&&l.status==="completed").length;
      bars.push({key,count,label:new Date(`${key}T12:00:00`).toLocaleDateString(undefined,{weekday:"short"}).slice(0,2)});
    }
    const max=Math.max(1,...bars.map(x=>x.count));
    $("weekly-bars").innerHTML=bars.map(b=>`<div class="hb-day-bar" title="${b.count} completed"><i style="height:${Math.max(4,b.count/max*72)}px"></i><small>${b.label}</small></div>`).join("");
    const performance=state.habits.filter(h=>h.status==="active").map(h=>{
      const scheduledCount=state.habitLogs.filter(l=>l.habit_id===h.id&&l.log_date>=from).length;
      const completedCount=state.habitLogs.filter(l=>l.habit_id===h.id&&l.log_date>=from&&l.status==="completed").length;
      const percent=scheduledCount?Math.round(completedCount/scheduledCount*100):0;
      return {name:h.name,percent,completedCount};
    }).sort((a,b)=>b.percent-a.percent).slice(0,5);
    $("performance-list").innerHTML=performance.length?performance.map(p=>`<div class="hb-performance-row"><div><strong>${esc(p.name)}</strong><small>${p.completedCount} completed check-ins</small></div><b>${p.percent}%</b></div>`).join(""):'<div class="hb-empty-inline">Create and log habits to see your performance.</div>';
    setText("insights-tier",allowed("advanced")?"ADVANCED INSIGHTS":"STANDARD OVERVIEW");
    setText("performance-tier",allowed("advanced")?"DETAILED":"BASIC");
  }
  const featureCatalog=[
    {name:"Unlimited habit creation",plan:"standard",description:"Create, edit, pause and archive habits around your priorities."},
    {name:"Daily and selected-day schedules",plan:"standard",description:"Choose daily, weekday, weekend or specific weekly schedules."},
    {name:"One-tap daily check-ins",plan:"standard",description:"Record completed or partial progress with an optional note."},
    {name:"Streaks and monthly overview",plan:"standard",description:"See current streaks, best effort and a monthly consistency snapshot."},
    {name:"Basic morning, afternoon and evening routines",plan:"standard",description:"Create ordered routines and mark each step as complete."},
    {name:"Categories and habit targets",plan:"standard",description:"Group habits and measure pages, minutes, repetitions or other targets."},
    {name:"Habit stacking and cue planning",plan:"advanced",description:"Connect a new behaviour to an existing action or daily trigger."},
    {name:"Reward planning and reflection journal",plan:"advanced",description:"Define meaningful rewards and review what helped or interrupted progress."},
    {name:"Flexible weekly and monthly targets",plan:"advanced",description:"Set a weekly target rather than requiring completion every day."},
    {name:"Scheduled reminders",plan:"advanced",description:"Configure reminders for your selected habit times."},
    {name:"7-day and 30-day reports",plan:"advanced",description:"Compare completion rates and consistency across periods."},
    {name:"Habit-by-habit performance trends",plan:"advanced",description:"Find which habits are working and where your routine needs adjustment."},
    {name:"Routine time-blocking",plan:"pro",description:"Allocate time windows and estimated durations to routine steps."},
    {name:"Step dependencies and routine sequences",plan:"pro",description:"Build structured routines where steps depend on earlier actions."},
    {name:"90-day advanced insights",plan:"pro",description:"Review longer-term trends, consistency patterns and progress."},
    {name:"Personalised recommendations",plan:"pro",description:"Use your recorded activity to surface practical improvement suggestions."},
    {name:"Advanced routine optimisation",plan:"pro",description:"Review routine efficiency and make structured adjustments."}
  ];
  function renderPlanFeatures(){
    const selected=state.featurePreview;
    const previewRank=planRank[selected];
    $("plan-feature-grid").innerHTML=featureCatalog.map(feature=>{
      const locked=planRank[feature.plan]>previewRank;
      const visible=planRank[feature.plan]<=previewRank;
      return `<article class="hb-feature ${locked?"is-locked":""}"><div class="feature-preview"><strong>${esc(feature.name)}</strong><p>${esc(feature.description)}</p><span class="feature-tier">${feature.plan.toUpperCase()}</span></div></article>`;
    }).join("");
    document.querySelectorAll("[data-plan-preview]").forEach(button=>button.classList.toggle("active",button.dataset.planPreview===selected));
    const own=state.plan===selected;
    setText("upgrade-note-title",own?`${planTitle(state.plan)} is your active plan.`:`Explore ${planTitle(selected)} features.`);
    setText("upgrade-note-copy",own?"Your subscription is verified. Features above your tier remain locked.":`This preview shows the tools included with ${planTitle(selected)}. Your account currently has ${planTitle(state.plan)} access.`);
    $("upgrade-link").textContent=own?"Manage subscription":"View upgrade options";
  }
  function updateLockedFields(){
    document.querySelectorAll("[data-required-plan]").forEach(box=>{
      const required=box.dataset.requiredPlan;
      const overlay=box.querySelector(".hb-lock-overlay");
      if(overlay)overlay.hidden=allowed(required);
      box.querySelectorAll("input,textarea,select").forEach(field=>field.disabled=!allowed(required));
    });
  }
  function setChecks(containerId,values){
    const set=new Set(values||[]);
    document.querySelectorAll(`#${containerId} input[type="checkbox"]`).forEach(input=>input.checked=set.has(Number(input.value)));
  }
  function getChecks(containerId){
    return [...document.querySelectorAll(`#${containerId} input[type="checkbox"]:checked`)].map(input=>Number(input.value));
  }
  function resetHabitForm(){
    $("habit-form").reset();$("habit-id").value="";$("habit-target").value="1";$("habit-unit").value="times";
    $("habit-dialog-title").textContent="Create a habit";$("habit-form-message").textContent="";
    setChecks("weekday-field",[1,2,3,4,5]);
  }
  function openHabitEditor(habit=null){
    resetHabitForm();
    if(habit){
      $("habit-id").value=habit.id;$("habit-name").value=habit.name;$("habit-description").value=habit.description||"";
      $("habit-category").value=habit.category;$("habit-difficulty").value=habit.difficulty;$("habit-frequency").value=habit.frequency;
      $("habit-target").value=habit.target_value;$("habit-unit").value=habit.target_unit;$("habit-time").value=habit.preferred_time||"";
      $("habit-cue").value=habit.cue||"";$("habit-reward").value=habit.reward||"";
      setChecks("weekday-field",habit.weekdays||[]);
      $("habit-dialog-title").textContent="Edit habit";
    }
    updateLockedFields();openDialog("habit-dialog");
  }
  function initWeekdayVisibility(){
    $("habit-frequency").addEventListener("change",()=>{
      $("weekday-field").hidden=$("habit-frequency").value!=="weekly";
    });
  }
  async function saveHabit(event){
    event.preventDefault();
    const id=$("habit-id").value;
    const frequency=$("habit-frequency").value;
    const weekdays=getChecks("weekday-field");
    if(frequency==="weekly"&&!weekdays.length){$("habit-form-message").textContent="Choose at least one day.";return;}
    if(!state.user)return;
    const payload={
      user_id:state.user.id,name:$("habit-name").value.trim(),description:$("habit-description").value.trim()||null,
      category:$("habit-category").value,difficulty:$("habit-difficulty").value,frequency,
      weekdays:frequency==="weekly"?weekdays:frequency==="weekdays"?[1,2,3,4,5]:frequency==="weekends"?[0,6]:[0,1,2,3,4,5,6],
      target_value:Number($("habit-target").value),target_unit:$("habit-unit").value.trim()||"times",
      preferred_time:$("habit-time").value||null,status:"active"
    };
    if(allowed("advanced")){payload.cue=$("habit-cue").value.trim()||null;payload.reward=$("habit-reward").value.trim()||null;}
    $("habit-save").disabled=true;$("habit-form-message").textContent="Saving…";
    try{
      let result;
      if(id)result=await db.from("habits").update(payload).eq("id",id).eq("user_id",state.user.id);
      else result=await db.from("habits").insert(payload);
      if(result.error)throw result.error;
      closeDialog("habit-dialog");await loadAll();toast(id?"Habit updated.":"Habit created.");
    }catch(error){$("habit-form-message").textContent=error.message;alertMessage(`Could not save the habit: ${error.message}`,true);}
    finally{$("habit-save").disabled=false;}
  }
  function openCheckin(habit){
    $("checkin-form").reset();$("checkin-habit-id").value=habit.id;
    $("checkin-title").textContent=habit.name;$("checkin-amount").value=habit.target_value||1;
    const log=logFor(habit.id);if(log){$("checkin-amount").value=log.amount;$("checkin-note").value=log.note||"";}
    $("checkin-message").textContent="";openDialog("checkin-dialog");
  }
  async function saveCheckin(event){
    event.preventDefault();
    const habitId=$("checkin-habit-id").value;
    const habit=state.habits.find(h=>h.id===habitId);
    if(!habit)return;
    const amount=Number($("checkin-amount").value);
    if(!Number.isFinite(amount)||amount<=0){$("checkin-message").textContent="Enter an amount greater than zero.";return;}
    const payload={user_id:state.user.id,habit_id:habitId,log_date:today(),amount,status:amount>=Number(habit.target_value)?"completed":"partial",note:$("checkin-note").value.trim()||null,updated_at:new Date().toISOString()};
    $("checkin-form").querySelector('button[type="submit"]').disabled=true;
    try{
      const existing=logFor(habitId);
      const result=existing?await db.from("habit_logs").update(payload).eq("id",existing.id).eq("user_id",state.user.id):await db.from("habit_logs").insert(payload);
      if(result.error)throw result.error;
      closeDialog("checkin-dialog");await loadAll();toast(payload.status==="completed"?"Habit completed. Well done.":"Progress saved.");
    }catch(error){$("checkin-message").textContent=error.message;alertMessage(`Could not save check-in: ${error.message}`,true);}
    finally{$("checkin-form").querySelector('button[type="submit"]').disabled=false;}
  }
  async function archiveHabit(habit){
    const next=habit.status==="archived"?"active":"archived";
    if(!confirm(`${next==="archived"?"Archive":"Restore"} "${habit.name}"?`))return;
    const {error}=await db.from("habits").update({status:next,updated_at:new Date().toISOString()}).eq("id",habit.id).eq("user_id",state.user.id);
    if(error)throw error;await loadAll();toast(next==="archived"?"Habit archived.":"Habit restored.");
  }
  function resetRoutineForm(){
    $("routine-form").reset();$("routine-id").value="";$("routine-dialog-title").textContent="Build a routine";
    $("routine-form-message").textContent="";$("routine-step-fields").innerHTML="";
    addRoutineStep();
    setChecks("routine-weekdays",[1,2,3,4,5]);
  }
  function addRoutineStep(title="",minutes=""){
    const row=document.createElement("div");row.className="hb-step-row";
    row.innerHTML=`<input type="text" maxlength="100" placeholder="Routine step" required value="${esc(title)}"><input type="number" min="1" max="240" placeholder="Minutes" value="${esc(minutes)}"><button type="button" aria-label="Remove step">×</button>`;
    row.querySelector("button").addEventListener("click",()=>row.remove());
    $("routine-step-fields").appendChild(row);
  }
  function openRoutineEditor(routine=null){
    resetRoutineForm();
    if(routine){
      $("routine-id").value=routine.id;$("routine-name").value=routine.name;$("routine-description").value=routine.description||"";
      $("routine-period").value=routine.period;$("routine-time").value=routine.start_time?.slice(0,5)||"";
      setChecks("routine-weekdays",routine.weekdays||[]);
      $("routine-dialog-title").textContent="Edit routine";
      $("routine-step-fields").innerHTML="";
      state.routineItems.filter(i=>i.routine_id===routine.id&&i.is_active!==false).sort((a,b)=>a.position-b.position).forEach(i=>addRoutineStep(i.title,i.estimated_minutes||"",i.id));
    }
    updateLockedFields();openDialog("routine-dialog");
  }
  async function saveRoutine(event){
    event.preventDefault();
    const id=$("routine-id").value;
    const steps=[...$("routine-step-fields").querySelectorAll(".hb-step-row")].map(row=>({title:row.querySelector('input[type="text"]').value.trim(),minutes:Number(row.querySelector('input[type="number"]').value)||null})).filter(s=>s.title);
    if(!steps.length){$("routine-form-message").textContent="Add at least one routine step.";return;}
    const weekdays=getChecks("routine-weekdays");
    if(!weekdays.length){$("routine-form-message").textContent="Choose at least one day.";return;}
    const payload={user_id:state.user.id,name:$("routine-name").value.trim(),description:$("routine-description").value.trim()||null,period:$("routine-period").value,start_time:$("routine-time").value||null,weekdays,status:"active",updated_at:new Date().toISOString()};
    $("routine-save").disabled=true;$("routine-form-message").textContent="Saving routine…";
    try{
      let routineId=id;
      if(id){
        const {error}=await db.from("routines").update(payload).eq("id",id).eq("user_id",state.user.id);if(error)throw error;
      }else{
        const {data,error}=await db.from("routines").insert(payload).select("id").single();if(error)throw error;routineId=data.id;
      }
      const existingItems=state.routineItems.filter(item=>item.routine_id===routineId&&item.is_active!==false);
      const submittedIds=steps.map((step,index)=>{
        const row=[...$("routine-step-fields").querySelectorAll(".hb-step-row")][index];
        return row?.dataset.itemId || null;
      }).filter(Boolean);
      for(let index=0;index<steps.length;index++){
        const row=[...$("routine-step-fields").querySelectorAll(".hb-step-row")][index];
        const itemPayload={title:steps[index].title,position:index+1,estimated_minutes:steps[index].minutes,is_active:true};
        if(row?.dataset.itemId){
          const {error}=await db.from("routine_items").update(itemPayload).eq("id",row.dataset.itemId).eq("user_id",state.user.id);
          if(error)throw error;
        }else{
          const {error}=await db.from("routine_items").insert({...itemPayload,user_id:state.user.id,routine_id:routineId});
          if(error)throw error;
        }
      }
      const removed=existingItems.filter(item=>!submittedIds.includes(item.id));
      for(const item of removed){
        const {error}=await db.from("routine_items").update({is_active:false}).eq("id",item.id).eq("user_id",state.user.id);
        if(error)throw error;
      }
      closeDialog("routine-dialog");await loadAll();toast(id?"Routine updated.":"Routine created.");
    }catch(error){$("routine-form-message").textContent=error.message;alertMessage(`Could not save routine: ${error.message}`,true);}
    finally{$("routine-save").disabled=false;}
  }
  async function toggleRoutineStep(input){
    const routineId=input.dataset.routineId,itemId=input.dataset.itemId,checked=input.checked;
    const payload={user_id:state.user.id,routine_id:routineId,routine_item_id:itemId,log_date:today(),is_completed:checked,completed_at:checked?new Date().toISOString():null,updated_at:new Date().toISOString()};
    try{
      const existing=state.routineLogs.find(l=>l.routine_item_id===itemId);
      const result=existing?await db.from("routine_item_logs").update(payload).eq("id",existing.id).eq("user_id",state.user.id):await db.from("routine_item_logs").insert(payload);
      if(result.error)throw result.error;await loadAll();
    }catch(error){input.checked=!checked;alertMessage(`Could not update routine step: ${error.message}`,true);}
  }
  async function archiveRoutine(routine){
    if(!confirm(`Archive "${routine.name}"?`))return;
    const {error}=await db.from("routines").update({status:"archived",updated_at:new Date().toISOString()}).eq("id",routine.id).eq("user_id",state.user.id);
    if(error)throw error;await loadAll();toast("Routine archived.");
  }
  function initInteractions(){
    $("add-habit-open").addEventListener("click",()=>openHabitEditor());
    $("add-routine-open").addEventListener("click",()=>openRoutineEditor());
    $("routine-create-inline").addEventListener("click",()=>openRoutineEditor());
    $("habit-form").addEventListener("submit",saveHabit);
    $("checkin-form").addEventListener("submit",saveCheckin);
    $("routine-form").addEventListener("submit",saveRoutine);
    $("add-routine-step").addEventListener("click",()=>addRoutineStep());
    $("habit-search").addEventListener("input",renderHabits);
    $("habit-frequency").addEventListener("change",()=>{$("weekday-field").hidden=$("habit-frequency").value!=="weekly";});
    document.querySelectorAll("[data-close-dialog]").forEach(button=>button.addEventListener("click",()=>closeDialog(button.dataset.closeDialog)));
    document.querySelectorAll("[data-habit-filter]").forEach(button=>button.addEventListener("click",()=>{
      state.filter=button.dataset.habitFilter;
      document.querySelectorAll("[data-habit-filter]").forEach(b=>b.classList.toggle("active",b===button));renderHabits();
    }));
    document.querySelectorAll("[data-plan-preview]").forEach(button=>button.addEventListener("click",()=>{
      state.featurePreview=button.dataset.planPreview;renderPlanFeatures();
    }));
    $("habit-list").addEventListener("click",async event=>{
      const button=event.target.closest("[data-action]");if(!button)return;
      const habit=state.habits.find(h=>h.id===button.dataset.id);if(!habit)return;
      try{
        if(button.dataset.action==="checkin")openCheckin(habit);
        if(button.dataset.action==="edit-habit")openHabitEditor(habit);
        if(button.dataset.action==="archive-habit")await archiveHabit(habit);
      }catch(error){alertMessage(error.message,true);}
    });
    $("routine-list").addEventListener("click",async event=>{
      const button=event.target.closest("[data-action]");if(!button)return;
      const routine=state.routines.find(r=>r.id===button.dataset.id);if(!routine)return;
      try{
        if(button.dataset.action==="edit-routine")openRoutineEditor(routine);
        if(button.dataset.action==="archive-routine")await archiveRoutine(routine);
      }catch(error){alertMessage(error.message,true);}
    });
    $("routine-list").addEventListener("change",event=>{
      if(event.target.matches('[data-action="routine-step"]'))toggleRoutineStep(event.target);
    });
  }
  function showError(error){
    console.error("LifeTrack Habits & Routines:",error);
    alertMessage(error?.message||"We could not load your habit data. Refresh and try again.",true);
    showApp();
  }
  async function initialize(userData){
    if(state.user)return;
    state.user=userData;
    if(!db){showApp();throw new Error("Supabase client is unavailable. Check supabase.js.");}
    if(!userData?.id)throw new Error("Your signed-in account could not be verified.");
    const {data:sub,error}=await db.from("subscriptions").select("id,plan,status,starts_at,ends_at").eq("user_id",userData.id).eq("status","active").order("ends_at",{ascending:false}).limit(1).maybeSingle();
    if(error)throw error;
    if(!validSubscription(sub)){location.replace("pay.html");return;}
    state.subscription=sub;state.plan=normalizePlan(sub.plan);
    await loadProfile(userData);
    await loadAll();
    showApp();
  }
  function start(){
    initTheme();initNavigation();initConnectivity();initInteractions();initWeekdayVisibility();
    $("weekday-field").hidden=true;
    if(window.lifeTrackUser?.id){initialize(window.lifeTrackUser).catch(showError);}
    document.addEventListener("lifetrack:ready",event=>{
      const user=event.detail||window.lifeTrackUser;
      if(user?.id)initialize(user).catch(showError);
    },{once:true});
    setTimeout(()=>{
      if(!$("habits-shell").classList.contains("ready")&&!state.user){
        $("habits-loading").hidden=true;
        alertMessage("Account verification is taking longer than expected. Refresh the page or sign in again.",true);
      }
    },12000);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
