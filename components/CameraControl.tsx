import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Camera, RefreshCcw, Hand, Zap, AlertCircle, Play, Square } from 'lucide-react';
import { analyzeGesture } from '../services/geminiService';
import { GestureCommand } from '../types';

interface CameraControlProps {
  onCommand: (command: GestureCommand) => void;
}

export const CameraControl: React.FC<CameraControlProps> = ({ onCommand }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isActive, setIsActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [autoDetect, setAutoDetect] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastReasoning, setLastReasoning] = useState<string>('');
  const [lastCommand, setLastCommand] = useState<GestureCommand | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      setCameraError(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API is not supported in this browser.');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 320, height: 240 },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to access camera.';
        setCameraError(message);
        setAutoDetect(false);
      }
    };

    if (isActive) {
      void startCamera();
    } else {
      setAutoDetect(false);
      setCameraError(null);
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isActive]);

  const captureAndAnalyze = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || isProcessing) return;

    const video = videoRef.current;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    setIsProcessing(true);
    setCameraError(null);

    try {
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const base64 = canvas.toDataURL('image/jpeg', 0.8);
      const response = await analyzeGesture(base64);

      setLastReasoning(response.reasoning);
      setLastCommand(response.command);
      onCommand(response.command);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gesture analysis failed.',
      );
    } finally {
      setIsProcessing(false);
    }
  }, [isProcessing, onCommand]);

  useEffect(() => {
    if (!isActive || !autoDetect) return;
    const timer = window.setInterval(() => {
      void captureAndAnalyze();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isActive, autoDetect, captureAndAnalyze]);

  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'g' && !event.repeat) {
        void captureAndAnalyze();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, captureAndAnalyze]);

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col items-end space-y-2">
      <button
        type="button"
        aria-label={isActive ? 'Close gesture camera' : 'Open gesture camera'}
        onClick={() => setIsActive(!isActive)}
        className={`p-3 rounded-full shadow-lg transition-all duration-300 ${
          isActive
            ? 'bg-red-500 text-white'
            : 'bg-gray-800 text-cyan-400 border border-cyan-500/30'
        }`}
      >
        {isActive ? (
          <RefreshCcw className="w-6 h-6 animate-spin-slow" />
        ) : (
          <Camera className="w-6 h-6" />
        )}
      </button>

      {isActive && (
        <div className="bg-gray-900/90 p-4 rounded-2xl border border-gray-700 shadow-2xl backdrop-blur-sm w-72 animate-in fade-in slide-in-from-top-5">
          <div className="relative rounded-lg overflow-hidden aspect-video bg-black mb-3 border border-gray-800">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform scale-x-[-1]"
            />
            {isProcessing && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <Zap className="w-8 h-8 text-yellow-400 animate-pulse" />
              </div>
            )}
            {autoDetect && !isProcessing && (
              <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-500/80 text-white text-[10px] font-semibold">
                AUTO
              </div>
            )}
          </div>

          {cameraError && (
            <div className="mb-3 flex items-start gap-2 text-xs text-red-300 bg-red-950/60 p-2 rounded border border-red-800/60">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void captureAndAnalyze()}
              disabled={isProcessing}
              className="flex-1 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 rounded-xl font-bold text-white shadow-lg active:scale-95 transition-transform flex items-center justify-center gap-2 text-sm disabled:opacity-60"
            >
              <Hand className="w-4 h-4" />
              {isProcessing ? 'Analyzing...' : 'Read Gesture'}
            </button>

            <button
              type="button"
              onClick={() => setAutoDetect((prev) => !prev)}
              title="Toggle auto-detect every 3 seconds"
              className={`px-3 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-colors ${
                autoDetect
                  ? 'bg-emerald-600/30 border-emerald-500 text-emerald-200'
                  : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-cyan-500'
              }`}
            >
              {autoDetect ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              Auto
            </button>
          </div>

          <p className="mt-2 text-[10px] text-center text-gray-500">
            Tip: Press <kbd className="px-1 py-0.5 rounded bg-gray-800 text-gray-300">G</kbd> to scan instantly
          </p>

          <canvas ref={canvasRef} className="hidden" />

          {lastCommand && (
            <div className="mt-2 text-[11px] text-cyan-300 bg-cyan-950/40 px-2 py-1 rounded border border-cyan-800/40">
              Detected: <span className="font-semibold">{lastCommand}</span>
            </div>
          )}

          {lastReasoning && (
            <div className="mt-2 text-xs text-gray-400 bg-gray-950/50 p-2 rounded border border-gray-800">
              <span className="text-cyan-500 font-bold">AI:</span> {lastReasoning}
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-gray-500">
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-500"></span> Open Palm: Nature
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-500"></span> Fist: Fire
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-purple-500"></span> Peace: Galaxy
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-pink-500"></span> Hearts: Love
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
