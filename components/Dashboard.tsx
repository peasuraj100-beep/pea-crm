 "use client";
import { useMemo,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as XLSX from "xlsx";
type Student={id:string;full_name:string|null;phone:string|null;email:string|null;roll_number:string|null;college_name:string|null;assigned_to:string|null;status:string|null;student_level:string|null;intended_course:string|null;remarks:string|null;updated_at:string};
const statuses=[["red","Not interested"],["yellow","May be interested"],["green","Interested"],["black","Completely not interested"],["cnr","CNR"]];
export default function Dashboard({profile,isAdmin,stats,students:initial,recentLogs,datasets=[]}:{profile:any;isAdmin:boolean;stats:any;students:Student[];recentLogs:any[];datasets?:any[]}){
 const [students,setStudents]=useState(initial); const [search,setSearch]=useState(""); const [selected,setSelected]=useState<Student|null>(null); const [saving,setSaving]=useState(false); const [msg,setMsg]=useState(""); const [creatingUser,setCreatingUser]=useState(false); const [userMsg,setUserMsg]=useState("");
 const supabase=createClient();
 const filtered=useMemo(()=>students.filter(s=>[s.full_name,s.phone,s.email,s.roll_number,s.college_name].join(" ").toLowerCase().includes(search.toLowerCase())),[students,search]);
 async function saveCall(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!selected)return;setSaving(true);setMsg("");const f=new FormData(e.currentTarget);const status=String(f.get("status"));const remarks=String(f.get("remarks")||"");const level=String(f.get("level")||"");const course=String(f.get("course")||"");
 const {error}=await supabase.from("students").update({status,remarks,student_level:level||null,intended_course:course||null,updated_at:new Date().toISOString()}).eq("id",selected.id);
 if(!error){const {error:logError}=await supabase.from("call_logs").insert({student_id:selected.id,staff_id:(await supabase.auth.getUser()).data.user?.id,status,remarks,student_level:level||null,intended_course:course||null});if(logError)setMsg("Student updated, but call history failed: "+logError.message);else setMsg("Call update saved.");setStudents(prev=>prev.map(s=>s.id===selected.id?{...s,status,remarks,student_level:level,intended_course:course,updated_at:new Date().toISOString()}:s));setSelected(null);}else setMsg(error.message);setSaving(false);
 }
 async function signOut(){await supabase.auth.signOut();location.href="/login";}
 async function exportAll(){const {data,error}=await supabase.from("students").select("*").order("created_at");if(error){setMsg(error.message);return;}const ws=XLSX.utils.json_to_sheet(data||[]);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Students");XLSX.writeFile(wb,"call-team-export.xlsx");}
 async function importExcel(file:File){
  setMsg("Reading workbook…");
  try {
   const wb=XLSX.read(await file.arrayBuffer(),{cellDates:true});
   const sheet=wb.Sheets[wb.SheetNames[0]];
   if(!sheet){setMsg("The workbook has no readable worksheet.");return;}
   const matrix=XLSX.utils.sheet_to_json<any[]>(sheet,{header:1,defval:"",raw:false});
   if(matrix.length<2){setMsg("No data rows found. The first worksheet needs a header row and at least one data row.");return;}
   const rawHeaders=matrix[0].map((v:any,i:number)=>String(v??"").trim()||`Column ${i+1}`);
   const seen=new Map<string,number>();
   const headers=rawHeaders.map((h:string)=>{const n=(seen.get(h)||0)+1;seen.set(h,n);return n===1?h:`${h} (${n})`;});
   const rows=matrix.slice(1).filter((r:any[])=>r.some(v=>String(v??"").trim()!==""));
   if(!rows.length){setMsg("The worksheet contains a header row but no non-empty data rows.");return;}
   const assignedIndex=headers.findIndex(h=>["assigned","assigned to","assigned_to","username","staff username"].includes(h.toLowerCase()));
   const {data:staff,error:staffError}=await supabase.from("profiles").select("id,username");
   if(staffError){setMsg("Could not load staff usernames: "+staffError.message);return;}
   const lookup=new Map((staff||[]).map(x=>[String(x.username).toLowerCase(),x.id]));
   const {data:dataset,error:datasetError}=await supabase.from("datasets").insert({name:file.name.replace(/\.(xlsx|xls)$/i,""),source_filename:file.name,columns:headers,created_by:(await supabase.auth.getUser()).data.user?.id}).select("id").single();
   if(datasetError||!dataset){setMsg("Could not create dataset: "+(datasetError?.message||"Unknown database error")+". Run supabase/file_datasets.sql in Supabase first.");return;}
   const payload=rows.map((row:any[])=>{
    const rowData:Record<string,any>={};
    headers.forEach((header:string,i:number)=>{rowData[header]=row[i]??"";});
    const username=assignedIndex>=0?String(row[assignedIndex]??"").trim().toLowerCase():"";
    return {dataset_id:dataset.id,row_data:rowData,assigned_to:lookup.get(username)||null};
   });
   let inserted=0;
   for(let i=0;i<payload.length;i+=200){
    const batch=payload.slice(i,i+200);
    const {error}=await supabase.from("dataset_records").insert(batch);
    if(error){await supabase.from("datasets").delete().eq("id",dataset.id);setMsg(`Upload failed at row ${i+1}: ${error.message}. The incomplete dataset was rolled back.`);return;}
    inserted+=batch.length;
   }
   setMsg(`Uploaded "${file.name}" successfully: ${inserted} rows and ${headers.length} columns. Every non-empty row was retained.`);
   location.reload();
  } catch(error){setMsg("Could not read this Excel file: "+(error instanceof Error?error.message:"Unknown error"));}
 }
 async function createStaff(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const formElement=e.currentTarget;setCreatingUser(true);setUserMsg("");
  const form=new FormData(formElement);
  const response=await fetch("/api/admin/users",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:form.get("email"),username:form.get("username"),full_name:form.get("full_name")})});
  const result=await response.json();setUserMsg(response.ok?result.message:(result.error||"Could not create staff user."));
  setCreatingUser(false);if(response.ok)formElement.reset();
 }
 async function reassign(id:string,username:string){const {data}=await supabase.from("profiles").select("id").eq("username",username).single();if(!data){setMsg("Username not found.");return;}const {error}=await supabase.from("students").update({assigned_to:data.id}).eq("id",id);setMsg(error?"Reassignment failed: "+error.message:"Record reassigned.");if(!error)location.reload();}
 return <main className="shell" onCopy={e=>e.preventDefault()} onContextMenu={e=>e.preventDefault()}><header className="top"><div><div className="brand">◈ Call Team CRM</div><div className="muted" style={{fontSize:13}}>{isAdmin?"Administrator workspace":"Staff workspace"} · {profile.full_name||profile.username}</div></div><button className="btn secondary" onClick={signOut}>Sign out</button></header>
 <div className="layout"><aside className="side"><a className="navitem active" href="/">Overview</a><button type="button" className="navitem" onClick={()=>document.getElementById("records")?.scrollIntoView({behavior:"smooth",block:"start"})}>Call records</button>{isAdmin&&<button type="button" className="navitem" onClick={()=>document.getElementById("admin")?.scrollIntoView({behavior:"smooth",block:"start"})}>Admin tools</button>}<div className="notice" style={{marginTop:18}}>Private staff data. Access is limited by your account permissions.</div></aside>
 <section><div className="grid">{[["Assigned students",stats.assigned],["Calls made",stats.totalCalls],["Calls today",stats.todayCalls],["Interested",stats.interested]].map(([label,value])=><div className="card" key={String(label)}><div className="muted" style={{fontSize:13}}>{label}</div><div className="stat">{value}</div></div>)}</div>
 {isAdmin&&<div id="admin" className="card" style={{marginTop:18}}><h3 style={{marginTop:0}}>Admin tools</h3><p className="muted" style={{fontSize:13}}>Upload student data. The Excel “Assigned” column is matched to staff usernames. Records with unknown usernames remain unassigned.</p><div className="actions"><label className="btn" style={{display:"inline-block"}}>Upload XLSX<input type="file" accept=".xlsx,.xls" hidden onChange={e=>{if(e.target.files?.[0])void importExcel(e.target.files[0]);e.currentTarget.value="";}}/></label><button className="btn secondary" onClick={exportAll}>Export legacy student list</button></div><div className="admin-subpanel"><h4>Create staff account</h4><p className="muted" style={{fontSize:13}}>Send an invitation email and create the staff profile without opening Supabase.</p><form className="user-form" onSubmit={createStaff}><input className="field" name="full_name" placeholder="Full name" required/><input className="field" name="username" placeholder="Username" required/><input className="field" name="email" type="email" placeholder="Email address" required/><button className="btn" disabled={creatingUser}>{creatingUser?"Sending invitation…":"Create staff user"}</button></form>{userMsg&&<p className="form-message">{userMsg}</p>}</div></div>}
 {msg&&<p className="muted">{msg}</p>}
 <div className="toolbar" style={{marginTop:28}}><div style={{fontWeight:700,marginRight:"auto"}}>Uploaded workbooks <span className="muted">({datasets.length})</span></div></div>{datasets.length?datasets.map((dataset:any)=><div className="card" key={dataset.id} style={{marginBottom:14}}><div style={{fontWeight:700}}>{dataset.name}</div><div className="muted" style={{fontSize:12,margin:"4px 0 12px"}}>{dataset.records?.length||0} visible records · {dataset.columns?.length||0} columns</div><div className="tablewrap"><table style={{minWidth:650}}><thead><tr>{(dataset.columns||[]).slice(0,7).map((col:string)=><th key={col}>{col}</th>)}<th>Assigned staff</th></tr></thead><tbody>{(dataset.records||[]).map((record:any)=><tr key={record.id}>{(dataset.columns||[]).slice(0,7).map((col:string)=><td key={col}>{String(record.row_data?.[col]??"—")}</td>)}<td>{record.assigned_to===profile.id?"You":(record.assigned_to?"Assigned":"Unassigned")}</td></tr>)}</tbody></table>{!dataset.records?.length&&<p className="muted" style={{padding:14}}>No records are assigned to your account in this workbook.</p>}</div></div>):<p className="muted">No uploaded workbooks yet.</p>}<div id="records" className="toolbar"><div style={{fontWeight:700,marginRight:"auto"}}>Student call records <span className="muted">({filtered.length})</span></div><input className="field" style={{maxWidth:280}} placeholder="Search name, phone, college…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <div className="tablewrap"><table><thead><tr><th>Student</th><th>Phone</th><th>College</th><th>Status</th><th>Student type</th><th>Last update</th><th>Action</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td><b>{s.full_name||"—"}</b><div className="muted">{s.roll_number}</div></td><td>{s.phone||"—"}</td><td>{s.college_name||"—"}</td><td>{s.status?<span className={"pill "+s.status}>{statuses.find(x=>x[0]===s.status)?.[1]||s.status}</span>:"—"}</td><td>{[s.student_level,s.intended_course].filter(Boolean).join(" · ")||"—"}</td><td>{s.updated_at?new Date(s.updated_at).toLocaleDateString():"—"}</td><td><button className="btn secondary" onClick={()=>setSelected(s)}>Update call</button></td></tr>)}</tbody></table>{filtered.length===0&&<p className="muted" style={{padding:20}}>No assigned records found.</p>}</div>
 {selected&&<div className="card" style={{marginTop:18}}><div style={{display:"flex",justifyContent:"space-between"}}><h3 style={{marginTop:0}}>Update call · {selected.full_name}</h3><button className="btn secondary" onClick={()=>setSelected(null)}>Close</button></div><form onSubmit={saveCall}><label>Call status</label><select className="field" name="status" defaultValue={selected.status||"cnr"} style={{margin:"6px 0 14px"}}>{statuses.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select><label>Student level</label><select className="field" name="level" defaultValue={selected.student_level||""} style={{margin:"6px 0 14px"}}><option value="">Select</option>{["Class 11","Class 12","Dropper"].map(x=><option key={x}>{x}</option>)}</select><label>Intended course</label><select className="field" name="course" defaultValue={selected.intended_course||""} style={{margin:"6px 0 14px"}}><option value="">Select</option>{["Medical","Engineering","CSIT","Other"].map(x=><option key={x}>{x}</option>)}</select><label>Remarks</label><textarea className="field" name="remarks" rows={3} defaultValue={selected.remarks||""} style={{margin:"6px 0 14px"}}/><button className="btn" disabled={saving}>{saving?"Saving…":"Save call update"}</button></form></div>}
 <div className="card" style={{marginTop:18}}><h3 style={{marginTop:0}}>Recent call activity</h3>{recentLogs.length?recentLogs.map((l:any)=><div key={l.id} style={{padding:"9px 0",borderBottom:"1px solid #edf0f4",fontSize:13}}><b>{l.student?.full_name||"Student"}</b> · {l.status} <span className="muted">· {new Date(l.created_at).toLocaleString()}</span><div className="muted">{l.remarks}</div></div>):<p className="muted">No call activity yet.</p>}</div>
 </section></div><p className="muted" style={{fontSize:11,marginTop:22}}>Screen capture cannot be fully prevented in a web browser. Copy and context-menu restrictions are deterrents only; enforce data access with Supabase RLS.</p></main>;
}