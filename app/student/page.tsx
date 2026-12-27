"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { LogOut, Clock3, Trophy, CalendarDays, ArrowRight } from "lucide-react";

export default function StudentPage(){
  const router=useRouter(); const [profile,setProfile]=useState<any>(null); const [quizzes,setQuizzes]=useState<any[]>([]);
  async function load(){const {data:{user}}=await supabase.auth.getUser();if(!user){router.replace("/");return;}
    const {data:p}=await supabase.from("profiles").select("*").eq("id",user.id).single();if(!p){router.replace("/");return;}if(p.role==="admin"){router.replace("/admin");return;}setProfile(p);
    const {data}=await supabase.from("quizzes").select("*").in("status",["scheduled","live","completed"]).order("starts_at");setQuizzes(data||[]);
  }
  useEffect(()=>{load();const t=setInterval(load,10000);return()=>clearInterval(t);},[]);
  async function signOut(){await supabase.auth.signOut();router.replace("/");}
  const now=Date.now();
  return <main className="student-shell"><header className="student-header"><div className="brand"><span className="brand-mark">Q</span><span>QUIZ MASTERS</span></div><div className="student-user"><div className="avatar">{profile?.full_name?.[0]||"S"}</div><div><b>{profile?.full_name||"Student"}</b><small>COMPETITOR</small></div><button className="icon-btn" onClick={signOut}><LogOut size={17}/></button></div></header>
    <section className="student-hero"><div><div className="eyebrow"><span className="live-dot"/> YOUR NEXT CHALLENGE AWAITS</div><h1>Ready to make<br/><em>your mark?</em></h1><p>Join a live round, beat the clock and climb the leaderboard.</p></div><div className="hero-score"><Trophy size={27}/><span>PLAY WITH PURPOSE</span><b>Think. Answer. Win.</b></div></section>
    <div className="section-head"><div><h2>Quiz arena</h2><p className="muted">Upcoming and live competitions appear here.</p></div><span className="count-pill">{quizzes.length} AVAILABLE</span></div>
    <div className="student-quizzes">{quizzes.map(q=>{const start=new Date(q.starts_at).getTime();const live=q.status==="live"||(q.status==="scheduled"&&start<=now);return <article className="student-quiz" key={q.id}><div className="quiz-symbol"><Trophy/></div><div className="quiz-info"><span className={`status ${live?"live":q.status}`}>{live?"LIVE NOW":q.status}</span><h3>{q.title}</h3><p>{q.description||"A timed competitive quiz. Be ready when the host starts."}</p><div className="quiz-meta"><span><CalendarDays size={14}/>{new Date(q.starts_at).toLocaleString()}</span><span><Clock3 size={14}/>{q.duration_minutes} min</span></div></div><button className="primary-btn compact" disabled={!live} onClick={()=>router.push(`/student/quiz/${q.id}`)}>{live?"Join quiz":"Waiting for start"} <ArrowRight size={16}/></button></article>})}</div>
  </main>;
}
