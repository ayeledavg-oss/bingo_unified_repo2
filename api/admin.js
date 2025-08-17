const { getDb } = require("./_firebase");

const DEFAULT_SETTINGS = {
  cbeAccount: "1000226649879",
  telebirrNumber: "0904629281",
  drawIntervalSec: 15,
  minPlayers: 2,
  stakeOptions: [10,20,50,100],
  adminTaxPercent: 20
};

async function ensureSeed(db) {
  const sRef = db.collection("settings").doc("global");
  const sSnap = await sRef.get();
  if (!sSnap.exists) await sRef.set({ ...DEFAULT_SETTINGS, seededAt: new Date().toISOString() });

  const aRef = db.collection("admins").doc("admin");
  const aSnap = await aRef.get();
  if (!aSnap.exists) await aRef.set({ username: "admin", password: "admin123", role:"superadmin", createdAt: new Date().toISOString() });
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  const db = getDb();
  await ensureSeed(db);

  const url = req.url || "";
  const method = req.method || "GET";

  try {
    if (method === "POST" && url.includes("login")) {
      const { username, password } = req.body || {};
      if (!username || !password) return res.status(400).json({ ok:false, error:"Missing credentials" });
      const doc = await db.collection("admins").doc(username).get();
      if (!doc.exists) return res.status(401).json({ ok:false, error:"Invalid credentials" });
      const data = doc.data();
      if (data.password !== password) return res.status(401).json({ ok:false, error:"Invalid credentials" });
      return res.status(200).json({ ok:true, username, role:data.role||"admin" });
    }

    if (method === "GET" && url.includes("settings")) {
      const snap = await db.collection("settings").doc("global").get();
      return res.status(200).json({ ok:true, data: snap.data() || DEFAULT_SETTINGS });
    }

    if (method === "POST" && url.includes("settings")) {
      const payload = req.body || {};
      await db.collection("settings").doc("global").set(payload, { merge:true });
      return res.status(200).json({ ok:true });
    }

    if (method === "GET" && url.includes("player-stats")) {
      const users = await db.collection("players").get();
      const list = [];
      users.forEach(doc => {
        const d = doc.data();
        list.push({ id: doc.id, username: d.username||"", balance: d.balance||0, banned: !!d.banned, games: d.games||0, wins: d.wins||0 });
      });
      return res.status(200).json({ ok:true, players: list });
    }

    if (method === "POST" && url.includes("add-balance")) {
      const { playerId, amount } = req.body || {};
      if (!playerId || typeof amount !== "number") return res.status(400).json({ ok:false, error:"playerId/amount required" });
      const ref = db.collection("players").doc(playerId);
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const cur = snap.exists ? (snap.data().balance||0) : 0;
        tx.set(ref, { balance: cur + amount }, { merge:true });
      });
      return res.status(200).json({ ok:true });
    }

    if (method === "POST" && url.includes("ban")) {
      const { playerId, banned } = req.body || {};
      if (!playerId) return res.status(400).json({ ok:false, error:"playerId required" });
      await db.collection("players").doc(playerId).set({ banned: !!banned }, { merge:true });
      return res.status(200).json({ ok:true });
    }

    if (method === "GET" && url.includes("faults")) {
      const q = await db.collection("faults").orderBy("ts","desc").limit(200).get().catch(async()=>await db.collection("faults").get());
      const items = [];
      q.forEach(d=>items.push({ id:d.id, ...d.data() }));
      return res.status(200).json({ ok:true, faults: items });
    }

    if (method === "GET" && url.includes("deposits")) {
      const q = await db.collection("deposits").orderBy("createdAt","desc").limit(200).get().catch(async()=>await db.collection("deposits").get());
      const items = [];
      q.forEach(d=>items.push({ id:d.id, ...d.data() }));
      return res.status(200).json({ ok:true, deposits: items });
    }

    if (method === "GET" && url.includes("withdrawals")) {
      const q = await db.collection("withdrawals").orderBy("createdAt","desc").limit(200).get().catch(async()=>await db.collection("withdrawals").get());
      const items = [];
      q.forEach(d=>items.push({ id:d.id, ...d.data() }));
      return res.status(200).json({ ok:true, withdrawals: items });
    }

    return res.status(404).json({ ok:false, error:"Unknown admin endpoint" });
  } catch (e) {
    await db.collection("faults").add({ ts:new Date().toISOString(), where:"api/admin", error:String(e.stack||e) });
    return res.status(500).json({ ok:false, error:"Server error" });
  }
};