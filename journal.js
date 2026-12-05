(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const TABLE = {
    entries: "wellbeing_journal_entries",
    checkins: "wellbeing_journal_checkins",
    templates: "wellbeing_journal_templates",
    preferences: "wellbeing_journal_preferences"
  };
  const ADVANCED_TYPES = new Set(["thought_record", "stress_reflection", "self_compassion", "behavior_reflection", "weekly_review"]);
  const state = { client: null, user: null, plan: "standard", entries: [], checkins: [], templates: [], preferences: null, pageSize: 12, visible: 12, prompt: null };

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const escapeHTML = (value="") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const toast = (message) => {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
  };
  const notice = (message) => { $("app-notice").textContent = message; $("app-notice").classList.remove("hidden"); };
  const hideNotice = () => $("app-notice").classList.add("hidden");
  const dateLabel = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  const parseCSV = (s) => s.split(",").map(x=>x.trim()).filter(Boolean).slice(0,30);
  const planRank = {standard:1,advanced:2,pro:3};
  const hasPlan = (required) => (planRank[state.plan]||1) >= (planRank[required]||1);
  const getClient = () => window.lifeTrackSupabase || window.supabaseClient || null;

  async function resolvePlan() {
    // The database function remains the source of truth for plan entitlements.
    for (const feature of ["standard","advanced","pro"]) {
      const { data, error } = await state.client.rpc("lifetrack_has_feature_plan", { p_required: feature });
      if (error) throw error;
      if (data === true) state.plan = feature;
    }
  }

  async function init() {
    state.client = getClient();
    if (!state.client) {
      notice("Supabase client was not found. Ensure supabase.js loads before journal.js and exposes window.lifeTrackSupabase.");
      $("entry-list").innerHTML = '<div class="empty-state">Database connection is not configured.</div>';
      return;
    }
    try {
      const { data: authData, error: authError } = await state.client.auth.getUser();
      if (authError) throw authError;
      state.user = authData?.user;
      if (!state.user) {
        notice("Please sign in to use your private Journal.");
        $("entry-list").innerHTML = '<div class="empty-state">Sign in to view and save your journal entries.</div>';
        return;
      }
      await resolvePlan();
      $("plan-label").textContent = `${state.plan.toUpperCase()} PLAN`;
      $("user-avatar").textContent = (state.user.email || "U").slice(0,1).toUpperCase();
      await Promise.all([loadEntries(), loadCheckins(), loadPreferences(), loadTemplates()]);
      renderAll();
      hideNotice();
    } catch (error) {
      console.error("[LifeTrack Journal]", error);
      notice(friendlyError(error));
      $("entry-list").innerHTML = '<div class="empty-state">Journal could not be loaded. Check your connection and try again.</div>';
    }
  }

  function friendlyError(error) {
    const msg = error?.message || "Unexpected database error.";
    if (/lifetrack_has_feature_plan|function .* does not exist/i.test(msg)) return "The plan entitlement function could not be found. Please verify the existing Supabase function before using tier-protected features.";
    if (/permission denied|row-level security|violates row-level/i.test(msg)) return "Supabase denied this action. Your account may not have the required plan, or a row-level security policy blocked it.";
    return msg;
  }

  async function loadEntries() {
    const {data,error}=await state.client.from(TABLE.entries).select("*").eq("user_id",state.user.id).order("entry_date",{ascending:false}).order("created_at",{ascending:false}).limit(250);
    if(error) throw error; state.entries=data||[];
  }
  async function loadCheckins() {
    const {data,error}=await state.client.from(TABLE.checkins).select("*").eq("user_id",state.user.id).order("checkin_date",{ascending:false}).limit(120);
    if(error) throw error; state.checkins=data||[];
  }
  async function loadPreferences() {
    const {data,error}=await state.client.from(TABLE.preferences).select("*").eq("user_id",state.user.id).maybeSingle();
    if(error) throw error; state.preferences=data;
    $("reminder-enabled").checked=!!data?.reminder_enabled;
    $("reminder-time").value=(data?.reminder_time||"20:00").slice(0,5);
  }
  async function loadTemplates() {
    if(!hasPlan("pro")) { state.templates=[]; return; }
    const {data,error}=await state.client.from(TABLE.templates).select("*").eq("user_id",state.user.id).order("created_at",{ascending:false}).limit(30);
    if(error) throw error; state.templates=data||[];
  }

  function renderAll(){ renderMetrics(); renderEntries(); renderInsights(); renderTemplates(); setCheckinToday(); updateTierOptions(); }
  function renderMetrics() {
    const now=new Date(), month=now.getMonth(), year=now.getFullYear();
    const monthly=state.entries.filter(e=>{const d=new Date(`${e.entry_date}T12:00:00`);return d.getMonth()===month&&d.getFullYear()===year&&!e.is_archived;}).length;
    const days=new Set(state.entries.filter(e=>!e.is_archived).map(e=>e.entry_date));
    let streak=0, cursor=new Date(); cursor.setHours(12,0,0,0);
    while(days.has(todayISODate(cursor))){streak++;cursor.setDate(cursor.getDate()-1);}
    const moods=state.checkins.map(c=>Number(c.mood_score)).filter(Number.isFinite);
    const avg=moods.length?(moods.reduce((a,b)=>a+b,0)/moods.length).toFixed(1):"—";
    $("metric-month").textContent=monthly; $("metric-streak").textContent=`${streak} ${streak===1?"day":"days"}`;
    $("metric-mood").textContent=avg; $("metric-total").textContent=state.entries.filter(e=>!e.is_archived).length;
    $("today-label").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
    $("checkin-date").textContent=dateLabel(todayISO());
  }
  function todayISODate(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}

  function filteredEntries(){
    const q=$("entry-search").value.trim().toLowerCase(), filter=$("entry-filter").value, sort=$("entry-sort").value;
    let rows=state.entries.filter(e=>{
      const match=!q||[e.title,e.content,e.entry_type,...(e.tags||[]),...(e.emotions||[])].join(" ").toLowerCase().includes(q);
      const status=filter==="favorites"?e.is_favorite:filter==="archived"?e.is_archived:filter==="active"?!e.is_archived:true;
      return match&&status;
    });
    rows.sort((a,b)=>sort==="oldest"?a.entry_date.localeCompare(b.entry_date):b.entry_date.localeCompare(a.entry_date));
    return rows;
  }
  function renderEntries(){
    const rows=filteredEntries(), shown=rows.slice(0,state.visible);
    $("entry-list").innerHTML=shown.length?shown.map(e=>`
      <article class="entry-card" data-id="${escapeHTML(e.id)}">
        <div class="entry-top"><div><h4 class="entry-title">${escapeHTML(e.title||"Untitled reflection")}</h4><div class="entry-meta">${dateLabel(e.entry_date)} · ${escapeHTML(e.entry_type.replaceAll("_"," "))}${e.mood_score?` · Mood ${e.mood_score}/10`:""}</div></div><span>${e.is_favorite?"★":""}</span></div>
        <p class="entry-preview">${escapeHTML((e.content||"").slice(0,260))}${(e.content||"").length>260?"…":""}</p>
        ${(e.tags||[]).length?`<div class="entry-tags">${e.tags.map(t=>`<span class="tag">${escapeHTML(t)}</span>`).join("")}</div>`:""}
        <div class="entry-actions"><button data-action="edit">Edit</button><button data-action="favorite">${e.is_favorite?"Remove favorite":"Add favorite"}</button><button data-action="archive">${e.is_archived?"Restore":"Archive"}</button><button data-action="delete">Delete</button></div>
      </article>`).join(""):'<div class="empty-state">No entries found. Start with a few honest sentences — there is no right way to journal.</div>';
    $("load-more").classList.toggle("hidden",rows.length<=state.visible);
  }

  function renderInsights(){
    const el=$("insight-content");
    if(!hasPlan("advanced")){
      $("insight-lock").textContent="ADVANCED"; el.innerHTML='<p class="muted">Unlock Advanced for weekly reflection patterns, mood trends, and deeper personal insights.</p>'; return;
    }
    const recent=state.checkins.slice(0,7), avg=(key)=>{const a=recent.map(x=>Number(x[key])).filter(Number.isFinite);return a.length?(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):"—";};
    const types={}; state.entries.forEach(e=>types[e.entry_type]=(types[e.entry_type]||0)+1);
    const common=Object.entries(types).sort((a,b)=>b[1]-a[1])[0];
    el.innerHTML=`<div class="insight-stat"><span>7-check-in average mood</span><strong>${avg("mood_score")}/10</strong></div><div class="insight-stat"><span>Average energy</span><strong>${avg("energy_score")}/10</strong></div><div class="insight-stat"><span>Average stress</span><strong>${avg("stress_score")}/10</strong></div><p class="muted">${common?`You write most often using <b>${escapeHTML(common[0].replaceAll("_"," "))}</b>.`:"Add a few entries to reveal your writing patterns."}</p>`;
  }
  function renderTemplates(){
    const el=$("template-list");
    if(!hasPlan("pro")){el.innerHTML='<p class="muted">Pro includes reusable personal prompts and a custom template builder.</p>';return;}
    el.innerHTML=state.templates.length?state.templates.slice(0,4).map(t=>`<div class="template-list-item"><span>${escapeHTML(t.title)}</span><button data-template="${escapeHTML(t.id)}">Use</button></div>`).join(""):'<p class="muted">No custom templates yet. Create one for a reflection you repeat often.</p>';
  }
  function setCheckinToday(){
    const c=state.checkins.find(x=>x.checkin_date===todayISO()); if(!c)return;
    for(const [id,key,max] of [["checkin-mood","mood_score",10],["checkin-energy","energy_score",10],["checkin-stress","stress_score",10],["checkin-sleep","sleep_quality",5]]){
      if(c[key]!=null){$(id).value=c[key];$(id.replace("checkin-","")+"-output").textContent=`${c[key]} / ${max}`;}
    }
    $("checkin-note").value=c.note||"";
  }
  function updateTierOptions(){
    document.querySelectorAll("#entry-type option[data-tier]").forEach(o=>{o.disabled=!hasPlan(o.dataset.tier);});
  }

  function openEntry(entry=null,prompt=null){
    $("entry-form").reset(); $("entry-id").value=entry?.id||"";
    $("entry-dialog-title").textContent=entry?"Edit reflection":"New reflection";
    $("entry-title").value=entry?.title||"";
    $("entry-type").value=entry?.entry_type||"free_write";
    $("entry-date").value=entry?.entry_date||todayISO();
    $("entry-content").value=entry?.content||prompt||"";
    $("entry-mood").value=entry?.mood_score??"";
    $("entry-energy").value=entry?.energy_score??"";
    $("entry-stress").value=entry?.stress_score??"";
    $("entry-emotions").value=(entry?.emotions||[]).join(", ");
    $("entry-tags").value=(entry?.tags||[]).join(", ");
    $("entry-dialog").showModal();
  }
  async function saveEntry(event){
    event.preventDefault();
    const id=$("entry-id").value, type=$("entry-type").value;
    if(ADVANCED_TYPES.has(type)&&!hasPlan("advanced")){toast("This reflection type requires Advanced.");return;}
    const payload={user_id:state.user.id,title:$("entry-title").value.trim(),content:$("entry-content").value.trim(),entry_type:type,entry_date:$("entry-date").value||todayISO(),mood_score:score("entry-mood",10),energy_score:score("entry-energy",10),stress_score:score("entry-stress",10),emotions:parseCSV($("entry-emotions").value),tags:parseCSV($("entry-tags").value),updated_at:new Date().toISOString()};
    if(!payload.content){toast("Write a little before saving.");return;}
    if(payload.title.length>180||payload.content.length>50000){toast("Your entry is longer than the allowed limit.");return;}
    const button=$("save-entry"); button.disabled=true;
    try{
      const query=id?state.client.from(TABLE.entries).update(payload).eq("id",id).eq("user_id",state.user.id):state.client.from(TABLE.entries).insert(payload);
      const {error}=await query; if(error)throw error;
      $("entry-dialog").close(); await loadEntries(); renderAll(); toast("Journal entry saved.");
    }catch(e){console.error(e);toast(friendlyError(e));}finally{button.disabled=false;}
  }
  function score(id,max){const v=$(id).value.trim();if(!v)return null;const n=Number(v);return Number.isInteger(n)&&n>=1&&n<=max?n:null;}

  async function handleEntryAction(event){
    const button=event.target.closest("button[data-action]"); if(!button)return;
    const card=button.closest(".entry-card"), id=card?.dataset.id, entry=state.entries.find(e=>e.id===id);if(!entry)return;
    const action=button.dataset.action;
    try{
      if(action==="edit"){openEntry(entry);return;}
      if(action==="delete"&&!confirm("Delete this journal entry permanently?"))return;
      let query;
      if(action==="delete")query=state.client.from(TABLE.entries).delete().eq("id",id).eq("user_id",state.user.id);
      if(action==="favorite")query=state.client.from(TABLE.entries).update({is_favorite:!entry.is_favorite,updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",state.user.id);
      if(action==="archive")query=state.client.from(TABLE.entries).update({is_archived:!entry.is_archived,updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",state.user.id);
      const {error}=await query;if(error)throw error;await loadEntries();renderAll();toast(action==="delete"?"Entry deleted.":"Entry updated.");
    }catch(e){toast(friendlyError(e));}
  }

  async function saveCheckin(event){
    event.preventDefault();
    const payload={user_id:state.user.id,checkin_date:todayISO(),mood_score:Number($("checkin-mood").value),energy_score:Number($("checkin-energy").value),stress_score:Number($("checkin-stress").value),sleep_quality:Number($("checkin-sleep").value),note:$("checkin-note").value.trim()};
    const button=$("save-checkin");button.disabled=true;
    try{
      const {error}=await state.client.from(TABLE.checkins).upsert(payload,{onConflict:"user_id,checkin_date"});if(error)throw error;
      await loadCheckins();renderMetrics();renderInsights();toast("Daily check-in saved.");
    }catch(e){toast(friendlyError(e));}finally{button.disabled=false;}
  }
  async function savePreferences(){
    const payload={user_id:state.user.id,reminder_enabled:$("reminder-enabled").checked,reminder_time:$("reminder-time").value||null,weekly_review_day:0,updated_at:new Date().toISOString()};
    try{const {error}=await state.client.from(TABLE.preferences).upsert(payload,{onConflict:"user_id"});if(error)throw error;state.preferences=payload;toast("Journal preferences saved.");}
    catch(e){toast(friendlyError(e));}
  }
  async function saveTemplate(event){
    event.preventDefault();if(!hasPlan("pro")){toast("Custom templates require Pro.");return;}
    const payload={user_id:state.user.id,title:$("template-title").value.trim(),entry_type:$("template-type").value,prompt:$("template-prompt").value.trim(),description:$("template-description").value.trim(),prompts:[]};
    try{const {error}=await state.client.from(TABLE.templates).insert(payload);if(error)throw error;$("template-dialog").close();await loadTemplates();renderTemplates();toast("Template saved.");}
    catch(e){toast(friendlyError(e));}
  }
  function exportEntries(){
    const rows=state.entries.filter(e=>!e.is_archived);
    const content=["Title,Date,Type,Content,Mood,Energy,Stress,Emotions,Tags",...rows.map(e=>[e.title,e.entry_date,e.entry_type,e.content,e.mood_score??"",e.energy_score??"",e.stress_score??"", (e.emotions||[]).join("; "), (e.tags||[]).join("; ")].map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(","))].join("\r\n");
    const blob=new Blob(["\uFEFF"+content],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`lifetrack-journal-${todayISO()}.csv`;a.click();URL.revokeObjectURL(url);
  }

  function bind(){
    $("new-entry-button").addEventListener("click",()=>openEntry());
    $("entry-form").addEventListener("submit",saveEntry);
    $("checkin-form").addEventListener("submit",saveCheckin);
    $("entry-list").addEventListener("click",handleEntryAction);
    ["entry-search","entry-filter","entry-sort"].forEach(id=>$(id).addEventListener(id==="entry-search"?"input":"change",()=>{state.visible=12;renderEntries();}));
    $("load-more").addEventListener("click",()=>{state.visible+=12;renderEntries();});
    $("export-button").addEventListener("click",exportEntries);
    $("save-preferences").addEventListener("click",savePreferences);
    $("manage-templates").addEventListener("click",()=>{if(!hasPlan("pro")){toast("Template builder is a Pro feature.");return;}$("template-dialog").showModal();});
    $("template-form").addEventListener("submit",saveTemplate);
    $("template-list").addEventListener("click",e=>{const b=e.target.closest("[data-template]");if(!b)return;const t=state.templates.find(x=>x.id===b.dataset.template);if(t)openEntry(null,t.prompt);});
    $("prompt-write").addEventListener("click",()=>openEntry(null,$("prompt-copy").textContent));
    document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));
    [["checkin-mood","mood-output",10],["checkin-energy","energy-output",10],["checkin-stress","stress-output",10],["checkin-sleep","sleep-output",5]].forEach(([id,out,max])=>$(id).addEventListener("input",()=>$(out).textContent=`${$(id).value} / ${max}`));
    $("menu-toggle").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
    document.addEventListener("click",e=>{if(window.innerWidth<=760&&!e.target.closest("#sidebar")&&!e.target.closest("#menu-toggle"))$("sidebar").classList.remove("open");});
    document.querySelectorAll(".side-nav a").forEach(a=>a.addEventListener("click",()=>{if(a.classList.contains("active"))return;}));
  }

  document.addEventListener("DOMContentLoaded",()=>{bind();init();});
})();
