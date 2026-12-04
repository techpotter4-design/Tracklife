(() => {
  "use strict";

  const db = window.lifeTrackSupabase;
  const $ = (id) => document.getElementById(id);
  const state = { user: null, plan: "standard", goals: [], selected: null, step: 1, filter: "active", search: "", category: "all" };
  const rank = { standard: 1, advanced: 2, pro: 3 };
  const templates = {
    learning: { title: "Complete a learning programme", category: "Education & learning", target: 12, unit: "lessons", success: "Complete 12 lessons and pass the final assessment" },
    career: { title: "Reach my next career milestone", category: "Career & work", target: 1, unit: "milestones", success: "Complete the defined career milestone" },
    savings: { title: "Build a dedicated savings fund", category: "Finance", target: 50000, unit: "KES", success: "Reach the savings target" },
    fitness: { title: "Build a consistent fitness routine", category: "Health & wellbeing", target: 20, unit: "sessions", success: "Complete 20 planned sessions" }
  };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function toast(message) {
    const el = $("goals-toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => el.classList.remove("show"), 3200);
  }

  function alertBox(message, type = "success") {
    const el = $("goals-alert");
    if (!el) return;
    el.hidden = false;
    el.className = `gl-alert ${type}`;
    el.textContent = message;
  }

  function canUse(requiredPlan) {
    return (rank[state.plan] || 0) >= (rank[requiredPlan] || 99);
  }

  function requirePlan(requiredPlan, feature) {
    if (canUse(requiredPlan)) return true;
    toast(`${feature} is available on the ${requiredPlan[0].toUpperCase()}${requiredPlan.slice(1)} plan. Upgrade to unlock it.`);
    return false;
  }

  function dateText(value) {
    if (!value) return "No target date";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
  }

  function showDialog(id) {
    const dialog = $(id);
    if (dialog && !dialog.open) dialog.showModal();
  }

  function closeDialog(id) {
    const dialog = $(id);
    if (dialog?.open) dialog.close();
  }

  function setAccessUI() {
    const plan = state.plan;
    const label = plan[0].toUpperCase() + plan.slice(1);
    ["sidebar-user-plan", "subscription-plan", "hero-plan-name"].forEach((id) => { if ($(id)) $(id).textContent = label; });
    if ($("plan-status")) $("plan-status").textContent = "ACTIVE";
    if ($("subscription-expiry")) $("subscription-expiry").textContent = "Access verified";
    if ($("current-plan-chip")) $("current-plan-chip").textContent = `${label.toUpperCase()} PLAN`;
    if ($("insight-tier")) $("insight-tier").textContent = label.toUpperCase();
    if ($("hero-plan-copy")) $("hero-plan-copy").textContent = plan === "standard" ? "Your essential goal planner is active. Advanced roadmaps and Pro strategy tools are shown as locked previews." : plan === "advanced" ? "Your structured roadmap tools are active, including milestones, reviews and private evidence." : "Your complete goal workspace is active, including strategic dependencies and resource planning.";
    if ($("hero-plan-meter-fill")) $("hero-plan-meter-fill").style.width = `${rank[plan] / 3 * 100}%`;
    if ($("hero-plan-feature-count")) $("hero-plan-feature-count").textContent = `${rank[plan]} of 3 plan levels active`;
    ["standard", "advanced", "pro"].forEach((tier) => {
      const card = document.querySelector(`[data-tier-card="${tier}"]`);
      const status = $(`tier-${tier}-status`);
      const active = canUse(tier);
      if (card) card.dataset.access = active ? "active" : "locked";
      if (status) status.textContent = active ? (tier === plan ? "Your plan" : "Included") : `Upgrade to ${tier[0].toUpperCase()}${tier.slice(1)}`;
    });
    if ($("tier-inheritance-note")) $("tier-inheritance-note").textContent = `${label} includes all lower-tier features. Locked previews do not expose or enable restricted actions.`;
    document.querySelectorAll("[data-requires]").forEach((button) => {
      const locked = !canUse(button.dataset.requires);
      button.dataset.locked = locked ? "true" : "false";
      button.setAttribute("aria-disabled", String(locked));
    });
  }

  async function loadGoals() {
    const { data, error } = await db.from("goals").select("*").eq("user_id", state.user.id).order("updated_at", { ascending: false });
    if (error) throw error;
    state.goals = data || [];
    renderAll();
  }

  function filteredGoals() {
    return state.goals.filter((goal) => {
      const matchesFilter = state.filter === "all" || (state.filter === "active" ? goal.status === "active" : state.filter === "completed" ? goal.status === "completed" : goal.status === state.filter);
      const query = state.search.trim().toLowerCase();
      const matchesSearch = !query || `${goal.title} ${goal.description || ""} ${goal.category}`.toLowerCase().includes(query);
      const matchesCategory = state.category === "all" || goal.category === state.category;
      return matchesFilter && matchesSearch && matchesCategory;
    });
  }

  function renderGoals() {
    const grid = $("goal-grid");
    const goals = filteredGoals();
    if (!goals.length) {
      grid.innerHTML = `<div class="gl-empty">${state.goals.length ? "No goals match these filters." : "You have not created a goal yet. Start with one clear outcome."}</div>`;
      return;
    }
    grid.innerHTML = goals.map((goal) => {
      const progress = Math.max(0, Math.min(100, Number(goal.progress_percent || 0)));
      return `<article class="gl-goal-card"><div class="gl-goal-top"><span class="gl-goal-category">${escapeHtml(goal.category)}</span><span class="gl-goal-status">${escapeHtml(goal.status.replaceAll("_", " "))}</span></div><h3>${escapeHtml(goal.title)}</h3><p>${escapeHtml(goal.description || goal.success_criteria || "A personal outcome you are working towards.")}</p><div class="gl-progress-label"><span>Measured progress</span><strong>${progress.toFixed(0)}%</strong></div><div class="gl-progress-track"><span style="width:${progress}%"></span></div><div class="gl-goal-meta"><span>${escapeHtml(goal.priority)} priority</span><span>Due ${escapeHtml(dateText(goal.due_date))}</span></div><div class="gl-goal-actions"><button type="button" data-open-goal="${goal.id}">Open workspace →</button><button type="button" data-edit-goal="${goal.id}">Edit</button></div></article>`;
    }).join("");
  }

  function renderStats() {
    const active = state.goals.filter((g) => g.status === "active");
    const average = active.length ? active.reduce((sum, g) => sum + Number(g.progress_percent || 0), 0) / active.length : 0;
    const risks = active.filter((g) => g.due_date && g.due_date < new Date().toISOString().slice(0, 10) && Number(g.progress_percent) < 100);
    $("stat-active").textContent = active.length;
    $("stat-progress").textContent = `${Math.round(average)}%`;
    $("stat-risk").textContent = risks.length;
    $("stat-milestones").textContent = canUse("advanced") ? "…" : "Locked";
    $("stat-milestone-caption").textContent = canUse("advanced") ? "Completed checkpoints" : "Included with Advanced";
    $("focus-title").textContent = active.length ? `Keep moving: ${active[0].title}` : "Your next step starts here.";
    $("focus-copy").textContent = active.length ? `Your most recently updated active goal is at ${Math.round(Number(active[0].progress_percent || 0))}% progress. Record the next measurable change.` : "Create a goal, define what success means and give your progress a clear direction.";
    $("focus-action").textContent = active.length ? "Open current goal →" : "Plan a goal →";
    $("focus-action").dataset.goalId = active[0]?.id || "";
    $("risk-list").innerHTML = risks.length ? risks.map((g) => `<div class="gl-risk-item"><strong>${escapeHtml(g.title)}</strong><small>Target date passed · ${Math.round(Number(g.progress_percent || 0))}% complete</small></div>`).join("") : `<div class="gl-empty">No overdue active goals detected.</div>`;
    drawChart(active);
  }

  function drawChart(goals) {
    const canvas = $("goal-progress-chart");
    const empty = $("chart-empty");
    const ctx = canvas.getContext("2d");
    const width = canvas.clientWidth || 500;
    const height = canvas.clientHeight || 185;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    if (!goals.length) { empty.hidden = false; return; }
    empty.hidden = true;
    const styles = getComputedStyle(document.body);
    const muted = styles.getPropertyValue("--muted") || "#778197";
    const primary = styles.getPropertyValue("--primary") || "#6657e8";
    const pad = 18;
    const gap = 9;
    const barWidth = Math.max(14, (width - pad * 2 - gap * (goals.length - 1)) / goals.length);
    ctx.font = "9px DM Sans";
    goals.slice(0, 8).forEach((goal, index) => {
      const x = pad + index * (barWidth + gap);
      const pct = Math.max(0, Math.min(100, Number(goal.progress_percent || 0)));
      const barHeight = (height - 44) * pct / 100;
      ctx.fillStyle = "rgba(120,125,150,.13)";
      ctx.beginPath(); ctx.roundRect(x, 8, barWidth, height - 44, 5); ctx.fill();
      ctx.fillStyle = primary.trim();
      ctx.beginPath(); ctx.roundRect(x, height - 36 - barHeight, barWidth, barHeight, 5); ctx.fill();
      ctx.fillStyle = muted.trim();
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(pct)}%`, x + barWidth / 2, height - 21);
      const name = goal.title.length > 11 ? `${goal.title.slice(0, 10)}…` : goal.title;
      ctx.fillText(name, x + barWidth / 2, height - 7);
    });
  }

  function renderAll() { renderGoals(); renderStats(); }

  function resetGoalForm(goal = null) {
    $("goal-form").reset();
    $("goal-id").value = goal?.id || "";
    $("goal-title").value = goal?.title || "";
    $("goal-description").value = goal?.description || "";
    $("goal-category").value = goal?.category || "Personal development";
    $("goal-type").value = goal?.goal_type || "short_term";
    $("goal-priority").value = goal?.priority || "medium";
    $("goal-start").value = goal?.start_date || new Date().toISOString().slice(0, 10);
    $("goal-why").value = goal?.why_it_matters || "";
    $("goal-success").value = goal?.success_criteria || "";
    $("goal-current").value = goal?.current_value ?? 0;
    $("goal-target").value = goal?.target_value ?? 100;
    $("goal-unit").value = goal?.unit || "%";
    $("goal-due").value = goal?.due_date || "";
    $("goal-obstacle").value = goal?.obstacle || "";
    $("goal-if-then").value = goal?.if_then_plan || "";
    $("goal-action-plan").value = goal?.action_plan || "";
    $("goal-vision").value = goal?.vision_note || "";
    $("goal-dialog-title").textContent = goal ? "Update your goal" : "Create a meaningful goal";
    state.step = 1;
    setWizardStep();
  }

  function setWizardStep() {
    document.querySelectorAll("[data-step]").forEach((el) => el.classList.toggle("active", Number(el.dataset.step) === state.step));
    document.querySelectorAll("[data-step-dot]").forEach((el) => el.classList.toggle("active", Number(el.dataset.stepDot) <= state.step));
    $("goal-back").hidden = state.step === 1;
    $("goal-next").hidden = state.step === 3;
    $("goal-save").hidden = state.step !== 3;
  }

  function validateStep() {
    if (state.step === 1) {
      const title = $("goal-title");
      if (!title.reportValidity()) return false;
      if (!$("goal-start").value) { toast("Choose a start date."); return false; }
    }
    if (state.step === 2) {
      if (!$("goal-current").reportValidity() || !$("goal-target").reportValidity()) return false;
      if (Number($("goal-target").value) <= Number($("goal-current").value)) { toast("The target value must be greater than the starting value."); return false; }
      const start = $("goal-start").value;
      const due = $("goal-due").value;
      if (due && due < start) { toast("The target date cannot be earlier than the start date."); return false; }
    }
    return true;
  }

  async function saveGoal(event) {
    event.preventDefault();
    if (!validateStep()) return;
    const current = Number($("goal-current").value);
    const target = Number($("goal-target").value);
    const progress = Math.max(0, Math.min(100, ((current / target) * 100)));
    const payload = {
      user_id: state.user.id,
      title: $("goal-title").value.trim(),
      description: $("goal-description").value.trim(),
      category: $("goal-category").value,
      goal_type: $("goal-type").value,
      priority: $("goal-priority").value,
      why_it_matters: $("goal-why").value.trim(),
      success_criteria: $("goal-success").value.trim(),
      current_value: current,
      target_value: target,
      unit: $("goal-unit").value.trim() || "units",
      progress_percent: progress,
      start_date: $("goal-start").value,
      due_date: $("goal-due").value || null,
      obstacle: $("goal-obstacle").value.trim(),
      if_then_plan: $("goal-if-then").value.trim(),
      action_plan: $("goal-action-plan").value.trim(),
      vision_note: $("goal-vision").value.trim(),
      updated_at: new Date().toISOString()
    };
    const id = $("goal-id").value;
    const query = id ? db.from("goals").update(payload).eq("id", id).eq("user_id", state.user.id) : db.from("goals").insert(payload);
    const { error } = await query;
    if (error) throw error;
    closeDialog("goal-dialog");
    await loadGoals();
    toast(id ? "Goal updated." : "Your goal has been created.");
  }

  async function openGoal(id) {
    const goal = state.goals.find((item) => item.id === id);
    if (!goal) return;
    state.selected = goal;
    $("detail-title").textContent = goal.title;
    $("detail-description").textContent = goal.description || "Your personal goal workspace.";
    $("detail-percent").textContent = `${Math.round(Number(goal.progress_percent || 0))}%`;
    $("detail-progress-fill").style.width = `${Math.max(0, Math.min(100, Number(goal.progress_percent || 0)))}%`;
    $("detail-facts").innerHTML = [["Life area", goal.category], ["Priority", goal.priority], ["Target date", dateText(goal.due_date)], ["Measured target", `${goal.current_value} / ${goal.target_value} ${goal.unit}`]].map(([label, value]) => `<div class="gl-detail-fact"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value || "Not set")}</strong></div>`).join("");
    $("detail-overview-copy").innerHTML = `<p><strong>Success measure:</strong> ${escapeHtml(goal.success_criteria || "Define what success will look like.")}</p><p><strong>Why it matters:</strong> ${escapeHtml(goal.why_it_matters || "Not added yet.")}</p><p><strong>Action plan:</strong> ${escapeHtml(goal.action_plan || "Add your first practical action.")}</p><p><strong>Potential obstacle:</strong> ${escapeHtml(goal.obstacle || "No obstacle recorded.")}</p><p><strong>If–then plan:</strong> ${escapeHtml(goal.if_then_plan || "No recovery response recorded.")}</p>`;
    document.querySelectorAll("[data-detail-tab]").forEach((tab) => tab.classList.toggle("active", tab.dataset.detailTab === "overview"));
    document.querySelectorAll("[data-detail-panel]").forEach((panel) => panel.classList.toggle("active", panel.dataset.detailPanel === "overview"));
    $("detail-status-toggle").textContent = goal.status === "on_hold" ? "Resume goal" : "Put on hold";
    await loadDetailData();
    showDialog("detail-dialog");
  }

  async function rows(table, orderColumn = "created_at") {
    const { data, error } = await db.from(table).select("*").eq("user_id", state.user.id).eq("goal_id", state.selected.id).order(orderColumn, { ascending: false });
    if (error) throw error;
    return data || [];
  }

  function detailRows(target, items, render) {
    $(target).innerHTML = items.length ? items.map(render).join("") : `<div class="gl-empty">Nothing recorded here yet.</div>`;
  }

  async function loadDetailData() {
    const goalId = state.selected.id;
    if (canUse("advanced")) {
      const [milestones, reviews, checkins, attachments] = await Promise.all([rows("goal_milestones"), rows("goal_reviews", "review_date"), rows("goal_check_ins", "check_in_date"), rows("goal_attachments")]);
      const ordered = [...milestones].sort((a, b) => a.position - b.position);
      detailRows("detail-milestones", ordered, (m) => `<div class="gl-detail-row"><div><strong>${escapeHtml(m.title)}</strong><p>${escapeHtml(m.description || "Milestone checkpoint")}</p><small>${escapeHtml(dateText(m.target_date))} · ${escapeHtml(m.status.replaceAll("_", " "))}</small></div><button type="button" data-milestone-toggle="${m.id}" data-status="${m.status}">${m.status === "completed" ? "Reopen" : "Complete"}</button></div>`);
      detailRows("detail-reviews", reviews, (r) => `<div class="gl-detail-row"><div><strong>Review · ${escapeHtml(dateText(r.review_date))}</strong><p>${escapeHtml(r.what_worked || "No wins recorded")} · ${escapeHtml(r.what_blocked || "No blockers recorded")}</p><small>Confidence: ${r.confidence || "—"}/5 · Next: ${escapeHtml(r.next_step || "Not set")}</small></div></div>`);
      detailRows("detail-checkins", checkins, (c) => `<div class="gl-detail-row"><div><strong>Check-in · ${escapeHtml(dateText(c.check_in_date))}</strong><p>${escapeHtml(c.progress_note || "No note")}</p><small>${escapeHtml(c.mood || "No mood")} · ${escapeHtml(c.obstacle || "No obstacle")}</small></div></div>`);
      detailRows("detail-attachments", attachments, (a) => `<div class="gl-detail-row"><div><strong>${escapeHtml(a.file_name)}</strong><p>${escapeHtml(a.caption || "Private evidence file")}</p><small>${escapeHtml(dateText(a.created_at?.slice(0, 10)))}</small></div><button type="button" data-download-file="${a.id}" data-path="${escapeHtml(a.storage_path)}">Open file</button></div>`);
    } else {
      ["detail-milestones", "detail-reviews", "detail-checkins", "detail-attachments"].forEach((id) => {
        $(id).innerHTML = `<div class="gl-lock-overlay"><strong>Advanced feature</strong>Unlock milestones, goal reviews, check-ins and private evidence with the Advanced plan.<br><a href="pay.html">View plan upgrade</a></div>`;
      });
    }
    const history = await rows("goal_progress_entries", "recorded_at");
    detailRows("detail-progress-history", history, (p) => `<div class="gl-detail-row"><div><strong>${Number(p.progress_percent).toFixed(0)}% · ${escapeHtml(p.recorded_value)} ${escapeHtml(state.selected.unit)}</strong><p>${escapeHtml(p.note || "Progress recorded")}</p><small>${escapeHtml(new Date(p.recorded_at).toLocaleString())}</small></div></div>`);
    if (canUse("pro")) {
      const [budgets, dependencies] = await Promise.all([rows("goal_budgets"), db.from("goal_dependencies").select("*").eq("user_id", state.user.id).eq("goal_id", goalId)]);
      if (dependencies.error) throw dependencies.error;
      detailRows("detail-budgets", budgets, (b) => `<div class="gl-detail-row"><div><strong>${escapeHtml(b.title)}</strong><p>${escapeHtml(b.currency)} ${Number(b.current_amount).toLocaleString()} committed of ${Number(b.target_amount).toLocaleString()}</p><small>${Math.min(100, Number(b.current_amount) / Number(b.target_amount) * 100).toFixed(0)}% funded</small></div></div>`);
      detailRows("detail-dependencies", dependencies.data || [], (d) => `<div class="gl-detail-row"><div><strong>Prerequisite linked</strong><p>${escapeHtml(state.goals.find((g) => g.id === d.depends_on_goal_id)?.title || "Linked goal")}</p></div></div>`);
      $("dependency-goal").innerHTML = `<option value="">Choose a goal</option>${state.goals.filter((g) => g.id !== goalId).map((g) => `<option value="${g.id}">${escapeHtml(g.title)}</option>`).join("")}`;
    } else {
      ["detail-budgets", "detail-dependencies"].forEach((id) => { $(id).innerHTML = `<div class="gl-lock-overlay"><strong>Pro strategy tools</strong>Unlock goal budgets, funding progress and dependencies with the Pro plan.<br><a href="pay.html">View Pro plan</a></div>`; });
    }
  }

  async function recordProgress(event) {
    event.preventDefault();
    const value = Number($("progress-value").value);
    const target = Number(state.selected.target_value);
    if (value > target) { toast("The recorded value cannot exceed the target. Increase the goal target first if it has changed."); return; }
    const percent = Math.max(0, Math.min(100, value / target * 100));
    const { error: entryError } = await db.from("goal_progress_entries").insert({ user_id: state.user.id, goal_id: state.selected.id, recorded_value: value, progress_percent: percent, note: $("progress-note").value.trim() });
    if (entryError) throw entryError;
    const { error } = await db.from("goals").update({ current_value: value, progress_percent: percent, status: percent >= 100 ? "completed" : state.selected.status, completed_at: percent >= 100 ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", state.selected.id).eq("user_id", state.user.id);
    if (error) throw error;
    closeDialog("progress-dialog");
    await loadGoals();
    await openGoal(state.selected.id);
    toast("Progress saved to your history.");
  }

  async function addMilestone(event) {
    event.preventDefault();
    if (!requirePlan("advanced", "Milestones")) return;
    const { data, error } = await db.from("goal_milestones").select("position").eq("goal_id", state.selected.id).order("position", { ascending: false }).limit(1);
    if (error) throw error;
    const { error: insertError } = await db.from("goal_milestones").insert({ user_id: state.user.id, goal_id: state.selected.id, title: $("milestone-title").value.trim(), description: $("milestone-description").value.trim(), target_date: $("milestone-date").value || null, position: (data?.[0]?.position || 0) + 1 });
    if (insertError) throw insertError;
    closeDialog("milestone-dialog");
    $("milestone-form").reset();
    await loadDetailData();
    toast("Milestone added.");
  }

  async function toggleMilestone(id, status) {
    if (!requirePlan("advanced", "Milestone tracking")) return;
    const next = status === "completed" ? "pending" : "completed";
    const { error } = await db.from("goal_milestones").update({ status: next, completed_at: next === "completed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", id).eq("goal_id", state.selected.id).eq("user_id", state.user.id);
    if (error) throw error;
    await loadDetailData();
    toast(next === "completed" ? "Milestone completed." : "Milestone reopened.");
  }

  async function addReview(event) {
    event.preventDefault();
    if (!requirePlan("advanced", "Goal reviews")) return;
    const { error } = await db.from("goal_reviews").insert({ user_id: state.user.id, goal_id: state.selected.id, what_worked: $("review-worked").value.trim(), what_blocked: $("review-blocked").value.trim(), next_step: $("review-next").value.trim(), confidence: Number($("review-confidence").value) });
    if (error) throw error;
    closeDialog("review-dialog"); $("review-form").reset(); $("confidence-output").textContent = "3 / 5";
    await loadDetailData(); toast("Goal review saved.");
  }

  async function addCheckin(event) {
    event.preventDefault();
    if (!requirePlan("advanced", "Goal check-ins")) return;
    const { error } = await db.from("goal_check_ins").insert({ user_id: state.user.id, goal_id: state.selected.id, mood: $("checkin-mood").value, progress_note: $("checkin-note").value.trim(), obstacle: $("checkin-obstacle").value.trim(), next_action: $("checkin-next").value.trim() });
    if (error) throw error;
    closeDialog("checkin-dialog"); $("checkin-form").reset(); await loadDetailData(); toast("Check-in saved.");
  }

  async function uploadEvidence(event) {
    event.preventDefault();
    if (!requirePlan("advanced", "Private evidence")) return;
    const file = $("attachment-file").files[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"];
    if (!allowed.includes(file.type) || file.size > 10 * 1024 * 1024) { toast("Choose a supported image or document up to 10 MB."); return; }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${state.user.id}/${state.selected.id}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await db.storage.from("goal-files").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error } = await db.from("goal_attachments").insert({ user_id: state.user.id, goal_id: state.selected.id, storage_path: path, file_name: file.name, content_type: file.type, file_size: file.size, caption: $("attachment-caption").value.trim() });
    if (error) { await db.storage.from("goal-files").remove([path]); throw error; }
    $("attachment-form").reset(); await loadDetailData(); toast("Private evidence uploaded.");
  }

  async function openEvidence(path) {
    const { data, error } = await db.storage.from("goal-files").createSignedUrl(path, 90);
    if (error) throw error;
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function addBudget(event) {
    event.preventDefault();
    if (!requirePlan("pro", "Goal budgets")) return;
    const currency = $("budget-currency").value.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) { toast("Enter a valid three-letter currency code, such as KES or USD."); return; }
    const { error } = await db.from("goal_budgets").insert({ user_id: state.user.id, goal_id: state.selected.id, title: $("budget-title").value.trim(), target_amount: Number($("budget-target").value), current_amount: Number($("budget-current").value || 0), currency });
    if (error) throw error;
    $("budget-form").reset(); $("budget-currency").value = "KES"; await loadDetailData(); toast("Goal budget added.");
  }

  async function addDependency(event) {
    event.preventDefault();
    if (!requirePlan("pro", "Goal dependencies")) return;
    const dependsOn = $("dependency-goal").value;
    if (!dependsOn || dependsOn === state.selected.id) return;
    const { error } = await db.from("goal_dependencies").insert({ user_id: state.user.id, goal_id: state.selected.id, depends_on_goal_id: dependsOn });
    if (error) throw error;
    $("dependency-form").reset(); await loadDetailData(); toast("Goal prerequisite linked.");
  }

  async function changeStatus() {
    const next = state.selected.status === "on_hold" ? "active" : "on_hold";
    const { error } = await db.from("goals").update({ status: next, updated_at: new Date().toISOString() }).eq("id", state.selected.id).eq("user_id", state.user.id);
    if (error) throw error;
    closeDialog("detail-dialog"); await loadGoals(); toast(next === "on_hold" ? "Goal placed on hold." : "Goal resumed.");
  }

  function switchDetailTab(tab) {
    const required = tab.dataset.requires;
    if (required && !requirePlan(required, `${tab.textContent.trim()} workspace`)) return;
    document.querySelectorAll("[data-detail-tab]").forEach((el) => el.classList.toggle("active", el === tab));
    document.querySelectorAll("[data-detail-panel]").forEach((el) => el.classList.toggle("active", el.dataset.detailPanel === tab.dataset.detailTab));
  }

  function bindEvents() {
    ["create-goal-open", "create-goal-inline", "focus-action"].forEach((id) => $(id).addEventListener("click", () => {
      const goalId = $(id).dataset.goalId;
      if (goalId) { openGoal(goalId).catch(handleError); return; }
      resetGoalForm(); showDialog("goal-dialog");
    }));
    $("browse-templates").addEventListener("click", () => $("template-section").scrollIntoView({ behavior: "smooth" }));
    $("goal-next").addEventListener("click", () => { if (validateStep()) { state.step = Math.min(3, state.step + 1); setWizardStep(); } });
    $("goal-back").addEventListener("click", () => { state.step = Math.max(1, state.step - 1); setWizardStep(); });
    $("goal-cancel").addEventListener("click", () => closeDialog("goal-dialog"));
    $("goal-form").addEventListener("submit", (event) => saveGoal(event).catch(handleError));
    document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => closeDialog(button.dataset.close)));
    document.querySelectorAll("[data-template]").forEach((button) => button.addEventListener("click", () => {
      const template = templates[button.dataset.template];
      resetGoalForm();
      Object.entries(template).forEach(([key, value]) => {
        const field = key === "success" ? "goal-success" : key === "target" ? "goal-target" : key === "unit" ? "goal-unit" : key === "category" ? "goal-category" : key === "title" ? "goal-title" : null;
        if (field) $(field).value = value;
      });
      showDialog("goal-dialog");
    }));
    document.querySelectorAll("[data-goal-filter]").forEach((button) => button.addEventListener("click", () => {
      state.filter = button.dataset.goalFilter;
      document.querySelectorAll("[data-goal-filter]").forEach((el) => el.classList.toggle("active", el === button));
      renderGoals();
    }));
    $("goal-search").addEventListener("input", (event) => { state.search = event.target.value; renderGoals(); });
    $("goal-category-filter").addEventListener("change", (event) => { state.category = event.target.value; renderGoals(); });
    $("goal-grid").addEventListener("click", (event) => {
      const open = event.target.closest("[data-open-goal]");
      const edit = event.target.closest("[data-edit-goal]");
      if (open) openGoal(open.dataset.openGoal).catch(handleError);
      if (edit) { const goal = state.goals.find((g) => g.id === edit.dataset.editGoal); resetGoalForm(goal); showDialog("goal-dialog"); }
    });
    $("detail-edit-goal").addEventListener("click", () => { const goal = state.selected; closeDialog("detail-dialog"); resetGoalForm(goal); showDialog("goal-dialog"); });
    $("detail-status-toggle").addEventListener("click", () => changeStatus().catch(handleError));
    ["detail-log-progress", "detail-log-progress-2"].forEach((id) => $(id).addEventListener("click", () => { $("progress-value").value = state.selected.current_value; $("progress-note").value = ""; showDialog("progress-dialog"); }));
    $("progress-form").addEventListener("submit", (event) => recordProgress(event).catch(handleError));
    $("milestone-add-open").addEventListener("click", () => { if (requirePlan("advanced", "Milestones")) showDialog("milestone-dialog"); });
    $("milestone-form").addEventListener("submit", (event) => addMilestone(event).catch(handleError));
    $("detail-milestones").addEventListener("click", (event) => { const button = event.target.closest("[data-milestone-toggle]"); if (button) toggleMilestone(button.dataset.milestoneToggle, button.dataset.status).catch(handleError); });
    $("review-add-open").addEventListener("click", () => { if (requirePlan("advanced", "Goal reviews")) showDialog("review-dialog"); });
    $("review-form").addEventListener("submit", (event) => addReview(event).catch(handleError));
    $("review-confidence").addEventListener("input", (event) => { $("confidence-output").textContent = `${event.target.value} / 5`; });
    $("checkin-add-open").addEventListener("click", () => { if (requirePlan("advanced", "Goal check-ins")) showDialog("checkin-dialog"); });
    $("checkin-form").addEventListener("submit", (event) => addCheckin(event).catch(handleError));
    $("attachment-form").addEventListener("submit", (event) => uploadEvidence(event).catch(handleError));
    $("detail-attachments").addEventListener("click", (event) => { const button = event.target.closest("[data-download-file]"); if (button) openEvidence(button.dataset.path).catch(handleError); });
    $("budget-form").addEventListener("submit", (event) => addBudget(event).catch(handleError));
    $("dependency-form").addEventListener("submit", (event) => addDependency(event).catch(handleError));
    $("detail-dialog").addEventListener("click", (event) => { const tab = event.target.closest("[data-detail-tab]"); if (tab) switchDetailTab(tab); });
    $("menu-toggle")?.addEventListener("click", () => { $("sidebar").classList.toggle("open"); $("sidebar-overlay").classList.toggle("show"); });
    $("sidebar-overlay")?.addEventListener("click", () => { $("sidebar").classList.remove("open"); $("sidebar-overlay").classList.remove("show"); });
    $("goals-theme-toggle")?.addEventListener("click", () => { document.body.classList.toggle("dark-theme"); localStorage.setItem("lifetrack-theme", document.body.classList.contains("dark-theme") ? "dark" : "light"); });
    if (localStorage.getItem("lifetrack-theme") === "dark") document.body.classList.add("dark-theme");
  }

  function handleError(error) {
    console.error("LifeTrack goals:", error);
    const message = error?.message || "Something went wrong. Please try again.";
    alertBox(message, "error");
    toast(message.length > 90 ? "The action could not be completed. Check the message on the page." : message);
  }

  async function initialize(user) {
    if (!db || !user?.id) return;
    state.user = user;
    const subscription = user.subscription || {};
    state.plan = ["standard", "advanced", "pro"].includes(String(user.plan || subscription.plan || "").toLowerCase()) ? String(user.plan || subscription.plan).toLowerCase() : "standard";
    const displayName = user.user_metadata?.username || user.user_metadata?.full_name || user.email?.split("@")[0] || "Your account";
    ["sidebar-user-name"].forEach((id) => { if ($(id)) $(id).textContent = displayName; });
    ["profile-avatar", "topbar-avatar"].forEach((id) => { if ($(id)) $(id).textContent = displayName.charAt(0).toUpperCase(); });
    setAccessUI();
    $("connection-label").textContent = "Connected";
    $("sync-dot").style.background = "#22b987";
    bindEvents();
    try { await loadGoals(); } catch (error) { handleError(error); }
  }

  document.addEventListener("lifetrack:ready", (event) => initialize(event.detail || window.lifeTrackUser).catch(handleError), { once: true });
  if (window.lifeTrackUser?.id) initialize(window.lifeTrackUser).catch(handleError);
})();
