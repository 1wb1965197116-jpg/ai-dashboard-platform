import express from "express";
import cors from "cors";
const app=express();
const port=Number(process.env.PORT||10000);
app.disable("x-powered-by");
app.use(cors());
app.use(express.json({limit:"1mb"}));
app.use(express.static("."));
app.get("/",(_req,res)=>res.json({ok:true,app:"AI Dashboard Platform"}));
app.get("/health",(_req,res)=>res.json({ok:true}));
app.post("/api/translate",async(req,res)=>{
 const text=String(req.body?.text||"").trim();
 const targetLang=String(req.body?.targetLang||"English").trim().slice(0,80);
 if(!text||text.length>12000)return res.status(400).json({error:"Enter text under 12,000 characters."});
 if(!process.env.OPENAI_API_KEY)return res.status(503).json({error:"AI translation is not configured. Add OPENAI_API_KEY in Render Environment."});
 try{
  const upstream=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+process.env.OPENAI_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:process.env.OPENAI_MODEL||"gpt-4o-mini",instructions:"Translate the supplied text into the requested language. Preserve meaning, tone, names, numbers, and formatting. Return only the translation.",input:"Target language: "+targetLang+"\\n\\nText:\\n"+text})});
  const data=await upstream.json().catch(()=>({}));
  if(!upstream.ok)return res.status(502).json({error:data.error?.message||"Translation provider request failed."});
  const translation=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text).join("\\n").trim();
  return res.json({original:text,translation});
 }catch(error){console.error("Translation failed:",error.message);return res.status(502).json({error:"Unable to reach the translation provider."});}
});
app.listen(port,"0.0.0.0",()=>console.log("AI Dashboard Platform listening on "+port));
