
import { useEffect, useState } from "react";
import { db } from "../firebase";
import { doc, onSnapshot, collection, getDocs } from "firebase/firestore";
import { useAuth } from "../context/AuthContext";
import Navbar from "../components/Navbar";

export default function TeamDashboard() {
  const { currentUser } = useAuth();
  const [teamData, setTeamData] = useState(null);
  const [teamId, setTeamId] = useState(null);
  const [checkpoints, setCheckpoints] = useState([]);
  const [rounds, setRounds] = useState([]);
  const [roundConfigs, setRoundConfigs] = useState({});
  const [probes, setProbes] = useState([]);
  const [probeWeights, setProbeWeights] = useState({});

  useEffect(() => {
    const fetchRealtime = async () => {
      const res = await import("firebase/firestore");
      const { getDoc } = res;

      const userDoc = await getDoc(doc(db, "users", currentUser.uid));
      const teamIdFromUser = userDoc.data()?.teamId;
      setTeamId(teamIdFromUser);

      if (!teamIdFromUser) return;

      const unsubTeam = onSnapshot(doc(db, "teams", teamIdFromUser), (snapshot) => {
        setTeamData(snapshot.data());
      });

      const roundsSnap = await getDocs(collection(db, "rounds"));
      const roundsData = roundsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setRounds(roundsData.map((r) => r.id));

      const config = {};
      roundsData.forEach((doc) => {
        config[doc.id] = doc.totalCheckpoints || 5;
      });
      setRoundConfigs(config);

      const checkpointSnap = await getDocs(collection(db, "checkpoints"));
      const allCheckpoints = checkpointSnap.docs.map((d) => d.data());
      setCheckpoints(allCheckpoints);

      const probesSnap = await getDocs(collection(db, "probes"));
      setProbes(probesSnap.docs.map((doc) => doc.id));

      const weightsSnap = await getDocs(collection(db, "probeWeights"));
      const weights = {};
      weightsSnap.docs.forEach((doc) => {
        weights[doc.id] = doc.data().weight;
      });
      setProbeWeights(weights);

      return () => unsubTeam();
    };

    if (currentUser) fetchRealtime();
  }, [currentUser]);

  if (!teamData) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Navbar />
        <p>Loading team data...</p>
      </div>
    );
  }

  const { name, scores = {} } = teamData;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-950 text-white">
      <Navbar />
      <div className="p-8">
        <h1 className="text-4xl font-bold mb-6 text-indigo-400">
          📊 {name} Dashboard
        </h1>

        {/* 🚀 Mission Performance – Trial */}
        <div className="mb-10 p-6 bg-slate-900 border border-indigo-500 rounded-xl shadow">
          <h2 className="text-2xl font-semibold mb-6 text-indigo-400">
            🚀 Mission Performance – Trial {name}
          </h2>

          {rounds.map((round) => {
            const teamCheckpoints = checkpoints.filter(
              (c) => c.teamId === teamId && c.round === round
            );
            const total = roundConfigs[round] || 5;

            const completedIndices = teamCheckpoints.map((c) =>
              Number(c.checkpoint)
            );
            const maxCompleted =
              completedIndices.length > 0 ? Math.max(...completedIndices) : 0;
            const progressPercent = (maxCompleted / total) * 100;
            const scoreOutOf10 = ((maxCompleted / total) * 10).toFixed(2);

            return (
              <div key={round} className="mb-8">
                <h3 className="text-lg font-semibold mb-2 text-white">{round}</h3>
                <div className="w-full max-w-4xl mx-auto px-4">
                  <div className="relative flex items-center justify-between mb-3">
                    {Array.from({ length: total }).map((_, i) => {
                      const cpt = teamCheckpoints.find(
                        (c) => Number(c.checkpoint) === i + 1
                      );
                      const isReached = i + 1 <= maxCompleted;
                      return (
                        <div
                          key={i}
                          className="flex flex-col items-center w-full text-center"
                        >
                          <div
                            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-bold transition-all duration-300 shadow ${
                              isReached
                                ? "bg-green-400 border-emerald-300 text-black animate-pulse"
                                : "bg-slate-900 border-slate-500 text-slate-400"
                            }`}
                          >
                            {i + 1}
                          </div>
                          <span className="text-xs mt-2 text-slate-400 font-mono">
                            P{i + 1}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-1 text-center">
                            🌡️ {cpt?.temp ?? "-"}°C<br />💧 {cpt?.humidity ?? "-"}%
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="relative w-full h-[6px] bg-slate-700 rounded-full">
                    <div
                      className="absolute h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all duration-700"
                      style={{ width: `${progressPercent}%` }}
                    ></div>
                  </div>
                  <p className="mt-2 text-center text-sm text-slate-400 italic tracking-wide">
                    {maxCompleted} / {total} checkpoints completed —{" "}
                    <span className="text-white font-semibold">
                      Score: {scoreOutOf10} / 10
                    </span>
                  </p>
                </div>
              </div>
            );
          })}

          {/* 🔢 Media scorurilor */}
          <div className="mt-4 text-center text-indigo-300 font-semibold">
            Average Score: {
              (rounds.reduce((acc, round) => {
                const teamCheckpoints = checkpoints.filter(
                  (c) => c.teamId === teamId && c.round === round
                );
                const total = roundConfigs[round] || 5;
                const maxCompleted = teamCheckpoints.length > 0
                  ? Math.max(...teamCheckpoints.map((c) => Number(c.checkpoint)))
                  : 0;
                return acc + (maxCompleted / total) * 10;
              }, 0) / rounds.length).toFixed(2)
            } / 10
          </div>
        </div>

        {/* 🎯 Final Scores */}
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg mt-12">
          <h2 className="text-2xl font-semibold mb-4">🎯 Final Scores</h2>
          {probes.length === 0 ? (
            <p className="text-slate-400">No probes defined yet.</p>
          ) : (
            <ul className="space-y-2 mb-4">
              {probes.map((probe) => (
                <li key={probe} className="flex justify-between">
                  <span>{probe}</span>
                  <span className="font-bold text-green-400">
                    {scores[probe] !== undefined
                      ? Number(scores[probe]).toFixed(2)
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <hr className="border-slate-600 my-4" />

          {/* Final Grade Calculation */}
          {(() => {
            const mpWeight = 20;
            const mpAvg = rounds.length > 0
              ? (
                  rounds.reduce((acc, round) => {
                    const teamCheckpoints = checkpoints.filter(
                      (c) => c.teamId === teamId && c.round === round
                    );
                    const total = roundConfigs[round] || 5;
                    const maxCompleted =
                      teamCheckpoints.length > 0
                        ? Math.max(...teamCheckpoints.map((c) => Number(c.checkpoint)))
                        : 0;
                    return acc + (maxCompleted / total) * 10;
                  }, 0) / rounds.length
                ).toFixed(2)
              : 0;

            let totalOther = 0;
            let totalWeight = 0;
            for (const probe of probes) {
              const weight = probeWeights[probe] || 0;
              const score = scores[probe] ?? 0;
              totalOther += (score * weight) / 100;
              totalWeight += weight;
            }

            const finalGrade =
              (Number(mpAvg) * mpWeight) / 100 + totalOther;

            return (
              <>
                <div className="text-xl font-bold text-right text-indigo-300">
                  Final Grade: {finalGrade.toFixed(2)} / 10
                </div>
                {totalWeight > 80 && (
                  <p className="text-right text-sm text-red-400 mt-2 italic">
                    ⚠️ Total probe weights exceed 80%. Grade adjusted accordingly.
                  </p>
                )}
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
