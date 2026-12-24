// Run from backend: node scripts/list-roadmap-models.cjs
// Metadata only; no generated content and no API key printed or placed in URLs.
const path=require("node:path");
require("dotenv").config({path:path.join(__dirname,"../.env"),quiet:true});
const {modelChain}=require("../src/roadmap/ai");
async function main(){
 const key=process.env.GEMINI_API_KEY;
 if(!key)throw Error("Set GEMINI_API_KEY in backend/.env or your shell.");
 const found=new Set();
 let pageToken="";
 for(let page=0;page<10;page++){
   const url=new URL("https://generativelanguage.googleapis.com/v1beta/models");
   url.searchParams.set("pageSize","100");
   if(pageToken)url.searchParams.set("pageToken",pageToken);
   const response=await fetch(url,{headers:{"x-goog-api-key":key},redirect:"error",signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error("Gemini list models HTTP "+response.status);
   const data=await response.json();
   for(const m of data.models||[]){
     const name=typeof m.name==="string"?m.name.replace(/^models\//,""):"";
     if(/^gemini-[a-z0-9.-]{2,75}$/.test(name)&&m.supportedGenerationMethods?.includes("generateContent")&&m.outputTokenLimit>=12000)found.add(name);
   }
   pageToken=data.nextPageToken;
   if(!pageToken)break;
 }
 if(pageToken)throw Error("Model listing incomplete; do not select fallback from partial results.");
 console.log("Generation-capable model candidates (verify text JSON support, pricing and capacity before configuring):");
 for(const name of [...found].sort())console.log(name);
 const chain=modelChain();
 if(!chain.length){console.log("Configure GEMINI_MODEL and optionally GEMINI_FALLBACK_MODELS (max two IDs).");return}
 const missing=chain.filter(name=>!found.has(name));
 if(missing.length){console.error("Configured model(s) not confirmed by metadata:",missing.join(", "));process.exitCode=1}
 else console.log("Configured model IDs found. This is a metadata check, not a live generation or quota test.");
}
main().catch(error=>{console.error(error?.message?.startsWith("Gemini list models HTTP ")||error?.message?.startsWith("Set GEMINI_API_KEY")||error?.message?.startsWith("Model listing incomplete")?error.message:"Could not list Gemini models. Check your connection and configuration.");process.exitCode=1});
