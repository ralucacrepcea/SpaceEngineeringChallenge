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
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import RoundManager from "../components/RoundManager";
import { useNavigate } from "react-router-dom";

/* ---------------- Helpers pentru sincronizarea checkpoints ---------------- */

function generateSecret(len = 24) {
  // crypto sigur, dacă există (în browser)
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
  }
  // fallback
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function syncCheckpointsForRound(roundId, total) {
  const N = Math.max(0, Number(total) || 0);

  // 1) luăm toate checkpoint-urile rundei (fără orderBy -> nu mai cere index)
  const qCp = query(
    collection(db, "checkpoints"),
    where("roundId", "==", roundId)
  );
  const snap = await getDocs(qCp);
  const existing = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(a.order) - Number(b.order));

  const byOrder = new Map(existing.map((cp) => [Number(cp.order), cp]));
  const batch = writeBatch(db);

  // 2) 1..N: create/update & isActive:true
  for (let order = 1; order <= N; order++) {
    const cp = byOrder.get(order);
    if (!cp) {
      const ref = doc(collection(db, "checkpoints"));
      batch.set(ref, {
        roundId,
        order,
        isActive: true,
        label: `P${order}`,
        secret: generateSecret(24),
      });
    } else {
      const ref = doc(db, "checkpoints", cp.id);
      batch.update(ref, {
        order,
        isActive: true,
        label: cp.label ?? `P${order}`,
      });
    }
  }

  // 3) >N: dezactivează (sau șterge; vezi varianta comentată)
  for (const cp of existing) {
    if (Number(cp.order) > N) {
      const ref = doc(db, "checkpoints", cp.id);
      batch.update(ref, { isActive: false });
      // Dacă preferi să le ștergi complet:
      // batch.delete(ref);
    }
  }

  await batch.commit();
}

async function deleteAllCheckpointsForRound(roundId) {
  const qCp = query(collection(db, "checkpoints"), where("roundId", "==", roundId));
  const snap = await getDocs(qCp);
  const batch = writeBatch(db);
  snap.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

/* ---------------- Componenta principală ---------------- */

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
      // probes + weights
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

      // rounds + config (acceptă și câmpul vechi imbricat)
      const roundsSnap = await getDocs(collection(db, "rounds"));
      const roundsData = roundsSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setRounds(roundsData.map((r) => r.id));
      const config = {};
      roundsData.forEach((r) => {
        const t = r.totalCheckpoints ?? r.checkpoints?.totalCheckpoints ?? 5;
        config[r.id] = Number(t) || 5;
      });
      setRoundConfigs(config);
    };

    fetchData();
  }, []);

  /* ---------------- CRUD Rounds + Sync Checkpoints ---------------- */

  const handleAddRound = async () => {
    const trimmed = newRound.trim();
    if (!trimmed) return;

    const initialTotal = 5;
    await setDoc(doc(db, "rounds", trimmed), {
      createdAt: new Date(),
      totalCheckpoints: initialTotal,
    });

    // sincronizează checkpoints (creează P1..P5)
    await syncCheckpointsForRound(trimmed, initialTotal);

    setRounds((prev) => [...prev, trimmed]);
    setRoundConfigs((prev) => ({ ...prev, [trimmed]: initialTotal }));
    setNewRound("");
    toast.success(`✅ Round "${trimmed}" added with ${initialTotal} checkpoints.`);
  };

  const handleDeleteRound = async (roundName) => {
    // șterge runda
    await deleteDoc(doc(db, "rounds", roundName));
    // șterge toate checkpoint-urile aferente
    await deleteAllCheckpointsForRound(roundName);

    setRounds((prev) => prev.filter((r) => r !== roundName));
    setRoundConfigs((prev) => {
      const copy = { ...prev };
      delete copy[roundName];
      return copy;
    });
    toast.info(`🗑️ Round "${roundName}" deleted (and its checkpoints).`);
  };

  const handleChangeTotalCheckpoints = async (round, value) => {
    const val = Math.max(1, Number(value) || 1);
    // 1) update round
    await updateDoc(doc(db, "rounds", round), { totalCheckpoints: val });
    // 2) sync checkpoints (creează/activează/dezactivează)
    await syncCheckpointsForRound(round, val);

    setRoundConfigs((prev) => ({ ...prev, [round]: val }));
    toast.success(`✅ ${round}: total checkpoints set to ${val}.`);
  };

  /* ---------------- CRUD Probes (nemodificat) ---------------- */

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
                    (acc, [key, val]) =>
                      acc + (key === probe ? 0 : parseInt(val) || 0),
                    0
                  ) + currentWeight;

                  if (totalWeight > 80) {
                    toast.error(
                      `❌ Cannot save. Total weight would be ${totalWeight}%, which exceeds the 80% limit.`
                    );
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
