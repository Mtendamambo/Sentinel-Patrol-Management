import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  doc, 
  getDoc, 
  getDocs, 
  collection, 
  setDoc,
  updateDoc,
  arrayUnion,
  query,
  where,
  orderBy,
  limit
} from 'firebase/firestore';
import { 
  Shield, 
  MapPin, 
  Scan, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowLeft,
  Camera,
  Play,
  Square,
  History,
  LogIn
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from '../lib/firebase';
import { Premise, Checkpoint, PatrolSession, ScanEvent, Shift } from '../types';

export default function GuardPatrol() {
  const { premiseId } = useParams();
  const navigate = useNavigate();
  const [premise, setPremise] = useState<Premise | null>(null);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [activeSession, setActiveSession] = useState<PatrolSession | null>(null);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [scannedLogs, setScannedLogs] = useState<ScanEvent[]>([]);
  
  // Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [isNfcScanning, setIsNfcScanning] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (premiseId) {
      fetchPremiseData(premiseId);
      checkForActiveSession(premiseId);
      checkForActiveShift();
    }
    return () => {
      stopScanner();
      stopNfcScan();
    };
  }, [premiseId]);

  const checkForActiveShift = async () => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'shifts'),
      where('guardId', '==', auth.currentUser.uid),
      where('status', '==', 'active'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      setActiveShift({ id: snap.docs[0].id, ...snap.docs[0].data() } as Shift);
    }
  };

  const fetchPremiseData = async (pId: string) => {
    const pDoc = await getDoc(doc(db, 'premises', pId));
    if (pDoc.exists()) {
      setPremise({ id: pDoc.id, ...pDoc.data() } as Premise);
      
      const cSnapshot = await getDocs(collection(db, `premises/${pId}/checkpoints`));
      setCheckpoints(cSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Checkpoint)));
    }
  };

  const checkForActiveSession = async (pId: string) => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'patrols'),
      where('guardId', '==', auth.currentUser.uid),
      where('premiseId', '==', pId),
      where('status', '==', 'active'),
      limit(1)
    );
    const qSnapshot = await getDocs(q);
    if (!qSnapshot.empty) {
      const session = { id: qSnapshot.docs[0].id, ...qSnapshot.docs[0].data() } as PatrolSession;
      setActiveSession(session);
      fetchSessionScans(session.id);
    }
  };

  const fetchSessionScans = async (sessionId: string) => {
    const q = query(
      collection(db, `patrols/${sessionId}/scans`),
      orderBy('timestamp', 'desc')
    );
    const qSnapshot = await getDocs(q);
    setScannedLogs(qSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as ScanEvent)));
  };

  const startPatrol = async () => {
    if (!auth.currentUser || !premiseId) return;
    const docRef = doc(collection(db, 'patrols'));
    const session: PatrolSession = {
      id: docRef.id,
      guardId: auth.currentUser.uid,
      premiseId: premiseId,
      startTime: new Date().toISOString(),
      status: 'active',
      scannedCheckpoints: []
    };
    await setDoc(docRef, session);
    setActiveSession(session);
  };

  const stopPatrol = async () => {
    if (!activeSession) return;
    await updateDoc(doc(db, 'patrols', activeSession.id), {
      status: 'completed',
      endTime: new Date().toISOString()
    });
    setActiveSession(null);
    setScannedLogs([]);
    navigate('/');
  };

  const startScanner = () => {
    setIsScanning(true);
    setScannerError(null);
    
    setTimeout(() => {
      const config = { fps: 10, qrbox: { width: 250, height: 250 } };
      const html5QrCode = new Html5Qrcode("reader");
      scannerRef.current = html5QrCode;
      
      html5QrCode.start(
        { facingMode: "environment" },
        config,
        (decodedText) => {
          handleScanSuccess(decodedText, 'qr');
        },
        (errorMessage) => {
          // Failure callback
        }
      ).catch(err => {
        setScannerError("Camera access denied or could not be found.");
      });
    }, 100);
  };

  const stopScanner = async () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      await scannerRef.current.stop();
      scannerRef.current = null;
    }
    setIsScanning(false);
  };

  const startNfcScan = async () => {
    if (!('NDEFReader' in window)) {
      alert("NFC is not supported on this device or browser.");
      return;
    }

    try {
      setIsNfcScanning(true);
      const ndef = new (window as any).NDEFReader();
      await ndef.scan();
      
      ndef.onreading = (event: any) => {
        const message = event.message;
        for (const record of message.records) {
          if (record.recordType === "text") {
            const textDecoder = new TextDecoder(record.encoding);
            const data = textDecoder.decode(record.data);
            handleScanSuccess(data, 'nfc');
            stopNfcScan();
            break;
          }
        }
      };

      ndef.onreadingerror = () => {
        alert("NFC Reading Error. Try again.");
        setIsNfcScanning(false);
      };

    } catch (error) {
      console.error("NFC Scan Error:", error);
      alert("Could not start NFC scan. Ensure NFC is enabled.");
      setIsNfcScanning(false);
    }
  };

  const stopNfcScan = () => {
    setIsNfcScanning(false);
  };

  const handleScanSuccess = async (data: string, type: 'qr' | 'nfc') => {
    if (type === 'qr') await stopScanner();
    
    try {
      const parsed = JSON.parse(data);
      if (parsed.type === 'checkpoint' && parsed.pId === premiseId && activeSession) {
        // Log the scan with GPS
        navigator.geolocation.getCurrentPosition(async (pos) => {
          const scanId = doc(collection(db, `patrols/${activeSession.id}/scans`)).id;
          const scan: ScanEvent = {
            id: scanId,
            sessionId: activeSession.id,
            checkpointId: parsed.cId,
            guardId: auth.currentUser!.uid,
            timestamp: new Date().toISOString(),
            scanType: type,
            location: {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude
            },
            isGpsVerified: true
          };

          const sessionRef = doc(db, 'patrols', activeSession.id);
          const scanRef = doc(db, `patrols/${activeSession.id}/scans`, scanId);
          
          await setDoc(scanRef, scan);
          await updateDoc(sessionRef, {
            scannedCheckpoints: arrayUnion(parsed.cId),
            lastScanTimestamp: new Date().toISOString()
          });

          fetchSessionScans(activeSession.id);
        }, (err) => {
          alert("GPS location is required for verification. Please enable location services.");
        });
      } else {
        alert("Invalid checkpoint data for this premise.");
      }
    } catch (err) {
      alert("Could not read tag/code data.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      {/* Header */}
      <header className="p-4 border-b border-white/10 flex items-center justify-between">
        <button onClick={() => navigate('/')} className="p-2 hover:bg-white/10 rounded-full transition-colors">
          <ArrowLeft size={24} />
        </button>
        <div className="flex flex-col items-center">
           <Shield size={20} className="text-blue-400 mb-0.5" />
           <h1 className="text-sm font-black uppercase tracking-widest leading-none">{premise?.name || 'Loading Beat...'}</h1>
           <div className="flex items-center gap-1.5 mt-1">
              <div className={`w-1.5 h-1.5 rounded-full ${activeShift ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse' : 'bg-red-500'}`}></div>
              <span className={`text-[8px] font-black uppercase tracking-tighter ${activeShift ? 'text-green-500' : 'text-red-500'}`}>
                {activeShift ? 'Clocked In' : 'Clocked Out'}
              </span>
           </div>
        </div>
        <div className="w-10"></div>
      </header>

      {/* Main Area */}
      <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-6">
        {!activeSession ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            {!activeShift ? (
              <motion.div 
                initial={{ scale: 0.9 }}
                animate={{ scale: 1 }}
                className="bg-orange-600/20 border border-orange-500/50 p-6 rounded-3xl mb-8 flex flex-col items-center"
              >
                <div className="bg-orange-500 p-3 rounded-2xl mb-4">
                  <LogIn className="text-white" size={32} />
                </div>
                <h2 className="text-xl font-bold text-orange-400 mb-2">Shift Not Started</h2>
                <p className="text-slate-400 text-sm font-medium max-w-[240px]">
                  You must clock in back at the dashboard to start this patrol session.
                </p>
              </motion.div>
            ) : (
              <div className="w-24 h-24 bg-blue-600/20 rounded-full flex items-center justify-center mb-6">
                <Play className="text-blue-500 fill-current ml-1" size={40} />
              </div>
            )}
            
            <h2 className="text-2xl font-bold mb-2 tracking-tight">Ready to start patrol?</h2>
            <p className="text-slate-400 mb-8 max-w-xs text-sm font-medium leading-relaxed">
              Scan-in at premise checkpoints will be logged with timestamps and GPS verification.
            </p>
            <motion.div
              className="w-full max-w-sm"
              initial={activeShift ? { scale: 1 } : {}}
              animate={activeShift ? { 
                scale: [1, 1.02, 1],
                boxShadow: [
                  "0 0 0px rgba(59, 130, 246, 0)",
                  "0 0 20px rgba(59, 130, 246, 0.3)",
                  "0 0 0px rgba(59, 130, 246, 0)"
                ]
              } : {}}
              transition={{ 
                duration: 2, 
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              <button 
                onClick={startPatrol}
                disabled={!activeShift}
                className={`w-full py-5 rounded-2xl font-black uppercase tracking-widest text-sm shadow-xl transition-all ${
                  !activeShift 
                  ? 'bg-slate-800 text-slate-600 cursor-not-allowed opacity-50' 
                  : 'bg-blue-600 text-white shadow-blue-900/40 hover:bg-blue-500 active:scale-95 ring-4 ring-blue-600/10'
                }`}
              >
                Start Session
              </button>
            </motion.div>
            {!activeShift && (
              <button 
                onClick={() => navigate('/')}
                className="mt-6 text-slate-500 font-bold text-sm uppercase tracking-widest"
              >
                Go back to Clock In
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Status Card */}
            <div className="bg-slate-800 rounded-3xl p-6 border border-white/5 relative overflow-hidden">
               <div className="flex items-center justify-between mb-8 relative z-10">
                  <div>
                     <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider mb-1">Session Duration</p>
                     <p className="text-xl font-mono font-bold text-blue-400">
                        {new Date(activeSession.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        <span className="text-slate-500 text-xs ml-2 font-normal italic">Started</span>
                     </p>
                  </div>
                  <div className="text-right">
                     <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider mb-1">Progress</p>
                     <p className="text-xl font-bold">
                        <span className="text-blue-400">{scannedLogs.length}</span>
                        <span className="text-slate-500 text-sm"> / {checkpoints.length} Checkpoints</span>
                     </p>
                  </div>
               </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-10">
                    <button 
                      onClick={startScanner}
                      className="bg-white text-slate-900 py-4 rounded-2xl font-bold flex flex-col items-center justify-center gap-2 shadow-lg"
                    >
                      <div className="bg-blue-600 p-2 rounded-lg">
                        <Camera size={20} className="text-white" />
                      </div>
                      <span className="text-xs uppercase tracking-wider">Scan QR</span>
                    </button>
                    <button 
                      onClick={startNfcScan}
                      className={`py-4 rounded-2xl font-bold flex flex-col items-center justify-center gap-2 shadow-lg transition-all ${isNfcScanning ? 'bg-orange-500 text-white animate-pulse' : 'bg-slate-700 text-white'}`}
                    >
                      <div className={`${isNfcScanning ? 'bg-white text-orange-500' : 'bg-orange-500 text-white'} p-2 rounded-lg`}>
                        <Scan size={20} />
                      </div>
                      <span className="text-xs uppercase tracking-wider">{isNfcScanning ? 'Listening...' : 'Scan NFC'}</span>
                    </button>
                    <button 
                      onClick={stopPatrol}
                      className="bg-red-600/10 border border-red-500/30 text-red-500 py-4 rounded-2xl font-bold flex flex-col items-center justify-center gap-2"
                    >
                      <div className="bg-red-600 p-2 rounded-lg">
                        <Square size={20} className="text-white fill-current" />
                      </div>
                      <span className="text-xs uppercase tracking-wider">End Patrol</span>
                    </button>
                  </div>

               {/* Design element */}
               <div className="absolute top-0 right-0 p-4 opacity-5">
                  <ActivityIndicator />
               </div>
            </div>

            {/* Scan History */}
            <div className="flex-1 flex flex-col">
               <div className="flex items-center gap-2 mb-4 px-2">
                  <History size={16} className="text-slate-500" />
                  <h3 className="font-bold text-slate-400 uppercase tracking-[0.2em] text-[10px]">Recent Activity</h3>
               </div>
               
               <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {scannedLogs.map((log) => {
                      const cp = checkpoints.find(c => c.id === log.checkpointId);
                      return (
                        <motion.div 
                          key={log.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="bg-white/5 border border-white/5 rounded-2xl p-4 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-4">
                            <div className="bg-green-500/20 p-2 rounded-full">
                              <CheckCircle2 size={20} className="text-green-500" />
                            </div>
                            <div>
                               <p className="font-bold text-sm tracking-tight">{cp?.name || 'Unknown Post'}</p>
                               <p className="text-[10px] text-slate-500 font-mono italic">
                                  {new Date(log.timestamp).toLocaleTimeString()}
                               </p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end">
                             <div className="flex items-center gap-1 text-[8px] font-black uppercase text-blue-500 bg-blue-500/10 px-2 py-0.5 rounded-full">
                                <MapPin size={8} />
                                GPS OK
                             </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                  
                  {scannedLogs.length === 0 && (
                    <div className="h-40 flex flex-col items-center justify-center border-2 border-dashed border-white/5 rounded-3xl opacity-50">
                       <Scan size={24} className="mb-2" />
                       <p className="text-xs font-bold uppercase tracking-widest text-slate-500 underline underline-offset-8">Scan to log first point</p>
                    </div>
                  )}
               </div>
            </div>
          </>
        )}
      </main>

      {/* Scanner Overlay */}
      {isScanning && (
        <div className="fixed inset-0 bg-slate-950 z-50 flex flex-col">
           <div className="p-6 flex items-center justify-between">
              <h2 className="font-bold text-white uppercase tracking-widest text-sm">Align QR Code</h2>
              <button 
                onClick={stopScanner}
                className="bg-white/10 p-2 rounded-full text-white"
              >
                <ArrowLeft size={20} />
              </button>
           </div>
           
           <div className="flex-1 relative flex items-center justify-center p-4">
              <div id="reader" className="w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl"></div>
              
              {/* Fake scanner frame */}
              <div className="absolute w-64 h-64 border-2 border-blue-500 rounded-3xl pointer-events-none flex items-center justify-center">
                 <div className="absolute inset-0 bg-blue-500/10 animate-pulse rounded-3xl"></div>
                 <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white -translate-x-2 -translate-y-2 rounded-tl-xl"></div>
                 <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white translate-x-2 -translate-y-2 rounded-tr-xl"></div>
                 <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white -translate-x-2 translate-y-2 rounded-bl-xl"></div>
                 <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white translate-x-2 translate-y-2 rounded-br-xl"></div>
              </div>

              {scannerError && (
                <div className="absolute bottom-10 left-4 right-4 bg-red-600 p-4 rounded-xl flex items-center gap-3 text-sm font-bold">
                   <AlertTriangle size={18} />
                   {scannerError}
                </div>
              )}
           </div>

           <div className="p-10 text-center">
              <p className="text-slate-500 text-xs font-bold uppercase tracking-[0.3em]">Processing Secure Feed...</p>
           </div>
        </div>
      )}
    </div>
  );
}

function ActivityIndicator() {
  return (
    <div className="flex items-center gap-1">
      {[1,2,3,4,5].map(i => (
        <div 
          key={i} 
          className="w-1 bg-blue-500/20" 
          style={{ 
            height: `${Math.random() * 20 + 10}px`,
            animation: `pulse ${Math.random() * 0.5 + 0.5}s infinite alternate`
          }}
        ></div>
      ))}
      <style>{`
        @keyframes pulse {
          from { opacity: 0.1; height: 10px; }
          to { opacity: 1; height: 30px; }
        }
      `}</style>
    </div>
  );
}
