LIFETRACK PRO TRAVEL DESK

Files: travel.html, travel.css, travel.js.
Place these files in the LifeTrack repository root. The page loads the existing supabase.js and auth-guard.js before its own JavaScript.

Supabase migration pro_travel_planner_module has been applied to project kbehyxxpikalahqfrawr.
Tables created: travel_trips, travel_itinerary_items, travel_bookings, travel_expenses, travel_packing_items, travel_documents.
RLS is enabled. Policies require authenticated ownership plus a currently active Pro/Premium subscription. Child records must reference a trip owned by the same user.

Add this link inside the dashboard sidebar Life Areas section:
<a class="nav-link" href="travel.html"><span class="nav-icon">⌖</span><span>Travel & planning</span><em class="nav-live">PRO</em></a>

This module stores document references/URLs only; it does not upload passport scans. External tools open separately. Live prices, opening hours, availability, weather, and immigration decisions are not fetched or guaranteed by this page; verify them with providers and authorities.
Never expose the Supabase service-role key in frontend code.
