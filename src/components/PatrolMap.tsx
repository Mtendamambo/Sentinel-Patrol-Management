import React, { useEffect, useRef, useState } from 'react';
import { APIProvider, Map, AdvancedMarker, Pin, useMap } from '@vis.gl/react-google-maps';
import { ScanEvent } from '../types';

const API_KEY = process.env.GOOGLE_MAPS_PLATFORM_KEY || '';
const hasValidKey = Boolean(API_KEY) && API_KEY !== 'YOUR_API_KEY';

interface PatrolMapProps {
  scans: ScanEvent[];
}

function PolylineOverlay({ scans }: { scans: ScanEvent[] }) {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || scans.length < 2) return;

    const path = scans
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .map(s => ({ lat: s.location.lat, lng: s.location.lng }));

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
    }

    polylineRef.current = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: '#3b82f6',
      strokeOpacity: 0.8,
      strokeWeight: 4,
    });

    polylineRef.current.setMap(map);

    // Auto-fit bounds
    const bounds = new google.maps.LatLngBounds();
    path.forEach(p => bounds.extend(p));
    map.fitBounds(bounds);

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
      }
    };
  }, [map, scans]);

  return null;
}

export default function PatrolMap({ scans }: PatrolMapProps) {
  if (!hasValidKey) {
    return (
      <div className="bg-slate-900 rounded-3xl p-8 text-center border border-slate-800">
        <h3 className="text-xl font-bold text-white mb-4">Map Visualization Restricted</h3>
        <p className="text-slate-400 text-sm mb-6 leading-relaxed">
          To enable live GPS patrolling and route history, a Google Maps API Key is required.
        </p>
        <div className="text-left bg-slate-800/50 p-6 rounded-2xl border border-slate-700">
          <p className="text-xs font-black text-blue-400 uppercase tracking-widest mb-4">Setup Guide:</p>
          <ol className="text-xs text-slate-300 space-y-3 list-decimal ml-4">
            <li>Open <span className="text-white">Settings</span> (gear icon) → <span className="text-white">Secrets</span></li>
            <li>Add <code className="bg-slate-700 px-1.5 py-0.5 rounded text-white">GOOGLE_MAPS_PLATFORM_KEY</code></li>
            <li>Paste your key from Google Cloud Console</li>
          </ol>
        </div>
      </div>
    );
  }

  const sortedScans = [...scans].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  const center = scans.length > 0 ? { lat: scans[0].location.lat, lng: scans[0].location.lng } : { lat: 0, lng: 0 };

  return (
    <div className="h-[400px] w-full rounded-2xl overflow-hidden border border-slate-100 shadow-sm relative">
      <APIProvider apiKey={API_KEY} version="weekly">
        <Map
          defaultCenter={center}
          defaultZoom={15}
          mapId="PATROL_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          gestureHandling="greedy"
          disableDefaultUI={true}
        >
          {sortedScans.map((scan, index) => (
            <AdvancedMarker 
              key={scan.id} 
              position={{ lat: scan.location.lat, lng: scan.location.lng }}
            >
              <div className="relative group">
                <Pin 
                  background={index === 0 ? '#10b981' : index === scans.length - 1 ? '#ef4444' : '#3b82f6'} 
                  glyphColor="#fff" 
                  scale={0.8}
                />
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] font-black px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
                  {new Date(scan.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </AdvancedMarker>
          ))}
          <PolylineOverlay scans={scans} />
        </Map>
      </APIProvider>
    </div>
  );
}
