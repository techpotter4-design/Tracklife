/* ==========================================
   LIFETRACK SETTINGS
   Profile, appearance, preferences and support
   Potter Tech Creation | 2026
========================================== */

(() => {
    "use strict";

    const supabase = window.lifeTrackSupabase;

    const $ = (id) => document.getElementById(id);

    let currentUser = null;
    let currentProfile = {};
    let currentSubscription = null;

    const loadingScreen = $("app-loading");
    const appContainer = $("app-container");

    /* ======================================
       STATUS MESSAGES
    ====================================== */

    function setStatus(elementId, message, type = "") {
        const element = $(elementId);

        if (!element) return;

        element.textContent = message;
        element.className = "settings-status";

        if (type) {
            element.classList.add(type);
        }
    }

    function setButtonBusy(button, busy, busyText = "Please wait...") {
        if (!button) return;

        if (busy) {
            button.dataset.originalText = button.textContent.trim();
            button.disabled = true;
            button.textContent = busyText;
        } else {
            button.disabled = false;
            button.textContent = button.dataset.originalText || "Save";
        }
    }
   function showApplication() {
    if (loadingScreen) {
        loadingScreen.classList.add("hide");
    }

    if (appContainer) {
        appContainer.classList.add("ready");
    }
   }

    
    function showApplicationError(message) {
        showApplication();

        const notice = document.createElement("div");
        notice.className = "settings-error-notice";
        notice.setAttribute("role", "alert");
        notice.textContent = message;

        const content = document.querySelector(".settings-content");

        if (content) {
            content.prepend(notice);
        }
    }
   function withTimeout(promise, milliseconds) {
    let timer;

    return Promise.race([
        promise,
        new Promise((resolve, reject) => {
            timer = setTimeout(() => {
                reject(
                    new Error("Profile loading timed out.")
                );
            }, milliseconds);
        })
    ]).finally(() => {
        clearTimeout(timer);
    });
   }

    /* ======================================
       AUTHENTICATED INITIALIZATION
    ====================================== */

    document.addEventListener("lifetrack:ready", (event) => {
        initializeSettings(event.detail);
    });

    if (window.lifeTrackUser) {
        initializeSettings(window.lifeTrackUser);
    }

    async function initializeSettings(user) {
        if (currentUser) return;

        currentUser = user;

        try {
            if (!supabase) {
                throw new Error("The LifeTrack database client is unavailable.");
            }

            currentSubscription = user.subscription || null;

            await withTimeout(loadProfile(), 8000);
            populateSubscription();

            initializeTheme();
            initializeNotificationPreferences();
            initializeNavigation();
            initializeProfileForm();
            initializePhotoUpload();
            initializeAccountDeletion();

            showApplication();
        } catch (error) {
            console.error("LifeTrack settings initialization:", error);
            showApplicationError(
                "Some settings could not be loaded. Refresh the page and try again."
            );
        }
    }

    /* ======================================
       PROFILE
    ====================================== */

    async function loadProfile() {
        const { data, error } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", currentUser.id)
            .maybeSingle();

        if (error) throw error;

        currentProfile = data || {};

        const username =
            currentProfile.username ||
            currentProfile.full_name ||
            currentUser.email?.split("@")[0] ||
            "User";

        $("settings-username").value = currentProfile.username || "";
        $("settings-full-name").value = currentProfile.full_name || "";
        $("settings-email").value = currentUser.email || "";
        $("settings-phone").value = currentProfile.phone || "";

        updateProfileIdentity(username);

        const avatarUrl =
            currentProfile.avatar_url ||
            currentProfile.profile_photo_url ||
            currentProfile.photo_url ||
            "";

        if (avatarUrl) {
            displayProfilePhoto(avatarUrl);
        }
    }

    function updateProfileIdentity(name) {
        const safeName = (name || "User").trim() || "User";
        const initial = safeName.charAt(0).toUpperCase();

        ["sidebar-user-name"].forEach((id) => {
            if ($(id)) $(id).textContent = safeName;
        });

        ["profile-avatar", "topbar-avatar", "settings-avatar"].forEach((id) => {
            const element = $(id);

            if (!element) return;

            if (id === "settings-avatar" && currentProfile.avatar_url) {
                return;
            }

            if (id === "settings-avatar" && currentProfile.profile_photo_url) {
                return;
            }

            if (id === "settings-avatar" && currentProfile.photo_url) {
                return;
            }

            element.textContent = initial;
        });
    }

    function displayProfilePhoto(url) {
        ["settings-avatar", "profile-avatar", "topbar-avatar"].forEach((id) => {
            const element = $(id);

            if (!element) return;

            element.textContent = "";
            element.style.backgroundImage = `url("${url}")`;
            element.style.backgroundSize = "cover";
            element.style.backgroundPosition = "center";
            element.style.backgroundRepeat = "no-repeat";
        });
    }

    function initializeProfileForm() {
        const form = $("profile-settings-form");

        if (!form) return;

        form.addEventListener("submit", async (event) => {
            event.preventDefault();

            const button = $("save-profile-button");
            setButtonBusy(button, true, "Saving...");

            setStatus("profile-save-status", "");

            const profileUpdate = {
                id: currentUser.id,
                username: $("settings-username").value.trim(),
                full_name: $("settings-full-name").value.trim(),
                phone: $("settings-phone").value.trim(),
                updated_at: new Date().toISOString()
            };

            if (!profileUpdate.username) {
                setStatus(
                    "profile-save-status",
                    "Please enter a username.",
                    "error"
                );
                setButtonBusy(button, false);
                return;
            }

            try {
                let result = await supabase
                    .from("profiles")
                    .upsert(profileUpdate, { onConflict: "id" });

                /*
                 * Some older profiles tables may not yet have
                 * phone or updated_at columns. Retry only with
                 * the profile fields already used by LifeTrack.
                 */
                if (
                    result.error &&
                    /phone|updated_at|column/i.test(result.error.message || "")
                ) {
                    result = await supabase
                        .from("profiles")
                        .upsert({
                            id: currentUser.id,
                            username: profileUpdate.username,
                            full_name: profileUpdate.full_name
                        }, { onConflict: "id" });
                }

                if (result.error) throw result.error;

                currentProfile = {
                    ...currentProfile,
                    ...profileUpdate
                };

                updateProfileIdentity(
                    profileUpdate.username ||
                    profileUpdate.full_name
                );

                setStatus(
                    "profile-save-status",
                    "Your profile has been updated.",
                    "success"
                );
            } catch (error) {
                console.error("Profile update error:", error);

                setStatus(
                    "profile-save-status",
                    "Could not save your profile. Check your profiles table permissions and try again.",
                    "error"
                );
            } finally {
                setButtonBusy(button, false);
            }
        });
    }

    /* ======================================
       PROFILE PHOTO
    ====================================== */

    function initializePhotoUpload() {
        const input = $("profile-photo-input");

        if (!input) return;

        input.addEventListener("change", async () => {
            const file = input.files && input.files[0];

            if (!file) return;

            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(file.type)) {
                $("profile-photo-status").textContent =
                    "Choose a JPG, PNG or WEBP image.";
                input.value = "";
                return;
            }

            const maximumSize = 3 * 1024 * 1024;

            if (file.size > maximumSize) {
                $("profile-photo-status").textContent =
                    "The image must be 3 MB or smaller.";
                input.value = "";
                return;
            }

            $("profile-photo-status").textContent = "Uploading photo...";

            try {
                const extension = file.name.split(".").pop().toLowerCase();
                const filePath =
                    `${currentUser.id}/${Date.now()}.${extension}`;

                const { error: uploadError } = await supabase
                    .storage
                    .from("avatars")
                    .upload(filePath, file, {
                        cacheControl: "3600",
                        upsert: true,
                        contentType: file.type
                    });

                if (uploadError) throw uploadError;

                const { data: publicData } = supabase
                    .storage
                    .from("avatars")
                    .getPublicUrl(filePath);

                const photoUrl = publicData?.publicUrl;

                if (!photoUrl) {
                    throw new Error("Could not create a photo URL.");
                }

                const { error: profileError } = await supabase
                    .from("profiles")
                    .upsert({
                        id: currentUser.id,
                        avatar_url: photoUrl
                    }, { onConflict: "id" });

                if (profileError) throw profileError;

                currentProfile.avatar_url = photoUrl;
                displayProfilePhoto(photoUrl);

                $("profile-photo-status").textContent =
                    "Profile photo updated successfully.";
            } catch (error) {
                console.error("Profile photo upload error:", error);

                $("profile-photo-status").textContent =
                    "Photo upload failed. Confirm that the public 'avatars' storage bucket and its user upload policy are configured.";
            } finally {
                input.value = "";
            }
        });
    }

    /* ======================================
       APPEARANCE
    ====================================== */

    function initializeTheme() {
        const savedTheme =
            localStorage.getItem("lifetrack-theme") || "light";

        applyTheme(savedTheme);

        document
            .querySelectorAll(".theme-toggle")
            .forEach((button) => {
                button.addEventListener("click", toggleTheme);
            });

        const darkModeToggle = $("settings-dark-mode");

        if (darkModeToggle) {
            darkModeToggle.checked = savedTheme === "dark";

            darkModeToggle.addEventListener("change", () => {
                applyTheme(
                    darkModeToggle.checked ? "dark" : "light"
                );
            });
        }
    }

    function applyTheme(theme) {
        const dark = theme === "dark";

        document.body.classList.toggle("dark-theme", dark);

        localStorage.setItem(
            "lifetrack-theme",
            dark ? "dark" : "light"
        );

        document
            .querySelectorAll(".theme-icon")
            .forEach((icon) => {
                icon.textContent = dark ? "☀" : "◐";
            });

        const toggle = $("settings-dark-mode");

        if (toggle) {
            toggle.checked = dark;
        }

        const themeMeta = document.querySelector(
            'meta[name="theme-color"]'
        );

        if (themeMeta) {
            themeMeta.setAttribute(
                "content",
                dark ? "#101827" : "#F5F7FB"
            );
        }
    }

    function toggleTheme() {
        const dark =
            document.body.classList.contains("dark-theme");

        applyTheme(dark ? "light" : "dark");
    }

    /* ======================================
       NOTIFICATION PREFERENCES
       Stored locally until a dedicated
       user_preferences table is available.
    ====================================== */

    function initializeNotificationPreferences() {
        const saved = JSON.parse(
            localStorage.getItem(
                `lifetrack-settings-${currentUser.id}`
            ) || "{}"
        );

        const inApp = $("settings-inapp-notifications");
        const reminders = $("settings-reminders");

        if (inApp) {
            inApp.checked = saved.inAppNotifications !== false;
            inApp.addEventListener("change", saveNotificationPreferences);
        }

        if (reminders) {
            reminders.checked = saved.goalReminders !== false;
            reminders.addEventListener("change", saveNotificationPreferences);
        }
    }

    function saveNotificationPreferences() {
        const preferences = {
            inAppNotifications:
                $("settings-inapp-notifications")?.checked ?? true,
            goalReminders:
                $("settings-reminders")?.checked ?? true
        };

        localStorage.setItem(
            `lifetrack-settings-${currentUser.id}`,
            JSON.stringify(preferences)
        );

        setStatus(
            "notification-settings-status",
            "Notification preferences saved on this device.",
            "success"
        );
    }

    /* ======================================
       SUBSCRIPTION DETAILS
    ====================================== */

    function populateSubscription() {
        const subscription = currentSubscription || {};
        const plan = subscription.plan || currentUser.plan || "Unknown";
        const status = subscription.status || "Active";
        const expiry = subscription.ends_at || subscription.endsAt;

        const formattedExpiry = expiry
            ? new Date(expiry).toLocaleDateString("en-KE", {
                day: "numeric",
                month: "long",
                year: "numeric"
            })
            : "Not specified";

        if ($("settings-current-plan")) {
            $("settings-current-plan").textContent = formatPlan(plan);
        }

        if ($("settings-subscription-status")) {
            $("settings-subscription-status").textContent = status;
        }

        if ($("settings-subscription-expiry")) {
            $("settings-subscription-expiry").textContent = formattedExpiry;
        }

        if ($("sidebar-user-plan")) {
            $("sidebar-user-plan").textContent = formatPlan(plan);
        }

        if ($("subscription-plan")) {
            $("subscription-plan").textContent = formatPlan(plan);
        }

        if ($("subscription-expiry")) {
            $("subscription-expiry").textContent =
                expiry ? `Expires ${formattedExpiry}` : "Active membership";
        }
    }

    function formatPlan(plan) {
        const value = String(plan || "").toLowerCase();

        if (value === "pro" || value === "premium") return "Pro";
        if (value === "advanced") return "Advanced";
        if (value === "standard") return "Standard";

        return plan || "Unknown";
    }

    /* ======================================
       MOBILE NAVIGATION
    ====================================== */

    function initializeNavigation() {
        const menuToggle = $("menu-toggle");
        const sidebar = $("sidebar");
        const overlay = $("sidebar-overlay");

        function closeSidebar() {
            sidebar?.classList.remove("open");
            overlay?.classList.remove("active");
            document.body.style.overflow = "";
        }

        if (menuToggle) {
            menuToggle.addEventListener("click", () => {
                sidebar?.classList.add("open");
                overlay?.classList.add("active");
                document.body.style.overflow = "hidden";
            });
        }

        overlay?.addEventListener("click", closeSidebar);

        document
            .querySelectorAll(".app-navigation .nav-link")
            .forEach((link) => {
                link.addEventListener("click", closeSidebar);
            });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") closeSidebar();
        });
    }

    /* ======================================
       ACCOUNT DELETION REQUEST
       This sends a request only. It does not
       delete the user's authentication record.
    ====================================== */

    function initializeAccountDeletion() {
        const button = $("request-account-deletion");

        if (!button) return;

        button.addEventListener("click", () => {
            const confirmed = window.confirm(
                "This will open an email request to Potter Tech Creation. Your account will not be deleted automatically. Do you want to continue?"
            );

            if (!confirmed) return;

            const subject = encodeURIComponent(
                "LifeTrack account deletion request"
            );

            const body = encodeURIComponent(
                `Hello Potter Tech Creation,\n\nI would like to request deletion of my LifeTrack account and associated personal data.\n\nAccount email: ${currentUser.email || "Not available"}\nUser ID: ${currentUser.id}\n\nPlease advise on the next steps.\n\nThank you.`
            );

            window.location.href =
                `mailto:pottertech4@gmail.com?subject=${subject}&body=${body}`;

            setStatus(
                "privacy-settings-status",
                "Your email application has been opened to prepare the deletion request.",
                "success"
            );
        });
    }

})();
