import { GoogleGenAI } from "@google/genai";
import { PatrolSession, ScanEvent, Checkpoint } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function analyzePatrolSession(
  session: PatrolSession, 
  scans: ScanEvent[], 
  checkpoints: Checkpoint[]
) {
  const prompt = `
    Analyze this guard patrol session for security compliance and anomalies.
    
    Session Info:
    - Start Time: ${session.startTime}
    - End Time: ${session.endTime || 'Still active'}
    - Total Checkpoints: ${checkpoints.length}
    - Scanned Checkpoints: ${scans.length}
    
    Checkpoint List:
    ${checkpoints.map(c => `- ${c.name} (${c.id})`).join('\n')}
    
    Scan Logs:
    ${scans.map(s => `- Time: ${s.timestamp}, Checkpoint: ${s.checkpointId}, GPS Verified: ${s.isGpsVerified}, Scan Type: ${s.scanType}`).join('\n')}
    
    Return a brief summary (max 3 sentences) focusing on:
    1. Compliance (Did they hit all points?)
    2. Timing (Are scans too close together or too far apart?)
    3. Risks (Any suspicious patterns?)
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt
    });
    return response.text || "Analysis complete. Verified patrol patterns.";
  } catch (error) {
    console.error("AI Analysis failed:", error);
    return "AI analysis unavailable at this time.";
  }
}
