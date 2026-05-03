import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { io, Socket } from "socket.io-client";
import Peer from "simple-peer";
import { auth, db } from "../firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { Video, VideoOff, Mic, MicOff, PhoneOff, User as UserIcon, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";

export default function Telehealth() {
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [appointment, setAppointment] = useState<any>(null);

  const socketRef = useRef<Socket | null>(null);
  const peerRef = useRef<Peer.Instance | null>(null);
  const myVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const fetchAppointment = async () => {
      if (!appointmentId) return;
      const snap = await getDoc(doc(db, "appointments", appointmentId));
      if (snap.exists()) {
        setAppointment(snap.data());
      }
    };
    fetchAppointment();

    // Initialize socket
    socketRef.current = io();

    // Get user media
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      .then((currentStream) => {
        setStream(currentStream);
        if (myVideoRef.current) {
          myVideoRef.current.srcObject = currentStream;
        }

        socketRef.current?.emit("join-room", appointmentId);

        socketRef.current?.on("user-joined", (userId) => {
          console.log("User joined:", userId);
          initiatePeer(currentStream, true);
        });

        socketRef.current?.on("offer", ({ offer, from }) => {
          initiatePeer(currentStream, false, offer);
        });

        socketRef.current?.on("answer", ({ answer }) => {
          peerRef.current?.signal(answer);
        });

        socketRef.current?.on("ice-candidate", ({ candidate }) => {
          peerRef.current?.signal(candidate);
        });
      })
      .catch(err => console.error("Media error:", err));

    return () => {
      stream?.getTracks().forEach(track => track.stop());
      socketRef.current?.disconnect();
      peerRef.current?.destroy();
    };
  }, [appointmentId]);

  const initiatePeer = (currentStream: MediaStream, initiator: boolean, offer?: any) => {
    const peer = new Peer({
      initiator,
      trickle: false,
      stream: currentStream,
    });

    peer.on("signal", (data) => {
      if (initiator) {
        socketRef.current?.emit("offer", { roomId: appointmentId, offer: data });
      } else {
        socketRef.current?.emit("answer", { roomId: appointmentId, answer: data });
      }
    });

    peer.on("stream", (remoteStream) => {
      setRemoteStream(remoteStream);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      setConnected(true);
    });

    if (!initiator && offer) {
      peer.signal(offer);
    }

    peerRef.current = peer;
  };

  const toggleVideo = () => {
    if (stream) {
      const videoTrack = stream.getVideoTracks()[0];
      videoTrack.enabled = !videoTrack.enabled;
      setVideoEnabled(videoTrack.enabled);
    }
  };

  const toggleAudio = () => {
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      audioTrack.enabled = !audioTrack.enabled;
      setAudioEnabled(audioTrack.enabled);
    }
  };

  const endCall = async () => {
    if (appointmentId) {
      await updateDoc(doc(db, "appointments", appointmentId), {
        status: "completed"
      });
    }
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-gray-900 pt-20 pb-10 px-6 flex flex-col">
      <div className="max-w-6xl mx-auto w-full flex-1 flex flex-col gap-6">
        <div className="flex items-center justify-between text-white">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Telehealth Consultation</h1>
              <p className="text-xs text-gray-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-green-500" />
                End-to-end encrypted session
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-gray-800 px-4 py-2 rounded-full border border-gray-700">
            <div className={`w-2 h-2 rounded-full ${connected ? "bg-green-500 animate-pulse" : "bg-red-500"}`} />
            <span className="text-sm font-medium">{connected ? "Connected" : "Waiting for participant..."}</span>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-[400px]">
          {/* Remote Video */}
          <div className="relative bg-gray-800 rounded-3xl overflow-hidden border border-gray-700 shadow-2xl">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            {!connected && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-800/80 backdrop-blur-sm">
                <div className="w-20 h-20 bg-gray-700 rounded-full flex items-center justify-center mb-4">
                  <UserIcon className="w-10 h-10 text-gray-500" />
                </div>
                <p className="text-gray-400 font-medium">Waiting for other participant...</p>
              </div>
            )}
            <div className="absolute bottom-6 left-6 bg-black/40 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10">
              <p className="text-white text-sm font-bold">Patient / Doctor</p>
            </div>
          </div>

          {/* Local Video */}
          <div className="relative bg-gray-800 rounded-3xl overflow-hidden border border-gray-700 shadow-2xl">
            <video
              ref={myVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            {!videoEnabled && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
                <VideoOff className="w-16 h-16 text-gray-700" />
              </div>
            )}
            <div className="absolute bottom-6 left-6 bg-black/40 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10">
              <p className="text-white text-sm font-bold">You (Self)</p>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-6 py-6">
          <button
            onClick={toggleAudio}
            className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${
              audioEnabled ? "bg-gray-800 text-white hover:bg-gray-700" : "bg-red-500 text-white hover:bg-red-600"
            }`}
          >
            {audioEnabled ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
          </button>
          <button
            onClick={endCall}
            className="w-20 h-20 bg-red-600 text-white rounded-full flex items-center justify-center hover:bg-red-700 transition-all shadow-xl shadow-red-900/20"
          >
            <PhoneOff className="w-8 h-8" />
          </button>
          <button
            onClick={toggleVideo}
            className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${
              videoEnabled ? "bg-gray-800 text-white hover:bg-gray-700" : "bg-red-500 text-white hover:bg-red-600"
            }`}
          >
            {videoEnabled ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
          </button>
        </div>
      </div>
    </div>
  );
}
