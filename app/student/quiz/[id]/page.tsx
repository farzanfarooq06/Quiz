"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Clock3, Flag, ChevronRight } from "lucide-react";

export default function TakeQuiz(){
  const {id}=useParams<{id:string}>();const router=useRouter();
  const [quiz,setQuiz]=useState<any>(null);const [questions,setQuestions]=useState<any[]>([]);
  const [answers,setAnswers]=useState<Record<string,number>>({});const [index,setIndex]=useState(0);
  const [started,setStarted]=useState(0);const [remaining,setRemaining]=useState(0);const [profile,setProfile]=useState<any>(null);
  const [busy,setBusy]=useState(false);const [msg,setMsg]=useState("");
  useEffect(()=>{(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user){router.replace("/");return;}
    const {data:p}=await supabase.from("profiles").select("*").eq("id",user.id).single();setProfile(p);
    const {data:q,error:quizError}=await supabase.from("quizzes").select("*").eq("id",id).single();
    if(quizError||!q){setMsg("Quiz not found or unavailable.");return;}
    setQuiz(q);
    const {data:serverStartedAt,error:startError}=await supabase.rpc("start_quiz_attempt",{p_quiz_id:id});
    if(startError){setMsg(startError.message);return;}
    const {data:qs,error:questionsError}=await supabase.from("student_questions").select("id,quiz_id,prompt,options,points,position").eq("quiz_id",id).order("position");
    if(questionsError){setMsg("Unable to load quiz questions.");return;}
    setQuestions(qs||[]);
    const startTime=new Date(serverStartedAt).getTime();
    setStarted(startTime);
    const deadline=startTime+(q.duration_minutes||1)*60*1000;
    setRemaining(Math.max(0,Math.ceil((deadline-Date.now())/1000)));
  })();},[id,router]);
  useEffect(()=>{if(!started||remaining<=0)return;const t=setInterval(()=>setRemaining(v=>Math.max(0,v-1)),1000);return()=>clearInterval(t);},[started,remaining>0]);
  useEffect(()=>{if(started&&remaining===0&&!busy&&questions.length)submit();},[remaining,started]);
  const current=questions[index];
  const timeLabel=useMemo(()=>`${String(Math.floor(remaining/60)).padStart(2,"0")}:${String(remaining%60).padStart(2,"0")}`,[remaining]);

  async function submit(){if(busy)return;setBusy(true);const rows=questions.map(q=>{const selected=answers[q.id];return {question_id:q.id,selected_option:selected??-1,is_correct:false,points_awarded:0};});
    // Correct answers are scored by a database function so answer keys never need to be sent to the browser.
    const {data,error}=await supabase.rpc("submit_quiz_attempt",{p_quiz_id:id,p_answers:rows,p_elapsed_seconds:Math.max(0,Math.floor((Date.now()-started)/1000))});
    if(error){setMsg(error.message);setBusy(false);return;}router.replace(`/student/results/${data}`);
  }
  if(!quiz)return <main className="loading">{msg||"Loading your quiz…"}</main>;
  if(msg)return <main className="loading">{msg}<button className="outline-btn" onClick={()=>router.push("/student")}>Back to dashboard</button></main>;
  if(!questions.length)return <main className="loading">The host has not added any questions yet.</main>;
  return <main className="take-shell"><header className="take-header"><div className="brand"><span className="brand-mark">Q</span><span>QUIZ MASTERS</span></div><div className="timer"><Clock3 size={17}/><span>{timeLabel}</span></div></header>
    <div className="take-progress"><div><span>QUESTION {index+1} OF {questions.length}</span><b>{Math.round(((index+1)/questions.length)*100)}%</b></div><div className="progress-track"><i style={{width:`${((index+1)/questions.length)*100}%`}}/></div></div>
    <section className="question-card"><div className="question-top"><span>QUESTION {String(index+1).padStart(2,"0")}</span><span>{current.points} POINTS</span></div><h1>{current.prompt}</h1><div className="answer-options">{current.options.map((o:string,j:number)=><button key={j} className={answers[current.id]===j?"answer-option chosen":"answer-option"} onClick={()=>setAnswers(a=>({...a,[current.id]:j}))}><span>{String.fromCharCode(65+j)}</span>{o}<i/></button>)}</div>
    <div className="question-actions"><span>{Object.keys(answers).length} of {questions.length} answered</span>{index<questions.length-1?<button className="primary-btn compact" onClick={()=>setIndex(i=>i+1)}>Next question <ChevronRight size={16}/></button>:<button className="primary-btn compact" onClick={submit} disabled={busy}>{busy?"Submitting…":"Submit quiz"} <Flag size={16}/></button>}</div></section>
    <div className="question-nav">{questions.map((q,i)=><button key={q.id} className={`${i===index?"current":""} ${answers[q.id]!==undefined?"answered":""}`} onClick={()=>setIndex(i)}>{i+1}</button>)}</div>
  </main>;
}
