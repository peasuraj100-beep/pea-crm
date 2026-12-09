 "use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function Login(){
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [msg,setMsg]=useState(""); const [busy,setBusy]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setMsg("");const {error}=await createClient().auth.signInWithPassword({email,password});setBusy(false);if(error)setMsg(error.message);else location.href="/";}
 return <main className="login card"><div className="brand">◈ Call Team CRM</div><p className="muted">Private workspace for authorized staff.</p><form onSubmit={submit}><label>Email</label><input className="field" type="email" required value={email} onChange={e=>setEmail(e.target.value)} style={{margin:"7px 0 16px"}}/><label>Password</label><input className="field" type="password" required value={password} onChange={e=>setPassword(e.target.value)} style={{margin:"7px 0 16px"}}/><button className="btn" disabled={busy} style={{width:"100%"}}>{busy?"Signing in…":"Sign in"}</button></form>{msg&&<p style={{color:"#b42318"}}>{msg}</p>}<p className="muted" style={{fontSize:12,marginTop:22}}>Staff accounts are invitation-only. Contact your administrator for access.</p></main>;
}