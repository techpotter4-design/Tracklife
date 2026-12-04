/* LifeTrack Settings & Profile — no page loader; authenticated data hydrates into the visible page. */
(() => {
  "use strict";
  const supabase = window.lifeTrackSupabase;
  const $ = id => document.getElementById(id);
  let user = null, profile = {}, prefs = {}, avatarPath = null, avatarUrl = null;
  const BUCKET = "profile-avatars";
  const DEFAULT_PREFS = {theme:"light",timezone:"Africa/Nairobi",locale:"en-KE",date_format:"dmy",week_starts_on:1,in_app_notifications:true,email_notifications:false,product_updates:false};
  const initials = value => String(value || "U").trim().split(/\s+/).map(x => x[0]).slice(0,2).join("").toUpperCase() || "U";
  const setText = (id, value) => { const el=$(id); if(el) el.textContent = value ?? ""; };
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  function toast(message, error=false) {
    const host=$("toast-region"); if(!host) return;
    const el=document.createElement("div"); el.className="toast"+(error?" error":""); el.textContent=message; host.appendChild(el);
    window.setTimeout(()=>el.remove(),4200);
  }
  function setBusy(button, busy, busyText="Saving…") {
    if(!button) return;
    if(busy){button.dataset.originalText=button.textContent;button.textContent=busyText;button.disabled=true;}
    else{button.textContent=button.dataset.originalText||button.textContent;button.disabled=false;}
  }
  function applyTheme(theme, persist=true) {
    const chosen=theme==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):theme;
    document.body.classList.toggle("dark-theme",chosen==="dark");
    document.querySelectorAll(".theme-icon").forEach(el=>el.textContent=chosen==="dark"?"☀":"◐");
    document.querySelectorAll("[data-theme-choice]").forEach(btn=>btn.classList.toggle("active",btn.dataset.themeChoice===(theme||"light")));
    const meta=document.querySelector('meta[name="theme-color"]'); if(meta)meta.content=chosen==="dark"?"#101521":"#f4f6fb";
    localStorage.setItem("lifetrack-theme",theme||"light");
    if(persist && user && prefs.theme!==theme){prefs.theme=theme;savePrefs({theme},$("preferences-note"));}
  }
  function initTheme(){
    const theme=prefs.theme||localStorage.getItem("lifetrack-theme")||"light";
    applyTheme(theme,false);
    document.querySelectorAll(".theme-toggle").forEach(btn=>btn.addEventListener("click",()=>applyTheme(document.body.classList.contains("dark-theme")?"light":"dark")));
    document.querySelectorAll("[data-theme-choice]").forEach(btn=>btn.addEventListener("click",()=>applyTheme(btn.dataset.themeChoice)));
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{if((prefs.theme||"light")==="system")applyTheme("system",false);});
  }
  function initNavigation(){
    const sidebar=$("sidebar"),overlay=$("sidebar-overlay");
    const close=()=>{sidebar?.classList.remove("open");overlay?.classList.remove("show");};
    $("menu-toggle")?.addEventListener("click",()=>{sidebar?.classList.toggle("open");overlay?.classList.toggle("show");});
    overlay?.addEventListener("click",close);
    document.querySelectorAll(".nav-link").forEach(link=>link.addEventListener("click",close));
    document.querySelectorAll(".settings-nav-link").forEach(link=>link.addEventListener("click",()=>{
      document.querySelectorAll(".settings-nav-link").forEach(item=>item.classList.toggle("active",item===link));
    }));
    const sections=[...document.querySelectorAll(".settings-card[id]")];
    if("IntersectionObserver" in window){
      const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
        if(entry.isIntersecting){document.querySelectorAll(".settings-nav-link").forEach(link=>link.classList.toggle("active",link.getAttribute("href")==="#"+entry.target.id));}
      }),{rootMargin:"-18% 0px -68% 0px"});
      sections.forEach(section=>observer.observe(section));
    }
  }
  function setAvatar(url,name){
    const img=$("avatar-preview"),placeholder=$("avatar-placeholder");
    if(url){img.src=url;img.hidden=false;placeholder.hidden=true;}
    else{img.removeAttribute("src");img.hidden=true;placeholder.hidden=false;placeholder.textContent=initials(name);}
    ["sidebar-avatar","topbar-avatar"].forEach(id=>{const el=$(id);if(el)el.textContent=initials(name);});
  }
  function renderUser(userData,plan){
    const name=profile.full_name||profile.username||userData.email?.split("@")[0]||"LifeTrack member";
    setText("hero-name",name);setText("hero-email",userData.email||"");
    setText("sidebar-user-name",name);setText("sidebar-user-plan",(plan||"Standard")+" member");
    setText("sidebar-plan",String(plan||"Standard").toUpperCase());
    const expiry=userData.subscription?.ends_at;
    setText("sidebar-plan-expiry",expiry?`Renews / expires ${new Date(expiry).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}`:"Your LifeTrack membership");
    setText("hero-plan",String(plan||"Standard").toUpperCase());
    $("full-name").value=profile.full_name||profile.username||"";
    $("username").value=profile.username||"";
    $("whatsapp").value=profile.whatsapp||"";
    $("location").value=profile.location||"";
    $("bio").value=profile.bio||"";
    $("website").value=profile.website||"";
    $("bio-count").textContent=`${$("bio").value.length} / 280`;
    setText("current-email",userData.email||"Not available");
    const verified=!!userData.email_confirmed_at;
    setText("email-verification",verified?"Your email address is verified.":"Your email address may still need verification.");
    setText("email-status",verified?"VERIFIED":"CHECK EMAIL");
    setText("identity-list",(userData.identities||[]).map(identity=>identity.provider||"Email").join(" · ")||"Email and password");
    setAvatar(avatarUrl,name);
  }
  async function loadAvatar(){
    if(!avatarPath)return;
    const {data,error}=await supabase.storage.from(BUCKET).createSignedUrl(avatarPath,3600);
    if(error){console.warn("LifeTrack avatar URL:",error.message);return;}
    avatarUrl=data?.signedUrl||null;setAvatar(avatarUrl,profile.full_name||profile.username);
  }
  async function loadAccount(userData){
    user=userData;
    const [{data:profileData,error:profileError},{data:prefsData,error:prefsError}]=await Promise.all([
      supabase.from("profiles").select("id,username,email,whatsapp,full_name,bio,location,website,avatar_path").eq("id",user.id).maybeSingle(),
      supabase.from("user_settings").select("theme,timezone,locale,date_format,week_starts_on,in_app_notifications,email_notifications,product_updates").eq("user_id",user.id).maybeSingle()
    ]);
    if(profileError)throw profileError;
    if(prefsError)throw prefsError;
    profile=profileData||{};avatarPath=profile.avatar_path||null;prefs={...DEFAULT_PREFS,...(prefsData||{})};
    renderUser(userData,userData.subscription?.plan||userData.plan);
    $("timezone").value=prefs.timezone||"Africa/Nairobi";
    $("locale").value=prefs.locale||"en-KE";
    $("date-format").value=prefs.date_format||"dmy";
    $("week-start").value=String(prefs.week_starts_on??1);
    $("pref-inapp").checked=!!prefs.in_app_notifications;
    $("pref-email").checked=!!prefs.email_notifications;
    $("pref-news").checked=!!prefs.product_updates;
    initTheme();await loadAvatar();refreshBrowserPermission();
  }
  async function savePrefs(patch,noteEl){
    const next={...prefs,...patch,user_id:user.id,updated_at:new Date().toISOString()};
    const {error}=await supabase.from("user_settings").upsert(next,{onConflict:"user_id"});
    if(error){if(noteEl)noteEl.textContent=error.message;toast(error.message,true);return false;}
    prefs={...prefs,...patch};if(noteEl)noteEl.textContent="Saved to your LifeTrack account.";return true;
  }
  async function saveProfile(event){
    event.preventDefault();const button=$("save-profile");setBusy(button,true);
    const payload={
      full_name:$("full-name").value.trim(),username:$("username").value.trim(),
      whatsapp:$("whatsapp").value.trim(),location:$("location").value.trim(),
      bio:$("bio").value.trim(),website:$("website").value.trim()||null
    };
    if(!payload.full_name||!payload.username){toast("Enter your name and username before saving.",true);setBusy(button,false);return;}
    if(payload.website&&!/^https?:\/\//i.test(payload.website)){toast("Enter a website address beginning with https:// or http://.",true);setBusy(button,false);return;}
    try{
      const {error}=await supabase.from("profiles").update(payload).eq("id",user.id);
      if(error)throw error;profile={...profile,...payload};renderUser(user,user.subscription?.plan||user.plan);
      $("profile-note").textContent="Your profile has been updated.";toast("Profile saved successfully.");
    }catch(error){$("profile-note").textContent=error.message;toast(error.message,true);}
    finally{setBusy(button,false);}
  }
  async function uploadAvatar(file){
    if(!file)return;
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)){toast("Choose a JPG, PNG or WebP image.",true);return;}
    if(file.size>5*1024*1024){toast("Your picture must be 5 MB or smaller.",true);return;}
    const button=document.querySelector('label[for="avatar-file"]');setBusy(button,true,"Uploading…");
    try{
      const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
      const path=`${user.id}/${crypto.randomUUID()}.${ext}`;
      const {error:uploadError}=await supabase.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false,cacheControl:"3600"});
      if(uploadError)throw uploadError;
      const {error:updateError}=await supabase.from("profiles").update({avatar_path:path}).eq("id",user.id);
      if(updateError){await supabase.storage.from(BUCKET).remove([path]);throw updateError;}
      const oldPath=avatarPath;avatarPath=path;profile.avatar_path=path;
      const {data:signed,error:signedError}=await supabase.storage.from(BUCKET).createSignedUrl(path,3600);
      if(signedError)throw signedError;avatarUrl=signed.signedUrl;setAvatar(avatarUrl,profile.full_name||profile.username);
      if(oldPath)await supabase.storage.from(BUCKET).remove([oldPath]);
      toast("Profile picture updated.");
    }catch(error){toast(error.message||"Picture upload failed.",true);}
    finally{setBusy(button,false);}
  }
  async function removeAvatar(){
    if(!avatarPath){toast("There is no uploaded profile picture to remove.");return;}
    const button=$("remove-avatar");setBusy(button,true,"Removing…");
    try{
      const old=avatarPath;const {error}=await supabase.from("profiles").update({avatar_path:null}).eq("id",user.id);if(error)throw error;
      avatarPath=null;avatarUrl=null;profile.avatar_path=null;setAvatar(null,profile.full_name||profile.username);
      const {error:removeError}=await supabase.storage.from(BUCKET).remove([old]);if(removeError)console.warn("Old avatar cleanup:",removeError.message);
      toast("Profile picture removed.");
    }catch(error){toast(error.message,true);}
    finally{setBusy(button,false);}
  }
  async function changeEmail(event){
    event.preventDefault();const button=$("update-email");setBusy(button,true);
    const newEmail=$("new-email").value.trim(),password=$("email-password").value;
    if(!newEmail||!password){toast("Enter the new email and confirm your password.",true);setBusy(button,false);return;}
    try{
      const {error:verifyError}=await supabase.auth.signInWithPassword({email:user.email,password});
      if(verifyError)throw new Error("The current password could not be verified.");
      const {error}=await supabase.auth.updateUser({email:newEmail});
      if(error)throw error;
      $("email-note").textContent="A confirmation message may have been sent. Your sign-in email changes after verification.";
      $("email-password").value="";toast("Email change requested. Check your inbox for confirmation.");
    }catch(error){$("email-note").textContent=error.message;toast(error.message,true);}
    finally{setBusy(button,false);}
  }
  async function changePassword(event){
    event.preventDefault();const button=$("change-password");setBusy(button,true);
    const current=$("current-password").value,next=$("new-password").value,confirm=$("confirm-password").value;
    if(next.length<10){toast("Use at least 10 characters for your new password.",true);setBusy(button,false);return;}
    if(next!==confirm){toast("The new password and confirmation do not match.",true);setBusy(button,false);return;}
    if(next===current){toast("Choose a new password different from your current one.",true);setBusy(button,false);return;}
    try{
      const {error}=await supabase.auth.updateUser({password:next,current_password:current});
      if(error)throw error;
      $("password-form").reset();$("password-note").textContent="Your new password has been saved.";
      toast("Password updated successfully.");
    }catch(error){$("password-note").textContent=error.message;toast(error.message,true);}
    finally{setBusy(button,false);}
  }
  async function savePreferences(){
    const button=$("save-preferences");setBusy(button,true);
    const patch={timezone:$("timezone").value,locale:$("locale").value,date_format:$("date-format").value,week_starts_on:Number($("week-start").value)};
    await savePrefs(patch,$("preferences-note"));setBusy(button,false);
  }
  async function saveNotifications(){
    const button=$("save-notifications");setBusy(button,true);
    const patch={in_app_notifications:$("pref-inapp").checked,email_notifications:$("pref-email").checked,product_updates:$("pref-news").checked};
    await savePrefs(patch,$("notifications-note"));setBusy(button,false);
  }
  function refreshBrowserPermission(){
    const el=$("browser-notice"),button=$("browser-permission");
    if(!("Notification" in window)){el.textContent="This browser does not support the Notifications API.";button.disabled=true;return;}
    const permission=Notification.permission;
    el.textContent=permission==="granted"?"This browser has granted notification permission. Server push delivery still needs a push subscription service.":permission==="denied"?"Notifications are blocked in browser settings. Change the permission in your browser to allow them.":"Permission has not been requested. You can choose whether to allow browser notifications.";
    button.textContent=permission==="granted"?"Permission granted":permission==="denied"?"Blocked in browser":"Enable browser permission";
    button.disabled=permission==="granted";
  }
  async function requestBrowserPermission(){
    if(!("Notification" in window)){toast("This browser does not support notifications.",true);return;}
    if(Notification.permission==="denied"){toast("Allow notifications from your browser's site settings.");return;}
    try{await Notification.requestPermission();refreshBrowserPermission();toast("Browser notification permission: "+Notification.permission);}
    catch(error){toast(error.message,true);}
  }
  async function signOutOthers(){
    const button=$("signout-others");setBusy(button,true,"Signing out…");
    try{const {error}=await supabase.auth.signOut({scope:"others"});if(error)throw error;toast("Other sessions have been signed out.");}
    catch(error){toast(error.message,true);}
    finally{setBusy(button,false);}
  }
  function exportSettings(){
    const data={exported_at:new Date().toISOString(),profile:{full_name:profile.full_name||null,username:profile.username||null,email:user.email||null,whatsapp:profile.whatsapp||null,location:profile.location||null,bio:profile.bio||null,website:profile.website||null},preferences:prefs,notice:"This export contains only the profile and settings loaded by this page, not all LifeTrack activity records."};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="lifetrack-account-settings.json";a.click();URL.revokeObjectURL(url);toast("Settings export prepared.");
  }
  function bind(){
    $("profile-form").addEventListener("submit",saveProfile);
    $("avatar-file").addEventListener("change",event=>uploadAvatar(event.target.files?.[0]));
    $("remove-avatar").addEventListener("click",removeAvatar);
    $("email-form").addEventListener("submit",changeEmail);
    $("password-form").addEventListener("submit",changePassword);
    $("save-preferences").addEventListener("click",savePreferences);
    $("save-notifications").addEventListener("click",saveNotifications);
    $("browser-permission").addEventListener("click",requestBrowserPermission);
    $("signout-others").addEventListener("click",signOutOthers);
    $("export-settings").addEventListener("click",exportSettings);
    $("privacy-signout").addEventListener("click",()=>$("logout-button")?.click());
    $("bio").addEventListener("input",()=>$("bio-count").textContent=`${$("bio").value.length} / 280`);
  }
  async function initialize(userData){
    if(!userData?.id||!supabase||window.__lifeTrackSettingsStarted)return;
    window.__lifeTrackSettingsStarted=true;user=userData;
    initNavigation();bind();
    try{await loadAccount(userData);}
    catch(error){console.error("LifeTrack settings:",error);toast("Some account information could not be loaded: "+error.message,true);}
  }
  document.addEventListener("lifetrack:ready",event=>initialize(event.detail));
  if(window.lifeTrackUser)initialize(window.lifeTrackUser);
})();
