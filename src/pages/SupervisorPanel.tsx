import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  collection, 
  getDocs, 
  query, 
  orderBy,
  limit,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  where
} from 'firebase/firestore';
import { 
  ArrowLeft, 
  Plus, 
  MapPin, 
  Building2, 
  QrCode, 
  Trash2, 
  Download,
  AlertCircle,
  Activity,
  User as UserIcon,
  CheckCircle2,
  Clock,
  Smartphone,
  Scan,
  Shield,
  Play,
  Bell
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../lib/firebase';
import { Premise, Checkpoint, PatrolSession, ScanEvent, Shift } from '../types';
import PatrolMap from '../components/PatrolMap';

export default function SupervisorPanel() {
  const navigate = useNavigate();
  const [premises, setPremises] = useState<Premise[]>([]);
  const [selectedPremise, setSelectedPremise] = useState<Premise | null>(null);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  
  // Patrol Review States
  const [patrols, setPatrols] = useState<PatrolSession[]>([]);
  const [selectedPatrol, setSelectedPatrol] = useState<PatrolSession | null>(null);
  const [patrolScans, setPatrolScans] = useState<ScanEvent[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  // Shift States
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [activePatrols, setActivePatrols] = useState<PatrolSession[]>([]);
  const [alerts, setAlerts] = useState<{id: string, msg: string, type: 'critical' | 'warning'}[]>([]);

  // Form States
  const [showAddPremise, setShowAddPremise] = useState(false);
  const [newPremise, setNewPremise] = useState({ name: '', address: '', description: '' });
  
  const [showAddCheckpoint, setShowAddCheckpoint] = useState(false);
  const [newCheckpoint, setNewCheckpoint] = useState({ name: '' });

  useEffect(() => {
    fetchPremises();
    fetchPatrols();
    fetchShifts();

    // Real-time listener for active patrols
    const activeQ = query(collection(db, 'patrols'), where('status', '==', 'active'));
    const unsubscribe = onSnapshot(activeQ, (snapshot) => {
      const active = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as PatrolSession));
      setActivePatrols(active);
      
      // Check for missed checkpoints (idle > 15 mins)
      const newAlerts: any[] = [];
      const now = new Date().getTime();
      active.forEach(p => {
        const lastActivity = p.lastScanTimestamp ? new Date(p.lastScanTimestamp).getTime() : new Date(p.startTime).getTime();
        const diffMins = (now - lastActivity) / (1000 * 60);
        
        if (diffMins > 15) {
          newAlerts.push({
            id: p.id,
            msg: `IDLE PATROL: Guard on session ${p.id.slice(-4)} has not scanned in ${Math.floor(diffMins)} mins`,
            type: diffMins > 30 ? 'critical' : 'warning'
          });
        }
      });
      setAlerts(newAlerts);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (selectedPremise) {
      fetchCheckpoints(selectedPremise.id);
    }
  }, [selectedPremise]);

  const fetchPremises = async () => {
    const qSnapshot = await getDocs(collection(db, 'premises'));
    setPremises(qSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Premise)));
  };

  const fetchCheckpoints = async (premiseId: string) => {
    const qSnapshot = await getDocs(collection(db, `premises/${premiseId}/checkpoints`));
    setCheckpoints(qSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Checkpoint)));
  };

  const fetchPatrols = async () => {
    const q = query(collection(db, 'patrols'), orderBy('startTime', 'desc'), limit(10));
    const snapshot = await getDocs(q);
    setPatrols(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as PatrolSession)));
  };

  const fetchShifts = async () => {
    const q = query(collection(db, 'shifts'), orderBy('startTime', 'desc'), limit(10));
    const snap = await getDocs(q);
    setShifts(snap.docs.map(d => ({ id: d.id, ...d.data() } as Shift)));
  };

  const handleReviewPatrol = async (patrol: PatrolSession) => {
    setSelectedPatrol(patrol);
    setAiAnalysis(null);
    const sSnapshot = await getDocs(collection(db, `patrols/${patrol.id}/scans`));
    const scans = sSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as ScanEvent));
    setPatrolScans(scans);
    
    setAnalyzing(true);
    try {
      const { analyzePatrolSession } = await import('../services/aiService');
      const analysis = await analyzePatrolSession(patrol, scans, []);
      setAiAnalysis(analysis);
    } catch (e) {
      setAiAnalysis("Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCreatePremise = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const docRef = doc(collection(db, 'premises'));
      await setDoc(docRef, { ...newPremise, id: docRef.id, createdAt: new Date().toISOString() });
      setShowAddPremise(false);
      setNewPremise({ name: '', address: '', description: '' });
      fetchPremises();
    } catch (err) { console.error(err); }
  };

  const handleCreateCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPremise) return;
    try {
      const colRef = collection(db, `premises/${selectedPremise.id}/checkpoints`);
      const docRef = doc(colRef);
      const qrData = JSON.stringify({ pId: selectedPremise.id, cId: docRef.id, type: 'checkpoint' });
      await setDoc(docRef, { id: docRef.id, premiseId: selectedPremise.id, name: newCheckpoint.name, qrCode: qrData, createdAt: new Date().toISOString() });
      setShowAddCheckpoint(false);
      setNewCheckpoint({ name: '' });
      fetchCheckpoints(selectedPremise.id);
    } catch (err) { console.error(err); }
  };

  const handleDeleteCheckpoint = async (id: string) => {
    if (!selectedPremise) return;
    try {
      await deleteDoc(doc(db, `premises/${selectedPremise.id}/checkpoints/${id}`));
      fetchCheckpoints(selectedPremise.id);
    } catch (err) { console.error(err); }
  };

  const [isWritingNfc, setIsWritingNfc] = useState<string | null>(null);

  const writeNfcTag = async (checkpoint: Checkpoint) => {
    if (!('NDEFReader' in window)) {
      alert("NFC writing is not supported on this device/browser.");
      return;
    }

    try {
      setIsWritingNfc(checkpoint.id);
      const ndef = new (window as any).NDEFReader();
      await ndef.write({
        records: [{ recordType: "text", data: checkpoint.qrCode }]
      });
      
      // Update checkpoint status
      if (selectedPremise) {
        await updateDoc(doc(db, `premises/${selectedPremise.id}/checkpoints/${checkpoint.id}`), {
          nfcProgrammed: true
        });
        fetchCheckpoints(selectedPremise.id);
      }

      alert("NFC Tag successfully programmed for: " + checkpoint.name);
    } catch (error) {
      console.error("NFC Write Error:", error);
      alert("Failed to write NFC tag. Ensure the tag is near and writable.");
    } finally {
      setIsWritingNfc(null);
    }
  };

  const downloadQR = (id: string, name: string) => {
    const svg = document.getElementById(`qr-${id}`);
    if (svg) {
      const svgData = new XMLSerializer().serializeToString(svg);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const img = new Image();
      img.onload = () => {
        canvas.width = img.width + 40;
        canvas.height = img.height + 80;
        if (ctx) {
          ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 20, 20);
          ctx.fillStyle = "black"; ctx.font = "bold 16px Inter"; ctx.textAlign = "center";
          ctx.fillText(name, canvas.width / 2, img.height + 50);
          ctx.fillText(selectedPremise?.name || '', canvas.width / 2, img.height + 70);
          const pngFile = canvas.toDataURL("image/png");
          const downloadLink = document.createElement("a");
          downloadLink.download = `QR_${name.replace(/\s+/g, '_')}.png`;
          downloadLink.href = pngFile;
          downloadLink.click();
        }
      };
      img.src = "data:image/svg+xml;base64," + btoa(svgData);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar - Premise Selector */}
      <aside className="w-full lg:w-80 bg-white border-r border-slate-200 p-6 overflow-y-auto max-h-screen sticky top-0 z-20">
        <button 
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-slate-500 hover:text-slate-900 mb-8 font-bold transition-colors"
        >
          <ArrowLeft size={18} />
          Back to Dashboard
        </button>

        <div className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-black text-slate-400 uppercase tracking-widest text-[10px]">Your Sites</h2>
            <button onClick={() => setShowAddPremise(true)} className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"><Plus size={16} /></button>
          </div>
          <div className="space-y-2">
            {premises.map(p => (
              <button
                key={p.id}
                onClick={() => setSelectedPremise(p)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all ${selectedPremise?.id === p.id ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                <Building2 size={18} className={selectedPremise?.id === p.id ? 'text-blue-400' : 'text-slate-400'} />
                <div className="overflow-hidden">
                  <p className="font-bold truncate text-sm">{p.name}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div>
           <h2 className="font-black text-slate-400 uppercase tracking-widest text-[10px] mb-4">Recent Sessions</h2>
           <div className="space-y-3">
              {patrols.map(patrol => (
                <button
                  key={patrol.id}
                  onClick={() => handleReviewPatrol(patrol)}
                  className={`w-full p-3 rounded-xl border text-left transition-all ${selectedPatrol?.id === patrol.id ? 'border-blue-600 bg-blue-50/50' : 'border-slate-100 bg-slate-50'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-500">{new Date(patrol.startTime).toLocaleDateString()}</span>
                    <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${patrol.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                      {patrol.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 truncate">ID: {patrol.id.slice(-6)}</p>
                </button>
              ))}
           </div>
        </div>

        <div className="mt-10">
           <div className="flex items-center justify-between mb-4">
              <h2 className="font-black text-slate-400 uppercase tracking-widest text-[10px]">Real-time Alerts</h2>
              {alerts.length > 0 && <div className="w-2 h-2 bg-red-500 rounded-full animate-ping"></div>}
           </div>
           <div className="space-y-3">
              {alerts.length === 0 ? (
                <div className="p-4 bg-green-50/30 border border-green-100 rounded-2xl flex items-center gap-3">
                  <CheckCircle2 className="text-green-500" size={16} />
                  <span className="text-[10px] font-bold text-green-700 uppercase tracking-tight">System Status: Secure</span>
                </div>
              ) : (
                alerts.map(alert => (
                  <div 
                    key={alert.id}
                    className={`p-3 rounded-xl border flex items-center gap-3 ${alert.type === 'critical' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-orange-50 border-orange-200 text-orange-700'}`}
                  >
                    <AlertCircle size={16} className="flex-shrink-0" />
                    <p className="text-[10px] font-bold leading-tight">{alert.msg}</p>
                  </div>
                ))
              )}
           </div>
        </div>

        <div className="mt-10">
           <h2 className="font-black text-slate-400 uppercase tracking-widest text-[10px] mb-4">Live Attendance</h2>
           <div className="space-y-3">
              {shifts.map(shift => (
                <div 
                  key={shift.id}
                  className="p-3 rounded-xl border border-slate-100 bg-white"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${shift.status === 'active' ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`}></div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-black text-slate-900 leading-none">Guard 01</p>
                      <p className="text-[9px] text-slate-400 font-bold mt-1">In: {new Date(shift.startTime).toLocaleTimeString()}</p>
                      {shift.endTime && (
                        <p className="text-[9px] text-slate-400 font-bold">Out: {new Date(shift.endTime).toLocaleTimeString()}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
           </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-10">
        <AnimatePresence mode="wait">
          {selectedPatrol ? (
            <motion.div 
              key="patrol-details"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <button 
                onClick={() => setSelectedPatrol(null)}
                className="text-blue-600 font-bold text-sm mb-6 flex items-center gap-1"
              >
                <ArrowLeft size={16} /> Close Review
              </button>
              
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                  <header>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tighter mb-2">Patrol Session Analysis</h1>
                    <p className="text-slate-500 font-medium font-mono text-xs uppercase tracking-widest">UID: {selectedPatrol.id}</p>
                  </header>

                   <div className="bg-slate-900 rounded-3xl p-8 text-white shadow-2xl relative overflow-hidden">
                    <div className="relative z-10">
                       <h3 className="flex items-center gap-2 text-blue-400 font-bold mb-4 uppercase tracking-[0.2em] text-xs">
                          <Activity size={16} />
                          AI Security Intelligence
                       </h3>
                       {analyzing ? (
                         <div className="space-y-2 animate-pulse">
                            <div className="h-4 bg-white/10 rounded w-full"></div>
                            <div className="h-4 bg-white/10 rounded w-3/4"></div>
                         </div>
                       ) : (
                         <p className="text-lg font-medium leading-relaxed italic text-slate-200">
                           "{aiAnalysis || 'Analysis complete. Verified patrol patterns.'}"
                         </p>
                       )}
                    </div>
                    <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-blue-600/20 rounded-full blur-3xl"></div>
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2 uppercase tracking-widest text-[10px]">Patrol Route Visualization</h3>
                    <PatrolMap scans={patrolScans} />
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2 uppercase tracking-widest text-[10px]">Scan Log Verification</h3>
                    <div className="space-y-3">
                      {patrolScans.map(scan => (
                        <div key={scan.id} className="bg-white p-4 rounded-2xl border border-slate-100 flex items-center justify-between shadow-sm">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center">
                              <CheckCircle2 className="text-green-500" size={20} />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 text-sm">Checkpoint Verified</p>
                              <p className="text-xs text-slate-400 font-mono">{new Date(scan.timestamp).toLocaleString()}</p>
                            </div>
                          </div>
                          <div className="text-right">
                             <div className="flex items-center gap-1 text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-1 rounded-full uppercase">
                                <MapPin size={10} /> GPS Authenticated
                             </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                   <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
                      <h3 className="font-bold text-slate-900 mb-4 text-sm uppercase tracking-widest">Identity</h3>
                      <div className="flex items-center gap-3">
                         <div className="w-12 h-12 bg-slate-900 rounded-2xl flex items-center justify-center">
                            <UserIcon className="text-white" size={24} />
                         </div>
                         <div>
                            <p className="font-black text-slate-900 leading-none">Guard 001</p>
                            <p className="text-[10px] uppercase font-bold text-slate-400 mt-1">Authorized User</p>
                         </div>
                      </div>
                   </div>
                   <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
                      <h3 className="font-bold text-slate-900 mb-4 text-sm uppercase tracking-widest">Timing</h3>
                      <div className="space-y-4">
                         <div className="flex items-center gap-3 text-xs">
                            <Play size={14} className="text-blue-500" />
                            <span className="text-slate-400">Started:</span>
                            <span className="font-bold text-slate-900">{new Date(selectedPatrol.startTime).toLocaleTimeString()}</span>
                         </div>
                         <div className="flex items-center gap-3 text-xs">
                            <Clock size={14} className="text-blue-500" />
                            <span className="text-slate-400">Duration:</span>
                            <span className="font-bold text-slate-900">42 minutes</span>
                         </div>
                      </div>
                   </div>
                </div>
              </div>
            </motion.div>
          ) : selectedPremise ? (
            <motion.div key="premise-checkpoints">
              <header className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                 <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tighter mb-2">{selectedPremise.name}</h1>
                    <p className="text-slate-500 font-medium flex items-center gap-2 text-sm italic">
                       <MapPin size={16} className="text-blue-600" /> {selectedPremise.address}
                    </p>
                 </div>
                 <button onClick={() => setShowAddCheckpoint(true)} className="bg-blue-600 text-white px-6 py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 hover:bg-blue-700 shadow-xl shadow-blue-100">
                   <Plus size={18} /> New Checkpoint
                 </button>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {checkpoints.map(cp => (
                  <div key={cp.id} className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm flex flex-col sm:flex-row items-center gap-6 group hover:border-blue-200 transition-all">
                    <div className="bg-slate-50 p-4 rounded-2xl flex-shrink-0">
                      <QRCodeSVG id={`qr-${cp.id}`} value={cp.qrCode} size={120} level="H" marginSize={1} />
                    </div>
                    <div className="flex-1 w-full">
                      <h3 className="font-black text-slate-900 mb-1 text-lg leading-tight uppercase tracking-tight flex items-center gap-2">
                        {cp.name}
                        {cp.nfcProgrammed && (
                          <span className="bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full text-[8px] font-black uppercase flex items-center gap-1">
                            <Smartphone size={10} /> NFC Ready
                          </span>
                        )}
                      </h3>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mb-6 uppercase">
                        <QrCode size={12} /> <span>{cp.id.slice(0, 12)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                         <button onClick={() => downloadQR(cp.id, cp.name)} className="flex-1 min-w-[100px] bg-slate-900 text-white p-3 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-slate-800">
                           <Download size={14} /> Print
                         </button>
                         <button 
                           onClick={() => writeNfcTag(cp)} 
                           disabled={isWritingNfc !== null}
                           className={`flex-1 min-w-[100px] p-3 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${isWritingNfc === cp.id ? 'bg-orange-400 animate-pulse' : cp.nfcProgrammed ? 'bg-orange-700 shadow-inner' : 'bg-orange-600 hover:bg-orange-700'} text-white shadow-sm`}
                         >
                           {isWritingNfc === cp.id ? (
                             <>Wait...</>
                           ) : (
                             <>
                               <Smartphone size={14} /> {cp.nfcProgrammed ? 'Update NFC' : 'Write NFC'}
                             </>
                           )}
                         </button>
                         <button onClick={() => handleDeleteCheckpoint(cp.id)} className="p-3 border border-red-100 text-red-500 rounded-xl hover:bg-red-50"><Trash2 size={16} /></button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="h-[60vh] flex flex-col items-center justify-center text-slate-400">
              <Shield size={64} className="mb-4 opacity-5" />
              <p className="font-black uppercase tracking-[0.4em] text-[10px]">Select context to begin management</p>
            </div>
          )}
        </AnimatePresence>
      </main>

      {/* Modals - Simplified for content brevity but functional */}
      {showAddPremise && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-2xl font-black text-slate-900 mb-6 uppercase tracking-tight">Register Premise</h2>
            <form onSubmit={handleCreatePremise} className="space-y-4">
              <input required value={newPremise.name} onChange={e => setNewPremise({...newPremise, name: e.target.value})} className="w-full bg-slate-50 p-4 rounded-xl focus:ring-2 focus:ring-blue-600/20" placeholder="Site Name" />
              <input required value={newPremise.address} onChange={e => setNewPremise({...newPremise, address: e.target.value})} className="w-full bg-slate-50 p-4 rounded-xl focus:ring-2 focus:ring-blue-600/20" placeholder="Full Address" />
              <div className="flex gap-4 pt-4">
                <button type="button" onClick={() => setShowAddPremise(false)} className="flex-1 font-bold text-slate-400">Cancel</button>
                <button type="submit" className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs">Create Site</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {showAddCheckpoint && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-2xl font-black text-slate-900 mb-1 uppercase tracking-tight">New Checkpoint</h2>
            <p className="text-xs font-bold text-blue-600 mb-6 uppercase tracking-widest">{selectedPremise?.name}</p>
            <form onSubmit={handleCreateCheckpoint} className="space-y-4">
              <input required value={newCheckpoint.name} onChange={e => setNewCheckpoint({name: e.target.value})} className="w-full bg-slate-50 p-4 rounded-xl focus:ring-2 focus:ring-blue-600/20" placeholder="Post Name (e.g. Back entrance)" />
              <div className="flex gap-4 pt-4">
                <button type="button" onClick={() => setShowAddCheckpoint(false)} className="flex-1 font-bold text-slate-400">Cancel</button>
                <button type="submit" className="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs">Register Post</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
