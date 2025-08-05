import { useEffect, useState } from "react";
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
  const [sensorData, setSensorData] = useState({});

  const [teams, setTeams] = useState([]);
  const [probes, setProbes] = useState([]);
  const [rounds, setRounds] = useState([]);
  const [roundConfigs, setRoundConfigs] = useState({});
  const [checkpoints, setCheckpoints] = useState([]);
  const [probeWeights, setProbeWeights] = useState({});
  const [fullName, setFullName] = useState("Professor");

  useEffect(() => {
    const rtdb = getDatabase();
    const dataRef = dbRef(rtdb, "readings"); // presupun că datele sunt sub nodul readings
    const unsubscribe = onValue(dataRef, (snapshot) => {
      const data = snapshot.val() || {};
      setSensorData(data);
    });
  
    return () => unsubscribe();
  }, []);
  

  useEffect(() => {
    const fetchData = async () => {
      const teamsSnap = await getDocs(collection(db, "teams"));
      setTeams(teamsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })));

      const probesSnap = await getDocs(collection(db, "probes"));
      setProbes(probesSnap.docs.map((doc) => doc.id));

      const weightsSnap = await getDocs(collection(db, "probeWeights"));
        const weights = {};
        weightsSnap.docs.forEach((doc) => {
        weights[doc.id] = doc.data().weight;
        });
        setProbeWeights(weights);

      const roundsSnap = await getDocs(collection(db, "rounds"));
      const roundsData = roundsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setRounds(roundsData.map((r) => r.id));
      const config = {};
      roundsData.forEach((doc) => {
        config[doc.id] = doc.totalCheckpoints || 5;
      });
      setRoundConfigs(config);

      const auth = getAuth();
      const user = auth.currentUser;
      if (user) {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        const data = userDoc.data();
        if (data?.firstName) {
          setFullName(`${data.firstName} ${data.lastName ?? ""}`);
        }
      }
    };

    const unsubscribe = onSnapshot(collection(db, "checkpoints"), (snap) => {
      setCheckpoints(snap.docs.map((doc) => doc.data()));
    });

    fetchData();
    return () => unsubscribe();
  }, []);
  const handleLogout = () => {
    const auth = getAuth();
    auth.signOut().then(() => {
      window.location.href = "/";
    });
  };

  const handleScoreChange = async (teamId, probeName, value) => {
    const ref = doc(db, "teams", teamId);
    const docSnap = await getDoc(ref);
    const scores = docSnap.data().scores || {};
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
      {/* 🔝 Topbar */}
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
        {/* 🔧 Title and Manage Probes Button */}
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

          // ✅ Probele Mission Performance sunt toate rundele
          const missionRounds = rounds;

          return (
            <div key={teamId} className="mb-10 p-6 bg-slate-800 rounded-lg border border-slate-700">
              <h3 className="text-2xl font-bold mb-6">{name}</h3>

              {/* ✅ Probe Scores */}
              {probes.length > 0 && (
            <div className="mb-6 p-4 bg-slate-900 border border-indigo-500 rounded-xl shadow">
                <h4 className="text-lg font-semibold text-indigo-400 mb-4">📊 Probe Scores</h4>
                <table className="w-full text-left text-slate-300 mb-2">
                <thead>
                    <tr>
                    {probes.map((probe) => (
                        <th key={probe} className="pb-2 pr-4 font-semibold">{probe}</th>
                    ))}
                    </tr>
                </thead>
                <tbody>
                    <tr>
                    {probes.map((probe) => (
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


            {/* 🚀 Mission Performance */}
                <div className="mb-6 p-4 bg-slate-900 border border-indigo-500 rounded-xl shadow">
                <h4 className="text-lg font-semibold text-indigo-400 mb-6">
                    🚀 Mission Performance – Trial {team.name}
                </h4>

                {(() => {
                    const allScores = [];

                    const content = missionRounds.map((round) => {
                    const total = roundConfigs[round] || 5;
                    const teamCheckpoints = checkpoints.filter(
                        (c) => c.teamId === team.id && c.round === round
                    );
                    const completedIndices = teamCheckpoints.map((c) =>
                        Number(c.checkpoint)
                    );
                    const maxCompleted =
                        completedIndices.length > 0
                        ? Math.max(...completedIndices)
                        : 0;
                    const progressPercent = (maxCompleted / total) * 100;
                    const score = ((maxCompleted / total) * 10).toFixed(2);
                    allScores.push(Number(score));

                    return (
                        <div key={round} className="mb-10">
                        <div className="text-center text-slate-300 font-medium mb-2">
                            {round}
                        </div>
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
                                        ? "bg-green-400 border-emerald-300 text-black"
                                        : "bg-slate-900 border-slate-500 text-slate-400"
                                    }`}
                                >
                                    {i + 1}
                                </div>
                                <span className="text-xs mt-2 text-slate-400 font-mono">
                                    P{i + 1}
                                </span>
                                <div className="text-[10px] text-slate-400 mt-1 text-center">
                                    {(() => {
                                    const temp = sensorData?.[team.id]?.[round]?.[cpt?.checkpoint]?.temp;
                                    const humidity = sensorData?.[team.id]?.[round]?.[cpt?.checkpoint]?.humidity;
                                    return (
                                        <>
                                        🌡️ {temp !== undefined ? `${temp}°C` : "-°C"}
                                        <br />
                                        💧 {humidity !== undefined ? `${humidity}%` : "-%"}
                                        </>
                                    );
                                    })()}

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

                        <p className="mt-2 text-sm text-center text-slate-400 italic">
                            {maxCompleted} / {total} checkpoints —{" "}
                            <span className="text-white font-semibold">
                            Score: {score}/10
                            </span>
                        </p>
                        </div>
                    );
                    });

                    const averageScore =
                    allScores.length > 0
                        ? (allScores.reduce((acc, val) => acc + val, 0) / allScores.length).toFixed(2)
                        : "N/A";

                        const missionPerformanceWeight = 20;
                        const missionPerformanceAvg = averageScore !== "N/A" ? Number(averageScore) : 0;
    
                        let otherWeighted = 0;
                        for (const probe of probes) {
                        const weight = probeWeights[probe] || 0;
                        const score = scores[probe] ?? 0;
                        otherWeighted += (score * weight) / 100;
                        }
    
                        const finalScore = ((missionPerformanceAvg * missionPerformanceWeight) / 100) + otherWeighted;

                    return (
                    <>
                        {content}
                        <p className="mt-4 text-center text-lg text-white font-bold">
                        Average Score: <span className="text-green-400">{averageScore}</span> / 10
                        </p>
                        <p className="mt-2 text-center text-xl text-yellow-300 font-bold">
                        Final Grade: <span className="text-yellow-400">{finalScore.toFixed(2)} / 10</span>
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