(() => {
"use strict";
const db=window.lifeTrackSupabase,$=id=>document.getElementById(id);
const S={user:null,plan:"standard",career_goals:[],career_skills:[],career_applications:[],career_learning:[],career_portfolio_items:[],business_profiles:[],business_plans:[],business_activities:[],business_contacts:[],business_transactions:[],edit:null};
const rank={standard:1,advanced:2,pro:3},can=t=>rank[S.plan]>=rank[t];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date=v=>v?new Date(v+"T12:00:00").toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"}):"No date";
function toast(m){const e=$("bc-toast");e.textContent=m;e.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove("show"),2600)}
function tab(name){document.querySelectorAll(".bc-tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));document.querySelectorAll(".bc-panel").forEach(p=>{p.hidden=p.id!=="panel-"+name;p.classList.toggle("active",!p.hidden)})}
function sub(name){document.querySelectorAll(".bc-subtabs button").forEach(b=>b.classList.toggle("active",b.dataset.sub===name));document.querySelectorAll(".bc-subpanel").forEach(p=>{p.hidden=p.id!=="sub-"+name;p.classList.toggle("active",!p.hidden)})}
function theme(){const d=localStorage.getItem("lifetrack-theme")==="dark";document.body.classList.toggle("dark-theme",d);document.querySelectorAll(".theme-icon").forEach(x=>x.textContent=d?"☀":"◐")}
function ui(){
 $("bc-theme-toggle").onclick=()=>{localStorage.setItem("lifetrack-theme",document.body.classList.contains("dark-theme")?"light":"dark");theme()};
 const side=$("sidebar"),scrim=$("sidebar-overlay");$("menu-toggle").onclick=()=>{side.classList.toggle("open");scrim.classList.toggle("show")};scrim.onclick=()=>{side.classList.remove("open");scrim.classList.remove("show")};
 document.querySelectorAll("[data-tab-open]").forEach(b=>b.onclick=()=>tab(b.dataset.tabOpen));
 document.querySelectorAll(".bc-tabs button").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
 document.querySelectorAll(".bc-subtabs button").forEach(b=>b.onclick=()=>sub(b.dataset.sub));
 document.querySelectorAll("[data-create]").forEach(b=>b.onclick=()=>open(b.dataset.create));
 $("modal-close").onclick=$("modal-cancel").onclick=close;
 $("bc-modal").onclick=e=>{if(e.target===$("bc-modal"))close()};
 $("record-form").onsubmit=save;
 $("save-profile").onclick=saveProfile;
 document.addEventListener("click",e=>{const a=e.target.closest("[data-edit]");if(a)open(a.dataset.edit,a.dataset.id);const d=e.target.closest("[data-delete]");if(d)remove(d.dataset.delete,d.dataset.id)});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")close()});
}
async function getRows(t,o="created_at"){const r=await db.from(t).select("*").order(o,{ascending:false});if(r.error)throw r.error;return r.data||[]}
async function loadProfile(){const r=await db.from("career_profiles").select("*").eq("user_id",S.user.id).maybeSingle();if(r.error)throw r.error;if(r.data)Object.entries(r.data).forEach(([k,v])=>{if($("profile-form").elements[k])$("profile-form").elements[k].value=v??""})}
function planUI(){
 const u=S.user,n=u.user_metadata?.full_name||u.email?.split("@")[0]||"Your account",p=S.plan[0].toUpperCase()+S.plan.slice(1);
 $("bc-user-name").textContent=n;$("bc-avatar").textContent=n[0].toUpperCase();$("bc-top-avatar").textContent=n[0].toUpperCase();$("bc-user-plan").textContent=p+" member";$("bc-plan-name").textContent=p;$("bc-plan-status").textContent="ACTIVE";
 $("bc-plan-expiry").textContent=u.subscription?.ends_at?"Active until "+date(u.subscription.ends_at.slice(0,10)):"Subscription active";$("bc-access-plan").textContent=p+" plan active";
 $("bc-access-copy").textContent=S.plan==="standard"?"Career essentials and business profiles are available.":S.plan==="advanced"?"Career learning, portfolio, business plans and activities are unlocked.":"All career and business tools are available.";
 [["lock-career-learning","advanced"],["lock-career-portfolio","advanced"],["lock-business-plans","advanced"],["lock-business-activities","advanced"],["lock-business-contacts","pro"],["lock-business-transactions","pro"]].forEach(([id,t])=>$(id).hidden=can(t));
}
async function load(){
 $("bc-connection").textContent="Syncing";
 const tables=["career_goals","career_skills","career_applications","business_profiles"];
 const vals=await Promise.all(tables.map(t=>getRows(t,t==="career_goals"?"target_date":"created_at")));
 tables.forEach((t,i)=>S[t]=vals[i]);await loadProfile();
 for(const t of ["career_learning","career_portfolio_items","business_plans","business_activities"])S[t]=can("advanced")?await getRows(t,"updated_at"):[];
 for(const t of ["business_contacts","business_transactions"])S[t]=can("pro")?await getRows(t,t==="business_transactions"?"transaction_date":"updated_at"):[];
 render();$("bc-connection").textContent="Synced";
}
function card(title,desc,tag,meta,table,id){return '<article class="bc-record"><small>'+esc(tag||"Record")+'</small><h4>'+esc(title)+'</h4><p>'+esc(desc||"")+'</p><small>'+esc(meta||"")+'</small><div class="bc-record-actions"><button data-edit="'+table+'" data-id="'+id+'">Edit</button><button class="danger" data-delete="'+table+'" data-id="'+id+'">Delete</button></div></article>'}
function renderList(id,rows,fn){$(id).innerHTML=rows.length?rows.map(fn).join(""):'<p class="bc-empty">No records yet. Add your first record to get started.</p>'}
function render(){
 $("m-goals").textContent=S.career_goals.length;$("m-skills").textContent=S.career_skills.length;$("m-apps").textContent=S.career_applications.length;$("m-business").textContent=S.business_profiles.length;
 renderList("career-goals-list",S.career_goals,r=>card(r.title,r.description,r.category,r.status+" · "+date(r.target_date),"career_goals",r.id));
 renderList("career-skills-list",S.career_skills,r=>card(r.skill_name,r.evidence||r.next_action,r.category,"Level "+r.current_level+" / "+r.target_level,"career_skills",r.id));
 renderList("career-applications-list",S.career_applications,r=>card(r.role_title,r.company_name,r.status,r.location+" · Follow-up "+date(r.follow_up_at),"career_applications",r.id));
 renderList("career-learning-list",S.career_learning,r=>card(r.title,r.provider,r.skill_area,r.status+" · "+date(r.target_date),"career_learning",r.id));
 renderList("career-portfolio-list",S.career_portfolio_items,r=>card(r.title,r.description,r.item_type,date(r.completed_on),"career_portfolio_items",r.id));
 renderList("business-profiles-list",S.business_profiles,r=>card(r.business_name,r.description,r.industry,r.business_type+" · "+r.stage,"business_profiles",r.id));
 renderList("business-plans-list",S.business_plans,r=>card(S.business_profiles.find(b=>b.id===r.business_id)?.business_name||"Business plan",r.solution,r.problem,"Business model canvas","business_plans",r.business_id));
 renderList("business-activities-list",S.business_activities,r=>card(r.title,r.notes,r.category,r.status+" · "+date(r.due_date),"business_activities",r.id));
 renderList("business-contacts-list",S.business_contacts,r=>card(r.name,r.organisation,r.relationship_type,r.stage+" · "+date(r.follow_up_at),"business_contacts",r.id));
 renderList("business-transactions-list",S.business_transactions,r=>card(r.description||r.category,r.transaction_type,r.category,(r.currency||"KES")+" "+Number(r.amount).toLocaleString("en-KE"),"business_transactions",r.id));
 $("overview-career").innerHTML=[["Career goals",S.career_goals.length],["Skills tracked",S.career_skills.length],["Applications",S.career_applications.length]].map(x=>'<div class="bc-summary"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join("");
 $("overview-business").innerHTML=[["Business profiles",S.business_profiles.length],["Activities",can("advanced")?S.business_activities.length:"Advanced"],["Contacts",can("pro")?S.business_contacts.length:"Pro"]].map(x=>'<div class="bc-summary"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join("");
}
const D={
career_goals:["Career goal","standard",[["title","Goal title","text",1],["description","Description","textarea"],["category","Category","select",0,["career","education","leadership","business","technical","personal"]],["status","Status","select",0,["planned","in_progress","completed","paused"]],["priority","Priority","select",0,["low","medium","high"]],["target_date","Target date","date"],["progress_percent","Progress (%)","number",0,null,0,100]]],
career_skills:["Skill","standard",[["skill_name","Skill name","text",1],["category","Category","text"],["current_level","Current level 1–5","number",1,null,1,5],["target_level","Target level 1–5","number",1,null,1,5],["evidence","Evidence / experience","textarea"],["next_action","Next action","textarea"]]],
career_applications:["Job application","standard",[["company_name","Company","text",1],["role_title","Role title","text",1],["job_url","Job URL","url"],["location","Location","text"],["employment_type","Employment type","select",0,["not_specified","full_time","part_time","contract","internship","freelance"]],["status","Status","select",0,["saved","applied","interview","offer","rejected","withdrawn"]],["applied_at","Applied on","date"],["follow_up_at","Follow-up date","date"],["salary_range","Salary range","text"],["notes","Notes","textarea"]]],
career_learning:["Learning plan","advanced",[["title","Course / activity","text",1],["provider","Provider","text"],["course_url","Course URL","url"],["skill_area","Skill area","text"],["status","Status","select",0,["planned","in_progress","completed","paused"]],["progress_percent","Progress (%)","number",0,null,0,100],["target_date","Target date","date"],["notes","Notes","textarea"]]],
career_portfolio_items:["Portfolio item","advanced",[["title","Project / achievement","text",1],["item_type","Type","select",0,["project","certificate","achievement","case_study","publication","other"]],["description","Description","textarea"],["item_url","Project URL","url"],["skills_used","Skills used (comma separated)","text"],["completed_on","Completed on","date"]]],
business_profiles:["Business profile","standard",[["business_name","Business name","text",1],["business_type","Business type","select",0,["service","retail","product","freelance","online","other"]],["industry","Industry","text"],["stage","Business stage","select",0,["idea","planning","launching","operating","growing"]],["description","Description","textarea"],["target_customer","Target customer","textarea"],["value_proposition","Value proposition","textarea"],["website_url","Website URL","url"],["currency","Currency","select",0,["KES","USD","EUR","GBP"]]]],
business_plans:["Business plan","advanced",[["problem","Customer problem","textarea"],["solution","Your solution","textarea"],["customer_segments","Customer segments","textarea"],["channels","Sales and marketing channels","textarea"],["revenue_streams","Revenue streams","textarea"],["cost_structure","Cost structure","textarea"],["key_resources","Key resources","textarea"],["key_partners","Key partners","textarea"],["competitive_advantage","Competitive advantage","textarea"],["validation_notes","Market validation notes","textarea"]]],
business_activities:["Business activity","advanced",[["title","Activity","text",1],["category","Category","select",0,["operations","marketing","sales","finance","product","customer_service","admin"]],["status","Status","select",0,["planned","in_progress","completed","on_hold"]],["priority","Priority","select",0,["low","medium","high"]],["due_date","Due date","date"],["notes","Notes","textarea"]]],
business_contacts:["Business contact","pro",[["name","Contact name","text",1],["organisation","Organisation","text"],["email","Email","email"],["phone","Phone","tel"],["relationship_type","Relationship","select",0,["lead","customer","partner","supplier","other"]],["stage","Stage","select",0,["new","contacted","qualified","proposal","customer","inactive"]],["potential_value","Potential value","number"],["follow_up_at","Follow-up date","date"],["notes","Notes","textarea"]]],
business_transactions:["Business transaction","pro",[["transaction_type","Type","select",1,["income","expense"]],["category","Category","select",0,["sales","services","supplies","rent","transport","marketing","utilities","salary","other"]],["amount","Amount","number",1,null,0],["currency","Currency","select",0,["KES","USD","EUR","GBP"]],["transaction_date","Date","date"],["description","Description","textarea"]]]
};
function open(table,id=null){
 const d=D[table];if(!d)return;if(!can(d[1])){toast("This tool requires "+d[1]+".");return}
 if(table.startsWith("business_")&&table!=="business_profiles"&&!S.business_profiles.length){toast("Add a business profile first.");tab("business");sub("business-profiles");return}
 const row=id?(table==="business_profiles"?S.business_profiles.find(x=>x.id===id):table==="business_plans"?S.business_plans.find(x=>x.business_id===id):S[table].find(x=>x.id===id)):null;S.edit={table,id,row};
 $("modal-title").textContent=(row?"Edit ":"Add ")+d[0].toLowerCase();
 $("modal-fields").innerHTML=d[2].map(([n,label,type,req,opts,min,max])=>{
 let v=row?.[n]??(["target_date","follow_up_at","due_date","transaction_date"].includes(n)?new Date().toISOString().slice(0,10):n==="currency"?"KES":n==="progress_percent"?0:n==="current_level"?1:n==="target_level"?3:"");if(n==="skills_used"&&Array.isArray(v))v=v.join(", ");
 if(type==="select")return '<label>'+label+'<select name="'+n+'" '+(req?"required":"")+'>'+opts.map(o=>'<option value="'+o+'" '+(String(v)===o?"selected":"")+'>'+o.replaceAll("_"," ")+'</option>').join("")+'</select></label>';
 if(type==="textarea")return '<label class="wide">'+label+'<textarea name="'+n+'" rows="3">'+esc(v)+'</textarea></label>';
 return '<label>'+label+'<input name="'+n+'" type="'+type+'" value="'+esc(v)+'" '+(req?"required":"")+(min!==undefined?' min="'+min+'"':"")+(max!==undefined?' max="'+max+'"':"")+'></label>';
 }).join("");$("bc-modal").hidden=false;
}
function close(){$("bc-modal").hidden=true;S.edit=null}
async function save(e){
 e.preventDefault();const c=S.edit,d=D[c.table],data={user_id:S.user.id};new FormData(e.currentTarget).forEach((v,k)=>{const f=d[2].find(x=>x[0]===k);data[k]=f?.[2]==="number"?(v===""?null:Number(v)):k==="skills_used"?String(v).split(",").map(x=>x.trim()).filter(Boolean):v});
 if(c.table.startsWith("business_")&&c.table!=="business_profiles")data.business_id=c.row?.business_id||S.business_profiles[0]?.id;
 const b=$("modal-save");b.disabled=true;
 try{let q;if(c.table==="business_plans")q=c.row?db.from(c.table).update(data).eq("user_id",S.user.id).eq("business_id",data.business_id):db.from(c.table).insert(data);else if(c.id)q=db.from(c.table).update(data).eq("id",c.id).eq("user_id",S.user.id);else q=db.from(c.table).insert(data);const r=await q;if(r.error)throw r.error;close();await load();toast("Saved successfully.")}catch(err){console.error(err);toast(err.message||"Could not save record.")}finally{b.disabled=false}
}
async function remove(table,id){if(!confirm("Delete this record?"))return;const key=table==="business_plans"?"business_id":"id";try{const r=await db.from(table).delete().eq(key,id).eq("user_id",S.user.id);if(r.error)throw r.error;await load();toast("Record deleted.")}catch(e){toast(e.message||"Could not delete record.")}}
async function saveProfile(){const data=Object.fromEntries(new FormData($("profile-form")));data.user_id=S.user.id;const b=$("save-profile");b.disabled=true;try{const r=await db.from("career_profiles").upsert(data,{onConflict:"user_id"});if(r.error)throw r.error;await loadProfile();toast("Profile saved.")}catch(e){toast(e.message||"Could not save profile.")}finally{b.disabled=false}}
async function init(user){if(!user?.id||S.user)return;S.user=user;const sub=user.subscription||{};if(sub.status!=="active"||(sub.starts_at&&new Date(sub.starts_at)>new Date())||(sub.ends_at&&new Date(sub.ends_at)<=new Date())){location.replace("pay.html");return}S.plan=String(sub.plan||"standard").toLowerCase();if(S.plan==="premium")S.plan="pro";if(!rank[S.plan])S.plan="standard";planUI();try{await load()}catch(e){console.error(e);$("bc-connection").textContent="Data unavailable";$("bc-alert").hidden=false;$("bc-alert").textContent="Some records could not be loaded. Check your subscription permissions or connection. "+(e.message||"")}}
theme();ui();if(window.lifeTrackUser)init(window.lifeTrackUser);document.addEventListener("lifetrack:ready",e=>init(e.detail||window.lifeTrackUser));
})();