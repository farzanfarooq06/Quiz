"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Plus, LogOut, Trophy, Users, Clock3, CalendarDays, BarChart3, Radio, ChevronRight, ArrowRight } from "lucide-react";
import type { Quiz, Profile } from "@/lib/types";

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<Profile | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [counts, setCounts] = useState({ students: 0, attempts: 0 });
  const [students, setStudents] = useState<Profile[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [starts, setStarts] = useState("");
  const [duration, setDuration] = useState(15);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { router.replace("/"); return; }
    const { data: p } = await supabase.from("profiles").select("*").eq("id", auth.user.id).single();
    if (!p || p.role !== "admin") { router.replace("/student"); return; }
    setUser(p);
    const { data } = await supabase.from("quizzes").select("*").order("starts_at", { ascending: false });
    setQuizzes(data || []);
    const { data: studentRows, count: studentCount } = await supabase.from("profiles").select("*", {count:"exact"}).eq("role","student").order("full_name");
    setStudents((studentRows || []) as Profile[]);
    const { count: attempts } = await supabase.from("attempts").select("*", {count:"exact",head:true});
    setCounts({ students: studentCount || 0, attempts: attempts || 0 });
  }
  useEffect(() => { load(); }, []);

  async function createQuiz(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const { data, error } = await supabase.from("quizzes").insert({
      title, description, starts_at: new Date(starts).toISOString(), duration_minutes: duration, status: "scheduled", created_by: user?.id
    }).select().single();
    if (error) setMessage(error.message);
    else { setMessage("Quiz scheduled."); setShowCreate(false); setTitle(""); setDescription(""); setStarts(""); await load(); }
    setBusy(false);
  }

  async function signOut() { await supabase.auth.signOut(); router.replace("/"); }

  return <main className="dashboard">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">Q</span><span>QUIZ MASTERS</span></div>
      <div className="side-label">WORKSPACE</div>
      <div className="side-link selected"><BarChart3 size={17}/> Overview</div>
      <div className="side-link"><CalendarDays size={17}/> Quiz management</div>
      <div className="side-link"><Trophy size={17}/> Leaderboards</div>
      <div className="side-bottom"><div className="avatar">{user?.full_name?.[0] || "A"}</div><div className="profile-mini"><b>{user?.full_name || "Administrator"}</b><span>Host / Admin</span></div><button className="icon-btn" onClick={signOut}><LogOut size={17}/></button></div>
    </aside>
    <section className="dash-main">
      <header className="dash-header"><div><div className="form-kicker">ADMIN CONSOLE</div><h1>Overview</h1><p className="muted">Manage your quizzes and track the competition.</p></div><button className="primary-btn compact" onClick={()=>setShowCreate(true)}><Plus size={17}/> Create quiz</button></header>
      <div className="stat-grid">
        <div className="stat-card"><span className="stat-icon"><CalendarDays/></span><span className="stat-label">TOTAL QUIZZES</span><strong>{quizzes.length}</strong><small>Created in this workspace</small></div>
        <div className="stat-card"><span className="stat-icon"><Users/></span><span className="stat-label">STUDENTS</span><strong>{counts.students}</strong><small>Registered participants</small></div>
        <div className="stat-card"><span className="stat-icon"><Trophy/></span><span className="stat-label">ATTEMPTS</span><strong>{counts.attempts}</strong><small>Submitted quiz attempts</small></div>
      </div>
      <div className="section-head"><div><h2>Your quizzes</h2><p className="muted">Schedule, prepare and review each competition.</p></div><span className="count-pill">{quizzes.length} TOTAL</span></div>
      {message && <div className="notice">{message}</div>}
      <div className="section-head" style={{marginTop:36}}><div><h2>Registered students</h2><p className="muted">Student accounts and their registered names.</p></div><span className="count-pill">{students.length} STUDENTS</span></div>
      <div className="panel" style={{marginBottom:30}}>
        {students.length===0 ? <div className="empty-small">No student accounts registered yet.</div> : students.map(student=><div className="result-row" key={student.id}><span className="avatar">{student.full_name?.[0]||"S"}</span><div><b>{student.full_name}</b><small>{student.email}</small></div></div>)}
      </div>
      <div className="quiz-list">
        {quizzes.length === 0 && <div className="empty-state"><div className="empty-icon"><Radio/></div><h3>Your first quiz starts here</h3><p>Create a quiz, add questions and schedule its start time.</p><button className="outline-btn" onClick={()=>setShowCreate(true)}>Create your first quiz</button></div>}
        {quizzes.map(q=><article className="quiz-row" key={q.id}><div className="quiz-symbol"><Trophy/></div><div className="quiz-info"><h3>{q.title}</h3><p>{q.description || "No description added"}</p><div className="quiz-meta"><span><CalendarDays size={14}/>{new Date(q.starts_at).toLocaleString()}</span><span><Clock3 size={14}/>{q.duration_minutes} min</span></div></div><span className={`status ${q.status}`}>{q.status}</span><button className="row-action" onClick={()=>router.push(`/admin/quiz/${q.id}`)}>Manage <ChevronRight size={16}/></button></article>)}
      </div>
    </section>
    {showCreate && <div className="modal-backdrop"><div className="modal"><div className="modal-head"><div><div className="form-kicker">NEW COMPETITION</div><h2>Create a quiz</h2></div><button className="icon-btn" onClick={()=>setShowCreate(false)}>×</button></div><form onSubmit={createQuiz} className="auth-form"><label>Quiz title<input value={title} onChange={e=>setTitle(e.target.value)} required placeholder="e.g. General Knowledge Challenge"/></label><label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="A short introduction for participants"/></label><label>Start date & time<input type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)} required/></label><label>Duration (minutes)<input type="number" min={1} max={240} value={duration} onChange={e=>setDuration(Number(e.target.value))} required/></label><button className="primary-btn" disabled={busy}>{busy?"Scheduling...":"Schedule quiz"} <ArrowRight size={17}/></button></form></div></div>}
  </main>;
}
