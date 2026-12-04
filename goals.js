/* LifeTrack Goals & Milestones — authenticated dashboard module, no standalone loader */
(() => {
  "use strict";

  const db = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);
  const RANK = { standard: 1, advanced: 2, pro: 3 };
  const state = {
    user: null, plan: "standard", subscription: null, goals: [], milestones: [],
    progress: [], reviews: [], checkins: [], attachments: [], budgets: [],
    dependencies: [], selected: null, filter: "active", step: 1, startPromise: null
  };
  const templates = {
    learning: { title:"Build a learning habit", category:"Education & learning", goal_type:"short_term", target_value:30, unit:"study sessions", description:"Build a consistent learning practice and complete a defined learning target.", why_it_matters:"Learning creates new opportunities and strengthens my skills.", success_criteria:"Complete 30 focused study sessions.", action_plan:"Choose a learning resource, set a weekly study schedule and complete the first session.", priority:"high" },
    career: { title:"Advance my career", category:"Career & work", goal_type:"long_term", target_value:100, unit:"%", description:"Build the skills and evidence needed for my next career step.", why_it_matters:"I want to grow professionally and access better opportunities.", success_criteria:"Complete the chosen certification or portfolio milestone.", action_plan:"Identify the target role, list skill gaps and choose the first learning resource.", priority:"high" },
    savings: { title:"Reach a savings target", category:"Finance", goal_type:"short_term", target_value:50000, unit:"KES", description:"Save towards an important purchase or financial priority.", why_it_matters:"A clear savings target helps me make deliberate financial decisions.", success_criteria:"Reach the full savings amount.", action_plan:"Set a realistic contribution schedule and record each deposit.", priority:"high" },
    fitness: { title:"Complete a fitness plan", category:"Health & wellbeing", goal_type:"short_term", target_value:12, unit:"weeks", description:"Follow a structured fitness plan and build consistency.", why_it_matters:"I want to improve my fitness and energy.", success_criteria:"Complete the planned programme and review the results.", action_plan:"Choose a realistic weekly schedule and complete the first session.", priority:"medium" }
  };

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
  const dateText = value => { if (!value) return "Not set"; const d = new Date(`${String(value).slice(0,10)}T12:00:00`); return Number.isNaN(d.getTime()) ? "Not set" : d.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}); };
  const normalizePlan = value => { const p = String(value || "standard").toLowerCase(); return p === "premium" ? "pro" : (RANK[p] ? p : "standard"); };
  const can = required => RANK[state.plan] >= RANK[required];
  const progressOf = goal => Math.max(0,Math.min(100,Math.round(Number(goal.progress_percent ?? (Number(goal.current_value||0) / Math.max(Number(goal.target_value||1),1))*100))));
  const timeout = (promise,label,ms=12000) => new Promise((resolve,reject) => {
    const timer = window.setTimeout(() => reject(new Error(`${label} took too long. Check your connection and try again.`)),ms);
    Promise.resolve(promise).then(value => { window.clearTimeout(timer); resolve(value); },error => { window.clearTimeout(timer); reject(error); });
  });
  const setText = (id,value) => { const el=$(id); if(el) el.textContent=value; };
  const showAlert = (message,isError=false) => { const el=$("goals-alert"); if(!el)return; el.hidden=!message; el.textContent=message||""; el.style.background=isError?"#fff0f1":"#fff4df"; el.style.color=isError?"#9d3345":"#865b16"; };
  function toast(message,isError=false) { const el=$("goals-toast"); if(!el)return; el.textContent=message; el.style.background=isError?"#9d3345":"#172235"; el.classList.add("show"); window.clearTimeout(toast.timer); toast.timer=window.setTimeout(()=>el.classList.remove("show"),3000); }
  function setSync(ok,label) { setText("connection-label",label); const dot=$("sync-dot"); if(dot)dot.style.background=ok?"#25a47e":"#d69b35"; }
  function requirePlan(required) { if(can(required))return true; toast(`${required[0].toUpperCase()+required.slice(1)} is required for this tool. Your current plan remains unchanged.`,true); return false; }
  function activeSubscription(row) { if(!row||String(row.status).toLowerCase()!=="active")return false; const now=Date.now(); const start=row.starts_at?new Date(row.starts_at).getTime():null; const end=row.ends_at?new Date(row.ends_at).getTime():null; return (start===null||(Number.isFinite(start)&&start<=now))&&(end===null||(Number.isFinite(end)&&end>now)); }

  async function resolvePlan() {
    if(!db) throw new Error("The shared Supabase client is unavailable. Check the common supabase.js setup.");
    const {data,error}=await timeout(db.from("subscriptions").select("id,plan,status,starts_at,ends_at,created_at").eq("user_id",state.user.id).eq("status","active").order("created_at",{ascending:false}).limit(10),"Subscription verification");
    if(error) throw error;
    state.subscription=(data||[]).filter(activeSubscription).sort((a,b)=>new Date(b.starts_at||b.created_at||0)-new Date(a.starts_at||a.created_at||0))[0]||null;
    if(!state.subscription) throw new Error("No active subscription was found. Open Subscription to check or renew your plan.");
    state.plan=normalizePlan(state.subscription.plan);
  }

  function renderPlan() {
    const plan=state.plan,label=plan.toUpperCase();
    setText("sidebar-user-plan",`${label} PLAN`); setText("subscription-plan",label); setText("plan-status","ACTIVE");
    setText("subscription-expiry",state.subscription?.ends_at?`Renews / expires ${dateText(state.subscription.ends_at)}`:"Active subscription");
    setText("hero-plan-name",label);
    setText("hero-plan-copy",plan==="pro"?"You have the complete goal-planning workspace.":plan==="advanced"?"You have Standard and Advanced tools for structured execution.":"Your core goal planner and progress tools are active.");
    const meter=$("hero-plan-meter-fill"); if(meter)meter.style.width=`${RANK[plan]/3*100}%`;
    setText("hero-plan-feature-count",plan==="pro"?"All goal capabilities":plan==="advanced"?"Core + Advanced tools":"Core goal tools");
    setText("current-plan-chip",`YOUR PLAN · ${label}`); setText("insight-tier",label);
    setText("tier-inheritance-note",plan==="pro"?"Pro includes every Standard and Advanced capability, plus budgets and goal dependencies.":plan==="advanced"?"Advanced includes all Standard tools, plus milestones, reviews, check-ins and private evidence.":"Standard includes goal creation, planning and progress history. Advanced and Pro actions remain unavailable until upgraded.");
    ["standard","advanced","pro"].forEach(name=>{const card=document.querySelector(`[data-tier-card="${name}"]`);if(card){card.classList.toggle("is-current",name===plan);card.classList.toggle("is-locked",!can(name));}setText(`tier-${name}-status`,name===plan?"YOUR PLAN":can(name)?"INCLUDED":"LOCKED");});
    document.querySelectorAll("[data-requires]").forEach(el=>{el.disabled=!can(el.dataset.requires);el.setAttribute("aria-disabled",String(!can(el.dataset.requires)));});
  }

  async function loadWorkspace() {
    const {data,error}=await timeout(db.from("goals").select("*").eq("user_id",state.user.id).order("created_at",{ascending:false}),"Loading your goals");
    if(error) throw error;
    state.goals=data||[];
    state.milestones=[];state.progress=[];state.reviews=[];state.checkins=[];state.attachments=[];state.budgets=[];state.dependencies=[];
    const ids=state.goals.map(g=>g.id); if(!ids.length)return;
    const jobs=[db.from("goal_progress_entries").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("recorded_at",{ascending:false})];
    if(can("advanced")) jobs.push(db.from("goal_milestones").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("position"));
    if(can("advanced")) jobs.push(db.from("goal_reviews").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("review_date",{ascending:false}));
    if(can("advanced")) jobs.push(db.from("goal_check_ins").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("check_in_date",{ascending:false}));
    if(can("advanced")) jobs.push(db.from("goal_attachments").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("created_at",{ascending:false}));
    if(can("pro")) jobs.push(db.from("goal_budgets").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("created_at",{ascending:false}));
    if(can("pro")) jobs.push(db.from("goal_dependencies").select("*").eq("user_id",state.user.id).in("goal_id",ids));
    const results=await timeout(Promise.all(jobs),"Loading goal details",15000);
    results.forEach(result=>{if(result.error)throw result.error;});
    let i=0;state.progress=results[i++].data||[];
    if(can("advanced")){state.milestones=results[i++].data||[];state.reviews=results[i++].data||[];state.checkins=results[i++].data||[];state.attachments=results[i++].data||[];}
    if(can("pro")){state.budgets=results[i++].data||[];state.dependencies=results[i++].data||[];}
  }

  function renderStats() {
    const active=state.goals.filter(g=>g.status==="active"),activeIds=active.map(g=>g.id),ms=state.milestones.filter(m=>activeIds.includes(m.goal_id));
    setText("stat-active",active.length);setText("stat-progress",`${active.length?Math.round(active.reduce((sum,g)=>sum+progressOf(g),0)/active.length):0}%`);
    setText("stat-milestones",can("advanced")?ms.filter(m=>m.status==="completed").length:"—");setText("stat-milestone-caption",can("advanced")?`${ms.length} checkpoints across active goals`:"Available on Advanced and Pro");
    const risk=active.filter(g=>(g.due_date&&g.due_date<today()&&progressOf(g)<100)||(progressOf(g)===0&&Date.now()-new Date(g.created_at).getTime()>14*86400000));setText("stat-risk",risk.length);
    if(!active.length){setText("focus-title","Your next step starts here.");setText("focus-copy","Create a goal, define what success means and give your progress a clear direction.");setText("focus-action","Plan a goal →");$("focus-action").dataset.goalId="";}
    else{const next=active.filter(g=>g.due_date).sort((a,b)=>a.due_date.localeCompare(b.due_date))[0]||active[0];setText("focus-title",`Keep moving: ${next.title}`);setText("focus-copy",`${progressOf(next)}% complete · ${next.due_date?`Target date ${dateText(next.due_date)}`:"Choose a target date to give this goal a timeline."}`);setText("focus-action","Open goal →");$("focus-action").dataset.goalId=next.id;}
  }

  function renderGoals() {
    const query=$("goal-search").value.trim().toLowerCase(),category=$("goal-category-filter").value;
    const rows=state.goals.filter(g=>{const match=state.filter==="all"?true:state.filter==="archived"?g.status==="archived":state.filter==="completed"?g.status==="completed":state.filter==="on_hold"?g.status==="on_hold":g.status==="active";return match&&(!query||`${g.title} ${g.description||""} ${g.category||""}`.toLowerCase().includes(query))&&(category==="all"||g.category===category);});
    $("goal-grid").innerHTML=rows.length?rows.map(g=>{const pct=progressOf(g),milestones=state.milestones.filter(m=>m.goal_id===g.id),done=milestones.filter(m=>m.status==="completed").length,overdue=g.due_date&&g.due_date<today()&&g.status==="active"&&pct<100;return `<article class="gl-goal-card"><div class="gl-card-top"><span class="gl-card-category">${esc(g.category||"Personal development")}</span><span class="gl-status ${overdue?"overdue":esc(g.status)}">${overdue?"Needs attention":esc((g.status||"active").replaceAll("_"," "))}</span></div><h3>${esc(g.title)}</h3><p class="gl-card-description">${esc(g.description||g.success_criteria||"A meaningful outcome, broken into practical steps.")}</p><div class="gl-card-progress-head"><span>Progress</span><strong>${pct}%</strong></div><div class="gl-progress-track"><span style="width:${pct}%"></span></div><div class="gl-card-meta"><span>${can("advanced")?`${done}/${milestones.length} milestones`:"Progress tracked"}</span><span>${g.due_date?`Due ${dateText(g.due_date)}`:"No deadline set"}</span></div><div class="gl-card-footer"><span class="gl-status">${esc(g.priority||"medium")} priority</span><button class="gl-card-open" data-open-goal="${g.id}" type="button">Open workspace →</button></div></article>`;}).join(""):`<div class="gl-empty">${state.goals.length?"No goals match this view. Try another filter.":"You have not created a goal yet. Start with a template or create your own."}</div>`;
  }

  function renderChart() {
    const canvas=$("goal-progress-chart"),empty=$("chart-empty"),active=state.goals.filter(g=>g.status==="active").slice(0,8);if(!canvas||!empty)return;
    if(!active.length){empty.hidden=false;canvas.hidden=true;return;}empty.hidden=true;canvas.hidden=false;
    const w=canvas.clientWidth||500,h=canvas.clientHeight||190,dpr=window.devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
    const css=getComputedStyle(document.body),muted=css.getPropertyValue("--muted").trim()||"#778197",line=css.getPropertyValue("--line").trim()||"#e8ebf2";ctx.font="10px DM Sans";ctx.fillStyle=muted;ctx.strokeStyle=line;
    [0,25,50,75,100].forEach(v=>{const y=12+(h-40)*(1-v/100);ctx.beginPath();ctx.moveTo(28,y);ctx.lineTo(w-8,y);ctx.stroke();ctx.fillText(`${v}%`,0,y+3);});
    const bw=Math.min(34,(w-48)/(active.length*1.8)),gap=(w-48-bw*active.length)/(active.length+1);active.forEach((g,i)=>{const x=28+gap+i*(bw+gap),bh=(h-40)*progressOf(g)/100;ctx.fillStyle="#8175ed";ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,12+h-40-bh,bw,bh,5);else ctx.rect(x,12+h-40-bh,bw,bh);ctx.fill();ctx.fillStyle=muted;ctx.fillText(g.title.slice(0,8),x-3,h-8);});
  }
  function renderRisks() {const rows=state.goals.filter(g=>g.status==="active"&&((g.due_date&&g.due_date<today()&&progressOf(g)<100)||(progressOf(g)===0&&Date.now()-new Date(g.created_at).getTime()>14*86400000)));$("risk-list").innerHTML=rows.length?rows.slice(0,5).map(g=>`<div class="gl-risk-item"><span class="gl-risk-icon">!</span><div><strong>${esc(g.title)}</strong><small>${g.due_date&&g.due_date<today()?`Deadline passed on ${dateText(g.due_date)}.`:"No progress has been recorded recently."}</small></div></div>`).join(""):`<div class="gl-empty">No immediate risks detected. Keep recording your progress.</div>`;}
  function renderAll() {renderStats();renderGoals();renderChart();renderRisks();}
  const openDialog=id=>{const d=$(id);if(d&&!d.open)d.showModal();};
  const closeDialog=id=>{const d=$(id);if(d?.open)d.close();};
  function setStep(n) {state.step=n;document.querySelectorAll(".gl-form-step").forEach(el=>el.classList.toggle("active",Number(el.dataset.step)===n));document.querySelectorAll("[data-step-dot]").forEach(el=>el.classList.toggle("active",Number(el.dataset.stepDot)<=n));$("goal-back").hidden=n===1;$("goal-next").hidden=n===3;$("goal-save").hidden=n!==3;}
  function resetGoal() {$("goal-form").reset();$("goal-id").value="";$("goal-start").value=today();$("goal-current").value="0";$("goal-target").value="100";$("goal-unit").value="%";setText("goal-dialog-title","Create a meaningful goal");setText("goal-form-message","");setStep(1);}
  function openGoal(goal=null) {resetGoal();if(goal){setText("goal-dialog-title","Update your goal");$("goal-id").value=goal.id;$("goal-title").value=goal.title||"";$("goal-description").value=goal.description||"";$("goal-category").value=goal.category||"Personal development";$("goal-type").value=goal.goal_type||"short_term";$("goal-priority").value=goal.priority||"medium";$("goal-start").value=goal.start_date||today();$("goal-why").value=goal.why_it_matters||"";$("goal-success").value=goal.success_criteria||"";$("goal-current").value=goal.current_value??0;$("goal-target").value=goal.target_value??100;$("goal-unit").value=goal.unit||"%";$("goal-due").value=goal.due_date||"";$("goal-obstacle").value=goal.obstacle||"";$("goal-if-then").value=goal.if_then_plan||"";$("goal-action-plan").value=goal.action_plan||"";$("goal-vision").value=goal.vision_note||"";}openDialog("goal-dialog");}

  async function saveGoal(event) {
    event.preventDefault();const id=$("goal-id").value,target=Number($("goal-target").value),current=Number($("goal-current").value);if(!(target>0)||current<0){setText("goal-form-message","Enter a target greater than zero and a valid starting value.");return;}
    const payload={user_id:state.user.id,title:$("goal-title").value.trim(),description:$("goal-description").value.trim()||null,goal_type:$("goal-type").value,category:$("goal-category").value,priority:$("goal-priority").value,status:id?(state.goals.find(g=>g.id===id)?.status||"active"):"active",why_it_matters:$("goal-why").value.trim()||null,success_criteria:$("goal-success").value.trim()||null,target_value:target,current_value:current,progress_percent:Math.min(100,current/target*100),unit:$("goal-unit").value.trim()||"%",start_date:$("goal-start").value,due_date:$("goal-due").value||null,action_plan:$("goal-action-plan").value.trim()||null,obstacle:$("goal-obstacle").value.trim()||null,if_then_plan:$("goal-if-then").value.trim()||null,vision_note:$("goal-vision").value.trim()||null,updated_at:new Date().toISOString()};
    const button=$("goal-save");button.disabled=true;button.textContent="Saving…";
    try{const query=id?db.from("goals").update(payload).eq("id",id).eq("user_id",state.user.id):db.from("goals").insert(payload);const {error}=await timeout(query,"Saving goal");if(error)throw error;await loadWorkspace();renderAll();closeDialog("goal-dialog");toast(id?"Goal updated.":"Goal created.");}
    catch(error){console.error("LifeTrack goal save:",error);setText("goal-form-message",error.message||"Could not save this goal.");}
    finally{button.disabled=false;button.textContent="Save goal";}
  }

  function selectedGoal(){return state.goals.find(goal=>goal.id===state.selected)||null;}
  function renderDetail() {
    const id=state.selected,goal=selectedGoal();if(!goal)return;
    const milestones=state.milestones.filter(row=>row.goal_id===id),progress=state.progress.filter(row=>row.goal_id===id),reviews=state.reviews.filter(row=>row.goal_id===id),checkins=state.checkins.filter(row=>row.goal_id===id),files=state.attachments.filter(row=>row.goal_id===id),budgets=state.budgets.filter(row=>row.goal_id===id),dependencies=state.dependencies.filter(row=>row.goal_id===id);
    $("detail-milestones").innerHTML=milestones.length?milestones.map(m=>`<div class="gl-detail-row"><div><strong>${esc(m.title)}</strong><p>${esc(m.description||"")}</p><small>${dateText(m.target_date)} · ${esc(m.status)}</small></div><div><button data-ms-done="${m.id}" type="button">${m.status==="completed"?"Reopen":"Mark complete"}</button><button data-ms-delete="${m.id}" type="button">Delete</button></div></div>`).join(""):`<div class="gl-empty">No milestones yet. Add checkpoints that show the meaningful stages of this goal.</div>`;
    $("detail-progress-history").innerHTML=progress.length?progress.map(p=>`<div class="gl-detail-row"><div><strong>${Number(p.recorded_value)} ${esc(goal.unit||"")} · ${Number(p.progress_percent)}%</strong><p>${esc(p.note||"Progress recorded.")}</p><small>${new Date(p.recorded_at).toLocaleString()}</small></div></div>`).join(""):`<div class="gl-empty">No progress updates yet. Record the first measurement to start your history.</div>`;
    $("detail-reviews").innerHTML=reviews.length?reviews.map(r=>`<div class="gl-detail-row"><div><strong>Review · ${dateText(r.review_date)}</strong><p><b>Worked:</b> ${esc(r.what_worked||"Not noted")}<br><b>Blocked:</b> ${esc(r.what_blocked||"Not noted")}<br><b>Next:</b> ${esc(r.next_step||"Not noted")}<br><b>Confidence:</b> ${r.confidence??"—"}/5</p></div></div>`).join(""):`<div class="gl-empty">No reviews yet. Use a review to identify what is helping, what is blocking you and what to change.</div>`;
    $("detail-checkins").innerHTML=checkins.length?checkins.map(c=>`<div class="gl-detail-row"><div><strong>${esc(c.mood||"Check-in")} · ${dateText(c.check_in_date)}</strong><p>${esc(c.progress_note||"")}<br>${c.obstacle?`Obstacle: ${esc(c.obstacle)}<br>`:""}${c.next_action?`Next action: ${esc(c.next_action)}`:""}</p></div></div>`).join(""):`<div class="gl-empty">No check-ins recorded. Add short reflections as you work.</div>`;
    $("detail-attachments").innerHTML=files.length?files.map(f=>`<div class="gl-detail-row"><div><strong>${esc(f.file_name)}</strong><p>${esc(f.caption||"Private goal evidence")}</p><small>${f.file_size?`${Math.round(f.file_size/1024)} KB · `:""}${dateText(f.created_at)}</small></div><div><button data-file-open="${f.id}" type="button">Open</button><button data-file-delete="${f.id}" type="button">Delete</button></div></div>`).join(""):`<div class="gl-empty">No evidence files attached yet.</div>`;
    $("detail-budgets").innerHTML=budgets.length?budgets.map(b=>`<div class="gl-detail-row"><div><strong>${esc(b.title)}</strong><p>${esc(b.currency)} ${Number(b.current_amount).toLocaleString()} committed of ${Number(b.target_amount).toLocaleString()}</p></div></div>`).join(""):`<div class="gl-empty">No budget resources added.</div>`;
    $("detail-dependencies").innerHTML=dependencies.length?dependencies.map(d=>{const prerequisite=state.goals.find(g=>g.id===d.depends_on_goal_id);return `<div class="gl-detail-row"><div><strong>Prerequisite: ${esc(prerequisite?.title||"Linked goal")}</strong></div><button data-dep-delete="${d.id}" type="button">Remove</button></div>`;}).join(""):`<div class="gl-empty">No prerequisites linked to this goal.</div>`;
    const select=$("dependency-goal");select.innerHTML='<option value="">Choose a goal</option>'+state.goals.filter(g=>g.id!==id&&g.status!=="archived").map(g=>`<option value="${g.id}">${esc(g.title)}</option>`).join("");
    setText("detail-overview-copy",[goal.why_it_matters?`WHY IT MATTERS\n${goal.why_it_matters}`:"",goal.success_criteria?`SUCCESS CRITERIA\n${goal.success_criteria}`:"",goal.action_plan?`ACTION PLAN\n${goal.action_plan}`:"",goal.obstacle?`POSSIBLE OBSTACLE\n${goal.obstacle}`:"",goal.if_then_plan?`IF THIS HAPPENS\n${goal.if_then_plan}`:"",goal.vision_note?`VISION NOTE\n${goal.vision_note}`:""].filter(Boolean).join("\n\n")||"Add a reason, success criteria and action plan when editing this goal to make the outcome easier to act on.");
    setText("detail-percent",`${progressOf(goal)}%`);$("detail-progress-fill").style.width=`${progressOf(goal)}%`;
    setText("detail-status-toggle",goal.status==="active"?"Put on hold":"Resume goal");
  }

  async function openDetail(id) {
    const goal=state.goals.find(g=>g.id===id);if(!goal)return;state.selected=id;
    setText("detail-title",goal.title);setText("detail-description",goal.description||goal.success_criteria||"Your personal goal workspace.");setText("detail-percent",`${progressOf(goal)}%`);$("detail-progress-fill").style.width=`${progressOf(goal)}%`;
    const facts=[["Life area",goal.category],["Priority",goal.priority],["Target",`${goal.target_value} ${goal.unit||""}`],["Current",`${goal.current_value} ${goal.unit||""}`],["Start date",dateText(goal.start_date)],["Target date",dateText(goal.due_date)],["Status",String(goal.status||"active").replaceAll("_"," ")],["Goal horizon",String(goal.goal_type||"short_term").replaceAll("_"," ")]];
    $("detail-facts").innerHTML=facts.map(([name,value])=>`<div class="gl-detail-fact"><small>${esc(name)}</small><strong>${esc(value||"Not set")}</strong></div>`).join("");
    document.querySelectorAll("[data-detail-tab]").forEach(button=>button.classList.toggle("active",button.dataset.detailTab==="overview"));document.querySelectorAll("[data-detail-panel]").forEach(panel=>panel.classList.toggle("active",panel.dataset.detailPanel==="overview"));
    renderDetail();openDialog("detail-dialog");
  }

  function openProgress(){const goal=selectedGoal();if(!goal)return;$("progress-form").reset();$("progress-value").value=goal.current_value??0;openDialog("progress-dialog");}
  async function saveProgress(event){event.preventDefault();const goal=selectedGoal(),value=Number($("progress-value").value);if(!goal||value<0)return;const pct=Math.min(100,Math.max(0,value/Math.max(Number(goal.target_value),1)*100));
    try{const {error:insertError}=await db.from("goal_progress_entries").insert({user_id:state.user.id,goal_id:goal.id,recorded_value:value,progress_percent:pct,note:$("progress-note").value.trim()||null});if(insertError)throw insertError;const {error:updateError}=await db.from("goals").update({current_value:value,progress_percent:pct,updated_at:new Date().toISOString(),...(pct>=100?{status:"completed",completed_at:new Date().toISOString()}:{})}).eq("id",goal.id).eq("user_id",state.user.id);if(updateError)throw updateError;await loadWorkspace();renderAll();renderDetail();closeDialog("progress-dialog");toast("Progress history updated.");}
    catch(error){console.error(error);toast(error.message||"Could not record progress. Check the goal progress database policies.",true);}}

  async function saveMilestone(event){event.preventDefault();if(!requirePlan("advanced"))return;const goal=selectedGoal();if(!goal)return;try{const {error}=await db.from("goal_milestones").insert({user_id:state.user.id,goal_id:goal.id,title:$("milestone-title").value.trim(),description:$("milestone-description").value.trim()||null,target_date:$("milestone-date").value||null,position:state.milestones.filter(m=>m.goal_id===goal.id).length+1});if(error)throw error;$("milestone-form").reset();await loadWorkspace();renderDetail();renderAll();closeDialog("milestone-dialog");toast("Milestone added.");}catch(error){toast(error.message||"Could not save milestone.",true);}}
  async function milestoneAction(id,action){if(!requirePlan("advanced"))return;try{const query=action==="delete"?db.from("goal_milestones").delete().eq("id",id).eq("user_id",state.user.id):db.from("goal_milestones").update({status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",state.user.id);const {error}=await query;if(error)throw error;await loadWorkspace();renderDetail();renderAll();toast(action==="delete"?"Milestone removed.":"Milestone completed.");}catch(error){toast(error.message,true);}}
  async function saveReview(event){event.preventDefault();if(!requirePlan("advanced"))return;const goal=selectedGoal();if(!goal)return;try{const {error}=await db.from("goal_reviews").insert({user_id:state.user.id,goal_id:goal.id,what_worked:$("review-worked").value.trim()||null,what_blocked:$("review-blocked").value.trim()||null,next_step:$("review-next").value.trim()||null,confidence:Number($("review-confidence").value)});if(error)throw error;$("review-form").reset();setText("confidence-output","3 / 5");await loadWorkspace();renderDetail();closeDialog("review-dialog");toast("Goal review saved.");}catch(error){toast(error.message||"Could not save review. Check the Advanced review policies.",true);}}
  async function saveCheckin(event){event.preventDefault();if(!requirePlan("advanced"))return;const goal=selectedGoal();if(!goal)return;try{const {error}=await db.from("goal_check_ins").insert({user_id:state.user.id,goal_id:goal.id,mood:$("checkin-mood").value,progress_note:$("checkin-note").value.trim()||null,obstacle:$("checkin-obstacle").value.trim()||null,next_action:$("checkin-next").value.trim()||null});if(error)throw error;$("checkin-form").reset();await loadWorkspace();renderDetail();closeDialog("checkin-dialog");toast("Check-in saved.");}catch(error){toast(error.message,true);}}

  async function uploadAttachment(event){event.preventDefault();if(!requirePlan("advanced"))return;const goal=selectedGoal(),file=$("attachment-file").files?.[0];if(!goal||!file)return;if(file.size>10*1024*1024){toast("Files must be 10 MB or smaller.",true);return;}const allowed=["image/jpeg","image/png","image/webp","application/pdf","text/plain","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/msword"];if(file.type&&!allowed.includes(file.type)){toast("Choose a JPG, PNG, WebP, PDF, DOC or DOCX file.",true);return;}
    const safe=file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-90)||"goal-file",path=`${state.user.id}/${goal.id}/${crypto.randomUUID()}-${safe}`;
    try{const {error:uploadError}=await db.storage.from("goal-files").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(uploadError)throw uploadError;const {error:rowError}=await db.from("goal_attachments").insert({user_id:state.user.id,goal_id:goal.id,storage_path:path,file_name:file.name,content_type:file.type||null,file_size:file.size,caption:$("attachment-caption").value.trim()||null});if(rowError){await db.storage.from("goal-files").remove([path]);throw rowError;}$("attachment-form").reset();await loadWorkspace();renderDetail();toast("Private evidence file uploaded.");}catch(error){console.error(error);toast(error.message||"Upload failed. Confirm the private goal-files bucket and its policies are installed.",true);}}
  async function openAttachment(id){if(!requirePlan("advanced"))return;const file=state.attachments.find(a=>a.id===id);if(!file)return;try{const {data,error}=await db.storage.from("goal-files").createSignedUrl(file.storage_path,60);if(error)throw error;window.open(data.signedUrl,"_blank","noopener,noreferrer");}catch(error){toast(error.message,true);}}
  async function deleteAttachment(id){if(!requirePlan("advanced")||!window.confirm("Delete this private evidence file?"))return;const file=state.attachments.find(a=>a.id===id);if(!file)return;try{const {error:storageError}=await db.storage.from("goal-files").remove([file.storage_path]);if(storageError)throw storageError;const {error}=await db.from("goal_attachments").delete().eq("id",id).eq("user_id",state.user.id);if(error)throw error;await loadWorkspace();renderDetail();toast("Evidence file deleted.");}catch(error){toast(error.message,true);}}
  async function saveBudget(event){event.preventDefault();if(!requirePlan("pro"))return;const goal=selectedGoal();if(!goal)return;try{const {error}=await db.from("goal_budgets").insert({user_id:state.user.id,goal_id:goal.id,title:$("budget-title").value.trim(),target_amount:Number($("budget-target").value),current_amount:Number($("budget-current").value||0),currency:$("budget-currency").value.trim().toUpperCase()||"KES"});if(error)throw error;$("budget-form").reset();$("budget-current").value="0";$("budget-currency").value="KES";await loadWorkspace();renderDetail();toast("Goal budget added.");}catch(error){toast(error.message,true);}}
  async function saveDependency(event){event.preventDefault();if(!requirePlan("pro"))return;const prerequisite=$("dependency-goal").value;if(!prerequisite||prerequisite===state.selected)return;try{const {error}=await db.from("goal_dependencies").insert({user_id:state.user.id,goal_id:state.selected,depends_on_goal_id:prerequisite});if(error)throw error;await loadWorkspace();renderDetail();toast("Goal prerequisite linked.");}catch(error){toast(error.message,true);}}
  async function deleteDependency(id){if(!requirePlan("pro"))return;try{const {error}=await db.from("goal_dependencies").delete().eq("id",id).eq("user_id",state.user.id);if(error)throw error;await loadWorkspace();renderDetail();toast("Prerequisite removed.");}catch(error){toast(error.message,true);}}
  async function changeGoalStatus(){const goal=selectedGoal();if(!goal)return;const next=goal.status==="active"?"on_hold":"active";try{const {error}=await db.from("goals").update({status:next,updated_at:new Date().toISOString()}).eq("id",goal.id).eq("user_id",state.user.id);if(error)throw error;await loadWorkspace();renderAll();closeDialog("detail-dialog");toast(`Goal marked ${next.replaceAll("_"," ")}.`);}catch(error){toast(error.message,true);}}
  function useTemplate(key){const template=templates[key];if(!template)return;resetGoal();const map={title:"goal-title",category:"goal-category",goal_type:"goal-type",target_value:"goal-target",unit:"goal-unit",description:"goal-description",why_it_matters:"goal-why",success_criteria:"goal-success",action_plan:"goal-action-plan",priority:"goal-priority"};Object.entries(template).forEach(([key,value])=>{if(map[key])$(map[key]).value=value;});openDialog("goal-dialog");}

  function initTheme(){const apply=()=>{const dark=localStorage.getItem("lifetrack-theme")==="dark";document.body.classList.toggle("dark-theme",dark);document.querySelectorAll(".theme-icon").forEach(el=>el.textContent=dark?"☀":"◐");};apply();$("goals-theme-toggle").addEventListener("click",()=>{localStorage.setItem("lifetrack-theme",document.body.classList.contains("dark-theme")?"light":"dark");apply();renderChart();});}
  function initNavigation(){const sidebar=$("sidebar"),overlay=$("sidebar-overlay"),menu=$("menu-toggle");const close=()=>{sidebar.classList.remove("open");overlay.classList.remove("show");menu.setAttribute("aria-expanded","false");};menu.addEventListener("click",()=>{const open=!sidebar.classList.contains("open");sidebar.classList.toggle("open",open);overlay.classList.toggle("show",open);menu.setAttribute("aria-expanded",String(open));});overlay.addEventListener("click",close);document.querySelectorAll(".sidebar .nav-link").forEach(link=>link.addEventListener("click",close));document.addEventListener("keydown",event=>{if(event.key==="Escape"){document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close());close();}});}

  function bind() {
    $("create-goal-open").addEventListener("click",()=>openGoal());$("create-goal-inline").addEventListener("click",()=>openGoal());$("focus-action").addEventListener("click",()=>{const id=$("focus-action").dataset.goalId;if(id)openDetail(id);else openGoal();});
    $("goal-form").addEventListener("submit",saveGoal);$("goal-next").addEventListener("click",()=>{if(state.step===1&&!$("goal-title").value.trim()){setText("goal-form-message","Enter a goal title.");return;}if(state.step===2&&(!(Number($("goal-target").value)>0)||Number($("goal-current").value)<0)){setText("goal-form-message","Enter valid progress values.");return;}setText("goal-form-message","");setStep(Math.min(3,state.step+1));});$("goal-back").addEventListener("click",()=>setStep(Math.max(1,state.step-1)));$("goal-cancel").addEventListener("click",()=>closeDialog("goal-dialog"));
    document.querySelectorAll("[data-close]").forEach(button=>button.addEventListener("click",()=>closeDialog(button.dataset.close)));
    document.querySelectorAll("[data-goal-filter]").forEach(button=>button.addEventListener("click",()=>{state.filter=button.dataset.goalFilter;document.querySelectorAll("[data-goal-filter]").forEach(item=>item.classList.toggle("active",item===button));renderGoals();}));$("goal-search").addEventListener("input",renderGoals);$("goal-category-filter").addEventListener("change",renderGoals);$("goal-grid").addEventListener("click",event=>{const button=event.target.closest("[data-open-goal]");if(button)openDetail(button.dataset.openGoal);});
    $("detail-log-progress").addEventListener("click",openProgress);$("detail-log-progress-2").addEventListener("click",openProgress);$("progress-form").addEventListener("submit",saveProgress);$("detail-edit-goal").addEventListener("click",()=>{const goal=selectedGoal();closeDialog("detail-dialog");openGoal(goal);});$("detail-status-toggle").addEventListener("click",changeGoalStatus);
    $("milestone-add-open").addEventListener("click",()=>{if(requirePlan("advanced")){ $("milestone-form").reset();openDialog("milestone-dialog");}});$("milestone-form").addEventListener("submit",saveMilestone);$("detail-milestones").addEventListener("click",event=>{const done=event.target.closest("[data-ms-done]"),del=event.target.closest("[data-ms-delete]");if(done)milestoneAction(done.dataset.msDone,"done");if(del)milestoneAction(del.dataset.msDelete,"delete");});
    $("review-add-open").addEventListener("click",()=>{if(requirePlan("advanced")){ $("review-form").reset();setText("confidence-output","3 / 5");openDialog("review-dialog");}});$("review-form").addEventListener("submit",saveReview);$("review-confidence").addEventListener("input",()=>setText("confidence-output",`${$("review-confidence").value} / 5`));$("checkin-add-open").addEventListener("click",()=>{if(requirePlan("advanced")){ $("checkin-form").reset();openDialog("checkin-dialog");}});$("checkin-form").addEventListener("submit",saveCheckin);
    $("attachment-form").addEventListener("submit",uploadAttachment);$("detail-attachments").addEventListener("click",event=>{const open=event.target.closest("[data-file-open]"),del=event.target.closest("[data-file-delete]");if(open)openAttachment(open.dataset.fileOpen);if(del)deleteAttachment(del.dataset.fileDelete);});$("budget-form").addEventListener("submit",saveBudget);$("dependency-form").addEventListener("submit",saveDependency);$("detail-dependencies").addEventListener("click",event=>{const del=event.target.closest("[data-dep-delete]");if(del)deleteDependency(del.dataset.depDelete);});
    document.querySelectorAll("[data-detail-tab]").forEach(button=>button.addEventListener("click",()=>{const required=button.dataset.requires;if(required&&!requirePlan(required))return;document.querySelectorAll("[data-detail-tab]").forEach(item=>item.classList.toggle("active",item===button));document.querySelectorAll("[data-detail-panel]").forEach(panel=>panel.classList.toggle("active",panel.dataset.detailPanel===button.dataset.detailTab));}));document.querySelectorAll("[data-template]").forEach(button=>button.addEventListener("click",()=>useTemplate(button.dataset.template)));$("browse-templates").addEventListener("click",()=>$ ("template-section").scrollIntoView({behavior:"smooth"}));
    $("logout-button").addEventListener("click",async()=>{try{await db.auth.signOut();window.location.href="auth.html";}catch(error){toast(error.message||"Could not sign out.",true);}});
  }

  async function start(user) {
    if(!user?.id)return;
    if(state.startPromise)return state.startPromise;
    state.user=user;
    state.startPromise=(async()=>{
      try{
        await resolvePlan();renderPlan();
        const name=user.user_metadata?.username||user.user_metadata?.full_name||user.email?.split("@")[0]||"Your account";
        const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"U";
        setText("sidebar-user-name",name);setText("profile-avatar",initials);setText("topbar-avatar",initials);
        setSync(true,"Connected");
        // The app shell is already visible. Load goal records without a blocking page-level loader.
        await loadWorkspace();renderAll();setSync(true,"Synced");showAlert("");
      }catch(error){console.error("LifeTrack Goals initialization:",error);setSync(false,"Needs attention");showAlert(`${error.message||"Goals could not be loaded."} Your existing account and page layout are unchanged.`,true);$("goal-grid").innerHTML='<div class="gl-empty">Your goals could not be loaded. Check your connection and use refresh to try again.</div>';}
    })();
    return state.startPromise;
  }

  function init() {
    initTheme();initNavigation();bind();
    if(!db){setSync(false,"Database unavailable");showAlert("The shared Supabase client did not initialize. Check the common CDN and supabase.js scripts.",true);return;}
    // auth-guard.js dispatches this event after it verifies both the session and subscription.
    document.addEventListener("lifetrack:ready",event=>{start(event.detail||window.lifeTrackUser);});
    if(window.lifeTrackUser?.id){start(window.lifeTrackUser);return;}
    // Defensive fallback for a missed/early auth event. This does not grant access: RLS remains authoritative.
    timeout(db.auth.getSession(),"Checking your sign-in session",9000).then(({data,error})=>{
      if(error)throw error;
      const user=data?.session?.user;
      if(user)start(window.lifeTrackUser?.id===user.id?window.lifeTrackUser:user);
      else{setSync(false,"Sign-in required");showAlert("Your sign-in session was not found. Please sign in again and reopen Goals & Milestones.",true);}
    }).catch(error=>{console.error("LifeTrack Goals session check:",error);setSync(false,"Session check failed");showAlert(error.message||"Could not verify your sign-in session.",true);});
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
