/* LifeTrack Tasks & Responsibilities
   Reads the authenticated user's subscription from Supabase.
   Base tasks use public.lifetrack_tasks. Advanced metadata uses
   public.lifetrack_task_extensions (see tasks.sql).
*/
(() => {
  "use strict";
  const db = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);
  const state = { user:null, plan:"standard", tasks:[], extensions:new Map(), view:"list", month:new Date(), chart:null, busy:false };
  const rank = { standard:1, advanced:2, premium:3 };
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const dateKey = d => { const x=new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`; };
  const today = () => dateKey(new Date());
  const planLabel = p => p==="premium"?"Premium":p==="advanced"?"Advanced":"Standard";
  const has = feature => rank[state.plan] >= rank[feature];
  const extFor = id => state.extensions.get(id) || {};
  function toast(message){const el=$("taskToast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3200);}
  function notice(message){const el=$("systemNotice");el.hidden=!message;el.textContent=message||"";}
  function applyTheme(){const saved=localStorage.getItem("lifetrack-theme")||"light";document.body.classList.toggle("dark-theme",saved==="dark");document.querySelectorAll(".theme-toggle").forEach(b=>b.onclick=()=>{const dark=!document.body.classList.contains("dark-theme");document.body.classList.toggle("dark-theme",dark);localStorage.setItem("lifetrack-theme",dark?"dark":"light");});}
  function showApp(){ $("taskLoading").hidden=true; $("taskApp").hidden=false; }
  function applyEntitlements(){
    $("planChip").textContent=`${planLabel(state.plan)} plan`;
    document.querySelectorAll("[data-feature]").forEach(el=>{
      const required=el.dataset.feature;
      if(el.classList.contains("view-tab")) el.hidden=!has(required);
      else if(el.classList.contains("coach-promo")) el.hidden=!has(required);
      else el.hidden=!has(required);
    });
    document.querySelectorAll("[data-locked]").forEach(el=>el.hidden=has(el.dataset.locked));
    $("taskEstimate").disabled=!has("advanced");
  }
  function subscriptionIsValid(s){
    const now=Date.now();
    return !!s && s.status==="active" && (!s.starts_at || new Date(s.starts_at).getTime()<=now) && (!s.ends_at || new Date(s.ends_at).getTime()>now);
  }
  async function loadEntitlements(user){
    const {data:s,error}=await db.from("subscriptions").select("plan,status,starts_at,ends_at").eq("user_id",user.id).maybeSingle();
    if(error) throw new Error("Subscription verification failed: "+error.message);
    if(!subscriptionIsValid(s)) throw new Error("Your subscription is not active. Please renew to continue.");
    const raw=String(s.plan||"standard").toLowerCase();
    state.plan=(raw==="pro"||raw==="premium")?"premium":raw==="advanced"?"advanced":"standard";
    applyEntitlements();
  }
  async function loadTasks(){
    const {data,error}=await db.from("lifetrack_tasks").select("*").eq("user_id",state.user.id).order("task_date",{ascending:true}).order("created_at",{ascending:false}).limit(1000);
    if(error) throw error;
    state.tasks=data||[];
    state.extensions.clear();
    if(has("advanced") && state.tasks.length){
      const {data:ext,error:extError}=await db.from("lifetrack_task_extensions").select("*").eq("user_id",state.user.id);
      if(extError){
        console.warn("Task extensions are unavailable:",extError.message);
        notice("Core tasks are connected. Advanced details need the tasks.sql database migration before checklists, recurrence and reminders can sync across devices.");
      } else (ext||[]).forEach(row=>state.extensions.set(row.task_id,row));
    }
    render();
  }
  function filteredTasks(){
    const q=$("taskSearch").value.trim().toLowerCase(),status=$("filterStatus").value,priority=$("filterPriority").value,date=$("filterDate").value;
    const now=new Date();const end=new Date();end.setDate(end.getDate()+7);
    return state.tasks.filter(t=>{
      if(q && !(t.title+" "+(t.description||"")+" "+(t.category||"")).toLowerCase().includes(q)) return false;
      if(status!=="all"&&t.status!==status)return false;
      if(priority!=="all"&&t.priority!==priority)return false;
      if(date==="today"&&t.task_date!==today())return false;
      if(date==="week"&&(t.task_date<today()||t.task_date>dateKey(end)))return false;
      if(date==="overdue"&&!(t.task_date<today()&&t.status!=="completed"))return false;
      return true;
    });
  }
  function taskCard(t){
    const ext=extFor(t.id),done=t.status==="completed";
    const checklist=Array.isArray(ext.checklist)?ext.checklist:[];
    return `<article class="task-item">
      <input class="task-check" type="checkbox" data-complete="${t.id}" ${done?"checked":""} aria-label="Mark ${esc(t.title)} complete">
      <div class="task-copy"><strong>${esc(t.title)}</strong><p>${esc(t.description||"No description")}</p>
      <div class="task-meta"><span class="pill ${esc(t.priority)}">${esc(t.priority)} priority</span><span class="pill">${esc(t.category||"Uncategorised")}</span><span class="pill">${esc(t.task_date||"No date")}${t.due_time?" · "+esc(t.due_time.slice(0,5)):""}</span><span class="pill ${done?"completed":""}">${esc(t.status.replace("_"," "))}</span></div>
      ${checklist.length?`<div class="task-meta">${checklist.map((item,i)=>`<label class="pill"><input style="display:inline;width:auto;margin:0 4px 0 0" type="checkbox" data-check="${t.id}" data-index="${i}" ${item.done?"checked":""}>${esc(item.text)}</label>`).join("")}</div>`:""}
      ${ext.recurrence&&ext.recurrence!=="none"?`<div class="task-meta"><span class="pill">Repeats ${esc(ext.recurrence)}</span></div>`:""}
      </div><div class="task-actions"><button type="button" data-edit="${t.id}">Edit</button><button type="button" data-delete="${t.id}" class="delete">Delete</button></div></article>`;
  }
  function renderList(){
    const list=filteredTasks();$("taskCount").textContent=`${list.length} TASKS`;
    $("taskList").innerHTML=list.length?list.map(taskCard).join(""):`<div class="empty-state">No tasks match these filters. Create a task or change your search.</div>`;
    $("taskList").querySelectorAll("[data-complete]").forEach(el=>el.addEventListener("change",()=>setStatus(el.dataset.complete,el.checked?"completed":"pending")));
    $("taskList").querySelectorAll("[data-edit]").forEach(el=>el.addEventListener("click",()=>editTask(el.dataset.edit)));
    $("taskList").querySelectorAll("[data-delete]").forEach(el=>el.addEventListener("click",()=>deleteTask(el.dataset.delete)));
    $("taskList").querySelectorAll("[data-check]").forEach(el=>el.addEventListener("change",()=>toggleChecklist(el.dataset.check,Number(el.dataset.index),el.checked)));
  }
  function renderKanban(){
    const groups={pending: $("kanbanPending"),in_progress:$("kanbanProgress"),completed:$("kanbanCompleted")};
    Object.entries(groups).forEach(([status,host])=>{const rows=state.tasks.filter(t=>t.status===status);host.innerHTML=rows.length?rows.map(t=>`<div class="kanban-card"><strong>${esc(t.title)}</strong><p>${esc(t.task_date)}</p></div>`).join(""):"<p class='muted'>No tasks</p>";});
  }
  function renderCalendar(){
    const y=state.month.getFullYear(),m=state.month.getMonth();$("calendarMonth").textContent=state.month.toLocaleDateString("en",{month:"long",year:"numeric"});
    const first=new Date(y,m,1),start=first.getDay(),days=new Date(y,m+1,0).getDate(),cells=[];
    ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].forEach(d=>cells.push(`<div class="calendar-cell"><b>${d}</b></div>`));
    for(let i=0;i<start;i++)cells.push(`<div class="calendar-cell"></div>`);
    for(let d=1;d<=days;d++){const key=dateKey(new Date(y,m,d));const rows=state.tasks.filter(t=>t.task_date===key);cells.push(`<div class="calendar-cell"><b>${d}</b>${rows.slice(0,3).map(t=>`<small title="${esc(t.title)}">${esc(t.title)}</small>`).join("")}${rows.length>3?`<small>+${rows.length-3} more</small>`:""}</div>`);}
    $("calendarGrid").innerHTML=cells.join("");
  }
  async function renderAnalytics(){
    $("completionRate").textContent="…";$("monthTasks").textContent="…";$("dailyAverage").textContent="…";
    const {data,error}=await db.rpc("get_premium_task_analytics");
    if(error){console.error("Premium analytics check failed:",error);toast("Premium analytics could not be verified. Apply the latest tasks.sql migration.");return;}
    const a=data||{};const rate=Number(a.total)?Math.round(Number(a.completed||0)/Number(a.total)*100):0;
    $("completionRate").textContent=rate+"%";$("monthTasks").textContent=Number(a.month_total||0);$("dailyAverage").textContent=Number(a.daily_average||0);
    if(!window.Chart)return;
    const points=Array.isArray(a.last_7_days)?a.last_7_days:[];
    state.chart?.destroy();state.chart=new Chart($("taskChart"),{type:"bar",data:{labels:points.map(x=>new Date(x.date+"T12:00:00").toLocaleDateString("en",{weekday:"short"})),datasets:[{label:"Completed tasks",data:points.map(x=>Number(x.completed||0)),backgroundColor:"#3867e8",borderRadius:7}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}}}}});
  }
  function renderHistory(){
    const rows=state.tasks.filter(t=>t.status==="completed").sort((a,b)=>new Date(b.completed_at||b.updated_at)-new Date(a.completed_at||a.updated_at)).slice(0,15);
    $("completedHistory").innerHTML=rows.length?rows.map(t=>`<div class="history-row"><strong>${esc(t.title)}</strong><span>Completed ${t.completed_at?new Date(t.completed_at).toLocaleDateString():""}</span></div>`).join(""):"<div class='empty-state'>Completed tasks will appear here.</div>";
  }
  function renderStats(){
    const done=state.tasks.filter(t=>t.status==="completed").length,progress=state.tasks.filter(t=>t.status==="in_progress").length,overdue=state.tasks.filter(t=>t.status!=="completed"&&t.task_date<today()).length,todayRows=state.tasks.filter(t=>t.task_date===today()),todayDone=todayRows.filter(t=>t.status==="completed").length,pct=todayRows.length?Math.round(todayDone/todayRows.length*100):0;
    $("statTotal").textContent=state.tasks.length;$("statCompleted").textContent=done;$("statProgress").textContent=progress;$("statOverdue").textContent=overdue;
    $("progressPercent").textContent=pct+"%";$("progressBar").style.width=pct+"%";$("progressCaption").textContent=todayRows.length?`${todayDone} of ${todayRows.length} tasks completed today`:"No tasks scheduled for today.";
  }
  function render(){
    renderStats();renderList();renderKanban();renderCalendar();renderHistory();
    if(state.view==="analytics"&&has("premium"))renderAnalytics();
  }
  function switchView(view){
    if(view==="kanban"&&!has("advanced")||view==="calendar"&&!has("advanced")||view==="analytics"&&!has("premium")){toast("This view is not included in your current plan.");return;}
    state.view=view;
    document.querySelectorAll(".view-tab").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
    $("taskList").hidden=view!=="list";$("kanbanView").hidden=view!=="kanban";$("calendarView").hidden=view!=="calendar";$("analyticsView").hidden=view!=="analytics";
    if(view==="analytics")renderAnalytics();
  }
  function resetForm(){
    $("taskForm").reset();$("taskId").value="";$("taskDate").value=today();$("taskPriority").value="normal";$("taskStatus").value="pending";$("taskRecurrence").value="none";$("formHeading").textContent="Create a task";$("saveTask").textContent="Save task";$("cancelEdit").hidden=true;
  }
  function editTask(id){
    const t=state.tasks.find(x=>x.id===id);if(!t)return;const ext=extFor(id);
    $("taskId").value=t.id;$("taskTitle").value=t.title;$("taskDescription").value=t.description||"";$("taskDate").value=t.task_date;$("taskTime").value=t.due_time||"";$("taskPriority").value=t.priority;$("taskCategory").value=t.category||"personal";$("taskStatus").value=t.status;
    $("taskChecklist").value=(ext.checklist||[]).map(x=>x.text).join("\n");$("taskRecurrence").value=ext.recurrence||"none";$("taskEstimate").value=ext.estimated_minutes||"";$("taskReminder").value=ext.reminder_at?new Date(ext.reminder_at).toISOString().slice(0,16):"";$("taskLabels").value=(ext.labels||[]).join(", ");$("taskWaitingFor").value=ext.waiting_for||"";$("taskDelegatedTo").value=ext.delegated_to||"";$("taskBlockStart").value=ext.time_block_start?new Date(ext.time_block_start).toISOString().slice(0,16):"";$("taskBlockEnd").value=ext.time_block_end?new Date(ext.time_block_end).toISOString().slice(0,16):"";
    $("formHeading").textContent="Edit task";$("saveTask").textContent="Update task";$("cancelEdit").hidden=false;$("editorPanel").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function saveTask(event){
    event.preventDefault();if(state.busy)return;
    const title=$("taskTitle").value.trim();if(!title)return toast("Enter a task title.");
    const payload={user_id:state.user.id,title,description:$("taskDescription").value.trim()||null,task_date:$("taskDate").value,due_time:$("taskTime").value||null,priority:$("taskPriority").value,status:$("taskStatus").value,category:$("taskCategory").value,completed_at:$("taskStatus").value==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()};
    state.busy=true;$("saveTask").disabled=true;
    try{
      const id=$("taskId").value;let saved;
      if(id){const {data,error}=await db.from("lifetrack_tasks").update(payload).eq("id",id).eq("user_id",state.user.id).select().single();if(error)throw error;saved=data;}
      else{const {data,error}=await db.from("lifetrack_tasks").insert(payload).select().single();if(error)throw error;saved=data;}
      if(has("advanced")){
        // Keep the task id in the form before saving extension data. If the
        // extension migration is not installed yet, retrying updates this task
        // instead of accidentally inserting a duplicate.
        $("taskId").value = saved.id;
        const checklist=$("taskChecklist").value.split("\n").map(x=>x.trim()).filter(Boolean).map(text=>({text,done:false}));
        const ext={task_id:saved.id,user_id:state.user.id,checklist,recurrence:$("taskRecurrence").value,estimated_minutes:$("taskEstimate").value?Number($("taskEstimate").value):null,reminder_at:$("taskReminder").value?new Date($("taskReminder").value).toISOString():null,labels:$("taskLabels").value.split(",").map(x=>x.trim()).filter(Boolean),waiting_for:$("taskWaitingFor").value.trim()||null,delegated_to:$("taskDelegatedTo").value.trim()||null,time_block_start:$("taskBlockStart").value?new Date($("taskBlockStart").value).toISOString():null,time_block_end:$("taskBlockEnd").value?new Date($("taskBlockEnd").value).toISOString():null,updated_at:new Date().toISOString()};
        const {error:extError}=await db.from("lifetrack_task_extensions").upsert(ext,{onConflict:"task_id"});
        if(extError)throw new Error("Task saved, but advanced details were not saved. Apply tasks.sql and retry the advanced details. "+extError.message);
      }
      resetForm();await loadTasks();toast(id?"Task updated.":"Task created.");
    }catch(e){console.error(e);toast(e.message||"Could not save task.");}
    finally{state.busy=false;$("saveTask").disabled=false;}
  }
  async function setStatus(id,status){
    const task=state.tasks.find(t=>t.id===id);if(!task)return;
    const payload={status,completed_at:status==="completed"?new Date().toISOString():null,updated_at:new Date().toISOString()};
    const {error}=await db.from("lifetrack_tasks").update(payload).eq("id",id).eq("user_id",state.user.id);
    if(error){toast(error.message);return;}
    if(status==="completed")await createNextRecurring(task);
    await loadTasks();toast(status==="completed"?"Task completed.":"Task status updated.");
  }
  async function createNextRecurring(task){
    const ext=extFor(task.id),freq=ext.recurrence;if(!freq||freq==="none")return;
    const d=new Date(task.task_date+"T12:00:00");if(freq==="daily")d.setDate(d.getDate()+1);if(freq==="weekly")d.setDate(d.getDate()+7);if(freq==="monthly")d.setMonth(d.getMonth()+1);
    const {data:newTask,error}=await db.from("lifetrack_tasks").insert({user_id:state.user.id,title:task.title,description:task.description,task_date:dateKey(d),due_time:task.due_time,priority:task.priority,status:"pending",category:task.category}).select().single();
    if(error){console.warn("Could not create next recurring task",error);return;}
    const copy={...ext,task_id:newTask.id,user_id:state.user.id,checklist:(ext.checklist||[]).map(x=>({...x,done:false})),reminder_at:null,reminder_sent_at:null};
    delete copy.id;await db.from("lifetrack_task_extensions").upsert(copy,{onConflict:"task_id"});
  }
  async function toggleChecklist(id,index,done){
    const ext={...extFor(id)},items=[...(ext.checklist||[])];if(!items[index])return;items[index]={...items[index],done};ext.checklist=items;
    const {error}=await db.from("lifetrack_task_extensions").upsert({task_id:id,user_id:state.user.id,checklist:items,recurrence:ext.recurrence||"none",estimated_minutes:ext.estimated_minutes||null,reminder_at:ext.reminder_at||null,labels:ext.labels||[],waiting_for:ext.waiting_for||null,delegated_to:ext.delegated_to||null,time_block_start:ext.time_block_start||null,time_block_end:ext.time_block_end||null},{onConflict:"task_id"});
    if(error){toast(error.message);return;}state.extensions.set(id,{...ext,checklist:items});renderList();
  }
  async function deleteTask(id){
    if(!confirm("Delete this task permanently?"))return;
    const {error}=await db.from("lifetrack_tasks").delete().eq("id",id).eq("user_id",state.user.id);
    if(error){toast(error.message);return;}await loadTasks();toast("Task deleted.");
  }
  function exportCSV(){
    if(!has("advanced"))return toast("CSV export requires Advanced or Premium.");
    const cols=["Title","Description","Date","Time","Priority","Status","Category","Created"];
    const csv=[cols,...state.tasks.map(t=>[t.title,t.description,t.task_date,t.due_time,t.priority,t.status,t.category,t.created_at])].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=`lifetrack-tasks-${today()}.csv`;a.click();URL.revokeObjectURL(url);
  }
  function initReminderWatcher(){
    if(!has("advanced"))return;
    const check=()=>{const now=Date.now();for(const [id,ext] of state.extensions){if(ext.reminder_at&&!ext.reminder_sent_at&&new Date(ext.reminder_at).getTime()<=now){const title=state.tasks.find(t=>t.id===id)?.title||"Task due";toast("Reminder: "+title);if("Notification"in window&&Notification.permission==="granted")new Notification("LifeTrack task reminder",{body:title});const sentAt=new Date().toISOString();ext.reminder_sent_at=sentAt;db.from("lifetrack_task_extensions").update({reminder_sent_at:sentAt}).eq("task_id",id).eq("user_id",state.user.id).then(({error})=>{if(error)console.warn("Could not record reminder delivery",error);});}}};
    check();setInterval(check,30000);
  }
  let focusSeconds=25*60,focusTimer=null;
  function paintFocus(){const m=Math.floor(focusSeconds/60),s=focusSeconds%60;$("focusClock").textContent=String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");}
  function initFocusTimer(){
    const saved=Number(localStorage.getItem("lifetrack-task-focus-seconds"));if(Number.isFinite(saved)&&saved>0)focusSeconds=saved;paintFocus();
    $("focusStart").onclick=()=>{if(focusTimer)return;const mins=Math.max(1,Math.min(180,Number($("focusMinutes").value)||25));if(focusSeconds<=0)focusSeconds=mins*60;$("focusStatus").textContent="Focus session running";focusTimer=setInterval(()=>{focusSeconds=Math.max(0,focusSeconds-1);paintFocus();localStorage.setItem("lifetrack-task-focus-seconds",String(focusSeconds));if(focusSeconds===0){clearInterval(focusTimer);focusTimer=null;$("focusStatus").textContent="Session complete. Take a short break.";toast("Focus session completed.");}},1000);};
    $("focusPause").onclick=()=>{if(focusTimer)clearInterval(focusTimer);focusTimer=null;$("focusStatus").textContent="Timer paused";};
    $("focusReset").onclick=()=>{if(focusTimer)clearInterval(focusTimer);focusTimer=null;focusSeconds=Math.max(1,Math.min(180,Number($("focusMinutes").value)||25))*60;localStorage.setItem("lifetrack-task-focus-seconds",String(focusSeconds));paintFocus();$("focusStatus").textContent="Timer reset";};
    $("focusMinutes").onchange=()=>{if(!focusTimer){focusSeconds=Math.max(1,Math.min(180,Number($("focusMinutes").value)||25))*60;paintFocus();}};
    window.addEventListener("beforeunload",()=>{if(focusTimer)clearInterval(focusTimer);});
  }
  function bind(){
    $("taskForm").addEventListener("submit",saveTask);$("cancelEdit").onclick=resetForm;
    ["taskSearch","filterStatus","filterPriority","filterDate"].forEach(id=>$(id).addEventListener("input",renderList));
    document.querySelectorAll(".view-tab").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.view)));
    $("prevMonth").onclick=()=>{state.month.setMonth(state.month.getMonth()-1);renderCalendar();};$("nextMonth").onclick=()=>{state.month.setMonth(state.month.getMonth()+1);renderCalendar();};
    $("exportTasks").onclick=exportCSV;
    $("taskReminder").addEventListener("focus",()=>{if("Notification"in window&&Notification.permission==="default")Notification.requestPermission();});
    applyTheme();resetForm();if(has("advanced"))initFocusTimer();
  }
  async function initialize(user){
    if(!user?.id||!db||state.user)return;state.user=user;
    try{
      bind();await loadEntitlements(user);await loadTasks();initReminderWatcher();
      $("todayDate").textContent=new Date().toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"});
      $("todayDay").textContent=new Date().toLocaleDateString("en-KE",{weekday:"long"});
      showApp();
    }catch(e){console.error("Tasks activity failed:",e);$("taskLoading").innerHTML=`<div class="empty-state"><h2>Tasks could not load</h2><p>${esc(e.message)}</p><a href="pay.html">Review subscription</a> · <button onclick="location.reload()">Retry</button></div>`;}
  }
  document.addEventListener("lifetrack:ready",e=>initialize(e.detail));
  if(window.lifeTrackUser)initialize(window.lifeTrackUser);
  window.addEventListener("online",()=>{if(state.user)loadTasks().catch(console.error);});
})();