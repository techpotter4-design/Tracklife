(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const supabase = window.lifeTrackSupabase;
  const PLAN_RANK = { standard: 1, advanced: 2, pro: 3 };
  const FEATURE_SET = {
    standard: [
      ["Goal planner and SMART structure", "Create clear, measurable goals."],
      ["Goal deadlines and planning", "Set target dates and clear success criteria."],
      ["Progress history", "Record progress and preserve past updates."],
      ["Basic goal dashboard", "See active, completed and paused goals."],
      ["Basic task and habit links", "Connect daily actions to outcomes."]
    ],
    advanced: [
      ["Everything in Standard", "All core goal-planning tools."],
      ["Vision boards and goal photos", "Add personal imagery and inspiration."],
      ["Advanced progress analytics", "Compare pace, trends and performance."],
      ["Goal journal and structured reviews", "Reflect on blockers and next steps."],
      ["Risk detection and recovery plans", "Identify delays and plan a restart."],
      ["Evidence and achievement history", "Keep proof and records of progress."]
    ],
    pro: [
      ["Everything in Advanced", "All advanced planning and review tools."],
      ["Goal dependencies and hierarchy", "Connect strategic goals and milestones."],
      ["Portfolio intelligence", "Analyse priorities and workload across goals."],
      ["Advanced projections", "Estimate completion based on recorded pace."],
      ["Resource and budget planning", "Plan money, effort and other resources."],
      ["AI-assisted planning insights", "Optional insights when a secure AI service is connected."]
    ]
  };

  const TEMPLATES = {
    learning: { title: "Build a learning habit", category: "Education & learning", goal_type: "short_term", target_value: 30, unit: "study sessions", description: "Build a consistent learning practice and complete a defined learning target.", why_it_matters: "Learning creates new opportunities and strengthens my skills.", success_criteria: "Complete 30 focused study sessions.", action_plan: "Choose a learning resource, set a weekly study schedule and complete the first session.", priority: "high" },
    career: { title: "Advance my career", category: "Career & work", goal_type: "long_term", target_value: 100, unit: "%", description: "Build the skills and evidence needed for my next career step.", why_it_matters: "I want to grow professionally and access better opportunities.", success_criteria: "Complete the chosen certification or portfolio milestone.", action_plan: "Identify the target role, list skill gaps and choose the first learning resource.", priority: "high" },
    savings: { title: "Reach a savings target", category: "Finance", goal_type: "short_term", target_value: 50000, unit: "KSh", description: "Save towards an important purchase or financial priority.", why_it_matters: "A clear savings target helps me make deliberate financial decisions.", success_criteria: "Reach the full savings amount.", action_plan: "Set a realistic contribution schedule and record each deposit.", priority: "high" },
    fitness: { title: "Complete a fitness plan", category: "Health & wellbeing", goal_type: "short_term", target_value: 12, unit: "weeks", description: "Follow a structured fitness plan and build consistency.", why_it_matters: "I want to improve my fitness and energy.", success_criteria: "Complete the planned programme and review the results.", action_plan: "Choose a realistic weekly schedule and complete the first session.", priority: "medium" }
  };

  let currentUser = null;
  let currentPlan = "standard";
  let goals = [];
  let milestones = [];
  let progressEntries = [];
  let reviews = [];
  let selectedGoal = null;
  let activeFilter = "active";
  let wizardStep = 1;
  let previewPlan = "standard";
  let toastTimer = null;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function fmtDate(value) {
    if (!value) return "No deadline";
    return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function progressOf(goal) {
    const target = Number(goal.target_value || 0);
    const current = Number(goal.current_value || 0);
    if (target <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((current / target) * 100)));
  }
  function notify(message, isError = false) {
    const toast = $("goals-toast");
    toast.textContent = message;
    toast.style.background = isError ? "#9d3345" : "#172235";
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }
  function setAlert(message, isError = false) {
    const alert = $("goals-alert");
    alert.hidden = !message;
    alert.textContent = message || "";
    alert.style.background = isError ? "#fff0f1" : "#fff4df";
    alert.style.color = isError ? "#9d3345" : "#865b16";
  }
  function setSync(ok, label) {
    $("connection-label").textContent = label;
    $("sync-dot").style.background = ok ? "#25a47e" : "#d69b35";
  }
  function canUse(plan) {
    return (PLAN_RANK[currentPlan] || 1) >= (PLAN_RANK[plan] || 1);
  }
  function showPlan(plan) {
    if (!canUse(plan)) {
      notify(`${plan[0].toUpperCase() + plan.slice(1)} tools are available on the ${plan} plan.`, true);
      return false;
    }
    return true;
  }
  function getActiveGoal() {
    return goals.find((g) => g.id === selectedGoal);
  }

  async function loadGoals() {
    const { data, error } = await supabase.from("goals").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false });
    if (error) throw error;
    goals = data || [];
    const ids = goals.map((g) => g.id);
    if (!ids.length) {
      milestones = [];
      progressEntries = [];
      reviews = [];
      return;
    }
    const requests = [
      supabase.from("goal_progress_entries").select("*").eq("user_id", currentUser.id).in("goal_id", ids).order("recorded_at", { ascending: false })
    ];
    if (canUse("advanced")) {
      requests.push(supabase.from("goal_milestones").select("*").eq("user_id", currentUser.id).in("goal_id", ids).order("position", { ascending: true }));
      requests.push(supabase.from("goal_reviews").select("*").eq("user_id", currentUser.id).in("goal_id", ids).order("review_date", { ascending: false }));
    }
    const results = await Promise.all(requests);
    results.forEach((result) => { if (result.error) throw result.error; });
    progressEntries = results[0].data || [];
    milestones = canUse("advanced") ? (results[1].data || []) : [];
    reviews = canUse("advanced") ? (results[2].data || []) : [];
  }

  function renderStats() {
    const active = goals.filter((g) => g.status === "active");
    const activeMilestones = milestones.filter((m) => active.some((g) => g.id === m.goal_id));
    const completedMilestones = activeMilestones.filter((m) => m.status === "completed").length;
    const average = active.length ? Math.round(active.reduce((sum, g) => sum + progressOf(g), 0) / active.length) : 0;
    const risk = active.filter((g) => g.due_date && g.due_date < todayISO() && progressOf(g) < 100).length;
    $("stat-active").textContent = active.length;
    $("stat-milestones").textContent = completedMilestones;
    $("stat-milestone-caption").textContent = `${activeMilestones.length} milestones across active goals`;
    $("stat-progress").textContent = `${average}%`;
    $("stat-risk").textContent = risk;
    if (!active.length) {
      $("focus-title").textContent = "Your next step starts here.";
      $("focus-copy").textContent = "Create a goal, define what success means and give your progress a clear direction.";
      $("focus-action").textContent = "Plan a goal →";
    } else {
      const next = active.filter((g) => g.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date))[0] || active[0];
      $("focus-title").textContent = `Keep moving: ${next.title}`;
      $("focus-copy").textContent = `${progressOf(next)}% complete · ${next.due_date ? `Target date ${fmtDate(next.due_date)}` : "Choose a target date to give this goal a timeline."}`;
      $("focus-action").textContent = "Open goal →";
      $("focus-action").dataset.goalId = next.id;
    }
  }

  function renderGoals() {
    const query = $("goal-search").value.trim().toLowerCase();
    const category = $("goal-category-filter").value;
    let rows = goals.filter((g) => {
      const matchesFilter = activeFilter === "all" ? true : activeFilter === "archived" ? g.status === "archived" : activeFilter === "completed" ? g.status === "completed" : activeFilter === "on_hold" ? g.status === "on_hold" : g.status === "active";
      const matchesQuery = !query || `${g.title} ${g.description || ""} ${g.category || ""}`.toLowerCase().includes(query);
      const matchesCategory = category === "all" || g.category === category;
      return matchesFilter && matchesQuery && matchesCategory;
    });
    const grid = $("goal-grid");
    if (!rows.length) {
      grid.innerHTML = `<div class="gl-empty">${goals.length ? "No goals match this view. Try another filter." : "You haven't created a goal yet. Start with a template or create your own goal."}</div>`;
      return;
    }
    grid.innerHTML = rows.map((g) => {
      const pct = progressOf(g);
      const count = milestones.filter((m) => m.goal_id === g.id).length;
      const done = milestones.filter((m) => m.goal_id === g.id && m.status === "completed").length;
      const overdue = g.due_date && g.due_date < todayISO() && g.status === "active" && pct < 100;
      return `<article class="gl-goal-card">
        <div class="gl-card-top"><span class="gl-card-category">${esc(g.category || "Personal development")}</span><span class="gl-status ${overdue ? "overdue" : esc(g.status)}">${overdue ? "Needs attention" : esc((g.status || "active").replace("_", " "))}</span></div>
        <h3>${esc(g.title)}</h3><p class="gl-card-description">${esc(g.description || g.success_criteria || "A meaningful outcome, broken into practical steps.")}</p>
        <div class="gl-card-progress-head"><span>Progress</span><strong>${pct}%</strong></div><div class="gl-progress-track"><span style="width:${pct}%"></span></div>
        <div class="gl-card-meta"><span>${done}/${count} milestones</span><span>${g.due_date ? `Due ${fmtDate(g.due_date)}` : "No deadline set"}</span></div>
        <div class="gl-card-footer"><span class="gl-status">${esc(g.priority || "medium")} priority</span><button class="gl-card-open" data-open-goal="${g.id}" type="button">Open workspace →</button></div>
      </article>`;
    }).join("");
  }

  function renderRoadmap() {
    const next = milestones.filter((m) => m.status !== "completed" && m.status !== "skipped").map((m) => ({ ...m, goal: goals.find((g) => g.id === m.goal_id) })).filter((m) => m.goal && m.goal.status === "active").sort((a, b) => (a.target_date || "9999").localeCompare(b.target_date || "9999")).slice(0, 6);
    $("roadmap-count").textContent = `${next.length} UPCOMING`;
    $("milestone-roadmap").innerHTML = next.length ? next.map((m) => `<article class="gl-roadmap-item"><span class="gl-roadmap-mark">↗</span><div><strong>${esc(m.title)}</strong><small>${esc(m.goal.title)} · ${m.target_date ? fmtDate(m.target_date) : "Date not set"}</small></div></article>`).join("") : `<div class="gl-empty">No upcoming milestones. Open a goal and add your first checkpoint.</div>`;
  }

  function renderInsights() {
    const active = goals.filter((g) => g.status === "active");
    const canvas = $("goal-progress-chart");
    const empty = $("chart-empty");
    if (!active.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    const ctx = canvas.getContext("2d");
    const width = canvas.clientWidth || 500;
    const height = canvas.clientHeight || 180;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    const pad = { left: 28, right: 12, top: 12, bottom: 28 };
    const chartH = height - pad.top - pad.bottom;
    ctx.font = "10px DM Sans";
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--gl-muted").trim() || "#718096";
    ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue("--gl-line").trim() || "#e5eaf1";
    [0, 25, 50, 75, 100].forEach((v) => {
      const y = pad.top + chartH - chartH * v / 100;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right, y); ctx.stroke();
      ctx.fillText(`${v}%`, 0, y + 3);
    });
    const barW = Math.min(34, (width - pad.left - pad.right) / (active.length * 1.8));
    const gap = (width - pad.left - pad.right - barW * active.length) / (active.length + 1);
    active.slice(0, 9).forEach((g, i) => {
      const x = pad.left + gap + i * (barW + gap);
      const h = chartH * progressOf(g) / 100;
      ctx.fillStyle = "#8175ed";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, pad.top + chartH - h, barW, h, 5); else ctx.rect(x, pad.top + chartH - h, barW, h);
      ctx.fill();
      ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--gl-muted").trim() || "#718096";
      ctx.fillText(g.title.slice(0, 8), x - 3, height - 8);
    });
  }

  function renderRisks() {
    const active = goals.filter((g) => g.status === "active");
    const items = active.filter((g) => (g.due_date && g.due_date < todayISO() && progressOf(g) < 100) || (progressOf(g) === 0 && g.created_at && (Date.now() - new Date(g.created_at).getTime()) > 14 * 86400000));
    $("risk-list").innerHTML = items.length ? items.slice(0, 5).map((g) => `<div class="gl-risk-item"><span class="gl-risk-icon">!</span><div><strong>${esc(g.title)}</strong><small>${g.due_date && g.due_date < todayISO() ? `Deadline passed on ${fmtDate(g.due_date)}.` : "No progress has been recorded recently."}</small></div></div>`).join("") : `<div class="gl-empty">No immediate risks detected. Keep recording your progress.</div>`;
  }

  function renderPlanFeatures() {
    const features = FEATURE_SET[previewPlan];
    $("plan-feature-grid").innerHTML = features.map((f) => `<div class="gl-feature ${canUse(previewPlan) ? "" : "locked"}"><span class="gl-feature-mark">${canUse(previewPlan) ? "✓" : "⌑"}</span><div><strong>${esc(f[0])}</strong><small>${esc(f[1])}</small></div></div>`).join("");
    document.querySelectorAll("[data-plan-preview]").forEach((b) => b.classList.toggle("active", b.dataset.planPreview === previewPlan));
    $("upgrade-title").textContent = currentPlan === "pro" ? "You have the complete goal toolkit." : `Explore ${currentPlan === "standard" ? "Advanced and Pro" : "Pro"} goal tools.`;
    $("upgrade-copy").textContent = currentPlan === "pro" ? "Your Pro subscription includes the full goal-planning experience." : "Upgrade to unlock deeper insights, visual planning and advanced goal intelligence.";
    $("upgrade-link").textContent = currentPlan === "pro" ? "Manage plan" : "Explore upgrades";
  }

  function renderAll() {
    renderStats();
    renderGoals();
    renderRoadmap();
    renderInsights();
    renderRisks();
    renderPlanFeatures();
  }

  function openDialog(id) {
    const dialog = $(id);
    if (dialog && !dialog.open) dialog.showModal();
  }
  function closeDialog(id) {
    const dialog = $(id);
    if (dialog?.open) dialog.close();
  }
  function setWizardStep(step) {
    wizardStep = step;
    document.querySelectorAll(".gl-form-step").forEach((el) => el.classList.toggle("active", Number(el.dataset.step) === step));
    document.querySelectorAll("[data-step-dot]").forEach((el) => el.classList.toggle("active", Number(el.dataset.stepDot) <= step));
    $("goal-back").hidden = step === 1;
    $("goal-next").hidden = step === 3;
    $("goal-save").hidden = step !== 3;
  }
  function resetGoalForm() {
    $("goal-form").reset();
    $("goal-id").value = "";
    $("goal-dialog-title").textContent = "Create a meaningful goal";
    $("goal-start").value = todayISO();
    $("goal-current").value = "0";
    $("goal-target").value = "100";
    $("goal-unit").value = "%";
    $("goal-form-message").textContent = "";
    setWizardStep(1);
  }
  function openGoalForm(goal = null) {
    resetGoalForm();
    if (goal) {
      $("goal-dialog-title").textContent = "Update your goal";
      $("goal-id").value = goal.id;
      $("goal-title").value = goal.title || "";
      $("goal-description").value = goal.description || "";
      $("goal-category").value = goal.category || "Personal development";
      $("goal-type").value = goal.goal_type || "short_term";
      $("goal-priority").value = goal.priority || "medium";
      $("goal-start").value = goal.start_date || todayISO();
      $("goal-why").value = goal.why_it_matters || "";
      $("goal-success").value = goal.success_criteria || "";
      $("goal-current").value = goal.current_value ?? 0;
      $("goal-target").value = goal.target_value ?? 100;
      $("goal-unit").value = goal.unit || "%";
      $("goal-due").value = goal.due_date || "";
      $("goal-obstacle").value = goal.obstacle || "";
      $("goal-if-then").value = goal.if_then_plan || "";
      $("goal-action-plan").value = goal.action_plan || "";
      $("goal-vision").value = goal.vision_note || "";
    }
    openDialog("goal-dialog");
  }

  async function saveGoal(event) {
    event.preventDefault();
    const id = $("goal-id").value;
    const target = Number($("goal-target").value);
    const current = Number($("goal-current").value);
    if (!(target > 0) || current < 0) {
      $("goal-form-message").textContent = "Enter a target greater than zero and a valid starting value.";
      return;
    }
    const payload = {
      user_id: currentUser.id,
      title: $("goal-title").value.trim(),
      description: $("goal-description").value.trim() || null,
      goal_type: $("goal-type").value,
      category: $("goal-category").value,
      priority: $("goal-priority").value,
      status: "active",
      why_it_matters: $("goal-why").value.trim() || null,
      success_criteria: $("goal-success").value.trim() || null,
      target_value: target,
      current_value: current,
      progress_percent: Math.max(0, Math.min(100, (current / target) * 100)),
      unit: $("goal-unit").value.trim() || "%",
      start_date: $("goal-start").value,
      due_date: $("goal-due").value || null,
      action_plan: $("goal-action-plan").value.trim() || null,
      obstacle: $("goal-obstacle").value.trim() || null,
      if_then_plan: $("goal-if-then").value.trim() || null,
      vision_note: $("goal-vision").value.trim() || null
    };
    const button = $("goal-save");
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const query = id ? supabase.from("goals").update(payload).eq("id", id).eq("user_id", currentUser.id) : supabase.from("goals").insert(payload);
      const { error } = await query;
      if (error) throw error;
      await loadGoals();
      renderAll();
      closeDialog("goal-dialog");
      notify(id ? "Goal updated." : "Your goal has been created.");
    } catch (error) {
      console.error(error);
      $("goal-form-message").textContent = error.message || "We could not save this goal.";
    } finally {
      button.disabled = false;
      button.textContent = "Save goal";
    }
  }

  async function openGoalDetail(id) {
    const goal = goals.find((g) => g.id === id);
    if (!goal) return;
    selectedGoal = id;
    $("detail-title").textContent = goal.title;
    $("detail-description").textContent = goal.description || goal.success_criteria || "Your goal workspace.";
    $("detail-percent").textContent = `${progressOf(goal)}%`;
    $("detail-progress-fill").style.width = `${progressOf(goal)}%`;
    $("detail-facts").innerHTML = [
      ["Life area", goal.category], ["Priority", goal.priority], ["Target", `${goal.target_value} ${goal.unit || ""}`],
      ["Current", `${goal.current_value} ${goal.unit || ""}`], ["Start date", fmtDate(goal.start_date)], ["Target date", fmtDate(goal.due_date)],
      ["Why it matters", goal.why_it_matters || "Not added"], ["Success criteria", goal.success_criteria || "Not added"]
    ].map(([label, value]) => `<div class="gl-detail-fact"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join("");
    renderDetailTabs();
    openDialog("detail-dialog");
  }

  function renderDetailTabs() {
    const id = selectedGoal;
    const goalMilestones = milestones.filter((m) => m.goal_id === id);
    const goalProgress = progressEntries.filter((p) => p.goal_id === id);
    const goalReviews = reviews.filter((r) => r.goal_id === id);
    $("detail-milestones").innerHTML = goalMilestones.length ? goalMilestones.map((m) => `<div class="gl-detail-row"><div><strong>${esc(m.title)}</strong><p>${esc(m.description || "")}</p><small>${m.target_date ? fmtDate(m.target_date) : "No target date"} · ${esc(m.status)}</small></div><div class="gl-row-actions">${m.status !== "completed" ? `<button data-milestone-done="${m.id}" type="button">Complete</button>` : ""}<button data-milestone-delete="${m.id}" type="button">Delete</button></div></div>`).join("") : `<div class="gl-empty">No milestones yet. Add the first checkpoint for this goal.</div>`;
    $("detail-progress-history").innerHTML = goalProgress.length ? goalProgress.map((p) => `<div class="gl-detail-row"><div><strong>${esc(p.recorded_value)} ${esc(getActiveGoal()?.unit || "")}</strong><p>${esc(p.note || "Progress update")}</p><small>${new Date(p.recorded_at).toLocaleString()}</small></div></div>`).join("") : `<div class="gl-empty">Your progress updates will appear here.</div>`;
    $("detail-reviews").innerHTML = goalReviews.length ? goalReviews.map((r) => `<div class="gl-detail-row"><div><strong>${fmtDate(r.review_date)} · Confidence ${r.confidence || "—"}/5</strong><p>${esc(r.what_worked || "No wins recorded")}</p><small>Blocked: ${esc(r.what_blocked || "None")} · Next: ${esc(r.next_step || "Not set")}</small></div></div>`).join("") : `<div class="gl-empty">Add a review to capture lessons and your next commitment.</div>`;
  }

  function openMilestoneForm() {
    if (!showPlan("advanced")) return;
    $("milestone-form").reset();
    $("milestone-id").value = "";
    $("milestone-dialog-title").textContent = "Add milestone";
    $("milestone-message").textContent = "";
    openDialog("milestone-dialog");
  }
  async function saveMilestone(event) {
    event.preventDefault();
    const id = $("milestone-id").value;
    const existing = milestones.filter((m) => m.goal_id === selectedGoal).length;
    const payload = { goal_id: selectedGoal, user_id: currentUser.id, title: $("milestone-title").value.trim(), description: $("milestone-description").value.trim() || null, target_date: $("milestone-date").value || null, status: "pending", position: existing + 1 };
    try {
      const { error } = id ? await supabase.from("goal_milestones").update(payload).eq("id", id).eq("user_id", currentUser.id) : await supabase.from("goal_milestones").insert(payload);
      if (error) throw error;
      await loadGoals(); renderAll(); renderDetailTabs(); closeDialog("milestone-dialog"); notify("Milestone saved.");
    } catch (error) { $("milestone-message").textContent = error.message || "Could not save milestone."; }
  }
  async function completeMilestone(id) {
    const { error } = await supabase.from("goal_milestones").update({ status: "completed", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", currentUser.id);
    if (error) return notify(error.message, true);
    await loadGoals(); renderAll(); renderDetailTabs(); notify("Milestone completed.");
  }
  async function deleteMilestone(id) {
    if (!confirm("Delete this milestone? Its record will be removed.")) return;
    const { error } = await supabase.from("goal_milestones").delete().eq("id", id).eq("user_id", currentUser.id);
    if (error) return notify(error.message, true);
    await loadGoals(); renderAll(); renderDetailTabs(); notify("Milestone deleted.");
  }

  function openProgressForm() {
    const goal = getActiveGoal();
    if (!goal) return;
    $("progress-form").reset();
    $("progress-value").value = goal.current_value;
    $("progress-message").textContent = "";
    openDialog("progress-dialog");
  }
  async function saveProgress(event) {
    event.preventDefault();
    const goal = getActiveGoal();
    const value = Number($("progress-value").value);
    if (!goal || value < 0) return;
    const note = $("progress-note").value.trim() || null;
    try {
      const { error: rpcError } = await supabase.rpc("record_goal_progress", { p_goal_id: goal.id, p_recorded_value: value, p_note: note });
      if (rpcError) throw rpcError;
      await loadGoals(); renderAll(); await openGoalDetail(goal.id); closeDialog("progress-dialog"); notify("Progress recorded.");
    } catch (error) {
      console.error(error);
      $("progress-message").textContent = error.message || "Could not record progress.";
    }
  }

  function openReviewForm() {
    if (!showPlan("advanced")) return;
    $("review-form").reset();
    $("review-confidence").value = 3;
    $("confidence-output").textContent = "3 / 5";
    $("review-message").textContent = "";
    openDialog("review-dialog");
  }
  async function saveReview(event) {
    event.preventDefault();
    if (!showPlan("advanced")) return;
    try {
      const { error } = await supabase.rpc("create_goal_review", {
        p_goal_id: selectedGoal,
        p_what_worked: $("review-worked").value.trim() || null,
        p_what_blocked: $("review-blocked").value.trim() || null,
        p_next_step: $("review-next").value.trim() || null,
        p_confidence: Number($("review-confidence").value)
      });
      if (error) throw error;
      await loadGoals(); renderDetailTabs(); closeDialog("review-dialog"); notify("Goal review saved.");
    } catch (error) { $("review-message").textContent = error.message || "Could not save review."; }
  }

  function useTemplate(key) {
    const template = TEMPLATES[key];
    if (!template) return;
    resetGoalForm();
    Object.entries(template).forEach(([keyName, value]) => {
      const map = { title: "goal-title", category: "goal-category", goal_type: "goal-type", target_value: "goal-target", unit: "goal-unit", description: "goal-description", why_it_matters: "goal-why", success_criteria: "goal-success", action_plan: "goal-action-plan", priority: "goal-priority" };
      if (map[keyName]) $(map[keyName]).value = value;
    });
    openDialog("goal-dialog");
  }

  function bindEvents() {
    $("create-goal-open").addEventListener("click", () => openGoalForm());
    $("create-goal-inline").addEventListener("click", () => openGoalForm());
    $("focus-action").addEventListener("click", () => $("focus-action").dataset.goalId ? openGoalDetail($("focus-action").dataset.goalId) : openGoalForm());
    $("goal-form").addEventListener("submit", saveGoal);
    $("goal-next").addEventListener("click", () => {
      if (wizardStep === 1 && !$("goal-title").value.trim()) { $("goal-form-message").textContent = "Enter a goal title to continue."; return; }
      if (wizardStep === 2 && (!(Number($("goal-target").value) > 0) || Number($("goal-current").value) < 0)) { $("goal-form-message").textContent = "Enter valid starting and target values."; return; }
      $("goal-form-message").textContent = ""; setWizardStep(Math.min(3, wizardStep + 1));
    });
    $("goal-back").addEventListener("click", () => setWizardStep(Math.max(1, wizardStep - 1)));
    $("goal-cancel").addEventListener("click", () => closeDialog("goal-dialog"));
    document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => closeDialog(b.dataset.close)));
    document.querySelectorAll("[data-goal-filter]").forEach((b) => b.addEventListener("click", () => {
      activeFilter = b.dataset.goalFilter;
      document.querySelectorAll("[data-goal-filter]").forEach((x) => x.classList.toggle("active", x === b));
      renderGoals();
    }));
    $("goal-search").addEventListener("input", renderGoals);
    $("goal-category-filter").addEventListener("change", renderGoals);
    $("goal-grid").addEventListener("click", (event) => {
      const button = event.target.closest("[data-open-goal]");
      if (button) openGoalDetail(button.dataset.openGoal);
    });
    $("detail-add-milestone").addEventListener("click", openMilestoneForm);
    $("milestone-add-open").addEventListener("click", openMilestoneForm);
    $("milestone-form").addEventListener("submit", saveMilestone);
    $("detail-log-progress").addEventListener("click", openProgressForm);
    $("progress-add-open").addEventListener("click", openProgressForm);
    $("progress-form").addEventListener("submit", saveProgress);
    $("detail-edit-goal").addEventListener("click", () => { const goal = getActiveGoal(); closeDialog("detail-dialog"); openGoalForm(goal); });
    $("review-add-open").addEventListener("click", openReviewForm);
    $("review-form").addEventListener("submit", saveReview);
    $("review-confidence").addEventListener("input", () => $("confidence-output").textContent = `${$("review-confidence").value} / 5`);
    $("detail-milestones").addEventListener("click", (event) => {
      const done = event.target.closest("[data-milestone-done]");
      const del = event.target.closest("[data-milestone-delete]");
      if (done) completeMilestone(done.dataset.milestoneDone);
      if (del) deleteMilestone(del.dataset.milestoneDelete);
    });
    document.querySelectorAll("[data-detail-tab]").forEach((b) => b.addEventListener("click", () => {
      document.querySelectorAll("[data-detail-tab]").forEach((x) => x.classList.toggle("active", x === b));
      document.querySelectorAll("[data-detail-panel]").forEach((x) => x.classList.toggle("active", x.dataset.detailPanel === b.dataset.detailTab));
    }));
    document.querySelectorAll("[data-template]").forEach((b) => b.addEventListener("click", () => useTemplate(b.dataset.template)));
    $("browse-templates").addEventListener("click", () => $("template-section").scrollIntoView({ behavior: "smooth" }));
    $("view-all-templates").addEventListener("click", () => notify("More templates will be added in a future library update."));
    document.querySelectorAll("[data-plan-preview]").forEach((b) => b.addEventListener("click", () => { previewPlan = b.dataset.planPreview; renderPlanFeatures(); }));
    $("goals-theme-toggle").addEventListener("click", () => {
      const dark = document.body.classList.toggle("dark");
      localStorage.setItem("lifetrack-theme", dark ? "dark" : "light");
      renderInsights();
    });
    $("menu-toggle").addEventListener("click", () => {
      $("sidebar").classList.toggle("open");
      $("sidebar-overlay").classList.toggle("show");
    });
    $("sidebar-overlay").addEventListener("click", () => {
      $("sidebar").classList.remove("open");
      $("sidebar-overlay").classList.remove("show");
    });
  }

  async function init() {
    if (!supabase) {
    setAlert(
        "LifeTrack could not connect to Supabase. Check supabase.js and refresh.",
        true
    );

    $("connection-label").textContent = "Connection unavailable";

    $("goal-grid").innerHTML = `
        <div class="gl-empty">
            LifeTrack could not connect to the database.
            Check your connection and refresh.
        </div>
    `;

    return;
    }
    
    const theme = localStorage.getItem("lifetrack-theme");
    if (theme === "dark") document.body.classList.add("dark");
    bindEvents();
    document.addEventListener("lifetrack:ready", async (event) => {
      currentUser = event.detail || window.lifeTrackUser;
      if (!currentUser?.id) return;
      const plan = String(currentUser.plan || currentUser.subscription?.plan || "standard").toLowerCase();
      currentPlan = plan === "premium" ? "pro" : (PLAN_RANK[plan] ? plan : "standard");
      $("sidebar-user-name").textContent = currentUser.user_metadata?.username || currentUser.email?.split("@")[0] || "Your account";
      $("sidebar-user-plan").textContent = `${currentPlan.toUpperCase()} PLAN`;
      $("profile-avatar").textContent = ($("sidebar-user-name").textContent[0] || "U").toUpperCase();
      $("topbar-avatar").textContent = $("profile-avatar").textContent;
      $("subscription-plan").textContent = currentPlan.toUpperCase();
      $("subscription-expiry").textContent = currentUser.subscription?.ends_at ? `Renews / expires ${fmtDate(currentUser.subscription.ends_at.slice(0,10))}` : "Active subscription";
      $("goals-shell").hidden = false;
      $("goals-shell").classList.add("ready");
      try {
        await loadGoals();
        renderAll();
        setSync(true, "Synced");
        
      } catch (error) {
        console.error(error);
        setSync(false, "Sync issue");
        setAlert(`We could not load your goal records: ${error.message || "Please refresh and try again."}`, true);
        $("goals-loading").remove();
      }
    });
    if (window.lifeTrackUser?.id) {
      document.dispatchEvent(new CustomEvent("lifetrack:ready", { detail: window.lifeTrackUser }));
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
