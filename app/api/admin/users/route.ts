import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role,active")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.role !== "admin" || !profile.active) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim();
    const fullName = String(body.full_name || "").trim();
    const password = String(body.password || "");

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !username || !fullName) {
      return NextResponse.json(
        { error: "Enter a valid email, username, and full name." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must contain at least 8 characters." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Server setup is missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY." },
        { status: 500 }
      );
    }

    const adminClient = createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Create a confirmed account directly. This does not send an invitation or confirmation email.
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, username },
    });

    if (createError || !created.user) {
      return NextResponse.json(
        { error: createError?.message || "Could not create staff account." },
        { status: 400 }
      );
    }

    // Use a narrowly scoped SECURITY DEFINER RPC for profile creation.
    // The database function is executable only by service_role and validates the
    // requested profile values; no broad authenticated INSERT grant is needed.
    const { error: insertError } = await adminClient.rpc("create_staff_profile", {
      p_user_id: created.user.id,
      p_username: username,
      p_full_name: fullName,
    });

    if (insertError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      console.error("Staff profile insert failed:", {
        code: insertError.code,
        message: insertError.message,
        details: insertError.details,
        hint: insertError.hint,
      });
      return NextResponse.json(
        { error: `Staff account could not be completed because the profile could not be created: ${insertError.message}. Apply supabase/create_staff_profile_function.sql and verify the service-role key is configured.` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Staff account created. Give the staff member their login email and password securely.",
      login: { email, username },
    });
  } catch (error) {
    console.error("Staff account creation failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unexpected server error." },
      { status: 500 }
    );
  }
}
