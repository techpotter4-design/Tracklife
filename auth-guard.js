
/* ==========================================
   LIFETRACK AUTHENTICATION GUARD
   Protects dashboard and subscription pages
========================================== */

(() => {
    "use strict";

    const supabase = window.lifeTrackSupabase;

    if (!supabase) {
        console.error(
            "LifeTrack: Supabase client is unavailable."
        );
        return;
    }

    async function protectPage() {

        try {

            // Check authentication
            const {
                data: { session },
                error: sessionError
            } = await supabase.auth.getSession();

            if (sessionError || !session) {

                window.location.replace("auth.html");
                return;

            }

            const user = session.user;

            // Retrieve the user's subscription
            const {
                data: subscription,
                error: subscriptionError
            } = await supabase
                .from("subscriptions")
                .select(
                    "id, plan, status, starts_at, ends_at"
                )
                .eq("user_id", user.id)
                .eq("status", "active")
                .order("ends_at", {
                    ascending: false
                })
                .limit(1)
                .maybeSingle();

            if (subscriptionError) {

                console.error(
                    "Subscription verification failed:",
                    subscriptionError
                );

                document.body.innerHTML = `
                    <main style="
                        min-height:100vh;
                        display:grid;
                        place-items:center;
                        padding:24px;
                        font-family:Arial,sans-serif;
                        text-align:center;
                    ">
                        <div>
                            <h2>Unable to verify access</h2>
                            <p>
                                Please refresh the page or try again.
                            </p>
                            <button onclick="location.reload()">
                                Retry
                            </button>
                        </div>
                    </main>
                `;

                return;

            }

            // No active subscription
            if (!subscription) {

                window.location.replace("pay.html");
                return;

            }

            // Check subscription dates
            const now = new Date();

            const startsAt =
                new Date(subscription.starts_at);

            const endsAt =
                new Date(subscription.ends_at);

            if (
                !subscription.starts_at ||
                !subscription.ends_at ||
                now < startsAt ||
                now >= endsAt
            ) {

                window.location.replace("pay.html");
                return;

            }

            // Validate plan
            const allowedPlans = [
                "standard",
                "advanced",
                "pro"
            ];

            const plan =
                String(subscription.plan).toLowerCase();

            if (!allowedPlans.includes(plan)) {

                console.error(
                    "Invalid subscription plan:",
                    plan
                );

                window.location.replace("pay.html");
                return;

            }

            // Make verified client information available
            window.lifeTrackUser = {
                id: user.id,
                email: user.email,
                plan: plan,
                subscriptionId: subscription.id,
                subscriptionEndsAt: subscription.ends_at
            };

            document.dispatchEvent(
                new CustomEvent("lifetrack:ready", {
                    detail: window.lifeTrackUser
                })
            );

        } catch (error) {

            console.error(
                "LifeTrack access error:",
                error
            );

        }

    }

    protectPage();

})();
