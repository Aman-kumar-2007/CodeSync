export const labels={dsa:"DSA",cp:"Competitive Programming",frontend:"Frontend",backend:"Backend",fullstack:"Full Stack",custom:"Custom"};
export const milestones={
 "ten-topics":{title:"Knowledge Builder",description:"Complete 10 different guided learning topics."},
 "seven-days":{title:"Learning Habit",description:"Complete guided topics on 7 different days."},
 "track-complete":{title:"Roadmap Finisher",description:"Complete every topic in a guided roadmap."},
};
export const statuses={todo:"Not started",doing:"In progress",done:"Completed"};
export function summarize(plan,today,weekStart){
 const completed=plan.steps.filter(s=>s.status==="done").length;
 const daily=plan.steps.filter(s=>s.completed_on===today).length;
 const weekly=plan.steps.filter(s=>s.completed_on>=weekStart&&s.completed_on<=today).length;
 const remaining=plan.steps.reduce((n,s)=>n+(s.status==="done"?0:s.minutes),0);
 const days=Math.ceil((plan.steps.length-completed)/Math.min(plan.daily_goal,plan.weekly_goal/7));
 const finish=new Date(Date.parse(today+"T00:00:00Z")+Math.max(0,days-1)*86400000).toISOString().slice(0,10);
 return {completed,daily,weekly,remaining,percent:Math.round(100*completed/plan.steps.length),days,finish};
}
export function nextTopic(plan,evidence){
 const open=plan.steps.filter(s=>s.status!=="done");if(!open.length)return null;
 const active=open.find(s=>s.status==="doing");
 if(active)return {step:active,reason:"Continue your topic in progress."};
 const weak=open.find(s=>s.phase===open[0].phase&&s.tags.some(t=>evidence?.weak?.includes(t.toLowerCase().trim())));
 return weak?{step:weak,reason:"A weak topic in your Smart Revision history matches this stage."}:{step:open[0],reason:"Next unfinished topic in your learning path."};
}
export const humanDate=d=>d?new Date(d+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}):"No deadline";
export const workload=m=>m<60?m+" min":Math.round(m/6)/10+" hr";
