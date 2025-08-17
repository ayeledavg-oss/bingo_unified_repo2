
const fetch = require('node-fetch');
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEB_APP_URL = process.env.WEB_APP_URL || "https://your-vercel-app-url.vercel.app/";
const API_BASE = process.env.API_BASE || WEB_APP_URL;
if (!TOKEN) { console.error("Missing TELEGRAM_BOT_TOKEN"); process.exit(1); }
const BASE = `https://api.telegram.org/bot${TOKEN}`;
async function call(method, body){ return (await fetch(`${BASE}/${method}`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)})).json(); }
async function getUpdates(offset){ return (await fetch(`${BASE}/getUpdates?timeout=50${offset?`&offset=${offset}`:''}`)).json(); }
async function sendMessage(chat_id, text, reply_markup){ return call('sendMessage', { chat_id, text, reply_markup }); }
(async()=>{
  await call('setMyCommands', { commands: [{command:'start',description:'Start'},{command:'play_bingo',description:'Play Bingo'}]});
  await call('setChatMenuButton', { menu_button:{ type:'web_app', text:'Open XO Bingo', web_app:{ url: WEB_APP_URL }}});
  let offset=0; while(true){ try{ const up=await getUpdates(offset); if(!up.ok){ await new Promise(r=>setTimeout(r,2000)); continue;} for(const u of up.result){ offset=u.update_id+1; const m=u.message; if(!m) continue; const chatId=m.chat.id; const from=m.from||{}; if(m.text==="/start"||m.text==="/play_bingo"){ await sendMessage(chatId,"Open XO Bingo:",{ reply_markup:{ inline_keyboard:[[ {text:"Open", web_app:{url:WEB_APP_URL}} ]]}}); const telegramId=from.id; const username=from.username||from.first_name||'user'; await fetch(`${API_BASE}/api/game.js?action=join`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ telegramId, username, stake:20 })}); } } } catch(e){ console.error(e); await new Promise(r=>setTimeout(r,2000)); } }
})();
