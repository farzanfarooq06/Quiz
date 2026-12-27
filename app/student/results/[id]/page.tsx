"use client";
import { useEffect,useState } from "react";
import { useParams,useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Trophy,ArrowRight } from "lucide-react";

type LeaderboardEntry = {
  position: number;
  full_name: string;
  score: number;
  elapsed_seconds: number | null;
  student_id: string;
};

export default function Results(){
  const {id}=useParams<{id:string}>();
  const router=useRouter();
  const [result,setResult]=useState<any>(null);
  const [leaderboard,setLeaderboard]=useState<LeaderboardEntry[]>([]);
  const [userId,setUserId]=useState("");

  useEffect(()=>{
    (async()=>{
      const {data:{user}}=await supabase.auth.getUser();
      if(!user){router.replace("/");return;}
      setUserId(user.id);
      const {data,error}=await supabase.from("attempts").select("*,quizzes(title)").eq("id",id).single();
      if(error||!data){router.replace("/student");return;}
      setResult(data);
      const {data:rows}=await supabase.rpc("get_quiz_leaderboard",{p_quiz_id:data.quiz_id});
      setLeaderboard((rows||[]) as LeaderboardEntry[]);
    })();
  },[id,router]);

  const myRank=leaderboard.find(entry=>entry.student_id===userId)?.position;

  return <main className="result-shell"><div className="result-card">
    <div className="result-medal"><Trophy size={34}/></div>
    <div className="form-kicker">ROUND COMPLETE</div><h1>Quiz submitted.</h1>
    <p className="muted">{result?.quizzes?.title||"Your result"}</p>
    <div className="result-score"><strong>{result?.score??"—"}</strong><span>POINTS</span></div>
    <div className="result-detail"><span>Time taken</span><b>{result?.elapsed_seconds??"—"} seconds</b></div>
    {myRank && <div className="result-detail"><span>Leaderboard position</span><b>#{myRank}</b></div>}
    {leaderboard.length>0 && <section style={{textAlign:"left",margin:"22px 0"}}>
      <h2 style={{fontSize:16,marginBottom:10}}>Leaderboard</h2>
      {leaderboard.slice(0,5).map(entry=><div className="result-detail" key={entry.student_id}>
        <span>#{entry.position} · {entry.full_name}</span><b>{entry.score} pts</b>
      </div>)}
    </section>}
    <p className="muted small">Your score is recorded by the server.</p>
    <button className="primary-btn" onClick={()=>router.push("/student")}>Back to arena <ArrowRight size={17}/></button>
  </div></main>;
}
