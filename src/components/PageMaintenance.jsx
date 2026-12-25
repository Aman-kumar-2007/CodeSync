import { Wrench, Clock3, RefreshCw, ArrowLeft } from "lucide-react";
import { useSiteControls } from "../lib/SiteControls";
import { pageStatus,canMountPage,previewActive } from "../lib/pageMaintenance";
export function PageMaintenanceNotice({page,status,ready=true,onBack,onRefresh}){
 const eta=status?.eta&&Number.isFinite(Date.parse(status.eta))?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(status.eta))+" IST":null;
 const past=eta&&Date.parse(status.eta)<=Date.now();
 return <section className="mx-auto max-w-xl px-4 py-10 sm:py-20" aria-live="polite">
  <div className="rounded-2xl border border-border bg-card p-5 sm:p-9 text-center text-foreground space-y-5">
   <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Wrench size={30}/></div>
   <div><h1 className="text-xl sm:text-2xl font-bold break-words">{ready?page+" is under maintenance":"Checking page availability"}</h1><p className="mt-3 text-sm sm:text-base text-muted-foreground whitespace-pre-wrap break-words">{ready?(status?.message||"We’re making improvements. Please check back soon."):"Waiting for CodeSync’s latest page status. Please try again if it takes too long."}</p></div>
   {ready&&<><p className="text-sm text-muted-foreground">Your saved progress and data are safe. Other available pages can still be used.</p>{eta&&<div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border p-3 text-sm"><Clock3 size={17}/><span>{past?"Previous estimate (awaiting update)":"Estimated recovery"}: <b>{eta}</b></span></div>}</>}
   <div className="flex flex-wrap justify-center gap-2">
    {onBack&&<button type="button" onClick={onBack} className="flex items-center gap-2 rounded-xl border border-border px-4 py-2"><ArrowLeft size={16}/> Back to available page</button>}
    <button type="button" onClick={onRefresh} className="flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2"><RefreshCw size={16}/> Check again</button>
   </div>
   <p className="text-xs text-muted-foreground">Status checks automatically every 15 seconds.</p>
  </div>
 </section>;
}
export default function PageMaintenance({page,children,onBack}){
 const flags=useSiteControls();
 if(canMountPage(flags,page))return <>{previewActive(flags,page)&&<div role="status" className="bg-primary/10 px-4 py-2 text-center text-xs font-semibold text-primary">Maintenance preview — authorized testing access</div>}{children}</>;
 return <PageMaintenanceNotice page={page} ready={flags.pageStatusReady} status={pageStatus(flags,page)} onBack={onBack} onRefresh={flags.refreshPageStatus}/>;
}
