
/* ==========================================
   LIFETRACK SHARED SUPABASE CLIENT
   Potter Tech Creation | 2026
========================================== */

(() => {
    "use strict";

    const SUPABASE_URL =
        "https://kbehyxxpikalahqfrawr.supabase.co";

    const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_Jg6x6zBVQZIaONZoMyMKAA_hPoxTZbG";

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

    if (
        !window.supabase ||
        !window.supabase.createClient
    ) {

        console.error(
            "LifeTrack: Supabase library did not load."
        );

        return;

    }

    if (!window.lifeTrackSupabase) {

        window.lifeTrackSupabase =
            window.supabase.createClient(
                SUPABASE_URL,
                SUPABASE_PUBLISHABLE_KEY,
                {
                    auth: {
                        storage: sharedAuthStorage,
                        persistSession: true,
                        autoRefreshToken: true,
                        detectSessionInUrl: false,
                        flowType: "pkce"
                    }
                }
            );

    }

})();
