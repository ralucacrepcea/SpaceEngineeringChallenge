import React, { useState, useEffect } from "react";
import { db } from "../firebase";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  setDoc,
  deleteDoc,
  getDoc,
} from "firebase/firestore";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import RoundManager from "../components/RoundManager";
import { useNavigate } from "react-router-dom";

export default function ManageProbesPage() {
  const [probes, setProbes] = useState([]);
  const [probeRename, setProbeRename] = useState({});
  const [probeWeights, setProbeWeights] = useState({});
  const [rounds, setRounds] = useState([]);
  const [roundConfigs, setRoundConfigs] = useState({});
  const [newRound, setNewRound] = useState("");
  const [newProbe, setNewProbe] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      const probesSnap = await getDocs(collection(db, "probes"));
      const probeList = [];
      const weights = {};

      for (const docSnap of probesSnap.docs) {
        const data = docSnap.data();
        probeList.push(docSnap.id);
        weights[docSnap.id] = data.weight ?? 0;
      }

      setProbes(probeList);
      setProbeWeights(weights);

      const roundsSnap = await getDocs(collection(db, "rounds"));
      const roundsData = roundsSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setRounds(roundsData.map((r) => r.id));
      const config = {};
      roundsData.forEach((doc) => {
        config[doc.id] = doc.totalCheckpoints || 5;
      });
      setRoundConfigs(config);
    };

    fetchData();
  }, []);

  const handleAddRound = async () => {
    const trimmed = newRound.trim();
    if (!trimmed) return;
    await setDoc(doc(db, "rounds", trimmed), {
      createdAt: new Date(),
      totalCheckpoints: 5,
    });
    setRounds((prev) => [...prev, trimmed]);
    setRoundConfigs((prev) => ({ ...prev, [trimmed]: 5 }));
    setNewRound("");
  };

  const handleDeleteRound = async (roundName) => {
    await deleteDoc(doc(db, "rounds", roundName));
    setRounds((prev) => prev.filter((r) => r !== roundName));
    setRoundConfigs((prev) => {
      const copy = { ...prev };
      delete copy[roundName];
      return copy;
    });
  };

  const handleChangeTotalCheckpoints = async (round, value) => {
    const val = Math.max(1, Number(value));
    await updateDoc(doc(db, "rounds", round), { totalCheckpoints: val });
    setRoundConfigs((prev) => ({ ...prev, [round]: val }));
  };

  const handleAddProbe = async () => {
    const trimmed = newProbe.trim();
    if (!trimmed) return;
    await setDoc(doc(db, "probes", trimmed), { createdAt: new Date(), weight: 0 });
    setProbes((prev) => [...prev, trimmed]);
    setProbeWeights((prev) => ({ ...prev, [trimmed]: 0 }));
    setNewProbe("");
  };

  const handleDeleteProbe = async (probeName) => {
    await deleteDoc(doc(db, "probes", probeName));
    setProbes((prev) => prev.filter((p) => p !== probeName));
    setProbeWeights((prev) => {
      const copy = { ...prev };
      delete copy[probeName];
      return copy;
    });
  };

  const handleRenameProbe = async (oldName) => {
    const newName = probeRename[oldName]?.trim();
    if (!newName || newName === oldName) return;

    const oldDoc = await getDoc(doc(db, "probes", oldName));
    const weight = oldDoc.exists() ? oldDoc.data().weight ?? 0 : 0;

    await setDoc(doc(db, "probes", newName), { createdAt: new Date(), weight });
    await deleteDoc(doc(db, "probes", oldName));

    setProbes((prev) => prev.map((p) => (p === oldName ? newName : p)));
    setProbeRename((prev) => {
      const copy = { ...prev };
      delete copy[oldName];
      return copy;
    });
    setProbeWeights((prev) => {
      const copy = { ...prev };
      copy[newName] = copy[oldName];
      delete copy[oldName];
      return copy;
    });
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white p-8 flex flex-col items-center">
      <ToastContainer position="top-center" />
      <button
        onClick={() => navigate("/professor")}
        className="mb-6 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-md border border-slate-600 flex items-center gap-2"
      >
        ⬅️ Back to Dashboard
      </button>

      <h1 className="text-3xl font-bold text-indigo-400 mb-6">🛠️ Manage Probes</h1>

      <div className="w-full max-w-2xl">
        <RoundManager
          rounds={rounds}
          roundConfigs={roundConfigs}
          newRound={newRound}
          setNewRound={setNewRound}
          handleAddRound={handleAddRound}
          handleDeleteRound={handleDeleteRound}
          handleChangeTotalCheckpoints={handleChangeTotalCheckpoints}
        />

        <div className="h-4" />
        <div className="h-4" />

        <h3 className="text-lg font-bold text-white mb-4 text-center">
          📍 Manage Probes
        </h3>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="New probe name"
            value={newProbe}
            onChange={(e) => setNewProbe(e.target.value)}
            className="bg-slate-700 px-4 py-2 rounded-md border border-slate-600 text-white w-full"
          />
          <button
            onClick={handleAddProbe}
            className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-md font-semibold text-white sm:w-auto w-full"
          >
            ➕Add
          </button>
        </div>

        {/* Existing Probes */}
        <div className="mt-10 space-y-4 flex flex-col items-center w-full">
          {probes.map((probe) => (
            <div
              key={probe}
              className="flex flex-wrap items-center justify-center gap-3 border-b border-slate-600 pb-3 w-full"
            >
              <input
                value={probeRename[probe] ?? probe}
                onChange={(e) =>
                  setProbeRename((prev) => ({
                    ...prev,
                    [probe]: e.target.value,
                  }))
                }
                className="bg-slate-700 px-3 py-1 w-64 border border-slate-600 rounded text-white"
              />

              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={probeWeights[probe] ?? ""}
                onChange={(e) => {
                  let raw = e.target.value;
                  const clean = raw.replace(/\D/g, "");
                  const numeric = Math.min(80, Number(clean));
                  setProbeWeights((prev) => ({
                    ...prev,
                    [probe]: isNaN(numeric) ? "" : numeric,
                  }));
                }}
                className="w-20 text-center bg-slate-700 px-2 py-1 border border-slate-600 rounded text-white"
              />
              <span className="text-sm text-slate-400">%</span>

              <button
                onClick={async () => {
                  const currentWeight = parseInt(probeWeights[probe]) || 0;
                  const totalWeight = Object.entries(probeWeights).reduce(
                    (acc, [key, val]) => acc + (key === probe ? 0 : parseInt(val) || 0),
                    0
                  ) + currentWeight;

                  if (totalWeight > 80) {
                    toast.error(`❌ Cannot save. Total weight would be ${totalWeight}%, which exceeds the 80% limit.`);
                    return;
                  }

                  try {
                    await updateDoc(doc(db, "probes", probe), {
                      weight: currentWeight,
                    });
                    toast.success("✅ Weight saved");
                  } catch (error) {
                    toast.error("❌ Failed to save weight");
                  }
                }}
                className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded"
              >
                💾 Save Weight
              </button>

              <button
                onClick={() => handleRenameProbe(probe)}
                className="bg-yellow-400 hover:bg-yellow-500 text-black px-3 py-1 rounded"
              >
                ✏️ Rename Probe
              </button>

              <button
                onClick={() => handleDeleteProbe(probe)}
                className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded"
              >
                🗑️ Delete Probe
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}