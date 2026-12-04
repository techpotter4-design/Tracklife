/* LifeTrack Goals & Milestones — subscription-aware, private-by-owner */
(() => {
  "use strict";
  const db=window.lifeTrackSupabase,$=id=>document.getElementById(id);
  const RANK={standard:1,advanced:2,pro:3};
  // Prevent a stalled network request from leaving the boot screen visible forever.
  const withTimeout=(promise,label,ms=15000)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error(`${label} timed out. Check your connection and Supabase configuration, then refresh the page.`)),ms);
    Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
  const state={user:null,plan:"standard",subscription:null,goals:[],milestones:[],progress:[],reviews:[],attachments:[],budgets:[],dependencies:[],selected:null,filter:"active",step:1,busy:false};
  const templates={
    learning:{title:"Build a learning habit",category:"Education & learning",goal_type:"short_term",target_value:30,unit:"study sessions",description:"Build a consistent learning practice and complete a defined learning target.",why_it_matters:"Learning creates new opportunities and strengthens my skills.",success_criteria:"Complete 30 focused study sessions.",action_plan:"Choose a learning resource, set a weekly study schedule and complete the first session.",priority:"high"},
    career:{title:"Advance my career",category:"Career & work",goal_type:"long_term",target_value:100,unit:"%",description:"Build the skills and evidence needed for my next career step.",why_it_matters:"I want to grow professionally and access better opportunities.",success_criteria:"Complete the chosen certification or portfolio milestone.",action_plan:"Identify the target role, list skill gaps and choose the first learning resource.",priority:"high"},
    savings:{title:"Reach a savings target",category:"Finance",goal_type:"short_term",target_value:50000,unit:"KSh",description:"Save towards an important purchase or financial priority.",why_it_matters:"A clear savings target helps me make deliberate financial decisions.",success_criteria:"Reach the full savings amount.",action_plan:"Set a realistic contribution schedule and record each deposit.",priority:"high"},
    fitness:{title:"Complete a fitness plan",category:"Health & wellbeing",goal_type:"short_term",target_value:12,unit:"weeks",description:"Follow a structured fitness plan and build consistency.",why_it_matters:"I want to improve my fitness and energy.",success_criteria:"Complete the planned programme and review the results.",action_plan:"Choose a realistic weekly schedule and complete the first session.",priority:"medium"}
  };
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
  const dateText=v=>{if(!v)return "Not set";const d=new Date(`${v}T00:00:00`);return Number.isNaN(d.getTime())?"Not set":d.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});};
  const normalizePlan=p=>{p=String(p||"").toLowerCase();return p==="premium"?"pro":(RANK[p]?p:"standard");};
  const can=p=>RANK[state.plan]>=RANK[p];
  const progressOf=g=>Math.max(0,Math.min(100,Math.round((Number(g.current_value||0)/Math.max(Number(g.target_value||0),1))*100)));
  function toast(msg,error=false){const el=$("goals-toast");el.textContent=msg;el.style.background=error?"#9d3345":"#172235";el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),3000);}
  function alertBox(msg,error=false){const el=$("goals-alert");el.hidden=!msg;el.textContent=msg||"";el.style.background=error?"#fff0f1":"#fff4df";el.style.color=error?"#9d3345":"#865b16";}
  function revealApp(){
    $("app-loading").hidden=true;
    const app=$("app-container");app.hidden=false;app.classList.add("ready");
  }
  function setSync(ok,label){$("connection-label").textContent=label;$("sync-dot").style.background=ok?"#25a47e":"#d69b35";}
  function requirePlan(plan){if(can(plan))return true;toast(`${plan[0].toUpperCase()+plan.slice(1)} access is required. Your plan cannot use this feature.`,true);return false;}
  function isActiveSubscription(row){if(!row||String(row.status).toLowerCase()!=="active")return false;const now=Date.now();return(!row.starts_at||new Date(row.starts_at).getTime()<=now)&&(!row.ends_at||new Date(row.ends_at).getTime()>now);}
  async function resolveSubscription(){
    // Resolve the current plan from the user's own subscription row, never from editable metadata/local storage.
    const {data,error}=await withTimeout(db.from("subscriptions").select("*").eq("user_id",state.user.id).order("created_at",{ascending:false}).limit(10),"Subscription verification",12000);
    if(error)throw error;
    const rows=(data||[]).filter(isActiveSubscription).sort((a,b)=>new Date(b.starts_at||0)-new Date(a.starts_at||0));
    state.subscription=rows[0]||null;
    if(!state.subscription)throw new Error("No active subscription was found. Please check your plan or renew it from Subscription.");
    state.plan=normalizePlan(state.subscription.plan);
  }
  function renderPlan(){
    const plan=state.plan,label=plan.toUpperCase();
    $("sidebar-user-plan").textContent=`${label} PLAN`;$ ("subscription-plan").textContent=label;
    $("plan-status").textContent="ACTIVE";$("plan-status").style.color="#159b78";
    $("subscription-expiry").textContent=state.subscription?.ends_at?`Renews / expires ${dateText(String(state.subscription.ends_at).slice(0,10))}`:"Active subscription";
    $("hero-plan-name").textContent=label;
    $("hero-plan-copy").textContent=plan==="pro"?"You have the complete goal-planning toolkit.":plan==="advanced"?"You have Standard and Advanced goal tools.":"Your core goal planner and progress tools are active.";
    $("hero-plan-meter-fill").style.width=`${RANK[plan]/3*100}%`;
    $("hero-plan-feature-count").textContent=plan==="pro"?"All goal capabilities":plan==="advanced"?"Core + Advanced tools":"Core goal tools";
    $("current-plan-chip").textContent=`YOUR PLAN · ${label}`;
    $("tier-inheritance-note").textContent=plan==="pro"?"Pro includes every Standard and Advanced feature, plus Pro strategy tools.":plan==="advanced"?"Advanced includes every Standard feature plus Advanced milestones, reviews and private evidence.":"Standard includes core goals and progress. Advanced and Pro tools are shown as locked previews.";
    ["standard","advanced","pro"].forEach(n=>{const card=document.querySelector(`[data-tier-card="${n}"]`);card.classList.toggle("is-current",n===plan);card.classList.toggle("is-locked",!can(n));$(`tier-${n}-status`).textContent=n===plan?"YOUR PLAN":can(n)?"INCLUDED":"LOCKED";});
    $("insight-tier").textContent=label;
    document.querySelectorAll("[data-requires]").forEach(el=>{el.hidden=!can(el.dataset.requires);});
  }
  async function loadGoals(){
    const {data,error}=await withTimeout(db.from("goals").select("*").eq("user_id",state.user.id).order("created_at",{ascending:false}),"Loading your goals",15000);if(error)throw error;state.goals=data||[];
    const ids=state.goals.map(g=>g.id);state.milestones=[];state.progress=[];state.reviews=[];state.attachments=[];state.budgets=[];state.dependencies=[];
    if(!ids.length)return;
    const jobs=[db.from("goal_progress_entries").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("recorded_at",{ascending:false})];
    if(can("advanced")){jobs.push(db.from("goal_milestones").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("position"));jobs.push(db.from("goal_reviews").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("review_date",{ascending:false}));jobs.push(db.from("goal_attachments").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("created_at",{ascending:false}));}
    if(can("pro")){jobs.push(db.from("goal_budgets").select("*").eq("user_id",state.user.id).in("goal_id",ids).order("created_at",{ascending:false}));jobs.push(db.from("goal_dependencies").select("*").eq("user_id",state.user.id).in("goal_id",ids));}
    const results=await withTimeout(Promise.all(jobs),"Loading goal details",15000);results.forEach(r=>{if(r.error)throw r.error;});state.progress=results[0].data||[];
    if(can("advanced")){state.milestones=results[1].data||[];state.reviews=results[2].data||[];state.attachments=results[3].data||[];}
    if(can("pro")){state.budgets=results[4].data||[];state.dependencies=results[5].data||[];}
  }
  function renderStats(){
    const active=state.goals.filter(g=>g.status==="active"),ms=state.milestones.filter(m=>active.some(g=>g.id===m.goal_id));
    $("stat-active").textContent=active.length;$("stat-progress").textContent=`${active.length?Math.round(active.reduce((s,g)=>s+progressOf(g),0)/active.length):0}%`;
    $("stat-milestones").textContent=can("advanced")?ms.filter(m=>m.status==="completed").length:"—";
    $("stat-milestone-caption").textContent=can("advanced")?`${ms.length} checkpoints across active goals`:"Available on Advanced and Pro";
    $("stat-risk").textContent=active.filter(g=>(g.due_date&&g.due_date<today()&&progressOf(g)<100)||(progressOf(g)===0&&Date.now()-new Date(g.created_at).getTime()>14*86400000)).length;
    if(!active.length){$("focus-title").textContent="Your next step starts here.";$("focus-copy").textContent="Create a goal, define what success means and give your progress a clear direction.";$("focus-action").textContent="Plan a goal →";$("focus-action").dataset.goalId="";}
    else{const next=active.filter(g=>g.due_date).sort((a,b)=>a.due_date.localeCompare(b.due_date))[0]||active[0];$("focus-title").textContent=`Keep moving: ${next.title}`;$("focus-copy").textContent=`${progressOf(next)}% complete · ${next.due_date?`Target date ${dateText(next.due_date)}`:"Choose a target date to give this goal a timeline."}`;$("focus-action").textContent="Open goal →";$("focus-action").dataset.goalId=next.id;}
  }
  function renderGoals(){
    const q=$("goal-search").value.trim().toLowerCase(),cat=$("goal-category-filter").value;
    const rows=state.goals.filter(g=>{const f=state.filter==="all"?true:state.filter==="archived"?g.status==="archived":state.filter==="completed"?g.status==="completed":state.filter==="on_hold"?g.status==="on_hold":g.status==="active";return f&&(!q||`${g.title} ${g.description||""} ${g.category||""}`.toLowerCase().includes(q))&&(cat==="all"||g.category===cat);});
    $("goal-grid").innerHTML=rows.length?rows.map(g=>{const pct=progressOf(g),ms=state.milestones.filter(m=>m.goal_id===g.id),done=ms.filter(m=>m.status==="completed").length,over=g.due_date&&g.due_date<today()&&g.status==="active"&&pct<100;return `<article class="gl-goal-card"><div class="gl-card-top"><span class="gl-card-category">${esc(g.category||"Personal development")}</span><span class="gl-status ${over?"overdue":esc(g.status)}">${over?"Needs attention":esc((g.status||"active").replace("_"," "))}</span></div><h3>${esc(g.title)}</h3><p class="gl-card-description">${esc(g.description||g.success_criteria||"A meaningful outcome, broken into practical steps.")}</p><div class="gl-card-progress-head"><span>Progress</span><strong>${pct}%</strong></div><div class="gl-progress-track"><span style="width:${pct}%"></span></div><div class="gl-card-meta"><span>${can("advanced")?`${done}/${ms.length} milestones`:"Progress tracked"}</span><span>${g.due_date?`Due ${dateText(g.due_date)}`:"No deadline set"}</span></div><div class="gl-card-footer"><span class="gl-status">${esc(g.priority||"medium")} priority</span><button class="gl-card-open" data-open-goal="${g.id}" type="button">Open workspace →</button></div></article>`;}).join(""):`<div class="gl-empty">${state.goals.length?"No goals match this view. Try another filter.":"You have not created a goal yet. Start with a template or create your own."}</div>`;
  }
  function renderChart(){
    const canvas=$("goal-progress-chart"),empty=$("chart-empty"),active=state.goals.filter(g=>g.status==="active").slice(0,8);if(!active.length){empty.hidden=false;canvas.hidden=true;return;}empty.hidden=true;canvas.hidden=false;
    const w=canvas.clientWidth||500,h=canvas.clientHeight||190,dpr=window.devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
    const css=getComputedStyle(document.body),muted=css.getPropertyValue("--muted").trim()||"#778197",line=css.getPropertyValue("--line").trim()||"#e8ebf2";ctx.font="10px DM Sans";ctx.fillStyle=muted;ctx.strokeStyle=line;
    [0,25,50,75,100].forEach(v=>{const y=12+(h-40)*(1-v/100);ctx.beginPath();ctx.moveTo(28,y);ctx.lineTo(w-8,y);ctx.stroke();ctx.fillText(`${v}%`,0,y+3);});
    const bw=Math.min(34,(w-48)/(active.length*1.8)),gap=(w-48-bw*active.length)/(active.length+1);active.forEach((g,i)=>{const x=28+gap+i*(bw+gap),bh=(h-40)*progressOf(g)/100;ctx.fillStyle="#8175ed";ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,12+h-40-bh,bw,bh,5);else ctx.rect(x,12+h-40-bh,bw,bh);ctx.fill();ctx.fillStyle=muted;ctx.fillText(g.title.slice(0,8),x-3,h-8);});
  }
  function renderRisks(){const rows=state.goals.filter(g=>g.status==="active"&&((g.due_date&&g.due_date<today()&&progressOf(g)<100)||(progressOf(g)===0&&Date.now()-new Date(g.created_at).getTime()>14*86400000)));$("risk-list").innerHTML=rows.length?rows.slice(0,5).map(g=>`<div class="gl-risk-item"><span class="gl-risk-icon">!</span><div><strong>${esc(g.title)}</strong><small>${g.due_date&&g.due_date<today()?`Deadline passed on ${dateText(g.due_date)}.`:"No progress has been recorded recently."}</small></div></div>`).join(""):`<div class="gl-empty">No immediate risks detected. Keep recording your progress.</div>`;}
  function renderAll(){renderStats();renderGoals();renderChart();renderRisks();}
  function showDialog(id){const d=$(id);if(d&&!d.open)d.showModal();}function closeDialog(id){const d=$(id);if(d?.open)d.close();}
  function setStep(n){state.step=n;document.querySelectorAll(".gl-form-step").forEach(x=>x.classList.toggle("active",Number(x.dataset.step)===n));document.querySelectorAll("[data-step-dot]").forEach(x=>x.classList.toggle("active",Number(x.dataset.stepDot)<=n));$("goal-back").hidden=n===1;$("goal-next").hidden=n===3;$("goal-save").hidden=n!==3;}
  function resetGoal(){$("goal-form").reset();$("goal-id").value="";$("goal-start").value=today();$("goal-current").value="0";$("goal-target").value="100";$("goal-unit").value="%";$("goal-dialog-title").textContent="Create a meaningful goal";$("goal-form-message").textContent="";setStep(1);}
  function openGoal(goal=null){resetGoal();if(goal){$("goal-dialog-title").textContent="Update your goal";$("goal-id").value=goal.id;$("goal-title").value=goal.title||"";$("goal-description").value=goal.description||"";$("goal-category").value=goal.category||"Personal development";$("goal-type").value=goal.goal_type||"short_term";$("goal-priority").value=goal.priority||"medium";$("goal-start").value=goal.start_date||today();$("goal-why").value=goal.why_it_matters||"";$("goal-success").value=goal.success_criteria||"";$("goal-current").value=goal.current_value??0;$("goal-target").value=goal.target_value??100;$("goal-unit").value=goal.unit||"%";$("goal-due").value=goal.due_date||"";$("goal-obstacle").value=goal.obstacle||"";$("goal-if-then").value=goal.if_then_plan||"";$("goal-action-plan").value=goal.action_plan||"";$("goal-vision").value=goal.vision_note||"";}showDialog("goal-dialog");}
  async function saveGoal(e){
    e.preventDefault();const id=$("goal-id").value,target=Number($("goal-target").value),current=Number($("goal-current").value);if(!(target>0)||current<0){$("goal-form-message").textContent="Enter a target greater than zero and a valid starting value.";return;}
    const payload={user_id:state.user.id,title:$("goal-title").value.trim(),description:$("goal-description").value.trim()||null,goal_type:$("goal-type").value,category:$("goal-category").value,priority:$("goal-priority").value,status:id?(state.goals.find(g=>g.id===id)?.status||"active"):"active",why_it_matters:$("goal-why").value.trim()||null,success_criteria:$("goal-success").value.trim()||null,target_value:target,current_value:current,progress_percent:Math.min(100,current/target*100),unit:$("goal-unit").value.trim()||"%",start_date:$("goal-start").value,due_date:$("goal-due").value||null,action_plan:$("goal-action-plan").value.trim()||null,obstacle:$("goal-obstacle").value.trim()||null,if_then_plan:$("goal-if-then").value.trim()||null,vision_note:$("goal-vision").value.trim()||null};
    const b=$("goal-save");b.disabled=true;b.textContent="Saving…";try{const q=id?db.from("goals").update(payload).eq("id",id).eq("user_id",state.user.id):db.from("goals").insert(payload);const {error}=await q;if(error)throw error;await loadGoals();renderAll();closeDialog("goal-dialog");toast(id?"Goal updated.":"Goal created.");}catch(err){console.error(err);$("goal-form-message").textContent=err.message||"Could not save goal.";}finally{b.disabled=false;b.textContent="Save goal";}
  }
  function selectedGoal(){return state.goals.find(g=>g.id===state.selected)||null;}
  async function openDetail(id){const g=state.goals.find(x=>x.id===id);if(!g)return;state.selected=id;$("detail-title").textContent=g.title;$("detail-description").textContent=g.description||g.success_criteria||"Your goal workspace.";$("detail-percent").textContent=`${progressOf(g)}%`;$("detail-progress-fill").style.width=`${progressOf(g)}%`;$("detail-facts").innerHTML=[["Life area",g.category],["Priority",g.priority],["Target",`${g.target_value} ${g.unit||""}`],["Current",`${g.current_value} ${g.unit||""}`],["Start date",dateText(g.start_date)],["Target date",dateText(g.due_date)],["Why it matters",g.why_it_matters||"Not added"],["Success criteria",g.success_criteria||"Not added"]].map(([a,b])=>`<div class="gl-detail-fact"><small>${esc(a)}</small><strong>${esc(b)}</strong></div>`).join("");renderDetail();showDialog("detail-dialog");}
  function renderDetail(){
    const id=state.selected,g=selectedGoal();if(!g)return;const ms=state.milestones.filter(m=>m.goal_id===id),pr=state.progress.filter(p=>p.goal_id===id),rv=state.reviews.filter(r=>r.goal_id===id),att=state.attachments.filter(a=>a.goal_id===id),bud=state.budgets.filter(b=>b.goal_id===id),dep=state.dependencies.filter(d=>d.goal_id===id);
    $("detail-milestones").innerHTML=ms.length?ms.map(m=>`<div class="gl-detail-row"><div><strong>${esc(m.title)}</strong><p>${esc(m.description||"")}</p><small>${dateText(m.target_date)} · ${esc(m.status)}</small></div><div><button class="gl-text-button" data-ms-done="${m.id}" type="button">${m.status==="completed"?"Completed":"Mark complete"}</button> <button class="gl-text-button" data-ms-delete="${m.id}" type="button">Delete</button></div></div>`).join(""):`<div class="gl-empty">No milestones yet. Add your first checkpoint.</div>`;
    $("detail-progress-history").innerHTML=pr.length?pr.map(p=>`<div class="gl-detail-row"><div><strong>${esc(p.recorded_value)} ${esc(g.unit||"")}</strong><p>${esc(p.note||"Progress update")}</p><small>${new Date(p.recorded_at).toLocaleString()}</small></div></div>`).join(""):`<div class="gl-empty">Your progress updates will appear here.</div>`;
    $("detail-reviews").innerHTML=rv.length?rv.map(r=>`<div class="gl-detail-row"><div><strong>${dateText(r.review_date)} · Confidence ${r.confidence||"—"}/5</strong><p>${esc(r.what_worked||"No wins recorded")}</p><small>Blocked: ${esc(r.what_blocked||"None")} · Next: ${esc(r.next_step||"Not set")}</small></div></div>`).join(""):`<div class="gl-empty">Add a review to capture lessons and your next commitment.</div>`;
    $("detail-attachments").innerHTML=att.length?att.map(a=>`<div class="gl-detail-row"><div><strong>${esc(a.file_name)}</strong><small>${esc(a.caption||"Private goal file")} · ${Math.round((a.file_size||0)/1024)} KB</small></div><div><button class="gl-text-button" data-file-open="${a.id}" type="button">Open</button> <button class="gl-text-button" data-file-delete="${a.id}" type="button">Delete</button></div></div>`).join(""):`<div class="gl-empty">No evidence files uploaded yet.</div>`;
    $("detail-budgets").innerHTML=bud.length?bud.map(b=>`<div class="gl-detail-row"><div><strong>${esc(b.title)}</strong><small>${esc(b.currency)} ${Number(b.current_amount).toLocaleString()} / ${Number(b.target_amount).toLocaleString()}</small></div></div>`).join(""):`<div class="gl-empty">No resource budgets linked to this goal.</div>`;
    $("detail-dependencies").innerHTML=dep.length?dep.map(d=>{const parent=state.goals.find(x=>x.id===d.depends_on_goal_id);return `<div class="gl-detail-row"><div><strong>Depends on: ${esc(parent?.title||"Unavailable goal")}</strong></div><button class="gl-text-button" data-dep-delete="${d.id}" type="button">Remove</button></div>`;}).join(""):`<div class="gl-empty">No prerequisites linked.</div>`;
    $("dependency-goal").innerHTML=`<option value="">Choose prerequisite goal</option>`+state.goals.filter(x=>x.id!==id).map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join("");
  }
  function openMilestone(){if(!requirePlan("advanced"))return;$("milestone-form").reset();$("milestone-message").textContent="";showDialog("milestone-dialog");}
  async function saveMilestone(e){e.preventDefault();if(!requirePlan("advanced"))return;const count=state.milestones.filter(m=>m.goal_id===state.selected).length;const {error}=await db.from("goal_milestones").insert({user_id:state.user.id,goal_id:state.selected,title:$("milestone-title").value.trim(),description:$("milestone-description").value.trim()||null,target_date:$("milestone-date").value||null,status:"pending",position:count+1});if(error){$("milestone-message").textContent=error.message;return;}await loadGoals();renderAll();renderDetail();closeDialog("milestone-dialog");toast("Milestone saved.");}
  async function milestoneAction(id,action){if(!requirePlan("advanced"))return;if(action==="delete"&&!confirm("Delete this milestone?"))return;const update=action==="done"?{status:"completed",completed_at:new Date().toISOString(),updated_at:new Date().toISOString()}:null;const q=action==="delete"?db.from("goal_milestones").delete().eq("id",id).eq("user_id",state.user.id):db.from("goal_milestones").update(update).eq("id",id).eq("user_id",state.user.id);const {error}=await q;if(error){toast(error.message,true);return;}await loadGoals();renderAll();renderDetail();toast(action==="delete"?"Milestone deleted.":"Milestone completed.");}
  function openProgress(){const g=selectedGoal();if(!g)return;$("progress-form").reset();$("progress-value").value=g.current_value;showDialog("progress-dialog");}
  async function saveProgress(e){e.preventDefault();const g=selectedGoal(),value=Number($("progress-value").value);if(!g||value<0)return;const {error}=await db.rpc("record_goal_progress",{p_goal_id:g.id,p_recorded_value:value,p_note:$("progress-note").value.trim()||null});if(error){$("progress-message").textContent=error.message;return;}await loadGoals();renderAll();await openDetail(g.id);closeDialog("progress-dialog");toast("Progress recorded.");}
  function openReview(){if(!requirePlan("advanced"))return;$("review-form").reset();$("review-confidence").value=3;$("confidence-output").textContent="3 / 5";showDialog("review-dialog");}
  async function saveReview(e){e.preventDefault();if(!requirePlan("advanced"))return;const {error}=await db.rpc("create_goal_review",{p_goal_id:state.selected,p_what_worked:$("review-worked").value.trim()||null,p_what_blocked:$("review-blocked").value.trim()||null,p_next_step:$("review-next").value.trim()||null,p_confidence:Number($("review-confidence").value)});if(error){$("review-message").textContent=error.message;return;}await loadGoals();renderDetail();closeDialog("review-dialog");toast("Goal review saved.");}
  async function uploadAttachment(e){
    e.preventDefault();if(!requirePlan("advanced"))return;const g=selectedGoal(),file=$("attachment-file").files[0];if(!g||!file)return;
    const allowed=["application/pdf","image/png","image/jpeg","image/webp","text/plain","text/csv","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
    if(file.size>10*1024*1024){toast("Files must be 10 MB or smaller.",true);return;}if(file.type&&!allowed.includes(file.type)){toast("This file type is not supported.",true);return;}
    const safe=file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100)||"goal-file",path=`${state.user.id}/${g.id}/${crypto.randomUUID()}-${safe}`;
    const {error:upErr}=await db.storage.from("goal-files").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(upErr){toast(upErr.message,true);return;}
    const {error:rowErr}=await db.from("goal_attachments").insert({user_id:state.user.id,goal_id:g.id,storage_path:path,file_name:file.name,content_type:file.type||null,file_size:file.size,caption:$("attachment-caption").value.trim()||null});
    if(rowErr){await db.storage.from("goal-files").remove([path]);toast(rowErr.message,true);return;}$ ("attachment-form").reset();await loadGoals();renderDetail();toast("Private file uploaded.");
  }
  async function openAttachment(id){if(!requirePlan("advanced"))return;const a=state.attachments.find(x=>x.id===id);if(!a)return;const {data,error}=await db.storage.from("goal-files").createSignedUrl(a.storage_path,60);if(error){toast(error.message,true);return;}window.open(data.signedUrl,"_blank","noopener,noreferrer");}
  async function deleteAttachment(id){if(!requirePlan("advanced")||!confirm("Delete this private file?"))return;const a=state.attachments.find(x=>x.id===id);if(!a)return;const {error:storageErr}=await db.storage.from("goal-files").remove([a.storage_path]);if(storageErr){toast(storageErr.message,true);return;}const {error}=await db.from("goal_attachments").delete().eq("id",id).eq("user_id",state.user.id);if(error){toast(error.message,true);return;}await loadGoals();renderDetail();toast("File deleted.");}
  async function saveBudget(e){e.preventDefault();if(!requirePlan("pro"))return;const g=selectedGoal();const {error}=await db.from("goal_budgets").insert({user_id:state.user.id,goal_id:g.id,title:$("budget-title").value.trim(),target_amount:Number($("budget-target").value),current_amount:Number($("budget-current").value||0),currency:$("budget-currency").value.trim().toUpperCase()||"KES"});if(error){toast(error.message,true);return;}$("budget-form").reset();$("budget-current").value="0";$("budget-currency").value="KES";await loadGoals();renderDetail();toast("Goal budget added.");}
  async function saveDependency(e){e.preventDefault();if(!requirePlan("pro"))return;const parent=$("dependency-goal").value;if(!parent||parent===state.selected)return;const {error}=await db.from("goal_dependencies").insert({user_id:state.user.id,goal_id:state.selected,depends_on_goal_id:parent});if(error){toast(error.message,true);return;}await loadGoals();renderDetail();toast("Prerequisite linked.");}
  async function deleteDependency(id){if(!requirePlan("pro"))return;const {error}=await db.from("goal_dependencies").delete().eq("id",id).eq("user_id",state.user.id);if(error){toast(error.message,true);return;}await loadGoals();renderDetail();}
  async function changeGoalStatus(){const g=selectedGoal();if(!g)return;const next=g.status==="active"?"on_hold":g.status==="on_hold"?"active":"active";const {error}=await db.from("goals").update({status:next,updated_at:new Date().toISOString()}).eq("id",g.id).eq("user_id",state.user.id);if(error){toast(error.message,true);return;}await loadGoals();renderAll();closeDialog("detail-dialog");toast(`Goal marked ${next.replace("_"," ")}.`);}
  function useTemplate(key){const t=templates[key];if(!t)return;resetGoal();Object.entries(t).forEach(([k,v])=>{const map={title:"goal-title",category:"goal-category",goal_type:"goal-type",target_value:"goal-target",unit:"goal-unit",description:"goal-description",why_it_matters:"goal-why",success_criteria:"goal-success",action_plan:"goal-action-plan",priority:"goal-priority"};if(map[k])$(map[k]).value=v;});showDialog("goal-dialog");}
  function bind(){
    $("create-goal-open").addEventListener("click",()=>openGoal());$("create-goal-inline").addEventListener("click",()=>openGoal());$("focus-action").addEventListener("click",()=>{const id=$("focus-action").dataset.goalId;if(id)openDetail(id);else openGoal();});
    $("goal-form").addEventListener("submit",saveGoal);$("goal-next").addEventListener("click",()=>{if(state.step===1&&!$("goal-title").value.trim()){$("goal-form-message").textContent="Enter a goal title.";return;}if(state.step===2&&(!(Number($("goal-target").value)>0)||Number($("goal-current").value)<0)){$("goal-form-message").textContent="Enter valid progress values.";return;}$ ("goal-form-message").textContent="";setStep(Math.min(3,state.step+1));});
    $("goal-back").addEventListener("click",()=>setStep(Math.max(1,state.step-1)));$("goal-cancel").addEventListener("click",()=>closeDialog("goal-dialog"));document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeDialog(b.dataset.close)));
    document.querySelectorAll("[data-goal-filter]").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.goalFilter;document.querySelectorAll("[data-goal-filter]").forEach(x=>x.classList.toggle("active",x===b));renderGoals();}));$("goal-search").addEventListener("input",renderGoals);$("goal-category-filter").addEventListener("change",renderGoals);
    $("goal-grid").addEventListener("click",e=>{const b=e.target.closest("[data-open-goal]");if(b)openDetail(b.dataset.openGoal);});$("milestone-add-open")?.addEventListener("click",openMilestone);$("milestone-form").addEventListener("submit",saveMilestone);$("detail-log-progress").addEventListener("click",openProgress);$("progress-form").addEventListener("submit",saveProgress);$("detail-edit-goal").addEventListener("click",()=>{const g=selectedGoal();closeDialog("detail-dialog");openGoal(g);});
    $("review-add-open")?.addEventListener("click",openReview);$("review-form").addEventListener("submit",saveReview);$("review-confidence").addEventListener("input",()=>$ ("confidence-output").textContent=`${$("review-confidence").value} / 5`);$("attachment-form").addEventListener("submit",uploadAttachment);$("budget-form").addEventListener("submit",saveBudget);$("dependency-form").addEventListener("submit",saveDependency);$("detail-status-toggle").addEventListener("click",changeGoalStatus);
    $("detail-milestones").addEventListener("click",e=>{const d=e.target.closest("[data-ms-done]"),x=e.target.closest("[data-ms-delete]");if(d)milestoneAction(d.dataset.msDone,"done");if(x)milestoneAction(x.dataset.msDelete,"delete");});$("detail-attachments").addEventListener("click",e=>{const o=e.target.closest("[data-file-open]"),d=e.target.closest("[data-file-delete]");if(o)openAttachment(o.dataset.fileOpen);if(d)deleteAttachment(d.dataset.fileDelete);});$("detail-dependencies").addEventListener("click",e=>{const d=e.target.closest("[data-dep-delete]");if(d)deleteDependency(d.dataset.depDelete);});
    document.querySelectorAll("[data-detail-tab]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.requires&&!requirePlan(b.dataset.requires))return;document.querySelectorAll("[data-detail-tab]").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll("[data-detail-panel]").forEach(x=>x.classList.toggle("active",x.dataset.detailPanel===b.dataset.detailTab));}));document.querySelectorAll("[data-template]").forEach(b=>b.addEventListener("click",()=>useTemplate(b.dataset.template)));$("browse-templates").addEventListener("click",()=>$ ("template-section").scrollIntoView({behavior:"smooth"}));
    $("goals-theme-toggle").addEventListener("click",()=>{document.body.classList.toggle("dark-theme");localStorage.setItem("lifetrack-theme",document.body.classList.contains("dark-theme")?"dark":"light");renderChart();});$("menu-toggle").addEventListener("click",()=>{$("sidebar").classList.toggle("open");$("sidebar-overlay").classList.toggle("show");});$("sidebar-overlay").addEventListener("click",()=>{$("sidebar").classList.remove("open");$("sidebar-overlay").classList.remove("show");});
    $("logout-button").addEventListener("click",async()=>{await db.auth.signOut();window.location.href="auth.html";});document.addEventListener("lifetrack:ready",e=>start(e.detail||window.lifeTrackUser));
  }
  async function start(user){
    if(!user?.id||state.busy)return;state.busy=true;state.user=user;
    try{await resolveSubscription();renderPlan();const name=user.user_metadata?.username||user.user_metadata?.full_name||user.email?.split("@")[0]||"Your account";$("sidebar-user-name").textContent=name;$("profile-avatar").textContent=name.charAt(0).toUpperCase();$("topbar-avatar").textContent=name.charAt(0).toUpperCase();await loadGoals();renderAll();setSync(true,"Synced");revealApp();}
    catch(err){console.error("LifeTrack goals initialization:",err);setSync(false,"Access check failed");alertBox(err.message||"Could not verify your subscription or load goals.",true);$("goal-grid").innerHTML="<div class=\"gl-empty\">Your account could not be verified. Please open Subscription or sign in again.</div>";revealApp();}
    finally{state.busy=false;}
  }
  async function init(){
    if(!db){revealApp();alertBox("Supabase client is unavailable. Check supabase.js and confirm the Supabase CDN loaded.",true);return;}
    if(localStorage.getItem("lifetrack-theme")==="dark")document.body.classList.add("dark-theme");
    bind();
    if(window.lifeTrackUser?.id){start(window.lifeTrackUser);return;}
    // auth-guard.js normally dispatches lifetrack:ready. This fallback covers a missed
    // event or a delayed guard without relying on event timing alone.
    window.setTimeout(async()=>{
      if(state.user||state.busy)return;
      try{
        const {data,error}=await withTimeout(db.auth.getSession(),"Checking your sign-in session",8000);
        if(error)throw error;
        const user=data?.session?.user;
        if(user){start(user);return;}
        revealApp();
        setSync(false,"Sign-in required");
        alertBox("Your sign-in session could not be found. Please sign in again, then reopen Goals & milestones.",true);
      }catch(err){
        console.error("LifeTrack goals session fallback:",err);
        revealApp();
        setSync(false,"Connection check failed");
        alertBox(err.message||"LifeTrack could not check your sign-in session. Please refresh and try again.",true);
      }
    },4000);
  }
  document.addEventListener("DOMContentLoaded",init);
})();
