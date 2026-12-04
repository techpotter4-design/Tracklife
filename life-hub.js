/* LifeTrack Life Hub — catalogue and navigation only; no fake data writes. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const groups = [
    ["Daily life & productivity","Organise time, responsibilities and personal progress.",[
      ["Tasks & planning","fa-list-check","tasks.html","available","Create tasks, priorities, deadlines and completion records.","Standard"],
      ["Calendar & scheduling","fa-calendar-days","calendar.html","available","Manage events, deadlines, agenda and time blocks.","Standard"],
      ["Habits & routines","fa-repeat","habits.html","available","Build repeatable routines and record daily check-ins.","Standard"],
      ["Goals & milestones","fa-bullseye","goals.html","available","Set outcomes, milestones, progress and reviews.","Standard"],
      ["Study & learning","fa-graduation-cap","studying.html","available","Manage courses, sessions, notes, resources and flashcards.","Standard"],
      ["Focus sessions","fa-stopwatch","#","roadmap","Run distraction-aware work and study sessions.","Advanced"],
      ["Personal journal","fa-book-open","#","roadmap","Capture reflections, daily notes and meaningful events.","Standard"],
      ["Decision journal","fa-scale-balanced","#","roadmap","Record important decisions, options and later outcomes.","Advanced"]
    ]],
    ["Health, fitness & wellbeing","Private health records and self-observation, with clear privacy boundaries.",[
      ["Health overview","fa-heart-pulse","#","roadmap","A private overview of health entries, trends and check-ins.","Standard"],
      ["Symptoms & health journal","fa-notes-medical","#","roadmap","Record symptoms, dates, context and questions for a clinician.","Standard"],
      ["Medication reminders","fa-pills","#","roadmap","Track user-entered medication schedules and reminder history.","Standard"],
      ["Appointments & care","fa-hospital","#","roadmap","Organise appointments, provider details and follow-up notes.","Standard"],
      ["Vitals & measurements","fa-heart-circle-check","#","roadmap","Record user-entered measurements with units and timestamps.","Advanced"],
      ["Fitness & workouts","fa-dumbbell","#","roadmap","Plan workouts, activity sessions and personal records.","Standard"],
      ["Nutrition & meals","fa-apple-whole","#","roadmap","Plan meals and record food and hydration patterns.","Standard"],
      ["Sleep tracking","fa-moon","#","roadmap","Log sleep duration, quality and routine patterns.","Standard"],
      ["Mood & emotional wellbeing","fa-cloud-sun","#","roadmap","Track mood, stress, energy and reflections over time.","Standard"],
      ["Mindfulness & recovery","fa-spa","#","roadmap","Plan breathing, mindfulness and recovery activities.","Advanced"]
    ]],
    ["Money & financial life","A personal finance workspace—not a bank or investment adviser.",[
      ["Money dashboard","fa-wallet","#","roadmap","See income, spending, balances and upcoming commitments.","Standard"],
      ["Income & earnings","fa-money-bill-wave","#","roadmap","Record salary, business income and irregular earnings.","Standard"],
      ["Expense tracker","fa-receipt","#","roadmap","Categorise expenses and review spending history.","Standard"],
      ["Budgets & limits","fa-chart-pie","#","roadmap","Create monthly budgets and monitor category limits.","Standard"],
      ["Savings goals","fa-piggy-bank","#","roadmap","Set targets, contributions and progress milestones.","Standard"],
      ["Bills & subscriptions","fa-file-invoice-dollar","#","roadmap","Track recurring bills, due dates and renewals.","Standard"],
      ["Debt & repayments","fa-hand-holding-dollar","#","roadmap","Organise balances, repayment plans and due dates.","Advanced"],
      ["Financial reports","fa-chart-line","#","roadmap","Compare periods, categories and cash-flow trends.","Premium"],
      ["Assets & net worth","fa-building-columns","#","roadmap","Track owned assets and liabilities over time.","Premium"]
    ]],
    ["Work, career & business","Turn professional ambitions into organised projects and measurable work.",[
      ["Career development","fa-briefcase","#","roadmap","Track skills, career goals and professional milestones.","Standard"],
      ["Job applications","fa-file-lines","#","roadmap","Manage applications, interviews and follow-ups.","Standard"],
      ["Projects & deliverables","fa-diagram-project","#","roadmap","Plan project stages, dependencies and delivery.","Advanced"],
      ["Clients & contacts","fa-address-book","#","roadmap","Maintain client records and interaction history.","Advanced"],
      ["Business operations","fa-shop","#","roadmap","Track business activities, processes and outcomes.","Advanced"],
      ["Skills & certifications","fa-certificate","#","roadmap","Record competencies, courses and certification dates.","Standard"],
      ["Work performance","fa-chart-column","#","roadmap","Review output, milestones and professional progress.","Premium"]
    ]],
    ["Home, relationships & personal admin","Keep the practical parts of life visible and manageable.",[
      ["Home management","fa-house","#","roadmap","Organise household tasks, maintenance and responsibilities.","Standard"],
      ["Shopping & inventory","fa-basket-shopping","#","roadmap","Manage shopping lists, household stock and purchases.","Standard"],
      ["Documents & records","fa-folder-open","#","roadmap","Store references to important personal documents securely.","Advanced"],
      ["Family & dependants","fa-people-roof","#","roadmap","Coordinate shared responsibilities and important dates.","Advanced"],
      ["Relationships & connections","fa-people-group","#","roadmap","Remember meaningful contacts, check-ins and commitments.","Standard"],
      ["Vehicle & transport","fa-car","#","roadmap","Track maintenance, insurance, licences and travel costs.","Advanced"],
      ["Travel planner","fa-plane","#","roadmap","Organise itineraries, budgets, bookings and checklists.","Standard"],
      ["Insurance & policies","fa-file-shield","#","roadmap","Track policy details, renewal dates and important coverage documents.","Advanced"]
    ]],
    ["Insights, automation & account tools","Connect the platform and help users understand their records.",[
      ["Personal analytics","fa-chart-area","#","roadmap","Explore trends across supported modules and date ranges.","Advanced"],
      ["Reports & exports","fa-file-export","#","roadmap","Generate downloadable summaries and personal data exports.","Advanced"],
      ["Reminders & automation","fa-wand-magic-sparkles","#","roadmap","Create rules for reminders and recurring workflows.","Premium"],
      ["AI life assistant","fa-brain","#","roadmap","Ask questions about selected records with user permission.","Pro"],
      ["Connected services","fa-plug","#","roadmap","Connect supported external services with scoped permissions.","Pro"],
      ["Custom dashboards","fa-table-columns","#","roadmap","Choose widgets and organise personal overview layouts.","Pro"],
      ["Data privacy centre","fa-shield-halved","#","roadmap","Review consent, access, retention and data export controls.","Standard"],
      ["Emergency & important contacts","fa-life-ring","#","roadmap","Keep essential contacts and user-defined emergency notes.","Standard"]
    ]]
  ];

  function renderCatalogue() {
    const host = $("hub-groups");
    if (!host) return;
    host.innerHTML = groups.map((group, gi) => {
      const cards = group[2].map((item, ii) => {
        const [name, icon, href, status, description, tier] = item;
        const key = `${name} ${description} ${group[0]}`.toLowerCase();
        const action = status === "available" ? "Open workspace" : "In roadmap";
        const tag = status === "available" ? "AVAILABLE" : "ROADMAP";
        const card = `<div class="hub-card ${status}" data-status="${status}" data-search="${key.replace(/&/g,"&amp;").replace(/"/g,"&quot;")}">
          <div class="hub-card-head"><span class="hub-card-icon"><i class="fa-solid ${icon}" aria-hidden="true"></i></span><span class="hub-badge ${status}">${tag}</span></div>
          <h4>${name}</h4><p>${description}</p>
          <div class="hub-card-foot"><span>FROM ${tier.toUpperCase()}</span><span class="action">${action}${status==="available"?' <i class="fa-solid fa-arrow-up-right-from-square"></i>':''}</span></div>
        </div>`;
        return status === "available" ? `<a href="${href}" class="hub-card-link" aria-label="Open ${name}">${card}</a>` : card;
      }).join("");
      return `<section class="hub-group" data-group="${gi}"><div class="hub-group-head"><div><span class="hub-group-kicker">LIFETRACK COLLECTION</span><h3>${group[0]}</h3><p>${group[1]}</p></div><small>${group[2].length} workspaces</small></div><div class="hub-grid">${cards}</div></section>`;
    }).join("");
    const total = groups.reduce((n,g)=>n+g[2].length,0);
    if (total !== 50) console.warn("LifeTrack catalogue count:", total);
  }

  function filterCatalogue() {
    const q = ($("hub-search")?.value || "").trim().toLowerCase();
    const mode = document.querySelector("[data-filter].active")?.dataset.filter || "all";
    let visible = 0;
    document.querySelectorAll(".hub-card").forEach(card => {
      const status = card.dataset.status;
      const text = card.dataset.search || "";
      const show = (!q || text.includes(q)) && (mode === "all" || (mode === "available" ? status === "available" : status === "roadmap"));
      card.hidden = !show;
      if (show) visible++;
      const link = card.closest(".hub-card-link");
      if (link) link.hidden = !show;
    });
    document.querySelectorAll(".hub-group").forEach(group => {
      group.hidden = !group.querySelector(".hub-card:not([hidden])");
    });
    $("hub-no-results").hidden = visible !== 0;
  }

  function applyAccount(user) {
    const meta = user?.user_metadata || {};
    const name = meta.full_name || meta.name || user?.email?.split("@")[0] || "Your account";
    const initials = name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase() || "U";
    const profile = user?.subscription?.plan || "standard";
    const plan = String(profile).toLowerCase();
    const label = plan === "pro" ? "Pro" : plan.charAt(0).toUpperCase()+plan.slice(1);
    $("hub-user-name").textContent = name;
    $("hub-avatar").textContent = initials;
    $("hub-top-avatar").textContent = initials;
    $("hub-plan-name").textContent = label + " plan";
    $("hub-plan-box").textContent = label;
    $("hub-loading").hidden = true;
  }

  function init() {
    renderCatalogue();
    $("hub-search").addEventListener("input", filterCatalogue);
    document.querySelectorAll("[data-filter]").forEach(btn => btn.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b === btn));
      filterCatalogue();
    }));
    $("hub-menu").addEventListener("click", () => {
      $("hub-sidebar").classList.toggle("open");
      $("hub-overlay").classList.toggle("show");
    });
    $("hub-overlay").addEventListener("click", () => {
      $("hub-sidebar").classList.remove("open");
      $("hub-overlay").classList.remove("show");
    });
    $("hub-theme").addEventListener("click", () => {
      const dark = document.body.classList.toggle("dark-theme");
      localStorage.setItem("lifetrack-theme", dark ? "dark" : "light");
    });
    if (localStorage.getItem("lifetrack-theme") === "dark") document.body.classList.add("dark-theme");
    $("hub-logout").addEventListener("click", async () => {
      const client = window.lifeTrackSupabase;
      if (!client) return;
      const { error } = await client.auth.signOut();
      if (error) alert("Could not sign out. Please try again.");
      else location.href = "auth.html";
    });
    if (window.lifeTrackUser) applyAccount(window.lifeTrackUser);
    document.addEventListener("lifetrack:ready", e => applyAccount(e.detail));
    // Avoid an indefinite blank loading overlay if the auth event is delayed.
    setTimeout(() => { if (!$("hub-loading").hidden && !window.lifeTrackUser) $("hub-loading").hidden = true; }, 7000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
