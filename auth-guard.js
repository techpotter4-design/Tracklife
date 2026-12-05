
/* ==========================================
   LIFETRACK AUTHENTICATION GUARD
   Session Verification
   Subscription Verification
   User Initialization
   Potter Tech Creation | 2026
========================================== */

(() => {
    "use strict";

    let initialized = false;
    let authStarted = false;
    let timeoutId = null;

    const supabase = window.lifeTrackSupabase;

    /* ======================================
       DISPLAY ACCESS ERROR
    ====================================== */

    function showAccessError(message) {
        const existingError = document.getElementById(
            "lifeTrackAccessError"
        );

        if (existingError) {
            return;
        }

        const errorScreen = document.createElement("main");

        errorScreen.id = "lifeTrackAccessError";

        errorScreen.style.cssText = `
            position: fixed;
            inset: 0;
            z-index: 999999;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            background: #101827;
            color: #ffffff;
            font-family: Arial, sans-serif;
            text-align: center;
        `;

        const section = document.createElement("section");

        section.style.cssText = `
            width: 100%;
            max-width: 440px;
        `;

        const heading = document.createElement("h2");
        heading.textContent = "LifeTrack";

        const messageText = document.createElement("p");

        messageText.textContent = message;

        messageText.style.cssText = `
            line-height: 1.7;
            color: #cbd5e1;
        `;

        const retryButton = document.createElement("button");

        retryButton.type = "button";
        retryButton.textContent = "Try Again";

        retryButton.style.cssText = `
            margin-top: 20px;
            padding: 12px 22px;
            border: 0;
            border-radius: 8px;
            background: #2563eb;
            color: white;
            cursor: pointer;
        `;

        retryButton.addEventListener("click", () => {
            window.location.reload();
        });

        section.appendChild(heading);
        section.appendChild(messageText);
        section.appendChild(retryButton);

        errorScreen.appendChild(section);

        document.body.appendChild(errorScreen);
    }

    /* ======================================
       REDIRECT HELPERS
    ====================================== */

    function redirectTo(page) {
        window.location.replace(page);
    }

    /* ======================================
       STOP AUTHENTICATION TIMEOUT
    ====================================== */

    function clearAuthTimeout() {
        if (timeoutId !== null) {
            window.clearTimeout(timeoutId);
            timeoutId = null;
        }
    }

    /* ======================================
       VERIFY SUPABASE CLIENT
    ====================================== */

    if (!supabase || !supabase.auth) {
        console.error(
            "LifeTrack: Supabase client is unavailable."
        );

        showAccessError(
            "LifeTrack could not connect to its database. Please refresh and try again."
        );

        return;
    }

    /* ======================================
       VERIFY USER SESSION
    ====================================== */

    async function getUserSession() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
        throw error;
    }

    if (!data || !data.session || !data.session.user) {
        redirectTo("auth.html");
        return null;
    }

    const user = data.session.user;

    // Reject anonymous Supabase accounts.
    if (user.is_anonymous === true) {
        const { error: signOutError } = await supabase.auth.signOut();

        if (signOutError) {
            throw signOutError;
        }

        redirectTo("auth.html");
        return null;
    }

    return user;
    }
    /* ======================================
       VERIFY ACTIVE SUBSCRIPTION
    ====================================== */

    async function getActiveSubscription(userId) {
        const { data, error } = await supabase
            .from("subscriptions")
            .select(`
                id,
                plan,
                status,
                starts_at,
                ends_at
            `)
            .eq("user_id", userId)
            .eq("status", "active")
            .order("ends_at", {
                ascending: false
            })
            .limit(1)
            .maybeSingle();

        if (error) {
            throw error;
        }

        return data;
    }

    /* ======================================
       VERIFY SUBSCRIPTION DATES
    ====================================== */

    function isSubscriptionValid(subscription) {
        if (!subscription) {
            return false;
        }

        const now = Date.now();

        if (subscription.starts_at) {
            const startTime = new Date(
                subscription.starts_at
            ).getTime();

            if (
                !Number.isFinite(startTime) ||
                startTime > now
            ) {
                return false;
            }
        }

        if (subscription.ends_at) {
            const endTime = new Date(
                subscription.ends_at
            ).getTime();

            if (
                !Number.isFinite(endTime) ||
                endTime <= now
            ) {
                return false;
            }
        }

        return true;
    }

    /* ======================================
       INITIALIZE AUTHENTICATED USER
    ====================================== */

    function initializeUser(user, subscription) {
        const lifeTrackUser = {
            ...user,
            id: user.id,
            email: user.email,
            subscription: subscription,
plan: subscription?.plan || "expired"
        };

        window.lifeTrackUser = lifeTrackUser;

        initialized = true;

        clearAuthTimeout();

        document.dispatchEvent(
            new CustomEvent("lifetrack:ready", {
                detail: lifeTrackUser
            })
        );

        console.info(
            "LifeTrack: Authentication successful."
        );

        initializeLogout();

    }

    /* ======================================
       MAIN PAGE PROTECTION
    ====================================== */

    async function protectPage() {
        if (authStarted || initialized) {
            return;
        }

        authStarted = true;

        try {
            const user = await getUserSession();

            if (!user) {
                return;
            }

            const subscription = await getActiveSubscription(
                user.id
            );

            if (!subscription) {
                redirectTo("pay.html");
                return;
            }

            if (!isSubscriptionValid(subscription)) {
                redirectTo("pay.html");
                return;
            }

            initializeUser(user, subscription);

        } catch (error) {
            console.error(
                "LifeTrack authentication error:",
                error
            );

            clearAuthTimeout();

            showAccessError(
                "We could not verify your account or subscription. Please check your connection and try again."
            );
        }
    }

    /* ======================================
       LOGOUT
    ====================================== */

    function initializeLogout() {
        const logoutButton = document.getElementById(
            "logout-button"
        );

        if (!logoutButton) {
            return;
        }

        if (
            logoutButton.dataset.logoutInitialized === "true"
        ) {
            return;
        }

        logoutButton.dataset.logoutInitialized = "true";

        logoutButton.addEventListener(
            "click",
            async function () {
                logoutButton.disabled = true;
                logoutButton.textContent = "Signing out...";

                try {
                    const { error } = await supabase.auth.signOut();

                    if (error) {
                        throw error;
                    }

                    window.lifeTrackUser = null;

                    redirectTo("auth.html");

                } catch (error) {
                    console.error(
                        "LifeTrack logout error:",
                        error
                    );

                    logoutButton.disabled = false;
                    logoutButton.textContent = "Sign out";

                    showAccessError(
                        "We could not sign you out. Please try again."
                    );
                }
            }
        );
    }

    /* ======================================
       AUTHENTICATION TIMEOUT
    ====================================== */

    timeoutId = window.setTimeout(() => {
        if (!initialized) {
            console.error(
                "LifeTrack: Authentication timed out."
            );

            showAccessError(
                "Account verification is taking too long. Your session or subscription check is not completing. Please refresh and try again."
            );
        }
    }, 15000);

    /* ======================================
       START AUTHENTICATION
    ====================================== */

    protectPage();

})();
           
