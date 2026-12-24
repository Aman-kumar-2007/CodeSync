// External links are derived from platform-provided metadata or exact, maintained reference URLs.
// No AI-provided URLs are fetched (prevents SSRF, invented links, and arbitrary redirects).
const docs=[
 ["mdn","MDN Web development guide","https://developer.mozilla.org/en-US/docs/Learn_web_development",["frontend","fullstack"],"Documentation"],
 ["react","React official learning guide","https://react.dev/learn",["frontend","fullstack"],"Tutorial"],
 ["js","JavaScript guide","https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",["frontend","backend","fullstack"],"Documentation"],
 ["node","Node.js learning guide","https://nodejs.org/en/learn",["backend","fullstack"],"Tutorial"],
 ["express","Express routing guide","https://expressjs.com/en/guide/routing.html",["backend","fullstack"],"Documentation"],
 ["postgres","PostgreSQL tutorial","https://www.postgresql.org/docs/current/tutorial.html",["backend","fullstack"],"Tutorial"],
 ["java","Java learning resources","https://dev.java/learn/",["backend","custom"],"Tutorial"],
 ["spring","Spring guides","https://spring.io/guides",["backend","fullstack","custom"],"Tutorial"],
 ["python","Python tutorial","https://docs.python.org/3/tutorial/",["backend","custom"],"Tutorial"],
 ["git","Pro Git book","https://git-scm.com/book/en/v2",["frontend","backend","fullstack","custom"],"Article"],
 ["ds","Open Data Structures","https://opendatastructures.org/",["dsa","cp"],"Article"],
 ["cp","CP Algorithms","https://cp-algorithms.com/",["dsa","cp"],"Article"],
 ["usaco","USACO Guide","https://usaco.guide/",["dsa","cp"],"Tutorial"],
 ["cpp","C++ reference","https://en.cppreference.com/",["dsa","cp","custom"],"Documentation"],
 ["rust","The Rust Book","https://doc.rust-lang.org/book/",["custom"],"Tutorial"],
 ["sql","PostgreSQL SQL language","https://www.postgresql.org/docs/current/sql.html",["backend","fullstack","custom"],"Documentation"],
 ["css","MDN CSS guide","https://developer.mozilla.org/en-US/docs/Web/CSS",["frontend","fullstack"],"Documentation"],
 ["http","MDN HTTP overview","https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview",["frontend","backend","fullstack"],"Article"]
];
// Specific tutorial/article references checked against public publisher pages.
const topicDocs=[
 ["spring-boot","Spring Boot reference documentation","https://docs.spring.io/spring-boot/reference/",["spring boot","springboot","spring core","spring framework"],"Documentation"],
 ["spring-rest","Building a RESTful Web Service","https://spring.io/guides/gs/rest-service",["spring rest","rest controller","spring boot rest","spring web"],"Tutorial"],
 ["spring-jpa","Accessing Data with JPA","https://spring.io/guides/gs/accessing-data-jpa",["jpa","spring data","hibernate"],"Tutorial"],
 ["spring-security","Spring Security reference","https://docs.spring.io/spring-security/reference/",["spring security"],"Documentation"],
 ["spring-test","Testing the Web Layer","https://spring.io/guides/gs/testing-web",["spring test","spring boot test","mockmvc"],"Tutorial"],
 ["maven","Apache Maven getting started","https://maven.apache.org/guides/getting-started/",["maven"],"Tutorial"],
 ["docker","Docker Get Started","https://docs.docker.com/get-started/",["docker"],"Documentation"],
 ["kubernetes","Kubernetes documentation","https://kubernetes.io/docs/home/",["kubernetes","k8s"],"Documentation"],
 ["html-elements","HTML elements reference","https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements",["html","semantic"],"Documentation"],
 ["html-forms","MDN forms guide","https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms",["forms"],"Tutorial"],
 ["css-flex","CSS flexible box layout","https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_flexible_box_layout",["flexbox"],"Documentation"],
 ["css-grid","CSS grid layout","https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout",["grid"],"Documentation"],
 ["css-media","CSS media queries","https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_media_queries",["responsive"],"Documentation"],
 ["a11y","MDN accessibility","https://developer.mozilla.org/en-US/docs/Web/Accessibility",["accessibility"],"Documentation"],
 ["js-closures","JavaScript closures","https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures",["closures","scope"],"Article"],
 ["js-promises","Using promises","https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises",["async","promises"],"Tutorial"],
 ["fetch","Using the Fetch API","https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch",["fetch","api"],"Tutorial"],
 ["dom","DOM introduction","https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/Introduction",["dom"],"Documentation"],
 ["react-state","React state: a component's memory","https://react.dev/learn/state-a-components-memory",["state","hooks"],"Tutorial"],
 ["react-effects","Synchronizing with effects","https://react.dev/learn/synchronizing-with-effects",["effects","data fetching"],"Tutorial"],
 ["react-context","Passing data deeply with context","https://react.dev/learn/passing-data-deeply-with-context",["context","shared state"],"Tutorial"],
 ["ts","TypeScript handbook","https://www.typescriptlang.org/docs/handbook/intro.html",["typescript"],"Documentation"],
 ["express-errors","Express error handling","https://expressjs.com/en/guide/error-handling.html",["validation","error handling"],"Documentation"],
 ["pg-indexes","PostgreSQL indexes","https://www.postgresql.org/docs/current/indexes.html",["indexes","transactions"],"Documentation"],
 ["owasp-auth","OWASP authorization guidance","https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html",["authorization","authentication","security"],"Documentation"],
 ["dsu","Disjoint set union","https://cp-algorithms.com/data_structures/disjoint_set_union.html",["disjoint set","dsu","union-find"],"Article"],
 ["segment-tree","Segment tree","https://cp-algorithms.com/data_structures/segment_tree.html",["segment tree","range queries"],"Article"],
 ["fenwick","Fenwick tree","https://cp-algorithms.com/data_structures/fenwick.html",["fenwick","range queries"],"Article"],
 ["prefix-function","Prefix function","https://cp-algorithms.com/string/prefix-function.html",["string matching"],"Article"],
 ["modular","Binary exponentiation","https://cp-algorithms.com/algebra/binary-exp.html",["modular","number theory"],"Article"],
 ["binary-search","Binary search — CP Algorithms","https://cp-algorithms.com/num_methods/binary_search.html",["binary search"],"Article"],
 ["bfs","Breadth first search — CP Algorithms","https://cp-algorithms.com/graph/breadth-first-search.html",["graph","bfs","breadth first"],"Article"],
 ["dfs","Depth first search — CP Algorithms","https://cp-algorithms.com/graph/depth-first-search.html",["graph","dfs","depth first"],"Article"],
 ["dp-intro","Introduction to dynamic programming","https://cp-algorithms.com/dynamic_programming/intro-to-dp.html",["dynamic programming","dp"],"Tutorial"],
 ["dijkstra","Dijkstra shortest paths","https://cp-algorithms.com/graph/dijkstra.html",["graph","shortest path","dijkstra"],"Article"],
 ["sieve","Sieve of Eratosthenes","https://cp-algorithms.com/algebra/sieve-of-eratosthenes.html",["number theory","prime","sieve"],"Article"]
];
function references(track,tags,title){
 const words=(title+" "+tags.join(" ")).toLowerCase();
 return [...topicDocs.filter(([,, ,keywords])=>keywords.some(k=>words.includes(k))),...docs.filter(([id,label,url,tracks])=>tracks.includes(track)||words.includes(id)||words.includes(label.split(" ")[0].toLowerCase()))].map(([id,label,url,,kind])=>({id,label,url,kind}));
}
const cfTags={"array":"implementation","arrays":"implementation","hash table":"data structures","binary search":"binary search","sorting":"sortings","tree":"trees","graph":"graphs","dynamic programming":"dp","number theory":"number theory","math":"math","greedy":"greedy","two pointers":"two pointers","string":"strings","strings":"strings","backtracking":"brute force","recursion":"dfs and similar","heap":"data structures","stack":"data structures","queue":"data structures","prefix sum":"implementation","sliding window":"two pointers","dfs":"dfs and similar","bfs":"graphs","bit manipulation":"bitmasks","implementation":"implementation","dp":"dp","graphs":"graphs","trees":"trees"};
const lcTags={"array":"array","arrays":"array","hash table":"hash-table","sorting":"sorting","binary search":"binary-search","string":"string","strings":"string","tree":"tree","trees":"tree","graph":"graph","graphs":"graph","dynamic programming":"dynamic-programming","dp":"dynamic-programming","math":"math","greedy":"greedy","two pointers":"two-pointers","backtracking":"backtracking","recursion":"recursion","heap":"heap-priority-queue","stack":"stack","queue":"queue","prefix sum":"prefix-sum","sliding window":"sliding-window","linked list":"linked-list","bit manipulation":"bit-manipulation"};
const cache=new Map();
async function json(url,options={}){
 const r=await fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw Error("Problem catalog unavailable");
 const raw=await r.text();if(raw.length>10000000)throw Error("Problem catalog too large");return JSON.parse(raw);
}
async function cached(key,load){
 const old=cache.get(key);if(old&&old.until>Date.now())return old.promise;
 const promise=load().then(rows=>balanced(rows)).catch(()=>[]);cache.set(key,{promise,until:Date.now()+600000});
 if(cache.size>64)cache.delete(cache.keys().next().value);
 return promise;
}
const pickTags=(tags,map)=>[...new Set(tags.map(x=>Object.hasOwn(map,x.toLowerCase())?map[x.toLowerCase()]:null).filter(Boolean))].slice(0,2);
const validName=x=>typeof x==="string"&&x.length>0&&x.length<=200;
function lcRows(data){
 return (data?.data?.problemsetQuestionList?.questions||[]).filter(p=>p.paidOnly===false&&validName(p.title)&&/^[a-z0-9-]{1,120}$/.test(p.titleSlug)&&["Easy","Medium","Hard"].includes(p.difficulty)).map(p=>({id:"lc:"+p.titleSlug,title:p.title,url:"https://leetcode.com/problems/"+p.titleSlug+"/",difficulty:p.difficulty,platform:"LeetCode",tags:(p.topicTags||[]).map(t=>t.name).filter(validName).slice(0,8)}));
}
function cfRows(data){
 return (data?.status==="OK"?data.result?.problems||[]:[]).filter(p=>Number.isSafeInteger(p.contestId)&&p.contestId>0&&/^[A-Z][0-9]?$/.test(p.index)&&validName(p.name)&&Number.isInteger(p.rating)).map(p=>({id:"cf:"+p.contestId+":"+p.index,title:p.name,url:"https://codeforces.com/problemset/problem/"+p.contestId+"/"+p.index,difficulty:p.rating<=1200?"Easy":p.rating<=1800?"Medium":"Hard",platform:"Codeforces",tags:(p.tags||[]).filter(validName).slice(0,8)}));
}
function balanced(rows){return ["Easy","Medium","Hard"].flatMap(d=>rows.filter(p=>p.difficulty===d).slice(0,15))}
async function candidates(track,tags){
 if(!["dsa","cp","custom"].includes(track))return [];
 const requests=[];
 if(track!=="cp")for(const tag of pickTags(tags,lcTags))requests.push(cached("lc:"+tag,async()=>lcRows(await json("https://leetcode.com/graphql/",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({query:"query($filters:QuestionListFilterInput){problemsetQuestionList:questionList(categorySlug:\"\" ,limit:75,skip:0,filters:$filters){questions:data{title titleSlug difficulty paidOnly:isPaidOnly topicTags{name}}}}",variables:{filters:{tags:[tag]}}})}))));
 if(track!=="dsa")for(const tag of pickTags(tags,cfTags))requests.push(cached("cf:"+tag,async()=>cfRows(await json("https://codeforces.com/api/problemset.problems?tags="+encodeURIComponent(tag)))));
 const rows=(await Promise.all(requests)).flat();
 return balanced([...new Map(rows.map(p=>[p.id,p])).values()]).slice(0,45);
}
module.exports={candidates,references,lcRows,cfRows};
