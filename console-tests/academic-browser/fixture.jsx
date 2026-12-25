import React,{StrictMode} from "react"
import {createRoot} from "react-dom/client"
import {BrowserRouter,MemoryRouter,Routes,Route} from "react-router"
import "../../src/index.css"
import {supabase} from "../../src/lib/supabase"
import {SiteControlsProvider} from "../../src/lib/SiteControls"
import App from "../../src/App"
import ProfileSetup from "../../src/components/ProfileSetup"
import StudentProfile from "../../src/components/StudentProfile"
import PublicStudentProfile from "../../src/components/PublicStudentProfile"
import Leaderboard from "../../src/components/Leaderboard"
const params=new URLSearchParams(location.search), mode=params.get("mode"), legacy=mode==="legacy"
document.documentElement.dataset.theme=params.get("theme")||"light"
const uid="10000000-0000-4000-8000-000000000001"
const user={id:uid,email:"student@example.test",user_metadata:{full_name:"Test Student"}}
const session={user,access_token:"fixture"}
let profile={userId:uid,name:"Test Student",username:"test_student",college:"Example University",degree:"B.Tech",branch:"Computer Science",academicYear:2,graduationYear:2028,bio:"Learning DSA",avatar:null}
let completed=legacy, academic=legacy?null:mode==="onboard"?null:profile.academicYear
const callbacks=new Set();window.calls=[];window.emit=(event)=>{for(const cb of callbacks)cb(event,session)}
supabase.auth.getSession=async()=>({data:{session}})
supabase.auth.getUser=async()=>({data:{user}})
supabase.auth.updateUser=async()=>{window.calls.push("password");window.emit("USER_UPDATED");return {data:{user}}}
supabase.auth.onAuthStateChange=cb=>{callbacks.add(cb);queueMicrotask(()=>{if(callbacks.has(cb))cb("INITIAL_SESSION",session)});return {data:{subscription:{unsubscribe:()=>callbacks.delete(cb)}}}}
const chain=value=>({abortSignal(){return this},eq(){return this},select(){return this},single(){return Promise.resolve({data:value})},maybeSingle(){return Promise.resolve({data:value})},then(resolve){return Promise.resolve({data:value}).then(resolve)}})
supabase.from=name=>chain(name==="users"?{profile_setup_completed:completed}:name==="student_profiles"?(academic||legacy?{full_name:profile.name,college:academic?profile.college:null,degree:academic?profile.degree:null,branch:profile.branch,academic_year:academic,graduation_year:academic?2028:null,bio:academic?profile.bio:null}:null):[])
supabase.rpc=(op,args)=>{window.calls.push(op);if(op==="cs_my_login_role")return chain("student");if(op==="cs_site_controls")return chain({maintenance:false,registration:true,leaderboard:true,public_profiles:true,smart_revision:true,achievements:false,notifications:false,feedback:false,pageMaintenance:{}});if(op==="cs_complete_academic_setup"){if(window.failSetupOnce){window.failSetupOnce=false;return Promise.resolve({error:{code:"23505"}})}completed=true;academic=args.p_details.academicYear;profile={...profile,...args.p_details};window.lastSetup=args;return chain({username:args.p_username})}return chain({})}
const data=()=>({profile,ranking:{rank:1,score:99,solved:10},streak:{current:1,max:5},platforms:{},social:{},topics:[],contests:0,activity:[],featuredBadges:[]})
const orig=window.fetch
window.fetch=async(url,options={})=>{
 let str=String(url);if(!str.includes("/api/"))return orig(url,options)
 if(str.includes("/api/profile/me")&&options.method==="PUT"){const v=JSON.parse(options.body);window.lastEdit=v;profile={...profile,...v.academics,name:v.fullName,username:v.username||profile.username};return Response.json({success:true,data:data()})}
 if(str.includes("/api/profile/me"))return Response.json({success:true,data:data()})
 if(str.includes("/api/students/"))return Response.json(data())
 if(str.includes("/api/verification/activity"))return Response.json({success:true,data:[]})
 if(str.includes("/api/leaderboard"))return Response.json({success:true,leaderboard:[{...profile,rank:1,score:99,solved:10,githubContributions:4,maxStreak:5},{userId:"other",name:"First year student",username:"first",academicYear:1,rank:2,score:80,solved:8},{userId:"no-year",name:"Legacy",username:"legacy",academicYear:null,rank:3,score:50,solved:5}]})
 return Response.json({success:true,data:{}})
}
function Screen(){if(mode==="onboard"||mode==="legacy")return <SiteControlsProvider initialUid={uid}><App/></SiteControlsProvider>;if(mode==="edit")return <StudentProfile/>;if(mode==="public")return <Routes><Route path="/student/:username" element={<PublicStudentProfile/>}/></Routes>;if(mode==="leaderboard")return <Leaderboard/>;return <ProfileSetup onComplete={()=>{window.done=true}}/>}
createRoot(document.getElementById("root")).render(<StrictMode>{mode==="public"?<MemoryRouter initialEntries={["/student/test_student"]}><Screen/></MemoryRouter>:<BrowserRouter><Screen/></BrowserRouter>}</StrictMode>)
