
document.addEventListener("DOMContentLoaded", function () {

    /* =================================
       PAGE LOADING SCREEN
    ================================= */

    const pageLoader = document.getElementById("pageLoader");

    function hideLoader() {
        if (pageLoader) {
            pageLoader.classList.add("hide");
        }
    }

    window.addEventListener("load", hideLoader);

    // Safety fallback in case the load event is delayed
    setTimeout(hideLoader, 4000);


    /* =================================
       LIGHT AND DARK MODE
    ================================= */

    const themeToggle = document.getElementById("themeToggle");
    const themeIcon = document.getElementById("themeIcon");
    const themeMeta = document.querySelector(
        'meta[name="theme-color"]'
    );

    const systemTheme = window.matchMedia(
        "(prefers-color-scheme: dark)"
    );

    function applyTheme(theme) {

        const isDark = theme === "dark";

        document.body.classList.toggle("dark-mode", isDark);

        if (themeIcon) {
            themeIcon.textContent = isDark ? "☀" : "☾";
        }

        if (themeMeta) {
            themeMeta.setAttribute(
                "content",
                isDark ? "#0B1423" : "#102A56"
            );
        }

        localStorage.setItem("lifetrack-theme", theme);
    }

    const savedTheme = localStorage.getItem("lifetrack-theme");

    const initialTheme = savedTheme
        ? savedTheme
        : systemTheme.matches
            ? "dark"
            : "light";

    applyTheme(initialTheme);

    if (themeToggle) {
        themeToggle.addEventListener("click", function () {

            const isDark = document.body.classList.contains(
                "dark-mode"
            );

            applyTheme(isDark ? "light" : "dark");

        });
    }

    /* =================================
       DEVICE THEME CHANGE DETECTION
    ================================= */

    systemTheme.addEventListener("change", function (event) {

        const userTheme = localStorage.getItem("lifetrack-theme");

        // Follow device theme only when the user
        // has not selected a theme manually.
        if (!userTheme) {
            applyTheme(event.matches ? "dark" : "light");
        }

    });

    // Continue with Part 2 below.
    
    /* =================================
       MOBILE NAVIGATION MENU
    ================================= */

    const menuToggle = document.getElementById("menuToggle");
    const navLinks = document.getElementById("navLinks");

    if (menuToggle && navLinks) {

        menuToggle.addEventListener("click", function () {

            const isOpen = navLinks.classList.toggle("open");

            menuToggle.classList.toggle("open", isOpen);

            menuToggle.setAttribute(
                "aria-expanded",
                String(isOpen)
            );

        });

        // Close menu after selecting a navigation link
        navLinks.querySelectorAll("a").forEach(function (link) {

            link.addEventListener("click", function () {

                navLinks.classList.remove("open");
                menuToggle.classList.remove("open");

                menuToggle.setAttribute(
                    "aria-expanded",
                    "false"
                );

            });

        });

        // Close menu when Escape is pressed
        document.addEventListener("keydown", function (event) {

            if (event.key === "Escape") {

                navLinks.classList.remove("open");
                menuToggle.classList.remove("open");

                menuToggle.setAttribute(
                    "aria-expanded",
                    "false"
                );

            }

        });

    }


    /* =================================
       SMOOTH PAGE NAVIGATION
    ================================= */

    document.querySelectorAll('a[href^="#"]').forEach(
        function (link) {

            link.addEventListener("click", function (event) {

                const targetId = link.getAttribute("href");

                if (!targetId || targetId === "#") {
                    return;
                }

                const target = document.querySelector(targetId);

                if (target) {

                    event.preventDefault();

                    target.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });

                }

            });

        }
    );


    /* =================================
       SCROLL REVEAL ANIMATIONS
    ================================= */

    const revealElements = document.querySelectorAll(".reveal");

    if ("IntersectionObserver" in window) {

        const revealObserver = new IntersectionObserver(
            function (entries, observer) {

                entries.forEach(function (entry) {

                    if (entry.isIntersecting) {

                        entry.target.classList.add("show");

                        observer.unobserve(entry.target);

                    }

                });

            },
            {
                threshold: 0.12
            }
        );

        revealElements.forEach(function (element) {
            revealObserver.observe(element);
        });

    } else {

        revealElements.forEach(function (element) {
            element.classList.add("show");
        });

    }


    /* =================================
       ACTIVE NAVIGATION LINK
    ================================= */

    const pageSections = document.querySelectorAll(
        "section[id]"
    );

    const navigationLinks = document.querySelectorAll(
        "#navLinks a[href^='#']"
    );

    function updateActiveLink() {

        let currentSection = "";

        pageSections.forEach(function (section) {

            const sectionTop = section.offsetTop - 150;

            if (window.scrollY >= sectionTop) {
                currentSection = section.getAttribute("id");
            }

        });

        navigationLinks.forEach(function (link) {

            const linkTarget = link.getAttribute("href");

            link.classList.toggle(
                "active",
                linkTarget === "#" + currentSection
            );

        });

    }

    window.addEventListener(
        "scroll",
        updateActiveLink,
        { passive: true }
    );

    updateActiveLink();


    /* =================================
       LIFE TRACK INITIALIZATION
    ================================= */

    console.log("LifeTrack landing page initialized.");

});
