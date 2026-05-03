import React, { useState, useEffect } from "react";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, getDocs, doc, getDoc } from "firebase/firestore";
import { format, addHours, startOfHour, isSameDay } from "date-fns";
import { Calendar as CalendarIcon, Clock, User as UserIcon, Video, Plus, CheckCircle2, AlertCircle, CreditCard, Upload, Image as ImageIcon, Settings, LayoutGrid, Calendar as CalendarNavIcon } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import { updateDoc, deleteDoc } from "firebase/firestore";

import { NotificationService } from "../services/notificationService";
import CalendarView from "../components/CalendarView";

interface Appointment {
  id: string;
  doctorId: string;
  patientId: string;
  startTime: any;
  status: string;
  type: string;
  doctorName?: string;
  patientName?: string;
}

export default function Dashboard() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const [paymentScreenshot, setPaymentScreenshot] = useState<string | null>(null);
  const [doctorPaymentDetails, setDoctorPaymentDetails] = useState("");
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [viewingScreenshot, setViewingScreenshot] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [busySlots, setBusySlots] = useState<any[]>([]);
  const [availability, setAvailability] = useState<any[]>([]);
  const [showAddAvailability, setShowAddAvailability] = useState(false);
  const [newAvailStart, setNewAvailStart] = useState("");
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    // Get user role and details
    const fetchRole = async () => {
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (userSnap.exists()) {
          const data = userSnap.data();
          setUserRole(data.role);
          if (data.role === "doctor") {
            setDoctorPaymentDetails(data.paymentDetails || "");
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }
    };
    fetchRole();

    // Fetch doctors for patients
    const fetchDoctors = async () => {
      try {
        const docsSnap = await getDocs(query(collection(db, "users"), where("role", "==", "doctor")));
        setDoctors(docsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, "users");
      }
    };
    fetchDoctors();
  }, []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !userRole) return;

    const q = query(
      collection(db, "appointments"),
      where(userRole === "doctor" ? "doctorId" : "patientId", "==", user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const apps = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Appointment));
      setAppointments(apps.sort((a, b) => b.startTime?.seconds - a.startTime?.seconds));

      // Resolve names
      apps.forEach(async (app) => {
        const targetId = userRole === "doctor" ? app.patientId : app.doctorId;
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
      handleFirestoreError(error, OperationType.LIST, "appointments");
    });

    return () => unsubscribe();
  }, [userRole]);

  useEffect(() => {
    if (userRole === "patient" && selectedDoctor) {
      const q = query(
        collection(db, "busy_slots"),
        where("doctorId", "==", selectedDoctor)
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setBusySlots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      return () => unsubscribe();
    } else if (userRole === "doctor") {
      // Doctors see their own busy slots too (though they are same as appointments mostly)
      const q = query(
        collection(db, "busy_slots"),
        where("doctorId", "==", auth.currentUser?.uid)
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setBusySlots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      return () => unsubscribe();
    }
  }, [selectedDoctor, userRole]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !userRole) return;

    const q = query(
      collection(db, "availability"),
      where(userRole === "doctor" ? "doctorId" : "doctorId", "==", userRole === "doctor" ? user.uid : selectedDoctor),
      where("status", "==", "open")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAvailability(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => unsubscribe();
  }, [userRole, selectedDoctor]);

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedSlot || !paymentScreenshot) {
      alert("Please select a doctor, an available slot, and upload payment proof.");
      return;
    }

    const slot = availability.find(s => s.id === selectedSlot);
    if (!slot) return;

    try {
      const startTime = slot.startTime.toDate();
      const endTime = slot.endTime.toDate();

      const docRef = await addDoc(collection(db, "appointments"), {
        doctorId: selectedDoctor,
        patientId: auth.currentUser?.uid,
        startTime,
        endTime,
        status: "scheduled",
        paymentScreenshot,
        paymentStatus: "pending",
        type: "telehealth",
        createdAt: serverTimestamp(),
      });

      // Update availability slot status
      await updateDoc(doc(db, "availability", selectedSlot), {
        status: "booked"
      });

      // Create busy slot
      await addDoc(collection(db, "busy_slots"), {
        doctorId: selectedDoctor,
        startTime,
        endTime,
        appointmentId: docRef.id
      });

      // Notify doctor
      const patientName = auth.currentUser?.displayName || auth.currentUser?.email || "A patient";
      await NotificationService.createNotification(
        selectedDoctor,
        "New Appointment Booked",
        `${patientName} has booked a telehealth consultation for ${format(new Date(selectedTime), "PPP p")}.`,
        "appointment"
      );

      setShowBooking(false);
      setPaymentScreenshot(null);
      setSelectedSlot(null);
    } catch (error) {
      console.error("Booking error:", error);
    }
  };

  const handleAddAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAvailStart) return;

    try {
      const start = new Date(newAvailStart);
      const end = addHours(start, 1);

      await addDoc(collection(db, "availability"), {
        doctorId: auth.currentUser?.uid,
        startTime: start,
        endTime: end,
        status: "open",
        createdAt: serverTimestamp()
      });

      setShowAddAvailability(false);
      setNewAvailStart("");
    } catch (error) {
      console.error("Error adding availability:", error);
    }
  };

  const handleUpdateDoctorProfile = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setIsUpdatingProfile(true);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        paymentDetails: doctorPaymentDetails
      });
      alert("Payment details updated successfully!");
    } catch (error) {
      console.error("Error updating profile:", error);
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPaymentScreenshot(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const selectedDoctorData = doctors.find(d => d.uid === selectedDoctor);

  return (
    <div className="pt-24 pb-12 px-6 max-w-7xl mx-auto">
      {userRole === "doctor" && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-10 bg-white rounded-3xl p-8 border border-gray-100 shadow-sm"
        >
          <div className="flex items-center gap-3 mb-6">
            <Settings className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">Doctor Payment Settings</h2>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Your Payment Details (Bank/UPI)</label>
              <textarea
                value={doctorPaymentDetails}
                onChange={(e) => setDoctorPaymentDetails(e.target.value)}
                placeholder="Enter details for patients to pay you (e.g., UPI ID, Bank Account Number, etc.)"
                className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all h-24 resize-none"
              />
            </div>
            <div className="flex gap-4">
              <button
                onClick={handleUpdateDoctorProfile}
                disabled={isUpdatingProfile}
                className="bg-blue-600 text-white px-8 py-3 rounded-2xl font-bold hover:bg-blue-700 transition-all disabled:opacity-50"
              >
                {isUpdatingProfile ? "Updating..." : "Save Payment Details"}
              </button>
              <button
                onClick={() => setShowAddAvailability(true)}
                className="flex items-center gap-2 bg-green-600 text-white px-8 py-3 rounded-2xl font-bold hover:bg-green-700 transition-all"
              >
                <Plus className="w-5 h-5" />
                <span>Add Free Time Slot</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}

      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Your Appointments</h1>
          <p className="text-gray-500 mt-1">Manage your healthcare schedule</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-white p-1 rounded-2xl border border-gray-100 flex shadow-sm">
            <button
              onClick={() => setViewMode("list")}
              className={`p-2 rounded-xl transition-all ${viewMode === "list" ? "bg-blue-50 text-blue-600 shadow-sm" : "text-gray-400 hover:text-gray-600"}`}
              title="List View"
            >
              <LayoutGrid className="w-5 h-5" />
            </button>
            <button
              onClick={() => setViewMode("calendar")}
              className={`p-2 rounded-xl transition-all ${viewMode === "calendar" ? "bg-blue-50 text-blue-600 shadow-sm" : "text-gray-400 hover:text-gray-600"}`}
              title="Calendar View"
            >
              <CalendarNavIcon className="w-5 h-5" />
            </button>
          </div>
          {userRole === "patient" && (
            <button
              onClick={() => setShowBooking(true)}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-2xl font-semibold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
            >
              <Plus className="w-5 h-5" />
              <span>Book Appointment</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === "calendar" ? (
        <CalendarView 
          appointments={appointments} 
          availabilitySlots={availability}
          userRole={userRole}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence mode="popLayout">
            {appointments.map((app) => (
              <motion.div
                key={app.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all group"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center group-hover:bg-blue-600 transition-colors">
                    <CalendarIcon className="w-6 h-6 text-blue-600 group-hover:text-white" />
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                    app.status === "scheduled" ? "bg-blue-100 text-blue-700" :
                    app.status === "completed" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"
                  }`}>
                    {app.status}
                  </span>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex items-center gap-3 text-gray-900 font-bold">
                    <UserIcon className="w-4 h-4 text-gray-400" />
                    <span>
                      {userRole === "doctor" ? "Patient" : "Doctor"}:{" "}
                      {userNames[userRole === "doctor" ? app.patientId : app.doctorId] || "Loading..."}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-gray-600">
                    <Clock className="w-4 h-4 text-gray-400" />
                    <span>{app.startTime?.toDate ? format(app.startTime.toDate(), "PPP p") : "Pending..."}</span>
                  </div>
                  {(app as any).paymentScreenshot && (
                    <button 
                      onClick={() => setViewingScreenshot((app as any).paymentScreenshot)}
                      className="flex items-center gap-2 text-blue-600 text-sm font-bold hover:underline"
                    >
                      <ImageIcon className="w-4 h-4" />
                      View Payment Proof
                    </button>
                  )}
                </div>

                {app.status === "scheduled" && (
                  <button
                    onClick={() => navigate(`/telehealth/${app.id}`)}
                    className="w-full flex items-center justify-center gap-2 bg-gray-900 text-white py-3 rounded-xl font-semibold hover:bg-blue-600 transition-all"
                  >
                    <Video className="w-5 h-5" />
                    <span>Join Consultation</span>
                  </button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {appointments.length === 0 && (
            <div className="col-span-full py-20 text-center bg-gray-50 rounded-3xl border-2 border-dashed border-gray-200">
              <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 font-medium">No appointments found</p>
            </div>
          )}
        </div>
      )}

      {/* Booking Modal */}
      {showBooking && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl"
          >
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Book Appointment</h2>
            <form onSubmit={handleBookAppointment} className="space-y-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Select Doctor</label>
                <select
                  value={selectedDoctor}
                  onChange={(e) => setSelectedDoctor(e.target.value)}
                  className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  required
                >
                  <option value="">Choose a specialist...</option>
                  {doctors.map(doc => (
                    <option key={doc.uid} value={doc.uid}>{doc.displayName} - {doc.specialization || "General"}</option>
                  ))}
                </select>
              </div>

              {selectedDoctorData && (
                <div className="space-y-4">
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                    <div className="flex items-center gap-2 mb-2 text-blue-900 font-bold">
                      <CreditCard className="w-4 h-4" />
                      <span>Doctor's Payment Info</span>
                    </div>
                    <p className="text-sm text-blue-800 whitespace-pre-wrap">
                      {selectedDoctorData.paymentDetails || "No payment details provided by this doctor yet."}
                    </p>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Doctor Availability</label>
                    <CalendarView 
                      appointments={[]} 
                      busySlots={busySlots}
                      availabilitySlots={availability}
                      userRole="patient"
                    />
                    <p className="text-[10px] text-gray-400 mt-2 italic">* Green slots are available for booking.</p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Select Available Slot</label>
                <div className="grid grid-cols-2 gap-3">
                  {availability.length > 0 ? (
                    availability.map(slot => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedSlot(slot.id)}
                        className={`p-3 rounded-xl text-sm font-medium border transition-all ${
                          selectedSlot === slot.id 
                            ? "bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-100" 
                            : "bg-white border-gray-100 text-gray-600 hover:border-blue-200"
                        }`}
                      >
                        {format(slot.startTime.toDate(), "MMM d, HH:mm")}
                      </button>
                    ))
                  ) : (
                    <p className="col-span-2 text-sm text-gray-400 text-center py-4 bg-gray-50 rounded-xl">
                      No free slots available for this doctor.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Upload Payment Screenshot</label>
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                    id="payment-upload"
                    required
                  />
                  <label
                    htmlFor="payment-upload"
                    className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-200 rounded-2xl cursor-pointer hover:bg-gray-50 transition-all"
                  >
                    {paymentScreenshot ? (
                      <div className="flex flex-col items-center">
                        <CheckCircle2 className="w-8 h-8 text-green-500 mb-2" />
                        <span className="text-sm text-gray-600">Screenshot uploaded</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <Upload className="w-8 h-8 text-gray-400 mb-2" />
                        <span className="text-sm text-gray-600">Click to upload proof</span>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setShowBooking(false)}
                  className="flex-1 py-4 text-gray-600 font-bold hover:bg-gray-50 rounded-2xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-4 bg-blue-600 text-white font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
      {/* Add Availability Modal */}
      {showAddAvailability && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl"
          >
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Add Availability</h2>
            <form onSubmit={handleAddAvailability} className="space-y-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Start Time</label>
                <input
                  type="datetime-local"
                  value={newAvailStart}
                  onChange={(e) => setNewAvailStart(e.target.value)}
                  className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  required
                  min={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                />
                <p className="text-xs text-gray-400 mt-2 italic">* Slots are 1 hour long by default.</p>
              </div>
              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddAvailability(false)}
                  className="flex-1 py-4 text-gray-600 font-bold hover:bg-gray-50 rounded-2xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-4 bg-green-600 text-white font-bold rounded-2xl hover:bg-green-700 transition-all shadow-lg shadow-green-100"
                >
                  Add Slot
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Screenshot Viewer Modal */}
      {viewingScreenshot && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[100] flex items-center justify-center p-6" onClick={() => setViewingScreenshot(null)}>
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-4xl w-full flex flex-col items-center"
          >
            <img src={viewingScreenshot} alt="Payment Proof" className="max-h-[80vh] rounded-2xl shadow-2xl" />
            <button 
              onClick={() => setViewingScreenshot(null)}
              className="mt-6 bg-white text-gray-900 px-8 py-3 rounded-2xl font-bold hover:bg-gray-100 transition-all"
            >
              Close Preview
            </button>
          </motion.div>
        </div>
      )}
    </div>
  );
}
