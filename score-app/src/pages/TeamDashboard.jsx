import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../context/AuthContext";
import Navbar from "../components/Navbar";

export default function TeamDashboard() {
  const { currentUser } = useAuth();

  const [teamId, setTeamId] = useState(null);
  const [teamData, setTeamData] = useState(null);

  // Rounds & config
  const [roundIds, setRoundIds] = useState([]);            // ex: ["round 1","round 2"]
  const [roundTotals, setRoundTotals] = useState({});      // { "round 1": 6, "round 2": 5 }

  // Checkpoints & scans
  const [checkpointsByRound, setCheckpointsByRound] = useState({}); // { roundId: [{id,order}, ...] }
  const [scansByRound, setScansByRound] = useState({});             // { roundId: [scan, ...] }

  // Probes (pentru Final Scores)
  const [probes, setProbes] = useState([]);               // ["Engineering Design", ...]
  const [probeWeights, setProbeWeights] = useState({});   // { "Engineering Design": 20, ... }

  /* 1) Echipa curentă + subscribe la doc-ul echipei */
  useEffect(() => {
    if (!currentUser) return;
    (async () => {
      const u = await getDoc(doc(db, "users", currentUser.uid));
      const tid = u.data()?.teamId || null;
      setTeamId(tid);
      if (!tid) return;

      const unsubTeam = onSnapshot(doc(db, "teams", tid), (s) =>
        setTeamData(s.data() || {})
      );
      return () => unsubTeam();
    })();
  }, [currentUser]);

  /* 2) Rounds + totalCheckpoints (acceptă și structura veche imbricată) */
  useEffect(() => {
    (async () => {
      const snap = await getDocs(collection(db, "rounds"));
      const rounds = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setRoundIds(rounds.map((r) => r.id));
      const totals = {};
      rounds.forEach((r) => {
        const t = r.totalCheckpoints ?? r.checkpoints?.totalCheckpoints ?? 0;
        totals[r.id] = Number(t) || 0;
      });
      setRoundTotals(totals);
    })();
  }, []);

  /* 3) Checkpoint-urile ACTIVE pe rundă (fără orderBy) */
  useEffect(() => {
    if (roundIds.length === 0) return;
    (async () => {
      const byRound = {};
      for (const r of roundIds) {
        const qCp = query(
          collection(db, "checkpoints"),
          where("roundId", "==", r),
          where("isActive", "==", true)
        );
        const snap = await getDocs(qCp);
        byRound[r] = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => Number(a.order) - Number(b.order));
      }
      setCheckpointsByRound(byRound);
    })();
  }, [roundIds]);

  /* 4) Subscribe la SCANS ale echipei — pe ID și, ca fallback, pe numele echipei (date vechi) */
  useEffect(() => {
    if (!teamId) return;

    let partById = {};
    let partByName = {};

    const mergeAndSet = () => {
      const merged = {};
      const add = (src) => {
        Object.entries(src).forEach(([r, arr]) => {
          if (!merged[r]) merged[r] = [];
          merged[r].push(...arr);
        });
      };
      add(partById);
      add(partByName);
      setScansByRound(merged);
    };

    const unsubs = [];

    // după teamId (nou)
    const qId = query(collection(db, "scans"), where("teamId", "==", teamId));
    unsubs.push(onSnapshot(qId, (snap) => {
      const tmp = {};
      snap.forEach((d) => {
        const v = d.data();
        if (!tmp[v.roundId]) tmp[v.roundId] = [];
        tmp[v.roundId].push(v);
      });
      partById = tmp;
      mergeAndSet();
    }));

    // după nume (vechi)
    if (teamData?.name) {
      const qName = query(collection(db, "scans"), where("teamId", "==", teamData.name));
      unsubs.push(onSnapshot(qName, (snap) => {
        const tmp = {};
        snap.forEach((d) => {
          const v = d.data();
          if (!tmp[v.roundId]) tmp[v.roundId] = [];
          tmp[v.roundId].push(v);
        });
        partByName = tmp;
        mergeAndSet();
      }));
    }

    return () => unsubs.forEach((fn) => fn());
  }, [teamId, teamData?.name]);

  /* 5) Probes + weights (pentru “Final Scores”) */
  useEffect(() => {
    (async () => {
      const snap = await getDocs(collection(db, "probes"));
      const names = [];
      const weights = {};
      snap.forEach((d) => {
        names.push(d.id);
        weights[d.id] = Number(d.data()?.weight ?? 0);
      });
      setProbes(names);
      setProbeWeights(weights);
    })();
  }, []);

  /* === Derivate pentru UI ===
     Truc anti-“se colorează #4”: construim index cpId -> order, apoi colorăm după ORDERS atinse. */
  const roundsUi = useMemo(() => {
    return roundIds.map((r) => {
      const cps = (checkpointsByRound[r] || []).slice();
      const scans = scansByRound[r] || [];

      // cpId -> order pentru runda curentă
      const cpIdToOrder = new Map(
        cps.map((cp) => [cp.id, Number(cp.order)])
      );

      // setul de ORDERS atinse (derivat din cpId-urile din scans)
      const reachedOrders = new Set(
        scans
          .map((s) => cpIdToOrder.get(s.cpId))
          .filter((ord) => Number.isFinite(ord))
      );

      // opțional: citim ultimele valori temp/hum pentru cpId
      const tempByOrder = new Map();
      const humByOrder = new Map();
      for (const s of scans) {
        const ord = cpIdToOrder.get(s.cpId);
        if (!Number.isFinite(ord)) continue;
        if (s.temp !== undefined) tempByOrder.set(ord, s.temp ?? "–");
        if (s.humidity !== undefined) humByOrder.set(ord, s.humidity ?? "–");
      }

      const total = Number(roundTotals[r] ?? 0) || 0;
      const hitsCount = Array.from(reachedOrders).filter((ord) => ord >= 1 && ord <= total).length;
      const progress = total ? hitsCount / total : 0;

      return {
        roundId: r,
        total,
        hitsCount,
        progress,
        reachedOrders,
        tempByOrder,
        humByOrder,
      };
    });
  }, [roundIds, checkpointsByRound, scansByRound, roundTotals]);

  if (!teamId || !teamData) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Navbar />
        <p>Loading team data…</p>
      </div>
    );
  }

  /* === Scoruri finale (probele + Mission Performance) === */
  const missionPerformanceWeight = 20; // % din nota finală
  const avgMissionScore =
    roundsUi.length > 0
      ? roundsUi.reduce((s, r) => s + r.progress * 10, 0) / roundsUi.length
      : 0;

  const scores = teamData.scores ?? {};
  // suma ponderată a probelor (0..8) + 0..2 din Mission Performance => total pe 10
  let probesWeighted = 0;
  for (const p of probes) {
    const w = Number(probeWeights[p] ?? 0);
    const val = Number(scores[p] ?? 0); // scorul echipei la proba p (0..10)
    probesWeighted += (val * w) / 100;  // contribuție direct în “pe 10”
  }
  const finalGrade = probesWeighted + (avgMissionScore * missionPerformanceWeight) / 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-950 text-white">
      <Navbar />
      <div className="p-8">
        <h1 className="text-4xl font-bold mb-6 text-indigo-400">📊 {teamData.name || teamId} Dashboard</h1>

        {/* Mission Performance – buline + progres */}
        <div className="mb-10 p-6 bg-slate-900 border border-indigo-500 rounded-xl shadow">
          <h2 className="text-2xl font-semibold mb-6 text-indigo-400">
            🚀 Mission Performance — Trial {teamData.name || teamId}
          </h2>

          {roundsUi.map(({ roundId, total, hitsCount, progress, reachedOrders, tempByOrder, humByOrder }) => (
            <div key={roundId} className="mb-8">
              <h3 className="text-lg font-semibold mb-3">{roundId}</h3>

              <div className="w-full max-w-4xl mx-auto px-4">
                {/* buline P1..Pn */}
                <div className="relative flex items-center justify-between mb-3">
                  {total > 0 ? Array.from({ length: total }).map((_, i) => {
                    const order = i + 1;
                    const reached = reachedOrders.has(order);
                    const t = tempByOrder.get(order);
                    const h = humByOrder.get(order);

                    return (
                      <div key={order} className="flex flex-col items-center w-full text-center">
                        <div
                          className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-bold transition-all duration-300 shadow
                            ${reached ? "bg-green-400 border-emerald-300 text-black"
                                      : "bg-slate-900 border-slate-500 text-slate-400"}`}
                        >
                          {order}
                        </div>
                        <span className="text-xs mt-2 text-slate-400 font-mono">P{order}</span>
                        <div className="text-[10px] text-slate-400 mt-1">
                          🌡️ {t ?? "–"}°C<br />💧 {h ?? "–"}%
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="text-sm text-slate-400">
                      Nu sunt definite checkpoint-uri pentru {roundId}.
                    </div>
                  )}
                </div>

                {/* bară progres */}
                <div className="relative w-full h-[6px] bg-slate-700 rounded-full">
                  <div
                    className="absolute h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(100, progress * 100)}%` }}
                  />
                </div>

                <p className="mt-2 text-center text-sm text-slate-300">
                  <b>{hitsCount}</b> / <b>{total}</b> checkpoints completed —{" "}
                  <span className="text-white font-semibold">
                    Score: {(progress * 10).toFixed(2)} / 10
                  </span>
                </p>
              </div>
            </div>
          ))}

          {/* media pe mission performance */}
          <div className="mt-4 text-center text-indigo-300 font-semibold">
            Average Score: {avgMissionScore.toFixed(2)} / 10
          </div>
        </div>

        {/* Final Scores (probele) */}
        <div className="p-6 bg-slate-900 border border-slate-700 rounded-xl">
          <h3 className="text-xl font-bold mb-4">🎯 Final Scores</h3>

          <div className="divide-y divide-slate-700">
            {probes.map((p) => (
              <div key={p} className="flex items-center justify-between py-3">
                <span className="text-slate-200">{p}</span>
                <span className="text-green-400 font-semibold">
                  {(Number(teamData.scores?.[p] ?? 0)).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between text-lg">
            <span className="text-slate-300">Average Score (Mission Perf.)</span>
            <span className="text-indigo-300 font-semibold">
              {avgMissionScore.toFixed(2)} / 10
            </span>
          </div>

          <div className="mt-1 flex items-center justify-between text-xl">
            <span className="text-slate-100 font-semibold">Final Grade:</span>
            <span className="text-yellow-400 font-bold">
              {finalGrade.toFixed(2)} / 10
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
