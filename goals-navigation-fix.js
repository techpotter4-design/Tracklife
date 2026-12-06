/* LifeTrack Goals — definitive mobile sidebar fix
   Replace the previous goals-navigation-fix.js with this file. */
(() => {
  "use strict";

  function initGoalsNavigation() {
    const sidebar = document.getElementById("sidebar");
    const menu = document.getElementById("menu-toggle");
    const closeButton = document.getElementById("sidebar-close");
    if (!sidebar || !menu) {
      console.error("[LifeTrack] Sidebar elements not found.", { sidebar, menu });
      return;
    }

    let scrim = document.getElementById("goals-sidebar-scrim");
    if (!scrim) {
      scrim = document.createElement("div");
      scrim.id = "goals-sidebar-scrim";
      scrim.className = "mobile-scrim";
      scrim.setAttribute("aria-hidden", "true");
      document.body.appendChild(scrim);
    }

    const isMobile = () => window.matchMedia("(max-width: 850px)").matches;

    function closeSidebar() {
      sidebar.classList.remove("open");
      scrim.classList.remove("show");
      menu.setAttribute("aria-expanded", "false");
      menu.setAttribute("aria-label", "Open navigation");
    }

    function openSidebar() {
      if (!isMobile()) return;
      sidebar.classList.add("open");
      scrim.classList.add("show");
      menu.setAttribute("aria-expanded", "true");
      menu.setAttribute("aria-label", "Close navigation");
    }

    // Capture the click before legacy inline and goals.js handlers.
    // Those handlers only toggle body.sidebar-open, which the shared
    // dashboard stylesheet does not use to reveal the sidebar.
    menu.addEventListener("click", event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!isMobile()) return;
      sidebar.classList.contains("open") ? closeSidebar() : openSidebar();
    }, true);

    closeButton?.addEventListener("click", event => {
      event.preventDefault();
      closeSidebar();
    });

    scrim.addEventListener("click", closeSidebar);
    sidebar.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", closeSidebar);
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeSidebar();
    });

    window.addEventListener("resize", () => {
      if (!isMobile()) closeSidebar();
    });

    menu.setAttribute("aria-controls", "sidebar");
    menu.setAttribute("aria-expanded", "false");
    console.info("[LifeTrack] Goals sidebar navigation initialized.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGoalsNavigation, { once: true });
  } else {
    initGoalsNavigation();
  }
})();