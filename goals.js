/* LifeTrack Goals & Milestones controller | Potter Tech Creation | 2026 */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const client = () => window.lifeTrackSupabase;
const rank = {standard:1, advanced:2, pro:3};
const T = {goals:"goals",progress:"goal_progress_entries",milestones:"goal_milestones",reviews:"goal_reviews",checkins:"goal_check_ins",files:"goal_attachments",budgets:"goal_budgets",deps:"goal_dependencies",tasks:"goal_task_links",habits:"goal_habit_links"};
const S = {user:null,plan:null,goals:[],selected:null,filter:"active",category:"all",search:"",step:1,busy:false,detail:{}};
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const val = id => $(id)?.value ?? "";
const put = (id,v) => {if($(id)) $(id).value=v ?? "";};
const say = (id,v) => {if($(id)) $(id).textContent=v ?? "";};
const date = v => v ? new Date(v+"T00:00:00").toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}) : "Not set";
function toast(message,type="success"){const e=$("goal-toast");if(!e)return;e.textContent=message;e.dataset.type=type;e.classList.add("show");clearTimeout(S.toastTimer);S.toastTimer=setTimeout(()=>e.classList.remove("show"),3200);}
function alert(message,type="info"){const e=$("goals-alert");if(e){e.hidden=!message;e.textContent=message||"";e.className="gl-alert "+type;}}
function report(e){console.error("[LifeTrack goals]",e);toast(e?.message||"The action could not be completed.","error");}
function allowed(tier){return !!S.plan && rank[S.plan]>=rank[tier];}
function gate(tier){if(allowed(tier))return true;toast(`${tier[0].toUpperCase()+tier.slice(1)} plan required. Compare plans to unlock this feature.`,"locked");return false;}
async function verifiedPlan(user){
 const {data,error}=await client().from("subscriptions").select("plan,status,starts_at,ends_at").eq("user_id",user.id).eq("status","active").order("ends_at",{ascending:false,nullsFirst:false}).limit(5);
 if(error)throw error;const now=Date.now();
 const row=(data||[]).find(x=>rank[String(x.plan).toLowerCase()]&&(!x.starts_at||new Date(x.starts_at).getTime()<=now)&&(!x.ends_at||new Date(x.ends_at).getTime()>now));
 return row?String(row.plan).toLowerCase():null;
}
function planUI(){
 const p=S.plan,label=p?p.toUpperCase():"NO ACTIVE PLAN";
 say("current-plan-label",label);say("tier-current-label","YOUR PLAN: "+label);
 say("hero-plan-name",p?p[0].toUpperCase()+p.slice(1):"No active plan");
 say("sidebar-user-plan",p?p[0].toUpperCase()+p.slice(1)+" plan":"No active plan");
 say("hero-plan-description",p==="pro"?"Coordinate goals, resources, budgets and dependencies in one strategic workspace.":p==="advanced"?"Use milestones, check-ins, reviews and private evidence to stay accountable.":p==="standard"?"Build clarity and consistency with a practical goal system.":"An active subscription is required to use goal planning.");
 say("hero-plan-feature-count",p==="pro"?"All goal tools included":p==="advanced"?"Core + accountability tools":p==="standard"?"Core goal tools included":"Access not active");
 if($("hero-plan-meter-fill"))$("hero-plan-meter-fill").style.width=p?(rank[p]/3*100)+"%":"0%";
 document.querySelectorAll("[data-tier-card]").forEach(card=>{
  const tier=card.dataset.tierCard,on=allowed(tier);card.dataset.access=on?"active":"locked";
  const status=card.querySelector(".gl-tier-status");if(status)status.textContent=on?(tier===p?"YOUR PLAN":"INCLUDED"):tier.toUpperCase()+" REQUIRED";
  const list=card.querySelector("ul");if(list){list.style.filter=on?"none":"blur(2.5px)";list.style.opacity=on?"1":".58";}
 });
 document.querySelectorAll("[data-tier]").forEach(tab=>{const on=allowed(tab.dataset.tier);tab.dataset.locked=on?"false":"true";tab.setAttribute("aria-disabled",on?"false":"true");});
 ["milestones","reviews","checkins","evidence","resources"].forEach(name=>{
  const panel=document.querySelector(`[data-detail-panel="${name}"]`);if(!panel)return;
  const tier=name==="resources"?"pro":"advanced",on=allowed(tier);
  panel.dataset.tierLocked=on?"false":"true";
  panel.querySelectorAll("form,.gl-detail-list").forEach(el=>{el.style.filter=on?"none":"blur(4px)";el.style.pointerEvents=on?"auto":"none";});
  let overlay=panel.querySelector(".gl-js-lock");
  if(!on){if(!overlay){overlay=document.createElement("div");overlay.className="gl-lock-overlay gl-js-lock";panel.prepend(overlay);}
   overlay.innerHTML=`<strong>${tier.toUpperCase()} FEATURE</strong>Available on the ${tier} plan. <a href="pay.html">Compare plans</a>.`;
  }else overlay?.remove();
 });
}
async function rows(table,order="created_at"){const {data,error}=await client().from(table).select("*").eq("user_id",S.user.id).order(order,{ascending:false});if(error)throw error;return data||[];}
async function loadGoals(){
 const {data,error}=await client().from(T.goals).select("*").eq("user_id",S.user.id).order("updated_at",{ascending:false});if(error)throw error;
 S.goals=data||[];renderStats();renderGoals();renderRisk();drawChart();
}
function renderStats(){
 const active=S.goals.filter(g=>g.status==="active"),done=S.goals.filter(g=>g.status==="completed");
 say("stat-active",active.length);say("stat-completed",done.length);
 say("stat-progress",active.length?Math.round(active.reduce((a,g)=>a+Number(g.progress_percent||0),0)/active.length)+"%":"0%");
 if(allowed("advanced")){const ms=S.detail.milestones||[];say("stat-milestones",`${ms.filter(x=>x.status==="completed").length}/${ms.length}`);say("stat-milestone-caption","Completed checkpoints");}
 else{say("stat-milestones","Locked");say("stat-milestone-caption","Included with Advanced");}
}
function filtered(){
 return S.goals.filter(g=>{
  const f=S.filter==="all"||g.status===S.filter;
  const c=S.category==="all"||String(g.category||"").toLowerCase()===S.category;
  const q=S.search.toLowerCase().trim(),s=!q||`${g.title} ${g.description||""} ${g.category||""}`.toLowerCase().includes(q);
  return f&&c&&s;
 });
}
function renderGoals(){
 const host=$("goal-list");if(!host)return;const list=filtered();
 if(!list.length){host.innerHTML=`<div class="gl-empty">${S.goals.length?"No goals match these filters.":"Your goals will appear here after you create your first one."}</div>`;return;}
 host.innerHTML=list.map(g=>{
  const p=Math.max(0,Math.min(100,Number(g.progress_percent||0)));
  return `<article class="gl-goal-card" data-goal-card="${g.id}"><div class="gl-goal-top"><span>${esc(g.category||"Personal")}</span><span>${esc(g.status||"active")}</span></div><h3>${esc(g.title)}</h3><p>${esc(g.description||g.why_it_matters||"A goal you are working towards.")}</p><div class="gl-progress-label"><span>Progress</span><strong>${Math.round(p)}%</strong></div><div class="gl-progress-track"><span style="width:${p}%"></span></div><div class="gl-goal-meta"><span>${esc(g.priority||"medium")} priority</span><span>${esc(date(g.due_date))}</span></div><div class="gl-goal-actions"><button class="gl-button gl-secondary" type="button" data-open-goal="${g.id}">Open workspace</button><button class="gl-button gl-secondary" type="button" data-edit-goal="${g.id}">Edit</button></div></article>`;
 }).join("");
}
function renderRisk(){
 const host=$("goal-risk-list");if(!host)return;const today=new Date().toISOString().slice(0,10);
 const late=S.goals.filter(g=>g.status==="active"&&g.due_date&&g.due_date<today);
 host.innerHTML=late.length?late.map(g=>`<div class="gl-risk-item"><strong>${esc(g.title)}</strong><span>Target date passed · ${esc(date(g.due_date))}</span></div>`).join(""):`<div class="gl-empty">No overdue active goals detected. Keep your target dates realistic and review them regularly.</div>`;
}
async function drawChart(){
 const canvas=$("goal-progress-chart");if(!canvas)return;let data=[];
 if(S.goals.length){const {data:d,error}=await client().from(T.progress).select("progress_percent,recorded_at").eq("user_id",S.user.id).order("recorded_at",{ascending:true}).limit(100);if(!error)data=d||[];}
 const ctx=canvas.getContext("2d"),w=Math.max(280,canvas.clientWidth||600),h=190,r=window.devicePixelRatio||1;
 canvas.width=w*r;canvas.height=h*r;ctx.scale(r,r);ctx.clearRect(0,0,w,h);
 const empty=$("goal-chart-empty");if(!data.length){if(empty)empty.hidden=false;return;}if(empty)empty.hidden=true;
 const pad=22;ctx.strokeStyle="#e7eaf2";ctx.lineWidth=1;
 for(let i=0;i<=4;i++){const y=pad+(h-pad*2)*i/4;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-pad,y);ctx.stroke();}
 ctx.strokeStyle="#6657e8";ctx.lineWidth=3;ctx.beginPath();
 data.forEach((x,i)=>{const px=pad+(w-pad*2)*(data.length===1?0:i/(data.length-1)),py=h-pad-(h-pad*2)*Math.max(0,Math.min(100,Number(x.progress_percent||0)))/100;i?ctx.lineTo(px,py):ctx.moveTo(px,py);});ctx.stroke();
}
function dialog(id,open=true){const el=$(id);if(!el)return;if(open)el.showModal?el.showModal():el.setAttribute("open","");else el.close?el.close():el.removeAttribute("open");}
function category(v){const a=["personal","career","education","health","finance","business","relationships","other"];return a.includes(String(v||"").toLowerCase())?String(v).toLowerCase():"other";}
function resetForm(g=null){
 $("goal-form")?.reset();put("goal-id",g?.id||"");put("goal-title",g?.title||"");put("goal-description",g?.description||g?.why_it_matters||"");
 put("goal-category",category(g?.category));put("goal-priority",g?.priority||"medium");put("goal-start-date",g?.start_date||new Date().toISOString().slice(0,10));
 put("goal-target-date",g?.due_date||"");put("goal-current-value",g?.current_value??0);put("goal-target-value",g?.target_value??"");put("goal-unit",g?.unit||"");
 put("goal-horizon",g?.goal_type==="short_term"?"short":g?.goal_type==="long_term"?"long":"medium");put("goal-success-criteria",g?.success_criteria||"");
 put("goal-action-plan",g?.action_plan||"");put("goal-obstacles",g?.obstacle||"");put("goal-obstacle-response",g?.if_then_plan||"");
 S.step=1;stepUI();say("goal-dialog-title",g?"Update your goal":"Create a meaningful goal");say("goal-form-message","");
}
function stepUI(){
 document.querySelectorAll("[data-form-step]").forEach(x=>x.classList.toggle("active",Number(x.dataset.formStep)===S.step));
 document.querySelectorAll("[data-step-indicator]").forEach(x=>x.classList.toggle("active",Number(x.dataset.stepIndicator)===S.step));
 if($("goal-prev-step"))$("goal-prev-step").hidden=S.step===1;if($("goal-next-step"))$("goal-next-step").hidden=S.step===3;if($("goal-save-button"))$("goal-save-button").hidden=S.step!==3;
}
function openGoalForm(g=null){resetForm(g);dialog("goal-dialog");}
async function saveGoal(e){
 e.preventDefault();if(S.busy)return;const title=val("goal-title").trim(),target=Number(val("goal-target-value")),current=Number(val("goal-current-value")||0);
 if(!title||!Number.isFinite(target)||target<=current||current<0){say("goal-form-message","Enter a title and a target greater than the starting value.");return;}
 const horizon=val("goal-horizon"),payload={user_id:S.user.id,title,description:val("goal-description").trim()||null,why_it_matters:val("goal-description").trim()||null,category:val("goal-category"),priority:val("goal-priority"),goal_type:horizon==="short"?"short_term":horizon==="long"?"long_term":"medium_term",status:"active",target_value:target,current_value:current,unit:val("goal-unit").trim()||"%",progress_percent:Math.max(0,Math.min(100,current/target*100)),start_date:val("goal-start-date")||new Date().toISOString().slice(0,10),due_date:val("goal-target-date")||null,success_criteria:val("goal-success-criteria").trim()||null,action_plan:val("goal-action-plan").trim()||null,obstacle:val("goal-obstacles").trim()||null,if_then_plan:val("goal-obstacle-response").trim()||null,updated_at:new Date().toISOString()};
 S.busy=true;const b=$("goal-save-button");if(b){b.disabled=true;b.textContent="Saving…";}
 try{const id=val("goal-id");const q=id?await client().from(T.goals).update(payload).eq("id",id).eq("user_id",S.user.id):await client().from(T.goals).insert(payload);if(q.error)throw q.error;dialog("goal-dialog",false);await loadGoals();toast(id?"Goal updated.":"Goal created.");}
 finally{S.busy=false;if(b){b.disabled=false;b.textContent="Save goal";}}
}
async function openGoal(id){
 const g=S.goals.find(x=>x.id===id);if(!g)return;S.selected=g;
 say("goal-detail-title",g.title);say("goal-detail-subtitle",g.description||"Your goal workspace and execution record.");
 const p=Math.round(Number(g.progress_percent||0));say("detail-progress-value",p+"%");say("detail-progress-caption",`${g.current_value} ${g.unit||""} recorded`);say("detail-target-caption",`Target ${g.target_value} ${g.unit||""}`);
 if($("detail-progress-bar"))$("detail-progress-bar").style.width=p+"%";
 say("detail-status",g.status);say("detail-priority",g.priority);say("detail-date",date(g.due_date));say("detail-category",g.category);
 $("detail-overview-copy").innerHTML=`<p><b>Why it matters</b><br>${esc(g.why_it_matters||g.description||"Not added yet.")}</p><p><b>Success criteria</b><br>${esc(g.success_criteria||"Not defined yet.")}</p><p><b>Action plan</b><br>${esc(g.action_plan||"Not added yet.")}</p><p><b>Potential obstacle</b><br>${esc(g.obstacle||"Not recorded.")}</p><p><b>If–then response</b><br>${esc(g.if_then_plan||"Not recorded.")}</p>`;
 document.querySelectorAll("[data-detail-tab]").forEach(x=>x.classList.toggle("active",x.dataset.detailTab==="overview"));document.querySelectorAll("[data-detail-panel]").forEach(x=>x.classList.toggle("active",x.dataset.detailPanel==="overview"));
 await loadDetail();dialog("goal-detail-dialog");
}
async function loadDetail(){
 const id=S.selected.id;
 const names=[["progress",T.progress,"recorded_at",true],["milestones",T.milestones,"position",allowed("advanced")],["reviews",T.reviews,"review_date",allowed("advanced")],["checkins",T.checkins,"check_in_date",allowed("advanced")],["files",T.files,"created_at",allowed("advanced")],["budgets",T.budgets,"created_at",allowed("pro")],["deps",T.deps,"created_at",allowed("pro")],["taskLinks",T.tasks,"created_at",true],["habitLinks",T.habits,"created_at",true]];
 const result=await Promise.all(names.map(async ([key,table,order,on])=>on?rows(table,order):[]));
 names.forEach(([key],i)=>S.detail[key]=result[i].filter(x=>x.goal_id===id));
 renderMilestones();renderReviews();renderCheckins();renderEvidence();renderResources();await loadLinkedOptions();renderLinks();renderStats();
}
function renderMilestones(){const el=$("milestone-list");if(el)el.innerHTML=S.detail.milestones?.length?S.detail.milestones.map(m=>`<div class="gl-detail-row"><div><strong>${esc(m.title)}</strong><small>${esc(date(m.target_date))}</small></div><span>${esc(m.status)}</span><button class="gl-button gl-secondary" data-milestone-done="${m.id}" type="button" ${m.status==="completed"?"disabled":""}>${m.status==="completed"?"Completed":"Complete"}</button></div>`).join(""):`<div class="gl-empty">Add checkpoints to build your roadmap.</div>`;}
function renderReviews(){const el=$("goal-review-list");if(el)el.innerHTML=S.detail.reviews?.length?S.detail.reviews.map(r=>`<div class="gl-detail-row"><div><strong>Review · ${esc(date(r.review_date))}</strong><small>Confidence ${esc(r.confidence||"—")}/5 · ${esc(r.what_worked||"No wins recorded")}</small><small>Adjustment: ${esc(r.what_blocked||"None")}</small></div></div>`).join(""):`<div class="gl-empty">Your reviews will appear here.</div>`;}
function renderCheckins(){const el=$("goal-checkin-list");if(el)el.innerHTML=S.detail.checkins?.length?S.detail.checkins.map(r=>`<div class="gl-detail-row"><div><strong>${esc(date(r.check_in_date))}</strong><small>${esc(r.progress_note||"")}</small></div></div>`).join(""):`<div class="gl-empty">No check-ins recorded yet.</div>`;}
function renderEvidence(){const el=$("goal-evidence-list");if(el)el.innerHTML=S.detail.files?.length?S.detail.files.map(f=>`<div class="gl-detail-row"><div><strong>${esc(f.file_name)}</strong><small>${esc(f.caption||"Private evidence")}</small></div><button class="gl-button gl-secondary" type="button" data-evidence-open="${f.id}">Open</button></div>`).join(""):`<div class="gl-empty">No private evidence uploaded.</div>`;}
function renderResources(){const el=$("goal-resource-list");if(!el)return;const b=(S.detail.budgets||[]).map(x=>`<div class="gl-detail-row"><div><strong>${esc(x.title)} · ${esc(x.currency)} ${esc(x.target_amount)}</strong><small>Allocated: ${esc(x.current_amount)}</small></div></div>`).join("");const d=(S.detail.deps||[]).map(x=>`<div class="gl-detail-row"><div><strong>Prerequisite: ${esc(S.goals.find(g=>g.id===x.depends_on_goal_id)?.title||"Linked goal")}</strong></div></div>`).join("");el.innerHTML=b+d||`<div class="gl-empty">No resources or dependencies added.</div>`;}
async function loadLinkedOptions(){
 const [tasks,habits]=await Promise.all([client().from("lifetrack_tasks").select("id,title,status").eq("user_id",S.user.id).order("created_at",{ascending:false}).limit(100),client().from("habits").select("id,name,status").eq("user_id",S.user.id).order("created_at",{ascending:false}).limit(100)]);
 if(tasks.error)throw tasks.error;if(habits.error)throw habits.error;S.tasks=tasks.data||[];S.habits=habits.data||[];
 if($("goal-task-select"))$("goal-task-select").innerHTML='<option value="">Choose a task</option>'+S.tasks.map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join("");
 if($("goal-habit-select"))$("goal-habit-select").innerHTML='<option value="">Choose a habit</option>'+S.habits.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("");
 if($("goal-dependency-select"))$("goal-dependency-select").innerHTML='<option value="">Choose another goal</option>'+S.goals.filter(x=>x.id!==S.selected.id).map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join("");
}
function renderLinks(){const el=$("detail-linked-items");if(!el)return;const a=(S.detail.taskLinks||[]).map(x=>`<div class="gl-detail-row"><strong>Task · ${esc(S.tasks.find(t=>t.id===x.task_id)?.title||"Linked task")}</strong><button class="gl-button gl-secondary" data-unlink-task="${x.id}" type="button">Unlink</button></div>`).join("");const b=(S.detail.habitLinks||[]).map(x=>`<div class="gl-detail-row"><strong>Habit · ${esc(S.habits.find(t=>t.id===x.habit_id)?.name||"Linked habit")}</strong><button class="gl-button gl-secondary" data-unlink-habit="${x.id}" type="button">Unlink</button></div>`).join("");el.innerHTML=a+b||'<div class="gl-empty">No tasks or habits linked yet.</div>';}
async function recordProgress(e){
 e.preventDefault();const n=Number(val("progress-value")),g=S.selected,target=Number(g.target_value);
 if(!Number.isFinite(n)||n<0||n>target){say("progress-form-message",`Enter a value between 0 and ${target}.`);return;}
 const pct=Math.max(0,Math.min(100,n/target*100));
 const {error:e1}=await client().from(T.progress).insert({user_id:S.user.id,goal_id:g.id,recorded_value:n,progress_percent:pct,note:val("progress-note").trim()||null});if(e1)throw e1;
 const {error:e2}=await client().from(T.goals).update({current_value:n,progress_percent:pct,status:pct>=100?"completed":"active",completed_at:pct>=100?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",g.id).eq("user_id",S.user.id);if(e2)throw e2;
 dialog("progress-dialog",false);$("progress-form").reset();await loadGoals();S.selected=S.goals.find(x=>x.id===g.id);await openGoal(g.id);toast("Progress recorded.");
}
async function addMilestone(e){e.preventDefault();if(!gate("advanced"))return;const title=val("milestone-title").trim();if(!title)return;const {error}=await client().from(T.milestones).insert({user_id:S.user.id,goal_id:S.selected.id,title,target_date:val("milestone-due-date")||null,status:"pending",position:(S.detail.milestones||[]).length+1});if(error)throw error;$("milestone-form").reset();await loadDetail();await loadGoals();toast("Milestone added.");}
async function doneMilestone(id){if(!gate("advanced"))return;const {error}=await client().from(T.milestones).update({status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",S.user.id);if(error)throw error;await loadDetail();await loadGoals();toast("Milestone completed.");}
async function addReview(e){e.preventDefault();if(!gate("advanced"))return;const {error}=await client().from(T.reviews).insert({user_id:S.user.id,goal_id:S.selected.id,review_date:new Date().toISOString().slice(0,10),confidence:Number(val("review-confidence")),what_worked:`${val("review-period")}: ${val("review-wins").trim()}`,what_blocked:val("review-adjustments").trim()||null});if(error)throw error;$("goal-review-form").reset();await loadDetail();toast("Review saved.");}
async function addCheckin(e){e.preventDefault();if(!gate("advanced"))return;const {error}=await client().from(T.checkins).insert({user_id:S.user.id,goal_id:S.selected.id,check_in_date:new Date().toISOString().slice(0,10),progress_note:val("checkin-note").trim()});if(error)throw error;$("goal-checkin-form").reset();await loadDetail();toast("Check-in saved.");}
async function addEvidence(e){
 e.preventDefault();if(!gate("advanced"))return;const file=$("goal-evidence-file")?.files?.[0];if(!file){toast("Choose a file first.","error");return;}if(file.size>10*1024*1024){toast("Maximum file size is 10 MB.","error");return;}
 const ok=/^(image\/(jpeg|png|webp|gif)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/i;if(!ok.test(file.type)){toast("Use an image, PDF or Word document.","error");return;}
 const name=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=`${S.user.id}/${S.selected.id}/${crypto.randomUUID()}_${name}`;
 const {error:up}=await client().storage.from("goal-files").upload(path,file,{upsert:false,contentType:file.type});if(up)throw up;
 const {error}=await client().from(T.files).insert({user_id:S.user.id,goal_id:S.selected.id,storage_path:path,file_name:file.name,content_type:file.type,file_size:file.size,caption:val("goal-evidence-description").trim()||null});
 if(error){await client().storage.from("goal-files").remove([path]);throw error;}$("goal-evidence-form").reset();await loadDetail();toast("Private evidence uploaded.");
}
async function openEvidence(id){if(!gate("advanced"))return;const f=(S.detail.files||[]).find(x=>x.id===id);if(!f)return;const {data,error}=await client().storage.from("goal-files").createSignedUrl(f.storage_path,60);if(error)throw error;window.open(data.signedUrl,"_blank","noopener,noreferrer");}
async function addBudget(e){e.preventDefault();if(!gate("pro"))return;const amount=Number(val("goal-budget-amount"));if(!(amount>0))throw new Error("Enter a valid budget amount.");const {error}=await client().from(T.budgets).insert({user_id:S.user.id,goal_id:S.selected.id,title:"Goal budget",target_amount:amount,current_amount:0,currency:(val("goal-budget-currency")||"KES").toUpperCase(),notes:val("goal-budget-note").trim()||null});if(error)throw error;$("goal-budget-form").reset();put("goal-budget-currency","KES");await loadDetail();toast("Budget saved.");}
async function addDependency(e){e.preventDefault();if(!gate("pro"))return;const id=val("goal-dependency-select");if(!id||id===S.selected.id)throw new Error("Choose another goal as the prerequisite.");const {error}=await client().from(T.deps).insert({user_id:S.user.id,goal_id:S.selected.id,depends_on_goal_id:id});if(error)throw error;$("goal-dependency-form").reset();await loadDetail();toast("Dependency added.");}
async function link(table,key,id){if(!id)throw new Error("Choose an item first.");const {error}=await client().from(table).insert({user_id:S.user.id,goal_id:S.selected.id,[key]:id});if(error)throw error;await loadDetail();toast("Linked successfully.");}
async function unlink(table,id){const {error}=await client().from(table).delete().eq("id",id).eq("user_id",S.user.id);if(error)throw error;await loadDetail();toast("Link removed.");}
function bind(){
 if(document.body.dataset.goalsBound==="true")return;document.body.dataset.goalsBound="true";
 ["create-goal-button","new-goal-button"].forEach(id=>$(id)?.addEventListener("click",()=>openGoalForm()));
 $("goal-form")?.addEventListener("submit",e=>saveGoal(e).catch(report));
 $("goal-next-step")?.addEventListener("click",()=>{if(S.step===1&&!val("goal-title").trim()){say("goal-form-message","Enter a title first.");return;}if(S.step===2&&!(Number(val("goal-target-value"))>Number(val("goal-current-value")||0))){say("goal-form-message","Target must exceed the starting value.");return;}S.step=Math.min(3,S.step+1);stepUI();});
 $("goal-prev-step")?.addEventListener("click",()=>{S.step=Math.max(1,S.step-1);stepUI();});
 $("goal-search")?.addEventListener("input",e=>{S.search=e.target.value;renderGoals();});
 $("goal-category-filter")?.addEventListener("change",e=>{S.category=e.target.value;renderGoals();});
 document.querySelectorAll("[data-goal-filter]").forEach(b=>b.addEventListener("click",()=>{S.filter=b.dataset.goalFilter;document.querySelectorAll("[data-goal-filter]").forEach(x=>x.classList.toggle("active",x===b));renderGoals();}));
 document.querySelectorAll("[data-goal-template]").forEach(b=>b.addEventListener("click",()=>{openGoalForm();put("goal-category",b.dataset.goalTemplate);const t={career:["Build my next career opportunity","Define the role, skills and proof you need."],education:["Complete a learning milestone","Choose a course, exam or certification and define completion."],finance:["Reach a savings target","Set an amount, deadline and contribution plan."],health:["Build a sustainable wellbeing routine","Choose a measurable and realistic weekly commitment."]}[b.dataset.goalTemplate];if(t){put("goal-title",t[0]);put("goal-description",t[1]);}}));
 $("goal-list")?.addEventListener("click",async e=>{try{const a=e.target.closest("[data-open-goal]"),b=e.target.closest("[data-edit-goal]");if(a)await openGoal(a.dataset.openGoal);if(b)openGoalForm(S.goals.find(g=>g.id===b.dataset.editGoal));}catch(err){report(err);}});
 $("detail-edit-goal")?.addEventListener("click",()=>{const g=S.selected;dialog("goal-detail-dialog",false);openGoalForm(g);});
 $("detail-record-progress")?.addEventListener("click",()=>{if(!S.selected)return;put("progress-value",S.selected.current_value);put("progress-note","");say("progress-dialog-title","Update: "+S.selected.title);dialog("progress-dialog");});
 $("progress-form")?.addEventListener("submit",e=>recordProgress(e).catch(report));
 $("milestone-form")?.addEventListener("submit",e=>addMilestone(e).catch(report));
 $("milestone-list")?.addEventListener("click",e=>{const b=e.target.closest("[data-milestone-done]");if(b)doneMilestone(b.dataset.milestoneDone).catch(report);});
 $("goal-review-form")?.addEventListener("submit",e=>addReview(e).catch(report));
 $("goal-checkin-form")?.addEventListener("submit",e=>addCheckin(e).catch(report));
 $("goal-evidence-form")?.addEventListener("submit",e=>addEvidence(e).catch(report));
 $("goal-evidence-list")?.addEventListener("click",e=>{const b=e.target.closest("[data-evidence-open]");if(b)openEvidence(b.dataset.evidenceOpen).catch(report);});
 $("goal-budget-form")?.addEventListener("submit",e=>addBudget(e).catch(report));
 $("goal-dependency-form")?.addEventListener("submit",e=>addDependency(e).catch(report));
 $("goal-task-link-form")?.addEventListener("submit",e=>{e.preventDefault();link(T.tasks,"task_id",val("goal-task-select")).catch(report);});
 $("goal-habit-link-form")?.addEventListener("submit",e=>{e.preventDefault();link(T.habits,"habit_id",val("goal-habit-select")).catch(report);});
 $("detail-linked-items")?.addEventListener("click",e=>{const t=e.target.closest("[data-unlink-task]"),h=e.target.closest("[data-unlink-habit]");if(t)unlink(T.tasks,t.dataset.unlinkTask).catch(report);if(h)unlink(T.habits,h.dataset.unlinkHabit).catch(report);});
 document.addEventListener("click",e=>{const tab=e.target.closest("[data-detail-tab]");if(!tab)return;const tier=tab.dataset.tier;if(tier&&!allowed(tier)){e.preventDefault();e.stopImmediatePropagation();gate(tier);return;}document.querySelectorAll("[data-detail-tab]").forEach(x=>x.classList.toggle("active",x===tab));document.querySelectorAll("[data-detail-panel]").forEach(x=>x.classList.toggle("active",x.dataset.detailPanel===tab.dataset.detailTab));},true);
 document.querySelectorAll("[data-close-dialog]").forEach(b=>b.addEventListener("click",()=>dialog(b.dataset.closeDialog,false)));
 $("menu-toggle")?.addEventListener("click",()=>document.body.classList.toggle("sidebar-open"));$("sidebar-close")?.addEventListener("click",()=>document.body.classList.remove("sidebar-open"));
 window.addEventListener("resize",()=>drawChart());
}
async function initialize(user){
 if(S.ready||!user?.id)return;if(!client())throw new Error("Shared Supabase client is missing; check supabase.js.");
 S.user=user;const p=await verifiedPlan(user);S.plan=p;planUI();
 const name=user.user_metadata?.username||user.email?.split("@")[0]||"Your account";say("sidebar-user-name",name);say("sidebar-avatar",name[0].toUpperCase());say("topbar-avatar",name[0].toUpperCase());
 if(!p){alert("No valid active subscription was found. Visit Subscription to activate access.","error");return;}
 bind();S.ready=true;await loadGoals();
 if(allowed("advanced")){S.detail.milestones=await rows(T.milestones,"position");renderStats();}
 alert("");
}
function start(){
 document.addEventListener("lifetrack:ready",e=>initialize(e.detail||window.lifeTrackUser).catch(err=>{alert("LifeTrack could not load your goals. Refresh and try again.","error");report(err);}));
 if(window.lifeTrackUser?.id)initialize(window.lifeTrackUser).catch(report);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();