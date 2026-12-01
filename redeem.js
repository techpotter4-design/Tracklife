
/* ==========================================
   LIFETRACK VOUCHER REDEMPTION
   redeem.js
   Potter Tech Creation | 2026
========================================== */

(() => {
    "use strict";


    /* ==========================================
       1. SUPABASE CONFIGURATION
    ========================================== */

    const SUPABASE_URL =
        "https://kbehyxxpikalahqfrawr.supabase.co";

    const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";

    const AUTH_PAGE = "auth.html";
    const DASHBOARD_PAGE = "dashboard.html";


    /* ==========================================
       2. ELEMENT REFERENCES
    ========================================== */

    const elements = {
        loader: document.getElementById("pageLoader"),

        themeToggle: document.getElementById("themeToggle"),
        themeIcon: document.getElementById("themeIcon"),

        logoutButton: document.getElementById("logoutButton"),

        message: document.getElementById("redeemMessage"),

        form: document.getElementById("redeemForm"),
        voucherInput: document.getElementById("voucherCode"),
        redeemButton: document.getElementById("redeemButton"),

        successSection:
            document.getElementById("redemptionSuccess"),

        successDescription:
            document.getElementById("successDescription"),

        activatedPlan:
            document.getElementById("activatedPlan"),

        accessDuration:
            document.getElementById("accessDuration"),

        subscriptionExpiry:
            document.getElementById("subscriptionExpiry")
    };


    /* ==========================================
       3. APPLICATION STATE
    ========================================== */

    let supabaseClient = null;
    let currentUser = null;
    let isRedeeming = false;


    /* ==========================================
       4. SHARED AUTHENTICATION STORAGE
    ========================================== */

    const sharedAuthStorage = {

        getItem(key) {

            return (
                localStorage.getItem(key) ??
                sessionStorage.getItem(key)
            );

        },

        setItem(key, value) {

            if (localStorage.getItem(key) !== null) {

                localStorage.setItem(key, value);
                sessionStorage.removeItem(key);

            } else {

                sessionStorage.setItem(key, value);
                localStorage.removeItem(key);

            }

        },

        removeItem(key) {

            localStorage.removeItem(key);
            sessionStorage.removeItem(key);

        }

    };


    /* ==========================================
       5. MESSAGE HANDLING
    ========================================== */

    function showMessage(message, type = "error") {

        if (!elements.message) {
            return;
        }

        elements.message.textContent = message;

        elements.message.className =
            "redeem-message " + type;

        elements.message.hidden = false;

    }


    function hideMessage() {

        if (!elements.message) {
            return;
        }

        elements.message.textContent = "";
        elements.message.hidden = true;

        elements.message.className = "redeem-message";

    }


    /* ==========================================
       6. PAGE LOADER
    ========================================== */

    function showLoader() {

        if (elements.loader) {
            elements.loader.hidden = false;
        }

    }


    function hideLoader() {

        if (elements.loader) {
            elements.loader.hidden = true;
        }

    }


    /* ==========================================
       7. THEME MANAGEMENT
    ========================================== */

    function initializeTheme() {

        let theme = "light";

        try {

            const savedTheme =
                localStorage.getItem("lifetrack-theme");

            if (
                savedTheme === "dark" ||
                savedTheme === "light"
            ) {

                theme = savedTheme;

            } else if (
                window.matchMedia(
                    "(prefers-color-scheme: dark)"
                ).matches
            ) {

                theme = "dark";

            }

        } catch (error) {

            console.warn("Theme preference unavailable.");

        }

        applyTheme(theme);

    }


    function applyTheme(theme) {

        const darkMode = theme === "dark";

        document.body.classList.toggle(
            "dark-theme",
            darkMode
        );

        if (elements.themeIcon) {

            elements.themeIcon.className = darkMode
                ? "fa-regular fa-sun"
                : "fa-regular fa-moon";

        }

        const themeMeta = document.querySelector(
            'meta[name="theme-color"]'
        );

        if (themeMeta) {

            themeMeta.setAttribute(
                "content",
                darkMode ? "#0b1220" : "#0f766e"
            );

        }

        try {

            localStorage.setItem(
                "lifetrack-theme",
                theme
            );

        } catch (error) {

            console.warn("Could not save theme preference.");

        }

    }


    function toggleTheme() {

        const darkMode =
            !document.body.classList.contains("dark-theme");

        applyTheme(darkMode ? "dark" : "light");

    }


    /* ==========================================
       8. SUPABASE INITIALIZATION
    ========================================== */

    function initializeSupabase() {

        if (
            !window.supabase ||
            typeof window.supabase.createClient !== "function"
        ) {

            throw new Error(
                "Supabase could not load. Check your internet connection."
            );

        }

        supabaseClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY,
            {
                auth: {
                    storage: sharedAuthStorage,
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: true,
                    flowType: "pkce"
                }
            }
        );

    }


    /* ==========================================
       9. AUTHENTICATED USER CHECK
    ========================================== */

    async function verifyUserSession() {

        const {
            data,
            error
        } = await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        const session = data?.session;

        if (!session || !session.user) {

            window.location.replace(AUTH_PAGE);
            return false;

        }

        currentUser = session.user;

        if (!currentUser.email_confirmed_at) {

            await supabaseClient.auth.signOut();

            window.location.replace(AUTH_PAGE);
            return false;

        }

        return true;

    }


    /* ==========================================
       10. BUTTON LOADING STATE
    ========================================== */

    function setRedeemLoading(loading) {

        if (!elements.redeemButton) {
            return;
        }

        elements.redeemButton.disabled = loading;

        if (loading) {

            elements.redeemButton.innerHTML =
                '<i class="fa-solid fa-spinner fa-spin"></i> Validating voucher...';

        } else {

            elements.redeemButton.innerHTML =
                '<i class="fa-solid fa-lock"></i> Redeem voucher';

        }

    }


    /* ==========================================
       11. PLAN FORMATTING
    ========================================== */

    function formatPlan(plan) {

        const names = {
            standard: "Standard",
            advanced: "Advanced",
            pro: "Pro"
        };

        return names[String(plan).toLowerCase()] || "LifeTrack";

    }


    function formatDuration(days) {

        const duration = Number(days);

        if (!Number.isFinite(duration) || duration <= 0) {
            return "Activated";
        }

        return duration === 1
            ? "1 day"
            : `${duration} days`;

    }


    function formatExpiry(dateValue) {

        if (!dateValue) {
            return "Not available";
        }

        const date = new Date(dateValue);

        if (Number.isNaN(date.getTime())) {
            return "Not available";
        }

        return new Intl.DateTimeFormat(
            "en-KE",
            {
                dateStyle: "medium",
                timeStyle: "short"
            }
        ).format(date);

    }


    /* ==========================================
       12. DISPLAY SUCCESSFUL REDEMPTION
    ========================================== */

    function displayRedemptionSuccess(result) {

        const plan = formatPlan(result.plan);

        const duration = formatDuration(
            result.duration_days
        );

        const expiry = formatExpiry(
            result.ends_at
        );

        if (elements.activatedPlan) {
            elements.activatedPlan.textContent = plan;
        }

        if (elements.accessDuration) {
            elements.accessDuration.textContent = duration;
        }

        if (elements.subscriptionExpiry) {
            elements.subscriptionExpiry.textContent = expiry;
        }

        if (elements.successDescription) {

            elements.successDescription.textContent =
                `Your ${plan} subscription has been successfully activated. You can now continue to your LifeTrack dashboard.`;

        }

        hideMessage();

        if (elements.form) {
            elements.form.hidden = true;
        }

        if (elements.successSection) {
            elements.successSection.hidden = false;
        }

        const dashboardLink =
            document.querySelector(".dashboard-button");

        if (dashboardLink) {
            dashboardLink.href = DASHBOARD_PAGE;
        }

    }


    /* ==========================================
       13. ERROR MESSAGE HANDLING
    ========================================== */

    function getRedemptionError(error) {

        const message = String(
            error?.message || ""
        ).toLowerCase();

        if (
            message.includes("invalid") ||
            message.includes("not found")
        ) {

            return "This voucher code is invalid. Check the code and try again.";

        }

        if (message.includes("expired")) {

            return "This voucher has expired and can no longer be redeemed.";

        }

        if (
            message.includes("already used") ||
            message.includes("max") ||
            message.includes("usage limit")
        ) {

            return "This voucher has already been used or has reached its usage limit.";

        }

        if (
            message.includes("inactive") ||
            message.includes("revoked")
        ) {

            return "This voucher is no longer active. Contact LifeTrack support.";

        }

        if (
            message.includes("active subscription")
        ) {

            return "You already have an active subscription. Contact LifeTrack support before redeeming another voucher.";

        }

        if (
            message.includes("network") ||
            message.includes("fetch")
        ) {

            return "Connection failed. Check your internet and try again.";

        }

        return "Voucher redemption failed. Check the code or contact LifeTrack support.";

    }


    /* ==========================================
       14. SECURE VOUCHER REDEMPTION
    ========================================== */

    async function redeemVoucher(event) {

        event.preventDefault();

        if (isRedeeming) {
            return;
        }

        hideMessage();

        const code = elements.voucherInput.value
            .trim()
            .toUpperCase();

        if (!code) {

            showMessage(
                "Enter your voucher code before continuing.",
                "error"
            );

            elements.voucherInput.focus();
            return;

        }

        if (code.length < 6 || code.length > 80) {

            showMessage(
                "Enter a valid voucher code.",
                "error"
            );

            elements.voucherInput.focus();
            return;

        }

        isRedeeming = true;
        setRedeemLoading(true);

        try {

            const {
                data,
                error
            } = await supabaseClient.rpc(
                "redeem_voucher",
                {
                    p_code: code
                }
            );

            if (error) {
                throw error;
            }

            let result = data;

            if (Array.isArray(result)) {
                result = result[0];
            }

            if (
                !result ||
                result.success !== true
            ) {

                throw new Error(
                    result?.message || "Voucher redemption failed."
                );

            }

            displayRedemptionSuccess(result);

        } catch (error) {

            console.error(
                "Voucher redemption error:",
                error
            );

            showMessage(
                getRedemptionError(error),
                "error"
            );

        } finally {

            isRedeeming = false;
            setRedeemLoading(false);

        }

    }


    /* ==========================================
       15. SIGN OUT
    ========================================== */

    async function signOut() {

        if (!supabaseClient) {
            window.location.replace(AUTH_PAGE);
            return;
        }

        if (elements.logoutButton) {
            elements.logoutButton.disabled = true;
        }

        try {

            const { error } =
                await supabaseClient.auth.signOut();

            if (error) {
                throw error;
            }

            window.location.replace(AUTH_PAGE);

        } catch (error) {

            console.error("Sign out failed:", error);

            showMessage(
                "Could not sign out. Please try again.",
                "error"
            );

            if (elements.logoutButton) {
                elements.logoutButton.disabled = false;
            }

        }

    }


    /* ==========================================
       16. EVENT LISTENERS
    ========================================== */

    function initializeEvents() {

        if (elements.form) {

            elements.form.addEventListener(
                "submit",
                redeemVoucher
            );

        }

        if (elements.themeToggle) {

            elements.themeToggle.addEventListener(
                "click",
                toggleTheme
            );

        }

        if (elements.logoutButton) {

            elements.logoutButton.addEventListener(
                "click",
                signOut
            );

        }

        if (elements.voucherInput) {

            elements.voucherInput.addEventListener(
                "input",
                () => {

                    elements.voucherInput.value =
                        elements.voucherInput.value.toUpperCase();

                }
            );

        }

    }


    /* ==========================================
       17. APPLICATION STARTUP
    ========================================== */

    async function initializeApplication() {

        showLoader();

        try {

            initializeTheme();

            initializeSupabase();

            const authenticated =
                await verifyUserSession();

            if (!authenticated) {
                return;
            }

            initializeEvents();

        } catch (error) {

            console.error(
                "LifeTrack redemption initialization failed:",
                error
            );

            showMessage(
                "LifeTrack could not connect securely. Refresh the page and try again.",
                "error"
            );

        } finally {

            hideLoader();

        }

    }


    /* ==========================================
       18. START
    ========================================== */

    document.addEventListener(
        "DOMContentLoaded",
        initializeApplication
    );

})();
