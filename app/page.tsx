import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import Dashboard from "@/components/Dashboard";

export default async function Home() {
  const supabase = await createClient();

  // Check authenticated user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    console.error("CRM AUTHENTICATION ERROR:", authError);
  }

  if (!user) {
    redirect("/login");
  }

  // Fetch the user's CRM profile
  const {
    data: profile,
    error: profileError,
  } = await supabase
    .from("profiles")
    .select("username,role,full_name")
    .eq("id", user.id)
    .single();

  // Print detailed profile lookup errors in Terminal
  if (profileError) {
    console.error("CRM PROFILE LOOKUP ERROR:", {
      code: profileError.code,
      message: profileError.message,
      details: profileError.details,
      hint: profileError.hint,
      userId: user.id,
    });
  }

  // Show configuration warning if profile is missing
  if (!profile) {
    return (
      <main className="shell">
        <div className="notice">
          Your account is not configured yet. Ask an administrator
          to activate your staff profile.
        </div>
      </main>
    );
  }

  // Calculate today's date
  const today = new Date();

  const start = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  ).toISOString();

  // Dashboard statistics
  const { count: assigned } = await supabase
    .from("students")
    .select("*", { count: "exact", head: true })
    .eq("assigned_to", user.id);

  const { count: totalCalls } = await supabase
    .from("call_logs")
    .select("*", { count: "exact", head: true })
    .eq("staff_id", user.id);

  const { count: todayCalls } = await supabase
    .from("call_logs")
    .select("*", { count: "exact", head: true })
    .eq("staff_id", user.id)
    .gte("created_at", start);

  const { count: interested } = await supabase
    .from("students")
    .select("*", { count: "exact", head: true })
    .eq("assigned_to", user.id)
    .eq("status", "green");

  // Fetch assigned students
  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select(
      "id,full_name,phone,email,roll_number,college_name,assigned_to,status,student_level,intended_course,remarks,updated_at"
    )
    .eq("assigned_to", user.id)
    .order("updated_at", { ascending: false })
    .limit(250);

  if (studentsError) {
    console.error("CRM STUDENTS QUERY ERROR:", studentsError);
  }

  // Fetch recent call logs
  const { data: logs, error: logsError } = await supabase
    .from("call_logs")
    .select("id,created_at,status,remarks,student:students(full_name)")
    .eq("staff_id", user.id)
    .order("created_at", { ascending: false })
    .limit(8);

  if (logsError) {
    console.error("CRM CALL LOGS QUERY ERROR:", logsError);
  }

  const { data: datasetRecords, error: datasetRecordsError } = await supabase
    .from("dataset_records")
    .select("id,dataset_id,row_data,assigned_to,updated_at")
    .order("updated_at", { ascending: false })
    .limit(1000);
  if (datasetRecordsError) console.error("CRM DATASET RECORDS QUERY ERROR:", datasetRecordsError);
  const { data: datasets, error: datasetsError } = await supabase
    .from("datasets")
    .select("id,name,columns")
    .order("created_at", { ascending: false });
  if (datasetsError) console.error("CRM DATASETS QUERY ERROR:", datasetsError);
  const datasetViews = (datasets || []).map((dataset: any) => ({
    ...dataset,
    records: (datasetRecords || []).filter((record: any) => record.dataset_id === dataset.id),
  }));

  // Render dashboard
  return (
    <Dashboard
      profile={profile}
      isAdmin={profile.role === "admin"}
      stats={{
        assigned: assigned || 0,
        totalCalls: totalCalls || 0,
        todayCalls: todayCalls || 0,
        interested: interested || 0,
      }}
      students={students || []}
      recentLogs={logs || []}
      datasets={datasetViews}
    />
  );
}
