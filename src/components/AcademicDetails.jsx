import {GraduationCap, Building2, CalendarDays, BookOpen} from "lucide-react"

export const years=[1,2,3,4,5,6]
export const yearLabel=value=>years.includes(Number(value))?({1:"1st year",2:"2nd year",3:"3rd year",4:"4th year",5:"5th year",6:"6th year"})[Number(value)]:"Not set"
export function academicForm(profile={}){
 return {college:profile.college||"",degree:profile.degree||"",branch:profile.branch||"",academicYear:profile.academicYear??"",graduationYear:profile.graduationYear??"",bio:profile.bio||""}
}
export function academicPayload(form){
 const text=(value,max)=>typeof value==="string"&&value.trim().length>=1&&value.trim().length<=max
 if(!text(form.college,160)||!text(form.degree,100)||!text(form.branch,120))throw Error("Enter your institution, degree and branch.")
 if(!years.includes(Number(form.academicYear))||!/^\d{4}$/.test(String(form.graduationYear))||Number(form.graduationYear)<2000||Number(form.graduationYear)>2100)throw Error("Select your current year and enter a valid graduation year (2000–2100).")
 if(typeof form.bio!=="string"||form.bio.length>300)throw Error("Bio must be 300 characters or fewer.")
 return {college:form.college.trim(),degree:form.degree.trim(),branch:form.branch.trim(),academicYear:Number(form.academicYear),graduationYear:Number(form.graduationYear),bio:form.bio.trim()}
}
const field="w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
const label="grid min-w-0 gap-1.5 text-xs font-semibold text-foreground"
export function AcademicFields({value,onChange,disabled=false}){
 const input=(name,caption,placeholder,max,wide=false)=><label className={label+(wide?" col-span-2":"")}>{caption}<input required disabled={disabled} name={name} value={value[name]??""} onChange={onChange} maxLength={max} placeholder={placeholder} className={field}/></label>
 return <div className="grid grid-cols-2 gap-3">
   {input("college","College / university / school","e.g. PW IOI",160,true)}
   {input("degree","Degree / program","e.g. B.Tech",100)}
   {input("branch","Branch / major","e.g. Computer Science",120)}
   <label className={label}>Current year<select name="academicYear" required disabled={disabled} value={value.academicYear??""} onChange={onChange} className={field}><option value="">Select year</option>{years.map(y=><option key={y} value={y}>{yearLabel(y)}</option>)}</select></label>
   <label className={label}>Graduation year<input required name="graduationYear" inputMode="numeric" type="number" min="2000" max="2100" step="1" disabled={disabled} value={value.graduationYear??""} onChange={onChange} placeholder="2028" className={field}/></label>
   <label className={label+" col-span-2"}><span className="flex justify-between">Bio <span className="font-medium text-muted-foreground">Optional · {value.bio?.length||0}/300</span></span><textarea rows={2} name="bio" maxLength={300} disabled={disabled} value={value.bio||""} onChange={onChange} placeholder="What are you learning or building?" className={field+" resize-y"}/></label>
   <p className="text-xs leading-relaxed text-muted-foreground col-span-2">Academic details and bio can appear on your public CodeSync profile. Current year appears on the leaderboard. Your email stays private.</p>
 </div>
}
export function AcademicSummary({profile}){
 const info=[[Building2,profile.college],[GraduationCap,[profile.degree,profile.branch].filter(Boolean).join(" · ")],[BookOpen,profile.academicYear?yearLabel(profile.academicYear):null],[CalendarDays,profile.graduationYear?"Class of "+profile.graduationYear:null]].filter(([,text])=>text)
 if(!info.length&&!profile.bio)return null
 return <div className="mt-3 max-w-2xl space-y-3">
 {info.length>0&&<p className="text-xs font-semibold text-muted-foreground">Academic details · self-reported</p>}
 {info.length>0&&<div className="flex flex-wrap gap-2">{info.map(([Icon,text],i)=><span key={i} className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-border bg-card/80 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground"><Icon size={14} className="shrink-0 text-primary"/><span className="break-words min-w-0">{text}</span></span>)}</div>}
 {profile.bio&&<p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/80">{profile.bio}</p>}
 </div>
}
