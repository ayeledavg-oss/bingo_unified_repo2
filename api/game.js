const { getDb } = require("./_firebase");

async function getSettings(db) {
  const s = await db.collection("settings").doc("global").get();
  return s.exists ? s.data() : null;
}
async function ensurePlayer(db, telegramId, username) {
  const ref = db.collection("players").doc(String(telegramId));
  const snap = await ref.get();
  if (!snap.exists) await ref.set({ username: username||("user_"+telegramId), balance:0, banned:false, games:0, wins:0, createdAt:new Date().toISOString() });
  return ref;
}
async function currentGameRef(db) {
  try {
    const q = await db.collection("games").where("status", "in", ["waiting","running"]).orderBy("createdAt", "desc").limit(1).get();
    if (q.empty) return null;
    return q.docs[0].ref;
  } catch (e) {
    const all = await db.collection("games").orderBy("createdAt","desc").limit(1).get();
    if (all.empty) return null;
    return all.docs[0].ref;
  }
}
function newGameDoc(stake) {
  return { status:"waiting", stake, players:[], drawn:[], createdAt:new Date().toISOString(), startedAt:null, winner:null };
}
async function drawNextNumber(state) {
  const possible = Array.from({length:75}, (_,i)=>i+1).filter(n=>!(state.drawn||[]).includes(n));
  if (!possible.length) return null;
  return possible[Math.floor(Math.random()*possible.length)];
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  const db = getDb();
  try {
    const method = req.method || "GET";
    const { action } = (req.query || {});

    if (method === "GET" && (!action || action === "status")) {
      let ref = await currentGameRef(db);
      if (!ref) {
        const s = (await getSettings(db)) || { stakeOptions: [10,20,50,100] };
        const stake = s.stakeOptions?.[0] || 10;
        ref = await db.collection("games").add(newGameDoc(stake));
      }
      const snap = await ref.get();
      return res.status(200).json({ ok:true, game: { id: ref.id, ...snap.data() } });
    }

    if (method === "POST" && action === "join") {
      const { telegramId, username, stake } = req.body || {};
      if (!telegramId) return res.status(400).json({ ok:false, error:"telegramId required" });
      await ensurePlayer(db, telegramId, username);
      let ref = await currentGameRef(db);
      if (!ref) ref = await db.collection("games").add(newGameDoc(stake || 10));
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const data = snap.data();
        if (data.status !== "waiting") throw new Error("Game already running, wait for next round.");
        const players = data.players || [];
        if (!players.find(p=>p.id===String(telegramId))) players.push({ id:String(telegramId), username: username||"" });
        tx.update(ref, { players });
      });
      return res.status(200).json({ ok:true });
    }

    if (method === "POST" && action === "start") {
      const { force } = req.body || {};
      let ref = await currentGameRef(db);
      if (!ref) ref = await db.collection("games").add(newGameDoc(10));
      const snap = await ref.get();
      const data = snap.data();
      const s = (await getSettings(db)) || { minPlayers: 2, drawIntervalSec: 15 };
      if (!force && (data.players||[]).length < (s.minPlayers||2)) {
        return res.status(400).json({ ok:false, error:`Need at least ${s.minPlayers||2} players.` });
      }
      await ref.update({ status:"running", startedAt: new Date().toISOString() });
      return res.status(200).json({ ok:true });
    }

    if (method === "POST" && action === "draw") {
      let ref = await currentGameRef(db);
      if (!ref) return res.status(400).json({ ok:false, error:"No active game" });
      const snap = await ref.get();
      const data = snap.data();
      if (data.status !== "running") return res.status(400).json({ ok:false, error:"Game not running" });
      const next = await drawNextNumber(data);
      if (!next) { await ref.update({ status:"finished" }); return res.status(200).json({ ok:true, finished:true }); }
      const drawn = data.drawn || [];
      drawn.push(next);
      await ref.update({ drawn });
      return res.status(200).json({ ok:true, number: next, drawn });
    }

    return res.status(404).json({ ok:false, error:"Unknown game action" });
  } catch (e) {
    await db.collection("faults").add({ ts:new Date().toISOString(), where:"api/game", error:String(e.stack||e) });
    return res.status(500).json({ ok:false, error:"Server error" });
  }
};