import React, { useState, useEffect } from "react";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, getDocs, doc, getDoc } from "firebase/firestore";
import { FileText, Plus, User as UserIcon, Calendar, Search, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

import { NotificationService } from "../services/notificationService";

interface EHRRecord {
  id: string;
  patientId: string;
  doctorId: string;
  diagnosis: string;
  prescription: string;
  notes: string;
  createdAt: any;
}

export default function EHR() {
  const [records, setRecords] = useState<EHRRecord[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [patients, setPatients] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [userNames, setUserNames] = useState<Record<string, string>>({});

  // Form state
  const [selectedPatient, setSelectedPatient] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [prescription, setPrescription] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const fetchRole = async () => {
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (userSnap.exists()) {
          const role = userSnap.data().role;
          setUserRole(role);

          if (role === "doctor") {
            const patientsSnap = await getDocs(query(collection(db, "users"), where("role", "==", "patient")));
            setPatients(patientsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }
    };
    fetchRole();
  }, []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !userRole) return;

    const q = query(
      collection(db, "ehr"),
      where(userRole === "doctor" ? "doctorId" : "patientId", "==", user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newRecords = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EHRRecord));
      setRecords(newRecords);

      // Resolve names for new records
      newRecords.forEach(async (record) => {
        const targetId = userRole === "doctor" ? record.patientId : record.doctorId;
        if (!userNames[targetId]) {
          try {
            const snap = await getDoc(doc(db, "users", targetId));
            if (snap.exists()) {
              setUserNames(prev => ({ ...prev, [targetId]: snap.data().displayName || snap.data().email }));
            }
          } catch (e) {
            console.error("Error resolving name:", e);
          }
        }
      });
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "ehr");
    });

    return () => unsubscribe();
  }, [userRole]);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, "ehr"), {
        patientId: selectedPatient,
        doctorId: auth.currentUser?.uid,
        diagnosis,
        prescription,
        notes,
        createdAt: serverTimestamp(),
      });

      // Notify patient
      const doctorName = auth.currentUser?.displayName || auth.currentUser?.email || "Your doctor";
      await NotificationService.createNotification(
        selectedPatient,
        "New Medical Record",
        `${doctorName} has added a new record to your health history regarding: ${diagnosis}.`,
        "ehr"
      );

      setShowAdd(false);
      setDiagnosis("");
      setPrescription("");
      setNotes("");
    } catch (error) {
      console.error("Error adding record:", error);
    }
  };

  const filteredRecords = records.filter(r => 
    r.diagnosis.toLowerCase().includes(search.toLowerCase()) ||
    r.patientId.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="pt-24 pb-12 px-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-blue-600" />
            Electronic Health Records
          </h1>
          <p className="text-gray-500 mt-1">Secure and encrypted medical history</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search records..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-12 pr-6 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none w-full md:w-64 transition-all"
            />
          </div>
          {userRole === "doctor" && (
            <button
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-2xl font-semibold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 whitespace-nowrap"
            >
              <Plus className="w-5 h-5" />
              <span>New Record</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {filteredRecords.map((record) => (
          <motion.div
            key={record.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-3xl p-8 border border-gray-100 shadow-sm hover:shadow-md transition-all"
          >
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                    <FileText className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">{record.diagnosis}</h3>
                    <p className="text-sm text-gray-500">Record ID: {record.id}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6">
                  <div>
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Prescription</h4>
                    <div className="p-4 bg-gray-50 rounded-2xl text-gray-700 font-medium">
                      {record.prescription || "No prescription provided"}
                    </div>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Clinical Notes</h4>
                    <p className="text-gray-600 leading-relaxed">
                      {record.notes}
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:w-64 flex flex-col gap-3 p-6 bg-gray-50 rounded-3xl border border-gray-100">
                <div className="flex items-center gap-3 text-sm">
                  <UserIcon className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-500">{userRole === "doctor" ? "Patient" : "Doctor"}:</span>
                  <span className="font-bold text-gray-900">
                    {userNames[userRole === "doctor" ? record.patientId : record.doctorId] || "Loading..."}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-500">Date:</span>
                  <span className="font-bold text-gray-900">
                    {record.createdAt?.toDate ? format(record.createdAt.toDate(), "PPP") : "Recent"}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        ))}

        {filteredRecords.length === 0 && (
          <div className="py-20 text-center bg-gray-50 rounded-3xl border-2 border-dashed border-gray-200">
            <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 font-medium">No medical records found</p>
          </div>
        )}
      </div>

      {/* Add Record Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl max-w-2xl w-full p-10 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-2xl font-bold text-gray-900 mb-8">Create Medical Record</h2>
            <form onSubmit={handleAddRecord} className="space-y-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Patient</label>
                <select
                  value={selectedPatient}
                  onChange={(e) => setSelectedPatient(e.target.value)}
                  className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  required
                >
                  <option value="">Select patient...</option>
                  {patients.map(p => (
                    <option key={p.uid} value={p.uid}>{p.displayName} ({p.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Diagnosis</label>
                <input
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="e.g. Acute Bronchitis"
                  className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Prescription</label>
                <textarea
                  value={prescription}
                  onChange={(e) => setPrescription(e.target.value)}
                  placeholder="Medications and dosage..."
                  className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all h-24 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Clinical Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detailed observations..."
                  className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all h-32 resize-none"
                  required
                />
              </div>
              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="flex-1 py-4 text-gray-600 font-bold hover:bg-gray-50 rounded-2xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-4 bg-blue-600 text-white font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                >
                  Save Record
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
