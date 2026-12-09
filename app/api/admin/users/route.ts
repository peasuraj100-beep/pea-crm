import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role,active").eq("id", user.id).single();
    if (profileError || profile?.role !== "admin" || !profile.active) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim();
    const fullName = String(body.full_name || "").trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !username || !fullName) {
      return NextResponse.json({ error: "Enter a valid email, username, and full name." }, { status: 400 });
    }
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Server setup is missing SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 });
    }

    const adminClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName, username }
    });
    if (inviteError || !invited.user) {
      return NextResponse.json({ error: inviteError?.message || "Could not invite user." }, { status: 400 });
    }

    const { error: insertError } = await adminClient.from("profiles").insert({
      id: invited.user.id, username, full_name: fullName, role: "staff", active: true
    });
    if (insertError) {
      await adminClient.auth.admin.deleteUser(invited.user.id);
      return NextResponse.json({ error: insertError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: "Staff invitation sent. The user can finish account setup from the email invitation." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unexpected server error." }, { status: 500 });
  }
}
