import {useCallback,useEffect,useRef,useState,isValidElement} from "react";
import {Bot,Plus,MessageSquare,Trash2,PanelLeft,ArrowUp,Square,Code2,Brain,Route,ChartNoAxesCombined,Copy,Check,AlertCircle,RefreshCw,ShieldCheck} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import CodeSyncLoader from "../components/CodeSyncLoader";
import {listChats,history,deleteChat,streamChat} from "./api";
import "./mentor.css";

const ideas=[
 {icon:Code2,title:"Debug my code",desc:"Find and understand a bug",prompt:"Help me debug my code. Ask me for the code and expected behavior."},
 {icon:Brain,title:"Practice an interview",desc:"One question at a time",prompt:"Act as my coding interviewer. Ask one DSA question at a time, give hints and review my answer."},
 {icon:ChartNoAxesCombined,title:"Analyze my progress",desc:"Find areas to improve",prompt:"Based on my available coding and revision summary, what should I focus on next?"},
 {icon:Route,title:"Plan my learning",desc:"Make a realistic study plan",prompt:"Help me plan my next week of coding practice and revision using my learning roadmap if available."}
];
const extract=node=>typeof node==="string"||typeof node==="number"?String(node):Array.isArray(node)?node.map(extract).join(""):isValidElement(node)?extract(node.props.children):"";
function Code({children}){
 const [copied,setCopied]=useState(false);const timer=useRef(null);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 async function copy(){try{await navigator.clipboard.writeText(extract(children));setCopied(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),1600)}catch{setCopied(false)}}
 const lang=isValidElement(children)?(children.props.className||"").match(/language-([\w+-]+)/)?.[1]:null;
 return <div className="mentor-code"><div><span>{lang||"Code"}</span><button type="button" onClick={copy} aria-label="Copy code">{copied?<Check size={14}/>:<Copy size={14}/>} {copied?"Copied":"Copy"}</button></div><pre>{children}</pre></div>
}
const markdownComponents={pre:Code,a:({children})=><span>{children}</span>,img:({alt})=><span>{alt||"Image omitted"}</span>};
function Answer({text}){return <div className="mentor-markdown"><ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={markdownComponents}>{text}</ReactMarkdown></div>}
const initial={enabled:false,conversations:[],used:0,limit:0,calls:0,callLimit:0};
export default function Mentor(){
 const [state,setState]=useState(null),[selected,setSelected]=useState(null),[turns,setTurns]=useState([]),[draft,setDraft]=useState(""),[personalize,setPersonalize]=useState(false),[busy,setBusy]=useState(false),[loadingHistory,setLoadingHistory]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState(""),[historyOpen,setHistoryOpen]=useState(false),[deleteTarget,setDeleteTarget]=useState(null);
 const active=useRef(true),request=useRef(null),generation=useRef(0),scroll=useRef(null),follow=useRef(true),input=useRef(null);
 const refresh=useCallback(async()=>{try{const data=await listChats();if(active.current)setState(data)}catch(e){if(active.current)setError(e.message)}},[]);
 useEffect(()=>{active.current=true;refresh();return()=>{active.current=false;generation.current++;request.current?.abort()}},[refresh]);
 useEffect(()=>{if(follow.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[turns,status]);
 async function choose(id){
  if(busy||loadingHistory)return;
  const token=++generation.current;setSelected(id);setTurns([]);setDraft("");setError("");setHistoryOpen(false);follow.current=true;
  if(!id)return;
  setLoadingHistory(true);
  try{const data=await history(id);if(active.current&&generation.current===token)setTurns(data.turns||[])}catch(e){if(active.current&&generation.current===token)setError(e.message)}finally{if(active.current&&generation.current===token)setLoadingHistory(false)}
 }
 async function send(e){
  e?.preventDefault();const message=draft.trim();if(!message||busy||loadingHistory||!state?.enabled||state.used>=state.limit||state.calls>=state.callLimit)return;
  const controller=new AbortController(),id=crypto.randomUUID(),token=++generation.current;
  request.current=controller;setBusy(true);setError("");setStatus("Preparing your reply…");setDraft("");follow.current=true;
  setTurns(t=>[...t,{id,user_text:message,reply:"",status:"pending"}]);
  let conversation=selected,started=false,completed=false;
  const current=()=>active.current&&generation.current===token;
  try{
   await streamChat({request_id:id,conversation_id:selected,message,personalize},controller.signal,f=>{
    if(!current())return;
    if(f.type==="start"){started=true;conversation=f.conversation;setSelected(conversation);setState(s=>({...s,used:f.used,limit:f.limit}));setTurns(t=>t.map(x=>x.id===id?{...x,serverId:f.turn}:x))}
    if(f.type==="delta"){setStatus("");setTurns(t=>t.map(x=>x.id===id?{...x,reply:x.reply+f.delta}:x))}
    if(f.type==="status")setStatus(f.message);
    if(f.type==="done"){completed=true;setTurns(t=>t.map(x=>x.id===id?{...x,status:"complete"}:x))}
   });
  }catch(err){
   if(current()){
    const messageText=controller.signal.aborted?"Generation stopped. Refresh your chat to check its saved status.":err.name==="TimeoutError"?"Request timed out. Refresh your chat before retrying.":err.message;
    setError(messageText);setTurns(t=>started?t.map(x=>x.id===id?{...x,status:"failed"}:x):t.filter(x=>x.id!==id));
    if(!started)setDraft(message);
   }
  }finally{
   if(current()){setBusy(false);setStatus("");request.current=null;refresh();if(completed&&conversation){try{const data=await history(conversation);if(current())setTurns(data.turns)}catch{}}}
  }
 }
 async function remove(){
  const id=deleteTarget?.id;if(!id)return;
  try{await deleteChat(id);if(selected===id){setSelected(null);setTurns([]);setDraft("")}setDeleteTarget(null);refresh()}catch(e){setError(e.message);setDeleteTarget(null)}
 }
 if(!state&&!error)return <CodeSyncLoader label="Loading AI Mentor"/>;
 if(!state)return <section className="mentor-unavailable"><AlertCircle/><h2>Could not open AI Mentor</h2><p role="alert">{error}</p><button onClick={refresh}><RefreshCw size={16}/> Retry</button></section>;
 const data=state||initial,disabled=busy||loadingHistory||!data.enabled||data.used>=data.limit||data.calls>=data.callLimit;
 const title=data.conversations.find(c=>c.id===selected)?.title||"New conversation";
 return <div className="mentor-page">
  <div className="mentor-shell">
   <aside className={"mentor-history "+(historyOpen?"mentor-history-open":"")} aria-label="Conversation history">
    <div className="mentor-sidebar-heading"><div className="mentor-brand"><Bot size={20}/><b>AI Mentor</b></div><button className="mentor-icon mentor-mobile" onClick={()=>setHistoryOpen(false)} aria-label="Close history"><PanelLeft size={18}/></button></div>
    <button className="mentor-new" onClick={()=>choose(null)} disabled={busy||loadingHistory}><Plus size={18}/> New chat</button>
    <div className="mentor-history-label">Your conversations</div>
    <div className="mentor-history-list">{!data.conversations.length&&<p>No conversations yet.</p>}{data.conversations.map(c=><div key={c.id} className={"mentor-history-row "+(selected===c.id?"selected":"")}><button onClick={()=>choose(c.id)} disabled={busy||loadingHistory} title={c.title}><MessageSquare size={16}/><span>{c.title}</span></button><button aria-label={"Delete "+c.title} className="mentor-icon" disabled={busy||loadingHistory} onClick={()=>setDeleteTarget(c)}><Trash2 size={15}/></button></div>)}</div>
    <div className="mentor-usage"><div><strong>{data.used}/{data.limit}</strong> messages today</div><div className="mentor-meter"><span style={{width:(data.limit?Math.min(100,data.used/data.limit*100):0)+"%"}}/></div><small>{data.calls}/{data.callLimit} provider calls · Resets midnight IST</small><button onClick={refresh}><RefreshCw size={14}/> Refresh limits</button></div>
   </aside>
   <section className="mentor-chat">
    <header className="mentor-chat-top"><button className="mentor-mobile mentor-icon" aria-label="Open conversations" onClick={()=>setHistoryOpen(s=>!s)}><PanelLeft size={20}/></button><div><h2>{title}</h2><p>Personal coding mentor</p></div><button className="mentor-icon" disabled={busy||loadingHistory} aria-label="Refresh conversation" onClick={()=>selected?choose(selected):refresh()}><RefreshCw size={18}/></button></header>
    <div ref={scroll} onScroll={e=>{const el=e.currentTarget;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<100}} className="mentor-messages" aria-live="off">
     {loadingHistory?<div className="mentor-empty"><CodeSyncLoader label="Loading conversation"/></div>:!turns.length?<div className="mentor-empty"><div className="mentor-emblem"><Bot size={34}/></div><h1>What are we learning today?</h1><p>Get help with coding, concepts, interviews and your next learning step.</p><div className="mentor-ideas">{ideas.map(({icon:Icon,title,desc,prompt})=><button key={title} disabled={disabled} onClick={()=>{setDraft(prompt);input.current?.focus()}}><Icon size={22}/><b>{title}</b><span>{desc}</span></button>)}</div></div>:turns.map(t=><article key={t.id} className="mentor-turn"><div className="mentor-user"><span>You</span><p>{t.user_text}</p></div><div className="mentor-assistant"><div className="mentor-avatar"><Bot size={18}/></div><div className="mentor-reply"><b>CodeSync AI</b>{t.reply?<Answer text={t.reply}/>:t.status==="pending"?<p className="mentor-loading">Thinking…</p>:<p className="mentor-muted">No saved reply.</p>}{t.status==="failed"&&<p className="mentor-failed">Reply incomplete — not saved as a completed answer.</p>}{t.status==="pending"&&!busy&&<p className="mentor-muted">Generation is running. Refresh to check.</p>}</div></div></article>)}
    </div>
    <div className="mentor-compose">
     {!data.enabled&&<div className="mentor-alert"><AlertCircle size={17}/> AI Mentor is paused. You can still view or delete conversations.</div>}
     {data.enabled&&(data.used>=data.limit||data.calls>=data.callLimit)&&<div className="mentor-alert"><AlertCircle size={17}/> Daily AI Mentor limit reached. Try again tomorrow (IST).</div>}
     {error&&<div role="alert" className="mentor-alert"><AlertCircle size={17}/><span>{error}</span></div>}
     {status&&<p role="status" className="mentor-muted">{status}</p>}
     <form className="mentor-input" onSubmit={send}><textarea ref={input} aria-label="Message AI Mentor" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={6000} rows={3} placeholder="Ask a coding question or paste your code…" disabled={disabled} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send()}}}/><div className="mentor-input-actions"><label><input type="checkbox" checked={personalize} onChange={e=>setPersonalize(e.target.checked)} disabled={busy}/> Include my learning summary</label><span className="mentor-count">{draft.length}/6000</span>{busy?<button type="button" className="mentor-send" onClick={()=>request.current?.abort()} aria-label="Stop generation"><Square size={19}/></button>:<button type="submit" className="mentor-send" disabled={disabled||!draft.trim()} aria-label="Send message"><ArrowUp size={21}/></button>}</div></form>
     <p className="mentor-privacy"><ShieldCheck size={13}/> Chats are saved to your account and sent to Gemini. If enabled, verified platform stats, revision topics and roadmap progress are included. Do not paste secrets or personal data. AI can make mistakes.</p>
    </div>
   </section>
  </div>
  {deleteTarget&&<div className="mentor-dialog-backdrop"><section role="dialog" aria-modal="true" aria-label="Delete conversation" className="mentor-dialog"><h2>Delete this conversation?</h2><p>This permanently deletes its messages. Your daily usage will not reset.</p><div><button onClick={()=>setDeleteTarget(null)}>Cancel</button><button className="mentor-delete" onClick={remove}>Delete</button></div></section></div>}
 </div>
}
