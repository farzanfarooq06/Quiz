"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ArrowLeft, Plus, Save, Trash2, Users, Trophy } from "lucide-react";

type Q = { id?: string; prompt: string; options: string[]; correct_option: number; points: number; position: number };

function toLocalDateTime(value:string) {
  const date=new Date(value);
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

export default function ManageQuiz() {
  const { id } = useParams<{id:string}>();
  const router = useRouter();
  const [quiz,setQuiz] = useState<any>(null);
  const [details,setDetails] = useState({title:"",description:"",starts_at:"",duration_minutes:15});
  const [questions,setQuestions] = useState<Q[]>([]);
  const [results,setResults] = useState<any[]>([]);
  const [msg,setMsg] = useState("");
  const [saving,setSaving] = useState(false);

  useEffect(()=>{ (async()=>{
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){router.replace("/");return;}
    const {data:p}=await supabase.from("profiles").select("role").eq("id",user.id).single();
    if(p?.role!=="admin"){router.replace("/student");return;}
    const {data:q}=await supabase.from("quizzes").select("*").eq("id",id).single();
    setQuiz(q);
    if(q) setDetails({title:q.title,description:q.description||"",starts_at:toLocalDateTime(q.starts_at),duration_minutes:q.duration_minutes});
    const {data:qs}=await supabase.from("questions").select("*").eq("quiz_id",id).order("position"); setQuestions(qs||[]);
    const {data:a}=await supabase.from("attempts").select("*, profiles(full_name,email)").eq("quiz_id",id).order("score",{ascending:false}).order("elapsed_seconds",{ascending:true}); setResults(a||[]);
  })(); },[id,router]);

  function addQuestion(){setQuestions(v=>[...v,{prompt:"",options:["","","",""],correct_option:0,points:1,position:v.length}]);}
  function update(i:number, patch:Partial<Q>){setQuestions(v=>v.map((q,n)=>n===i?{...q,...patch}:q));}
  function updateOption(i:number,j:number,value:string){setQuestions(v=>v.map((q,n)=>n===i?{...q,options:q.options.map((o,k)=>k===j?value:o)}:q));}

  async function saveDetails(e:React.FormEvent){
    e.preventDefault();
    if(quiz.status==="live"||quiz.status==="completed"||results.length>0){
      setMsg("Quiz timing and details are locked once a quiz is live or has submissions.");
      return;
    }
    const {error}=await supabase.from("quizzes").update({
      title:details.title.trim(),
      description:details.description.trim()||null,
      starts_at:new Date(details.starts_at).toISOString(),
      duration_minutes:details.duration_minutes
    }).eq("id",id);
    if(error){setMsg(error.message);return;}
    setQuiz({...quiz,...details,starts_at:new Date(details.starts_at).toISOString()});
    setMsg("Quiz details updated.");
  }

  async function saveQuestions(){
    setSaving(true);setMsg("");
    if(results.length>0){setMsg("Questions are locked after the first submission to preserve the scoring audit trail.");setSaving(false);return;}
    const invalid=questions.find(q=>!q.prompt.trim()||q.options.some(o=>!o.trim()));
    if(invalid){setMsg("Every question needs a prompt and four answer options.");setSaving(false);return;}
    const {error:delError}=await supabase.from("questions").delete().eq("quiz_id",id);
    if(delError){setMsg(delError.message);setSaving(false);return;}
    const {error}=await supabase.from("questions").insert(questions.map((q,i)=>({quiz_id:id,prompt:q.prompt,options:q.options,correct_option:q.correct_option,points:q.points,position:i})));
    setMsg(error?error.message:"Questions saved successfully.");setSaving(false);
  }

  async function setStatus(status:string){
    const {error}=await supabase.from("quizzes").update({status}).eq("id",id);
    if(error){setMsg(error.message);return;}
    setMsg(`Quiz marked ${status}.`);
    setQuiz({...quiz,status});
  }
  if(!quiz)return <main className="loading">Loading quiz workspace…</main>;
  return <main className="manage-page">
    <header className="manage-top"><button className="outline-btn" onClick={()=>router.push("/admin")}><ArrowLeft size={16}/> Dashboard</button><span className={`status ${quiz.status}`}>{quiz.status}</span></header>
    <div className="manage-title"><div className="form-kicker">QUIZ BUILDER</div><h1>{quiz.title}</h1><p className="muted">{new Date(quiz.starts_at).toLocaleString()} · {quiz.duration_minutes} minutes</p></div>
    <section className="panel" style={{marginBottom:20}}>
      <div className="section-head"><div><h2>Quiz details</h2><p className="muted">Edit the title, description, schedule and duration.</p></div></div>
      <form className="auth-form" onSubmit={saveDetails}>
        <label>Quiz title<input value={details.title} onChange={e=>setDetails(v=>({...v,title:e.target.value}))} required /></label>
        <label>Description<textarea value={details.description} onChange={e=>setDetails(v=>({...v,description:e.target.value}))}/></label>
        <label>Start date and time<input type="datetime-local" value={details.starts_at} onChange={e=>setDetails(v=>({...v,starts_at:e.target.value}))} required /></label>
        <label>Duration in minutes<input type="number" min="1" max="240" value={details.duration_minutes} onChange={e=>setDetails(v=>({...v,duration_minutes:Number(e.target.value)}))} required /></label>
        <button className="primary-btn" type="submit">Save quiz details</button>
      </form>
    </section>
    <div className="manage-grid"><section className="panel"><div className="section-head"><div><h2>Questions</h2><p className="muted">Add four options and select the correct answer.</p></div><button className="outline-btn" onClick={addQuestion}><Plus size={16}/> Add question</button></div>
      {questions.map((q,i)=><div className="question-editor" key={i}><div className="question-head"><b>QUESTION {String(i+1).padStart(2,"0")}</b><button className="icon-btn danger" onClick={()=>setQuestions(v=>v.filter((_,n)=>n!==i))}><Trash2 size={16}/></button></div><textarea value={q.prompt} onChange={e=>update(i,{prompt:e.target.value})} placeholder="Write your question…"/><div className="options-grid">{q.options.map((o,j)=><label className="option-edit" key={j}><span>{String.fromCharCode(65+j)}</span><input value={o} onChange={e=>updateOption(i,j,e.target.value)} placeholder={`Option ${j+1}`}/><input aria-label={`Mark option ${j+1} correct`} type="radio" name={`correct-${i}`} checked={q.correct_option===j} onChange={()=>update(i,{correct_option:j})}/></label>)}</div><div className="points-line"><label>Points <input type="number" min="1" max="100" value={q.points} onChange={e=>update(i,{points:Number(e.target.value)})}/></label><span>Choose the radio button beside the correct option.</span></div></div>)}
      <button className="primary-btn" onClick={saveQuestions} disabled={saving}><Save size={17}/>{saving?"Saving…":"Save all questions"}</button>
      <div className="status-actions"><button className="outline-btn" onClick={()=>setStatus("scheduled")}>Set scheduled</button><button className="primary-btn compact" onClick={()=>setStatus("live")}>Go live now</button><button className="outline-btn" onClick={()=>setStatus("completed")}>End quiz</button></div>
      {msg&&<div className="notice">{msg}</div>}
    </section><aside className="panel results-panel"><div className="section-head"><div><h2>Leaderboard</h2><p className="muted">Completed attempts, highest score first.</p></div><Trophy/></div>{results.length===0?<div className="empty-small">No submissions yet.</div>:results.map((r,i)=><div className="result-row" key={r.id}><span className="rank">{i+1}</span><div><b>{r.profiles?.full_name||"Student"}</b><small>{r.profiles?.email}</small></div><strong>{r.score} pts</strong><small>{r.elapsed_seconds??"—"}s</small></div>)}</aside></div>
  </main>;
}
