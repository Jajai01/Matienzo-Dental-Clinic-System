import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import ConsoleSidebar from '../sidebar';

const MANILA_TIME_ZONE = 'Asia/Manila';

const formatManilaDate = (value) => {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', {
    timeZone: MANILA_TIME_ZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatManilaTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    timeZone: MANILA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });
};

const MedicalRecord = ({ user, setUser }) => {
  const [treatmentHistory, setTreatmentHistory] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [photos, setPhotos] = useState([]); // 🔑 Photos state
  const [messages, setMessages] = useState([]);
  const [isDoctorActive, setIsDoctorActive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Carousel Indices State
  const [activeRxIndex, setActiveRxIndex] = useState(0);
  const [pastRxIndex, setPastRxIndex] = useState(0);
  const [treatmentIndex, setTreatmentIndex] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0); // 🔑 Photo Carousel Index State

  // State to handle the floating chat window toggle
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const chatEndRef = useRef(null);

  // State for Photo Upload
  const [uploadFile, setUploadFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');

  // BULLETPROOF DATA FETCHING
  useEffect(() => {
    const fetchAllData = async () => {
      setIsLoading(true);
      const patientId = user?.patientId || user?._id;

      if (!patientId) {
        setIsLoading(false);
        return;
      }

      try {
        const [profileRes, medicalRes, chatRes, statusRes] = await Promise.all([
          axios.get(`${import.meta.env.VITE_API_URL}/api/profile/${patientId}`).catch(e => e.response || { data: {} }),
          axios.get(`${import.meta.env.VITE_API_URL}/api/medical-records/${patientId}`).catch(e => e.response || { data: {} }),
          axios.get(`${import.meta.env.VITE_API_URL}/api/chats/patient/${patientId}`).catch(e => e.response || { data: {} }),
          axios.get(`${import.meta.env.VITE_API_URL}/api/admin/doctor-status`).catch(e => e.response || { data: { isActive: false } })
        ]);

        if (profileRes.data && profileRes.data.user) {
          setUser(prevUser => ({ ...prevUser, ...profileRes.data.user }));
        }

        if (chatRes.data && chatRes.data.success) {
          setMessages(chatRes.data.messages || []);
        }

        if (medicalRes.data && medicalRes.data.success) {
          setTreatmentHistory([...(medicalRes.data.history || [])].reverse());
          setPrescriptions([...(medicalRes.data.prescriptions || [])].reverse());
          setPhotos(medicalRes.data.photos || []); // 🔑 Load uploaded photos array
        }

        setIsDoctorActive(statusRes.data?.isActive || false);
      } catch (error) {
        console.error("Critical error in data fetching pipeline:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchAllData();
  }, [user?.patientId, setUser]);

  // STATUS UPDATE EFFECT
  useEffect(() => {
    const patientId = user?.patientId || user?._id;
    if (patientId) {
      axios.put(`${import.meta.env.VITE_API_URL}/api/status/${patientId}`, { status: "online" })
        .catch(err => console.error("Status update failed", err));
    }
  }, [user?.patientId]);

  // Scroll to bottom when messages change OR when chat is opened
  useEffect(() => {
    if (isChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isChatOpen]);

  // 🔑 FORMAT DATE & TIME FOR CHAT BUBBLES
  const formatMessageDateTime = (msg) => {
    if (!msg) return '';
    if (msg.date && msg.time) return `${msg.date} • ${msg.time}`;
    if (msg.timestamp) {
      const dateStr = formatManilaDate(msg.timestamp);
      const timeStr = msg.time || formatManilaTime(msg.timestamp);
      return `${dateStr} • ${timeStr}`;
    }
    return msg.time || '';
  };

  // 🔑 HANDLE OPEN CHAT & MARK MESSAGES AS READ IN MONGODB
  const handleToggleChat = async () => {
    const nextState = !isChatOpen;
    setIsChatOpen(nextState);

    if (nextState) {
      const patientId = user?.patientId || user?._id;
      if (!patientId) return;

      const hasUnread = messages.some(m => m.sender !== 'patient' && !m.read);
      if (hasUnread) {
        setMessages(prev => prev.map(m => m.sender !== 'patient' ? { ...m, read: true } : m));

        try {
          await axios.patch(`${import.meta.env.VITE_API_URL}/api/chats/patient/${patientId}/read`, {
            readerRole: 'patient'
          });
        } catch (err) {
          console.error("Failed to mark chat as read", err);
        }
      }
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    const patientId = user?.patientId || user?._id;
    const now = new Date();
    const currentDate = formatManilaDate(now);
    const currentTime = formatManilaTime(now);

    const messageToSend = newMessage;
    const tempMessage = {
      id: Date.now(),
      sender: 'patient',
      text: messageToSend,
      date: currentDate,
      time: currentTime,
      read: true
    };

    setMessages((prev) => [...prev, tempMessage]);
    setNewMessage('');

    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/api/chats`, {
        patientId,
        sender: 'patient',
        message: messageToSend,
        text: messageToSend,
        date: currentDate,
        time: currentTime
      });
    } catch (error) {
      console.error("Failed to send chat message:", error);
    }
  };

  // ⏱️ EXPIRATION HELPERS & PRESCRIPTION SORTING
  const getPrescriptionExpiryDisplay = (rx) => {
    if (rx?.expiryDate) {
      return formatManilaDate(rx.expiryDate);
    }
    const issuedMs = new Date(rx?.date).getTime();
    if (!isNaN(issuedMs)) {
      return formatManilaDate(new Date(issuedMs + 30 * 24 * 60 * 60 * 1000));
    }
    return 'N/A';
  };

  const isPrescriptionExpired = (rx) => {
    if (rx?.status === 'Archived' || rx?.status === 'Expired') return true;
    const nowMs = Date.now();
    if (rx?.expiryDate) {
      const expMs = new Date(rx.expiryDate).getTime();
      if (!isNaN(expMs)) return nowMs > expMs;
    }
    const issueDate = new Date(rx?.date).getTime();
    if (!isNaN(issueDate)) {
      return (nowMs - issueDate) > 30 * 24 * 60 * 60 * 1000;
    }
    return false;
  };

  const activePrescriptions = prescriptions.filter(rx => {
    if (rx.status && rx.status !== 'Active') return false;
    return !isPrescriptionExpired(rx);
  });

  const pastPrescriptions = prescriptions.filter(rx => isPrescriptionExpired(rx));

  // 📸 PHOTO UPLOAD HANDLER
  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!uploadFile) return;

    const patientId = user?.patientId || user?._id;
    const formData = new FormData();
    formData.append('image', uploadFile);
    formData.append('patientId', patientId);

    setIsUploading(true);
    setUploadMessage('');

    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/medical-records/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (response.data.success) {
        setUploadMessage('Photo uploaded successfully!');
        setUploadFile(null);
        if (response.data.photos) {
          setPhotos(response.data.photos);
        } else {
          const medRes = await axios.get(`${import.meta.env.VITE_API_URL}/api/medical-records/${patientId}`);
          if (medRes.data.success) {
            setPhotos(medRes.data.photos || []);
          }
        }
      } else {
        setUploadMessage('Failed to upload photo.');
      }
    } catch (error) {
      console.error("Upload failed:", error);
      setUploadMessage(error.response?.data?.message || 'Failed to upload photo.');
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadMessage(''), 4000);
    }
  };

  // Helper to fix localhost vs production image URLs
  const getImageUrl = (url) => {
    if (!url) return '';
    const trimmed = String(url).trim();

    if (
      trimmed.startsWith('https://') ||
      (trimmed.startsWith('http://') &&
        !trimmed.includes('localhost') &&
        !trimmed.includes('127.0.0.1'))
    ) {
      return trimmed;
    }

    const cleanedPath = trimmed.replace(/^https?:\/\/[^/]+/, '').replace(/^\/+/, '');
    const rawBase = (import.meta.env.VITE_API_URL || '').trim();
    if (!rawBase) return `/${cleanedPath}`;

    const normalizedBase = /^https?:\/\//i.test(rawBase)
      ? rawBase.replace(/\/+$/, '')
      : `https://${rawBase.replace(/\/+$/, '')}`;

    return `${normalizedBase}/${cleanedPath}`;
  };

  // 🔑 Calculate unread messages from doctor
  const unreadCount = messages.filter(m => m.sender !== 'patient' && !m.read).length;

  if (isLoading) {
    return (
      <div className="flex w-full min-h-screen bg-slate-50 items-center justify-center">
        <span className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
      </div>
    );
  }

  return (
    <div className="flex w-full min-h-screen bg-slate-50 text-slate-900 antialiased font-sans relative">
      <ConsoleSidebar user={user} setUser={setUser} />

      <main className="flex-1 pl-64 min-h-screen flex flex-col">
        <div className="max-w-7xl w-full mx-auto p-8 md:p-10 space-y-8">

          <div className="border-b border-slate-200 pb-6 text-left">
            <h1 className="text-3xl font-black text-slate-900 tracking-tight">Medical Profile</h1>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

            {/* LEFT COLUMN: Patient Info & Prescriptions */}
            <div className="lg:col-span-7 space-y-6">
              {/* Patient Info Card */}
              <div className="bg-white border-2 border-slate-200/80 rounded-3xl p-6 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-6">
                    <div className="w-16 h-16 bg-slate-100 border-2 border-slate-200 rounded-full flex items-center justify-center text-2xl font-bold text-slate-400 shrink-0 uppercase">
                      {user?.firstName?.charAt(0) || 'P'}
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-950 tracking-tight">{user?.firstName} {user?.lastName}</h2>
                      <p className="text-xs text-slate-500 font-medium mt-1 uppercase tracking-wider">Patient ID: {user?.patientId}</p>
                    </div>
                  </div>
                  <div className="px-4 py-2 bg-slate-100 rounded-full flex items-center gap-2 border border-slate-200">
                    <div className={`w-2 h-2 rounded-full ${user?.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`}></div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">{user?.isOnline ? 'Active Now' : 'Offline'}</span>
                  </div>
                </div>

                {/* Personal Details Grid */}
                <div className="grid grid-cols-2 gap-4 pt-6 border-t border-slate-100">
                  <div><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Date of Birth</label><p className="text-sm font-bold text-slate-800">{user?.birthdate || 'N/A'}</p></div>
                  <div><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Gender</label><p className="text-sm font-bold text-slate-800">{user?.gender || 'N/A'}</p></div>
                  <div><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label><p className="text-sm font-bold text-slate-800 truncate">{user?.email}</p></div>
                  <div><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone Number</label><p className="text-sm font-bold text-slate-800">{user?.contactNumber || 'N/A'}</p></div>
                  <div className="col-span-2"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Address</label><p className="text-sm font-bold text-slate-800">{[user?.address, user?.city, user?.province, user?.zipCode].filter(Boolean).join(', ') || 'Address not provided'}</p></div>
                </div>
              </div>

              {/* PRESCRIPTIONS MODULE WITH CAROUSELS */}
              <div className="bg-white border-2 border-slate-200/80 rounded-3xl p-6 shadow-sm flex flex-col gap-6">

                {/* ACTIVE PRESCRIPTIONS CAROUSEL */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-950 uppercase tracking-wider flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      Active Prescriptions
                    </h3>
                    {activePrescriptions.length > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500">
                          {(activeRxIndex % activePrescriptions.length) + 1} of {activePrescriptions.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveRxIndex(prev => (prev - 1 + activePrescriptions.length) % activePrescriptions.length)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold transition-colors cursor-pointer shadow-sm"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveRxIndex(prev => (prev + 1) % activePrescriptions.length)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold transition-colors cursor-pointer shadow-sm"
                        >
                          ›
                        </button>
                      </div>
                    )}
                  </div>

                  {activePrescriptions.length > 0 ? (() => {
                    const rx = activePrescriptions[activeRxIndex % activePrescriptions.length];
                    return (
                      <div key={rx._id || rx.id} className="border border-emerald-100 bg-emerald-50/30 rounded-xl p-4 flex flex-col">
                        <div className="flex justify-between items-center mb-3">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">{rx.medicine}</h4>
                            <p className="text-xs text-slate-600 mt-0.5">{rx.dosage}</p>
                          </div>
                          <span className="text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-md">Active</span>
                        </div>
                        <div className="pt-3 border-t border-emerald-100 flex flex-wrap justify-between items-center gap-2">
                          <span className="text-[10px] font-bold text-slate-500">Issued: {formatManilaDate(rx.date)}</span>
                          <span className="text-[10px] font-bold text-amber-700">Expires: {getPrescriptionExpiryDisplay(rx)}</span>
                        </div>
                      </div>
                    );
                  })() : <div className="text-center py-4 text-xs text-slate-400 font-medium italic">No active prescriptions currently.</div>}
                </div>

                {/* PAST / EXPIRED PRESCRIPTIONS CAROUSEL */}
                {pastPrescriptions.length > 0 && (
                  <div className="pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Past Prescriptions</h3>
                      {pastPrescriptions.length > 1 && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-400">
                            {(pastRxIndex % pastPrescriptions.length) + 1} of {pastPrescriptions.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPastRxIndex(prev => (prev - 1 + pastPrescriptions.length) % pastPrescriptions.length)}
                            className="w-6 h-6 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold transition-colors cursor-pointer shadow-sm text-xs"
                          >
                            ‹
                          </button>
                          <button
                            type="button"
                            onClick={() => setPastRxIndex(prev => (prev + 1) % pastPrescriptions.length)}
                            className="w-6 h-6 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold transition-colors cursor-pointer shadow-sm text-xs"
                          >
                            ›
                          </button>
                        </div>
                      )}
                    </div>

                    {(() => {
                      const rx = pastPrescriptions[pastRxIndex % pastPrescriptions.length];
                      return (
                        <div key={rx._id || rx.id} className="border border-slate-100 bg-slate-50 opacity-75 rounded-xl p-4 flex flex-col">
                          <div className="flex justify-between items-center mb-3">
                            <div>
                              <h4 className="text-sm font-bold text-slate-700 line-through decoration-slate-300">{rx.medicine}</h4>
                              <p className="text-xs text-slate-500 mt-0.5">{rx.dosage}</p>
                            </div>
                            <span className="text-[10px] font-extrabold uppercase bg-slate-200 text-slate-500 px-2 py-0.5 rounded-md">Expired</span>
                          </div>
                          <div className="pt-3 border-t border-slate-200/60 flex flex-wrap justify-between items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400">Issued: {formatManilaDate(rx.date)}</span>
                            <span className="text-[10px] font-bold text-red-500">Expired: {getPrescriptionExpiryDisplay(rx)}</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* PHOTO UPLOAD & CAROUSEL MODULE */}
              <div className="bg-white border-2 border-slate-200/80 rounded-3xl p-6 shadow-sm mt-6">
                <h3 className="text-sm font-bold text-slate-950 uppercase tracking-wider mb-2 flex items-center gap-2">
                  <span className="text-lg">📸</span> Upload & View Medical Photos
                </h3>
                <p className="text-xs text-slate-500 font-medium mb-4">
                  Securely upload an image (such as an x-ray or symptom) to send to the clinic, and browse your uploaded documents below in a carousel view.
                </p>

                <form onSubmit={handleFileUpload} className="flex flex-col gap-4 mb-6">
                  <div className="flex items-center justify-center w-full">
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-300 border-dashed rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 transition-colors">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <svg className="w-8 h-8 mb-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
                        <p className="mb-2 text-sm text-slate-500 font-semibold truncate max-w-50">
                          {uploadFile ? uploadFile.name : "Click to select a photo"}
                        </p>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">PNG, JPG or JPEG</p>
                      </div>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/png, image/jpeg, image/jpg"
                        onChange={(e) => setUploadFile(e.target.files[0])}
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={!uploadFile || isUploading}
                    className="w-full bg-[#D4AF37] hover:bg-amber-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-colors text-sm uppercase tracking-wide cursor-pointer"
                  >
                    {isUploading ? 'Uploading to Clinic...' : 'Submit Photo to Doctor'}
                  </button>

                  {uploadMessage && (
                    <p className={`text-xs text-center font-bold ${uploadMessage.includes('success') ? 'text-emerald-600' : 'text-red-500'}`}>
                      {uploadMessage}
                    </p>
                  )}
                </form>

                {/* 🔑 PATIENT UPLOADED PHOTOS CAROUSEL MODULE */}
                <div className="pt-4 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">My Uploaded Documents Carousel</h4>
                    {photos.length > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500">
                          {(photoIndex % photos.length) + 1} of {photos.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPhotoIndex(prev => (prev - 1 + photos.length) % photos.length)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold transition-colors cursor-pointer shadow-sm text-xs"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoIndex(prev => (prev + 1) % photos.length)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold transition-colors cursor-pointer shadow-sm text-xs"
                        >
                          ›
                        </button>
                      </div>
                    )}
                  </div>

                  {photos.length > 0 ? (() => {
                    const currentPhoto = photos[photoIndex % photos.length];
                    const photoUrl = getImageUrl(currentPhoto.url || currentPhoto);
                    return (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col items-center gap-3">
                        <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                          <img
                            src={photoUrl}
                            alt="Patient uploaded medical document"
                            className="w-full h-52 object-contain hover:scale-105 transition-transform duration-300"
                          />
                        </a>
                        <div className="w-full flex justify-between items-center text-xs">
                          <span className="text-slate-400 font-bold">
                            Uploaded: {currentPhoto.date ? formatManilaDate(currentPhoto.date) : 'Recent'}
                          </span>
                          <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-600 hover:underline">
                            View Full Size ↗
                          </a>
                        </div>
                      </div>
                    );
                  })() : (
                    <div className="text-center py-6 text-xs text-slate-400 italic font-medium border-2 border-dashed border-slate-200 rounded-2xl bg-white">
                      No photos uploaded by you yet.
                    </div>
                  )}
                </div>

              </div>

            </div>

            {/* RIGHT COLUMN: Ledger Carousel */}
            <div className="lg:col-span-5">
              <div className="bg-white border-2 border-slate-200/80 rounded-3xl p-6 shadow-sm">

                {/* Carousel Header & Controls */}
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-slate-950 uppercase tracking-wider">Diagnosis & Treatment Ledger</h3>
                  {treatmentHistory.length > 1 && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">
                        {(treatmentIndex % treatmentHistory.length) + 1} of {treatmentHistory.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTreatmentIndex(prev => (prev - 1 + treatmentHistory.length) % treatmentHistory.length)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold transition-colors cursor-pointer shadow-sm"
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        onClick={() => setTreatmentIndex(prev => (prev + 1) % treatmentHistory.length)}
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold transition-colors cursor-pointer shadow-sm"
                      >
                        ›
                      </button>
                    </div>
                  )}
                </div>

                {treatmentHistory.length > 0 ? (() => {
                  const record = treatmentHistory[treatmentIndex % treatmentHistory.length];
                  return (
                    <div key={record._id || record.id || treatmentIndex} className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-sm hover:border-blue-300 transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 border-b border-slate-200/60 pb-3">
                        <div className="flex items-center gap-2.5">
                          <span className="bg-slate-950 text-amber-400 text-[10px] font-bold px-2.5 py-1 rounded-md tracking-wide shadow-sm">
                            {formatManilaDate(record.date)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">Ref: {record.id}</span>
                        </div>
                        <span className="text-[10px] font-bold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-md">
                          👩‍⚕️ {record.dentist}
                        </span>
                      </div>

                      <div className="mb-3">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Performed Procedure</span>
                        <p className="text-sm font-bold text-slate-900">{record.treatment}</p>
                      </div>

                      <div className={`p-3 rounded-xl border ${
                        record.diagnosis === "Pending Notes" || !record.diagnosis
                          ? 'bg-amber-50 border-amber-200 border-dashed'
                          : 'bg-blue-50/50 border-blue-200'
                      }`}>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1 items-center gap-1.5">
                          🩺 Official Doctor's Diagnosis
                        </span>
                        <p className={`text-xs font-medium leading-relaxed ${
                          record.diagnosis === "Pending Notes" || !record.diagnosis
                            ? 'text-amber-700/80 italic'
                            : 'text-slate-800'
                        }`}>
                          {record.diagnosis === "Pending Notes" || !record.diagnosis
                            ? 'The clinical notes for this procedure have not been finalized by the doctor yet.'
                            : record.diagnosis}
                        </p>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="text-center py-6 text-xs text-slate-400 italic font-medium border-2 border-dashed border-slate-200 rounded-2xl">
                    No clinical records found yet.
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* FLOATING CHAT MODULE */}
      <div className="fixed bottom-8 right-8 z-50 flex flex-col items-end">

        {isChatOpen && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl mb-4 overflow-hidden flex flex-col w-87.5 h-125 animate-fadeIn transition-all">

            <div className="bg-slate-950 p-4 flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold text-white tracking-wide">Dra. Anne-Dumas Matienzo</h3>
                {isDoctorActive ? (
                  <span className="text-[10px] text-emerald-400 font-bold uppercase flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></span> Online
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 bg-slate-500 rounded-full"></span> Offline
                  </span>
                )}
              </div>
              <button
                onClick={handleToggleChat}
                className="text-slate-400 hover:text-white transition-colors p-1 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50 scroll-smooth">
              {messages.length === 0 && (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                  Start a conversation with the doctor.
                </div>
              )}
              {messages.map((msg) => (
                <div key={msg._id || msg.id} className={`flex flex-col ${msg.sender === 'patient' ? 'items-end' : 'items-start'}`}>
                  <div className={`px-4 py-2 rounded-2xl text-sm font-medium shadow-sm max-w-[85%] ${msg.sender === 'patient' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none'}`}>
                    {msg.text}
                  </div>
                  <span className="text-[9px] text-slate-400 font-bold mt-1 px-1">
                    {formatMessageDateTime(msg)}
                  </span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="bg-white p-3 border-t border-slate-200">
              <div className="flex items-center gap-2">
                <input
                  className="flex-1 bg-slate-100 border-none rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim()}
                  className="w-10 h-10 bg-[#D4AF37] disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl flex items-center justify-center transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 translate-x-px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* 🔑 FLOATING CHAT BUTTON WITH UNREAD BADGE */}
        <button
          onClick={handleToggleChat}
          className={`w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 hover:scale-105 cursor-pointer relative ${isChatOpen ? 'bg-slate-800 text-white' : 'bg-[#D4AF37] hover:bg-amber-500 text-white'}`}
        >
          {unreadCount > 0 && !isChatOpen && (
            <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center shadow-md animate-bounce border-2 border-white">
              {unreadCount}
            </span>
          )}

          {isChatOpen ? (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"></path></svg>
          )}
        </button>

      </div>

    </div>
  );
};

export default MedicalRecord;