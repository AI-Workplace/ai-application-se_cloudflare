// A tiny chat page served at "/". It talks to the agent over WebSockets.
export const CHAT_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>my-agent</title>
<style>
:root{--bg:#0f1420;--card:#171d2d;--ink:#e8ecf5;--mute:#8a94ab;--acc:#f6821f;--me:#25304a}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;height:100dvh}
header{padding:12px 16px;border-bottom:1px solid #263050;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
header b{color:var(--acc)}header input{background:var(--card);border:1px solid #263050;color:var(--ink);border-radius:8px;padding:6px 10px;width:130px}
#st{margin-left:auto;color:var(--mute);font-size:13px}
#log{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}
.m{max-width:min(720px,90%);padding:10px 14px;border-radius:12px;white-space:pre-wrap;word-break:break-word}
.me{align-self:flex-end;background:var(--me)}.bot{align-self:flex-start;background:var(--card)}.sys{align-self:center;color:var(--mute);font-size:13px}
form{display:flex;gap:8px;padding:12px 16px;border-top:1px solid #263050}
form input{flex:1;background:var(--card);border:1px solid #263050;color:var(--ink);border-radius:10px;padding:10px 12px;font:inherit}
button{background:var(--acc);border:0;color:#111;font-weight:600;border-radius:10px;padding:0 18px;cursor:pointer}button:disabled{opacity:.5}
</style></head><body>
<header><b>my-agent</b><label>agent <input id="name" value="demo"></label><label>token <input id="token" type="password" placeholder="if required"></label><span id="st">connecting…</span></header>
<div id="log"></div>
<form id="f"><input id="q" placeholder="Ask the agent…" autocomplete="off" autofocus><button id="go">Send</button></form>
<script>
const $=id=>document.getElementById(id);let ws,busy=false;
const add=(t,c)=>{const d=document.createElement("div");d.className="m "+c;d.textContent=t;$("log").append(d);$("log").scrollTop=1e9;return d};
function connect(){
  if(ws)ws.close();
  const p=location.protocol==="https:"?"wss":"ws";
  const tok=$("token").value?"?token="+encodeURIComponent($("token").value):"";
  ws=new WebSocket(p+"://"+location.host+"/agents/assistant/"+encodeURIComponent($("name").value||"demo")+tok);
  ws.onopen=()=>{$("st").textContent="connected";$("log").replaceChildren();add("Connected to agent “"+($("name").value||"demo")+"”.","sys")};
  ws.onclose=()=>{$("st").textContent="disconnected"};
  ws.onmessage=e=>{
    try{const j=JSON.parse(e.data);if(j&&typeof j.type==="string"&&j.type.startsWith("cf_agent"))return}catch{}
    busy=false;$("go").disabled=false;add(e.data||"(no reply)","bot")};
}
$("name").onchange=connect;$("token").onchange=connect;
$("f").onsubmit=e=>{e.preventDefault();const v=$("q").value.trim();
  if(!v||busy||!ws||ws.readyState!==1)return;add(v,"me");ws.send(v);$("q").value="";busy=true;$("go").disabled=true};
connect();
</script></body></html>`;
