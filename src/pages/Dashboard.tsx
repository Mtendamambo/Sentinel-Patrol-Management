import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, getDocs, orderBy } from 'firebase/firestore';
import { 
  Shield, 
  MapPin, 
  Clock, 
  ChevronRight, 
  LogOut, 
  Settings, 
  Activity,
  Plus
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { motion } from 'motion/react';
import { auth, db } from '../lib/firebase';
import { UserProfile, Premise } from '../types';

interface DashboardProps {
  profile: UserProfile | null;
}

export default function Dashboard({ profile }: DashboardProps) {
  const navigate = useNavigate();
  const [premises, setPremises] = useState<Premise[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPremises = async () => {
      try {
        const q = query(collection(db, 'premises'), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        const fetched = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Premise));
        setPremises(fetched);
      } catch (error) {
        console.error("Error fetching premises:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPremises();
  }, []);

  const handleSignOut = () => signOut(auth);

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <nav className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-1.5 rounded-lg">
            <Shield className="text-white w-5 h-5" />
          </div>
          <span className="font-bold text-slate-900 tracking-tight text-xl">Sentinel</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex flex-col items-end">
            <span className="text-sm font-bold text-slate-900 leading-none">{profile.name}</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{profile.role}</span>
          </div>
          <button 
            onClick={handleSignOut}
            className="p-2 hover:bg-slate-100 rounded-full text-slate-500 transition-colors"
          >
            <LogOut size={20} />
          </button>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <header className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xs font-black text-blue-600 uppercase tracking-[0.2em] mb-2 px-1">
              {profile.role === 'supervisor' ? 'Operations Overview' : 'Assigned Beats'}
            </h2>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              Welcome back, <span className="text-blue-600">{profile.name.split(' ')[0]}</span>
            </h1>
          </div>
          {profile.role === 'supervisor' && (
            <button 
              onClick={() => navigate('/admin')}
              className="bg-slate-900 text-white px-6 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-800 transition-all shadow-lg shadow-slate-200"
            >
              <Settings size={18} />
              Supervisor Panel
            </button>
          )}
        </header>

        <section>
          <div className="flex items-center justify-between mb-6 px-1">
            <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
              <MapPin size={20} className="text-blue-600" />
              Premises
            </h3>
            {profile.role === 'supervisor' && (
              <button 
                onClick={() => navigate('/admin')}
                className="text-blue-600 text-sm font-bold flex items-center gap-1 hover:underline"
              >
                <Plus size={16} /> Manage
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-48 bg-white rounded-2xl animate-pulse border border-slate-100"></div>
              ))}
            </div>
          ) : premises.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <MapPin className="text-slate-300 w-8 h-8" />
              </div>
              <p className="text-slate-500 font-medium">No premises registered yet.</p>
              {profile.role === 'supervisor' && (
                <button 
                   onClick={() => navigate('/admin')}
                   className="mt-4 text-blue-600 font-bold text-sm hover:underline"
                >
                  Register first premise
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {premises.map((premise, idx) => (
                <motion.div
                  key={premise.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  onClick={() => profile.role === 'guard' && navigate(`/patrol/${premise.id}`)}
                  className={`bg-white rounded-2xl border border-slate-100 p-6 shadow-sm hover:shadow-md transition-all group ${profile.role === 'guard' ? 'cursor-pointer hover:border-blue-200' : ''}`}
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="bg-slate-50 p-3 rounded-xl group-hover:bg-blue-50 transition-colors">
                      <Shield className="text-slate-400 group-hover:text-blue-500 w-6 h-6" />
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-green-50 text-green-700 rounded-full">
                      <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                      <span className="text-[10px] font-black uppercase tracking-wider">Active</span>
                    </div>
                  </div>
                  <h4 className="text-xl font-bold text-slate-900 mb-1">{premise.name}</h4>
                  <p className="text-slate-500 text-sm mb-4 line-clamp-1">{premise.address}</p>
                  
                  <div className="flex items-center justify-between pt-4 border-t border-slate-50 mt-2">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Clock size={14} />
                      <span className="text-xs font-medium">24/7 Monitoring</span>
                    </div>
                    {profile.role === 'guard' && (
                      <div className="text-blue-600 flex items-center gap-1 text-sm font-bold">
                        Start Patrol
                        <ChevronRight size={16} />
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Global Activity Feed or Analytics can go here */}
        <section className="mt-12">
           <div className="bg-slate-900 rounded-3xl p-8 text-white flex flex-col md:flex-row items-center justify-between gap-8 overflow-hidden relative">
              <div className="relative z-10">
                <h3 className="text-2xl font-bold mb-2">Real-time Compliance Tracking</h3>
                <p className="text-slate-400 max-w-md">Our system uses GPS verification to ensure all patrols are physically conducted at the correct checkpoints.</p>
                <div className="flex gap-4 mt-6">
                  <div className="flex flex-col">
                    <span className="text-2xl font-bold">99.8%</span>
                    <span className="text-[10px] uppercase font-black text-slate-500 tracking-wider">Avg. Compliance</span>
                  </div>
                  <div className="w-px h-10 bg-slate-800"></div>
                  <div className="flex flex-col">
                    <span className="text-2xl font-bold">12k+</span>
                    <span className="text-[10px] uppercase font-black text-slate-500 tracking-wider">Scans Today</span>
                  </div>
                </div>
              </div>
              <div className="relative z-10 hidden lg:block bg-white/5 backdrop-blur-md p-6 rounded-2xl border border-white/10 w-full max-w-sm">
                 <div className="flex items-center gap-3 mb-4">
                    <Activity className="text-blue-400 w-5 h-5" />
                    <span className="font-bold text-sm">Active Sessions</span>
                 </div>
                 <div className="space-y-3">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                          <span className="font-medium text-slate-300">Guard #{100+i}</span>
                        </div>
                        <span className="text-slate-500 font-mono italic">Checkpoint B-4...</span>
                      </div>
                    ))}
                 </div>
              </div>
              {/* Decorative circle */}
              <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-blue-600/20 rounded-full blur-3xl"></div>
           </div>
        </section>
      </main>
    </div>
  );
}
