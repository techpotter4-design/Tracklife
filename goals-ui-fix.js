/*
 * LifeTrack Goals UI interaction repair.
 * Load this as a separate script AFTER goals.js in goals.html.
 * It deliberately does not replace goal data, subscription checks, or RLS.
 */
(() => {
  "use strict";

  const safeRead = (key) => {
    try { return window.localStorage.getItem(key); }
    catch (_) { return null; }
  };

  const safeWrite = (key, value) => {
    try { window.localStorage.setItem(key, value); }
    catch (error) {
      console.warn("LifeTrack: browser storage is unavailable; theme applies for this visit.", error);
    }
  };

  const setTheme = (theme) => {
    const dark = theme === "dark";
    document.body.classList.toggle("dark-theme", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";

    document.querySelectorAll(".theme-icon").forEach((icon) => {
      icon.textContent = dark ? "☀" : "◐";
    });

    document.querySelectorAll("#goals-theme-toggle, .theme-toggle").forEach((button) => {
      button.setAttribute("aria-pressed", String(dark));
      button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    });

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#101521" : "#f4f6fb");
  };

  const initialTheme = safeRead("lifetrack-theme");
  setTheme(initialTheme === "dark" ? "dark" : "light");

  /*
   * Capture the theme click before page-level handlers. This prevents a
   * stale/duplicate Goals handler from toggling the theme twice.
   */
  document.addEventListener("click", (event) => {
    const button = event.target.closest("#goals-theme-toggle, .theme-toggle");
    if (!button) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const next = document.body.classList.contains("dark-theme") ? "light" : "dark";
    safeWrite("lifetrack-theme", next);
    setTheme(next);

    document.dispatchEvent(new CustomEvent("lifetrack:theme-changed", {
      detail: { theme: next }
    }));
  }, true);

  const closeMobileNav = () => {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebar-overlay");
    const menu = document.getElementById("menu-toggle");

    sidebar?.classList.remove("open");
    overlay?.classList.remove("show");
    menu?.setAttribute("aria-expanded", "false");
  };

  /*
   * Delegated navigation keeps the mobile menu usable even if another
   * optional page initializer fails.
   */
  document.addEventListener("click", (event) => {
    const menu = event.target.closest("#menu-toggle");
    if (menu) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const sidebar = document.getElementById("sidebar");
      const overlay = document.getElementById("sidebar-overlay");
      const opening = !sidebar?.classList.contains("open");

      sidebar?.classList.toggle("open", Boolean(opening));
      overlay?.classList.toggle("show", Boolean(opening));
      menu.setAttribute("aria-expanded", String(Boolean(opening)));
      return;
    }

    if (event.target.closest("#sidebar-overlay")) {
      closeMobileNav();
      return;
    }

    if (event.target.closest(".sidebar .nav-link")) {
      closeMobileNav();
    }
  }, true);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMobileNav();
  });

  window.addEventListener("error", (event) => {
    console.error("LifeTrack Goals page script error:", event.message, event.filename, event.lineno);
  });

  window.addEventListener("unhandledrejection", (event) => {
    console.error("LifeTrack Goals page rejected promise:", event.reason);
  });
})();
