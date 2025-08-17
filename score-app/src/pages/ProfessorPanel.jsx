import { useEffect, useMemo, useState } from "react";
import { db } from "../firebase";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  getDoc,
  onSnapshot,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { useNavigate } from "react-router-dom";
import { getDatabase, ref as dbRef, onValue } from "firebase/database";

export default function ProfessorPanel() {
  const navigate = useNavigate();

  // RTDB (opțional, pentru temp/humidity live)
  const [sensorData, setSensorData] = useState({});

  // Firestore data
  const [teams, setTeams] = useState([]);
  const [probes, setProbes] = useState([]);
  const [probeWeights, setProbeWeights] = useState({});
  const [rounds, setRounds] = useState([]);            // ["round 1","round 2"]
  const [roundConfigs, setRoundConfigs] = useState({}); // { [roundId]: totalCheckpoints }
  const [checkpoints, setCheckpoints] = useState([]);   // {id, roundId, order, isActive, ...}
  const [scans, setScans] = useState([]);               // {teamId, roundId, cpId, ...}

  const [fullName, setFullName] = useState("Professor");

  // --- RTDB live (dacă folosiți senzor live) ---
  useEffect(() => {
    const rtdb = getDatabase();
    const dataRef = dbRef(rtdb, "readings");
    const unsubscribe = onValue(dataRef, (snapshot) => {
      setSensorData(snapshot.val() || {});
    });
    return () => unsubscribe();
  }, []);

  // --- Firestore subscriptions (live) ---
  useEffect(() => {
    // teams
    const unsubTeams = onSnapshot(collection(db, "teams"), (snap) => {
      setTeams(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // probes (nume)
    const unsubProbes = onSnapshot(collection(db, "probes"), (snap) => {
      setProbes(snap.docs.map((d) => d.id));
    });

    // probeWeights (ponderi)
    const unsubWeights = onSnapshot(collection(db, "probeWeights"), (snap) => {
      const w = {};
      snap.docs.forEach((d) => (w[d.id] = d.data()?.weight ?? 0));
      setProbeWeights(w);
    });

    // rounds (acceptă și structura imbricată veche)
    const unsubRounds = onSnapshot(collection(db, "rounds"), (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setRounds(data.map((r) => r.id));
      const cfg = {};
      data.forEach((r) => {
        const t = r.totalCheckpoints ?? r.checkpoints?.totalCheckpoints ?? 0;
        cfg[r.id] = Number(t) || 0;
      });
      setRoundConfigs(cfg);
    });

    // checkpoints
    const unsubCps = onSnapshot(collection(db, "checkpoints"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setCheckpoints(list);
    });

    // scans (rezultatele reale ale echipelor)
    const unsubScans = onSnapshot(collection(db, "scans"), (snap) => {
      setScans(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // nume profesor
    (async () => {
      const auth = getAuth();
      const user = auth.currentUser;
      if (user) {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const data = userDoc.data();
        if (data?.firstName) {
          setFullName(`${data.firstName} ${data.lastName ?? ""}`);
        }
      }
    })();

    return () => {
      unsubTeams();
      unsubProbes();
      unsubWeights();
      unsubRounds();
      unsubCps();
      unsubScans();
    };
  }, []);

  const handleLogout = () => {
    const auth = getAuth();
    auth.signOut().then(() => (window.location.href = "/"));
  };

  // --- Index util: (roundId, cpId) -> order
  const cpOrderIndex = useMemo(() => {
    const idx = {};
    for (const cp of checkpoints) {
      if (cp.roundId && cp.order != null) {
        idx[`${cp.roundId}:${cp.id}`] = Number(cp.order);
      }
    }
    return idx;
  }, [checkpoints]);

  // --- Map (roundId -> { order -> cpId }) – rămâne util dacă vei avea nevoie
  const roundOrderToCpId = useMemo(() => {
    const map = {};
    for (const cp of checkpoints) {
      if (!map[cp.roundId]) map[cp.roundId] = {};
      map[cp.roundId][Number(cp.order)] = cp.id;
    }
    return map;
  }, [checkpoints]);

  /** Progresul unei echipe într-o rundă – corect:
   *  - bulină verde doar pentru ordinele (P1..Pn) care apar în SCANS
   *  - byOrder ține ultima citire temp/humidity pentru fiecare order scanat
   */
  function teamProgressForRound(teamId, roundId, teamName) {
    const teamScans = scans.filter(
      (s) => s.roundId === roundId && (s.teamId === teamId || (teamName && s.teamId === teamName))
    );

    const reachedOrders = new Set();
    const byOrder = {};

    for (const s of teamScans) {
      const order = cpOrderIndex[`${s.roundId}:${s.cpId}`];
      if (!Number.isFinite(order)) continue;
      reachedOrders.add(order);
      byOrder[order] = { temp: s.temp, humidity: s.humidity, scan: s }; // ultima apare natural
    }

    return { reachedOrders, byOrder };
  }

  const handleScoreChange = async (teamId, probeName, value) => {
    const ref = doc(db, "teams", teamId);
    const docSnap = await getDoc(ref);
    const scores = docSnap.data()?.scores || {};
    await updateDoc(ref, {
      scores: { ...scores, [probeName]: Number(value) },
    });

    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? { ...t, scores: { ...t.scores, [probeName]: Number(value) } }
          : t
      )
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-950 text-white">
      <ToastContainer position="top-center" autoClose={4000} />

      {/* topbar */}
      <div className="flex justify-between items-center p-4 bg-slate-800 border-b border-slate-700">
        <h2 className="text-xl font-semibold">👋 Hello, {fullName}</h2>
        <button
          onClick={handleLogout}
          className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-md"
        >
          Logout
        </button>
      </div>

      <div className="p-8">
        {/* title + manage probes */}
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-indigo-400">Professor Panel</h1>
          <button
            onClick={() => navigate("/manage-probes")}
            className="bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 rounded-md text-sm"
          >
            🛠️ Manage Probes
          </button>
        </div>

        {teams.map((team) => {
          const { id: teamId, name, scores = {} } = team;
          const probeList = probes;

          // calcul final (pondere Mission Performance 20%)
          const missionPerformanceWeight = 20;

          return (
            <div key={teamId} className="mb-10 p-6 bg-slate-800 rounded-lg border border-slate-700">
              <h3 className="text-2xl font-bold mb-6">{name}</h3>

              {/* Probe scores (editabile) */}
              {probeList.length > 0 && (
                <div className="mb-6 p-4 bg-slate-900 border border-indigo-500 rounded-xl shadow">
                  <h4 className="text-lg font-semibold text-indigo-400 mb-4">📊 Probe Scores</h4>
                  <table className="w-full text-left text-slate-300 mb-2">
                    <thead>
                      <tr>
                        {probeList.map((probe) => (
                          <th key={probe} className="pb-2 pr-4 font-semibold">
                            {probe}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        {probeList.map((probe) => (
                          <td key={probe} className="pr-4">
                            <input
                              type="number"
                              min="0"
                              max="10"
                              step="0.01"
                              className="w-20 px-2 py-1 bg-slate-700 border border-slate-600 rounded-md text-white"
                              value={
                                scores[probe] !== undefined
                                  ? Number(scores[probe]).toFixed(2)
                                  : ""
                              }
                              onChange={(e) => {
                                let value = parseFloat(e.target.value);
                                if (isNaN(value)) value = 0;
                                if (value > 10) value = 10;
                                if (value < 0) value = 0;
                                handleScoreChange(teamId, probe, value);
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* Mission Performance — din SCANS (corect, ca în TeamDashboard) */}
              <div className="mb-6 p-4 bg-slate-900 border border-indigo-500 rounded-xl shadow">
                <h4 className="text-lg font-semibold text-indigo-400 mb-6">
                  🚀 Mission Performance – Trial {team.name}
                </h4>

                {(() => {
                  const allRoundScores = [];

                  const content = rounds.map((roundId) => {
                    const total = Number(roundConfigs[roundId] ?? 0) || 0;

                    const { reachedOrders, byOrder } = teamProgressForRound(
                      teamId,
                      roundId,
                      name
                    );

                    const hitsCount = Array.from(reachedOrders).filter(
                      (ord) => ord >= 1 && ord <= total
                    ).length;

                    const progress = total ? hitsCount / total : 0;
                    const progressPercent = progress * 100;
                    const score = (progress * 10).toFixed(2);
                    allRoundScores.push(Number(score));

                    return (
                      <div key={roundId} className="mb-10">
                        <div className="text-center text-slate-300 font-medium mb-2">
                          {roundId}
                        </div>

                        <div className="relative flex items-center justify-between mb-3">
                          {Array.from({ length: total }).map((_, i) => {
                            const order = i + 1;
                            const reached = reachedOrders.has(order);
                            const reading = byOrder[order];

                            // RTDB live are prioritate dacă există
                            const tempLive =
                              sensorData?.[team.id]?.[roundId]?.[order]?.temp;
                            const humLive =
                              sensorData?.[team.id]?.[roundId]?.[order]?.humidity;

                            const temp = tempLive ?? (reading?.temp ?? undefined);
                            const humidity =
                              humLive ?? (reading?.humidity ?? undefined);

                            return (
                              <div
                                key={order}
                                className="flex flex-col items-center w-full text-center"
                              >
                                <div
                                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-bold transition-all duration-300 shadow ${
                                    reached
                                      ? "bg-green-400 border-emerald-300 text-black"
                                      : "bg-slate-900 border-slate-500 text-slate-400"
                                  }`}
                                >
                                  {order}
                                </div>
                                <span className="text-xs mt-2 text-slate-400 font-mono">
                                  P{order}
                                </span>
                                <div className="text-[10px] text-slate-400 mt-1 text-center">
                                  🌡️ {temp !== undefined ? `${temp}°C` : "-°C"}
                                  <br />
                                  💧 {humidity !== undefined ? `${humidity}%` : "-%"}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="relative w-full h-[6px] bg-slate-700 rounded-full">
                          <div
                            className="absolute h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all duration-700"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>

                        <p className="mt-2 text-sm text-center text-slate-400 italic">
                          {hitsCount} / {total} checkpoints —{" "}
                          <span className="text-white font-semibold">
                            Score: {score}/10
                          </span>
                        </p>
                      </div>
                    );
                  });

                  const averageScore =
                    allRoundScores.length > 0
                      ? (
                          allRoundScores.reduce((a, b) => a + b, 0) /
                          allRoundScores.length
                        ).toFixed(2)
                      : "0.00";

                  // Final grade: 20% Mission Performance + probele cu ponderile lor
                  const mpAvg = Number(averageScore) || 0;
                  let otherWeighted = 0;
                  for (const probe of probes) {
                    const weight = probeWeights[probe] || 0;
                    const s = scores[probe] ?? 0;
                    otherWeighted += (s * weight) / 100;
                  }
                  const finalScore =
                    (mpAvg * missionPerformanceWeight) / 100 + otherWeighted;

                  return (
                    <>
                      {content}
                      <p className="mt-4 text-center text-lg text-white font-bold">
                        Average Score:{" "}
                        <span className="text-green-400">{averageScore}</span> / 10
                      </p>
                      <p className="mt-2 text-center text-xl text-yellow-300 font-bold">
                        Final Grade:{" "}
                        <span className="text-yellow-400">
                          {finalScore.toFixed(2)} / 10
                        </span>
                      </p>
                    </>
                  );
                })()}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
