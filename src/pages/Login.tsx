import React, { useState } from 'react';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Shield, Lock, User as UserIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { auth, db } from '../lib/firebase';
import { UserRole } from '../types';

export default function Login() {
  const [error, setError] = useState<string | null>(null);
  const [roleSelection, setRoleSelection] = useState<UserRole>('guard');

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Check if user exists in Firestore, if not create as the selected role
      const docRef = doc(db, 'users', user.uid);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        await setDoc(docRef, {
          id: user.uid,
          name: user.displayName || 'Anonymous User',
          email: user.email,
          role: roleSelection,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 border border-slate-100"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-blue-200">
            <Shield className="text-white w-10 h-10" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Sentinel</h1>
          <p className="text-slate-500 mt-2 font-medium">Smart Guard Patrol System</p>
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 ml-1">I am a...</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setRoleSelection('guard')}
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all ${
                  roleSelection === 'guard' 
                  ? 'border-blue-600 bg-blue-50 text-blue-700' 
                  : 'border-slate-200 text-slate-500 hover:border-slate-300'
                }`}
              >
                <UserIcon size={18} />
                <span className="font-medium">Guard</span>
              </button>
              <button
                onClick={() => setRoleSelection('supervisor')}
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all ${
                  roleSelection === 'supervisor' 
                  ? 'border-blue-600 bg-blue-50 text-blue-700' 
                  : 'border-slate-200 text-slate-500 hover:border-slate-300'
                }`}
              >
                <Lock size={18} />
                <span className="font-medium">Supervisor</span>
              </button>
            </div>
          </div>

          <button
            onClick={handleLogin}
            className="w-full bg-slate-900 text-white font-bold py-4 rounded-xl hover:bg-slate-800 transition-colors flex items-center justify-center gap-3 shadow-lg shadow-slate-200"
          >
            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5 bg-white rounded-full p-0.5" />
            Continue with Google
          </button>

          {error && (
            <div className="p-3 bg-red-50 border border-red-100 rounded-lg text-red-600 text-sm text-center">
              {error}
            </div>
          )}
        </div>

        <div className="mt-8 pt-6 border-top border-slate-100 text-center">
          <p className="text-xs text-slate-400 leading-relaxed uppercase tracking-widest font-bold">
            Secure Infrastructure • Real-time GPS Verification
          </p>
        </div>
      </motion.div>
    </div>
  );
}
