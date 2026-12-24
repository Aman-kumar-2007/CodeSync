import React,{useState,useEffect} from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter} from "react-router";
import "../../src/index.css";
import {SiteControlsProvider,useSiteControls} from "../../src/lib/SiteControls";
import {canMountPage} from "../../src/lib/pageMaintenance";
import Layout from "../../src/components/Layout";
import {applyTheme} from "../../src/components/Settings";
applyTheme(location.search.includes("dark")?"dark":"light");
function Content({page}){useEffect(()=>{window.mounts=(window.mounts||0)+1;return()=>{window.unmounts=(window.unmounts||0)+1}},[]);return <h1>Live content: {page}</h1>}
function Demo(){const flags=useSiteControls();const [page,go]=useState("Smart Sheets");return <Layout activePage={page} setActivePage={go} profile={null} userId="mock-student" onLogout={()=>{}}>{canMountPage(flags,page)&&<Content key={page} page={page}/>}</Layout>}
createRoot(document.getElementById("root")).render(<BrowserRouter><SiteControlsProvider><Demo/></SiteControlsProvider></BrowserRouter>);
