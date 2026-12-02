
/* ==========================================
   LIFETRACK AUTHENTICATION GUARD
   Session Verification
   Subscription Verification
   User Initialization
========================================== */

(() => {
    "use strict";

    let initialized = false;

    const supabase = window.lifeTrackSupabase;

    /* ======================================
       DISPLAY ACCESS ERROR
    ====================================== */

    function showAccessError(message) {
        document.body.innerHTML = `
            <main style="
                min-height:100vh;
                display:flex;
                align-items:center;
                justify-content:center;
                padding:24px;
                background:#101827;
                color:#ffffff;
                font-family:Arial,sans-serif;
                text-align:center;
            ">
                <section style="
                    width:100%;
                    max-width:440px;
                ">
                    <h2>LifeTrack</h2>

                    <p style="
                        line-height:1.7;
                        color:#cbd5e1;
                    ">
                        ${message}
                    </p>

                    <button
                        onclick="window.location.reload()"
                        style="
                            margin-top:20px;
                            padding:12px 22px;
                            border:0;
                            border-radius:8px;
                            background:#2563eb;
                            color:white;
                            cursor:pointer;
                        "
                    >
                        Try again
                    </button>
                </section>
            </main>
        `;
    }

    /* ======================================
       VERIFY SUPABASE CLIENT
    ====================================== */

    if (!supabase) {
        console.error(
            "LifeTrack: Supabase client is unavailable."
        );

        showAccessError(
            "We could not connect to LifeTrack. Please check your connection and try again."
        );

        return;
    }

    /* ======================================
       VERIFY USER SESSION
    ====================================== */

    async function protectPage() {
        if (initialized) {
            return;
        }

        try {
            const {
                data: { session },
                error: sessionError
            } = await supabase.auth.getSession();

            if (sessionError) {
                throw sessionError;
            }

            if (!session || !session.user) {
                window.location.replace("auth.html");
                return;
            }

            const user = session.user;

            /* ==================================
               VERIFY ACTIVE SUBSCRIPTION
            ================================== */

            const {
                data: subscription,
                error: subscriptionError
            } = await supabase
                .from("subscriptions")
                .select(`
                    id,
                    plan,
                    status,
                    starts_at,
                    ends_at
                `)
                .eq("user_id", user.id)
                .eq("status", "active")
                .order("ends_at", {
                    ascending: false
                })
                .limit(1)
                .maybeSingle();

            if (subscriptionError) {
                throw subscriptionError;
            }

            if (!subscription) {
                window.location.replace("pay.html");
                return;
            }

            /* ==================================
               VERIFY SUBSCRIPTION DATES
            ================================== */

            const now = Date.now();

            if (
                subscription.starts_at &&
                new Date(subscription.starts_at).getTime() > now
            ) {
                window.location.replace("pay.html");
                return;
            }

            if (
                subscription.ends_at &&
                new Date(subscription.ends_at).getTime() <= now
            ) {
                window.location.replace("pay.html");
                return;
            }

            /* ==================================
               PREPARE AUTHENTICATED USER
            ================================== */

            const lifeTrackUser = {
                ...user,

                id: user.id,

                email: user.email,

                subscription: subscription,

                plan: subscription.plan
            };

            window.lifeTrackUser = lifeTrackUser;

            initialized = true;

            /* ==================================
               INITIALIZE PAGE MODULES
            ================================== */

            document.dispatchEvent(
    new CustomEvent("lifetrack:ready", {
        detail: lifeTrackUser
    })
);

            console.info(
                "LifeTrack: Authentication successful."
            );

            /* ==================================
               INITIALIZE LOGOUT
            ================================== */

            initializeLogout();

        } catch (error) {
            console.error(
                "LifeTrack authentication error:",
                error
            );

            showAccessError(
                "We could not verify your account or subscription. Please try again."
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

        if (logoutButton.dataset.logoutInitialized === "true") {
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

                    document.location.replace("auth.html");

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
       START AUTHENTICATION GUARD
    ====================================== */

    protectPage();

window.setTimeout(() => {
    if (!initialized) {
        showAccessError(
            "Account verification is taking too long. Please refresh and try again. Your session or subscription check is not completing."
        );
    }
}, 15000);
   })();

               
