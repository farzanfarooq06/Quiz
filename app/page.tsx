"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ArrowRight, Trophy, Timer, Zap, ShieldCheck } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.session.user.id).single();
      router.replace(profile?.role === "admin" ? "/admin" : "/student");
    });
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
        if (error) throw error;
        setError("Account created. If email confirmation is enabled, verify your email, then sign in.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
        if (profileError) throw new Error("Your profile is not ready. Ask the administrator to check your account.");
        router.push(profile?.role === "admin" ? "/admin" : "/student");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return <main className="auth-shell">
    <section className="auth-left">
      <div className="brand"><span className="brand-mark">Q</span><span>QUIZ MASTERS</span></div>
      <div className="hero-copy">
        <div className="eyebrow"><span className="live-dot" /> THINK FAST. PLAY SMART.</div>
        <h1>Knowledge is<br/><em>your advantage.</em></h1>
        <p>One room. One clock. A leaderboard decided by what you know — and how quickly you know it.</p>
        <div className="feature-row">
          <div><Trophy size={18}/><span>Live rankings</span></div>
          <div><Timer size={18}/><span>Timed rounds</span></div>
          <div><Zap size={18}/><span>Fast results</span></div>
        </div>
      </div>
      <div className="auth-foot">BUILT FOR THE MOMENT THAT COUNTS <span>© QUIZ MASTERS</span></div>
    </section>
    <section className="auth-right">
      <div className="form-wrap">
        <div className="mobile-brand"><span className="brand-mark">Q</span> QUIZ MASTERS</div>
        <div className="form-kicker">WELCOME TO THE ARENA</div>
        <h2>{mode === "login" ? "Sign in to continue" : "Create your account"}</h2>
        <p className="muted">Use the same gateway for students and the host.</p>
        <div className="tabs">
          <button className={mode === "login" ? "tab active" : "tab"} onClick={() => {setMode("login");setError("");}}>Sign in</button>
          <button className={mode === "signup" ? "tab active" : "tab"} onClick={() => {setMode("signup");setError("");}}>Student registration</button>
        </div>
        <form onSubmit={submit} className="auth-form">
          {mode === "signup" && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" required /></label>}
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required /></label>
          <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required /></label>
          <button className="primary-btn" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Enter Quiz Masters" : "Create student account"} <ArrowRight size={17}/></button>
        </form>
        {error && <div className="notice">{error}</div>}
        <div className="secure-note"><ShieldCheck size={15}/> Secure role-based access. Admin accounts are provisioned separately.</div>
      </div>
    </section>
  </main>;
}
