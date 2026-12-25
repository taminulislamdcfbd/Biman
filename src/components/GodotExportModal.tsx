import React, { useMemo, useState } from 'react';
import { Download, FileCode2, X } from 'lucide-react';
import { buildGodotProjectFiles, downloadGodotProjectZip } from '../utils/godotGenerator';

interface GodotExportModalProps {
  onClose: () => void;
}

export const GodotExportModal: React.FC<GodotExportModalProps> = ({ onClose }) => {
  const files = useMemo(() => buildGodotProjectFiles(), []);
  const [selectedPath, setSelectedPath] = useState(files[0].path);
  const [downloading, setDownloading] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadGodotProjectZip();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
      <div
        className="flex max-h-[94dvh] w-full max-w-5xl flex-col rounded border border-slate-400/20 text-slate-100"
        style={{ backgroundColor: 'rgba(11, 17, 23, 0.97)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Android APK ও Godot 4.x প্রজেক্ট</h2>
            <div className="text-xs text-slate-400">
              এই রিপো সরাসরি GitHub-এ পুশ করলেই Actions ট্যাবে স্বয়ংক্রিয়ভাবে Android APK তৈরি হবে (Capacitor + Gradle)। নিচে Godot 4.x সোর্স প্যাকও রয়েছে।
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-2 rounded bg-[#0a7a58] px-4 py-2 text-xs font-semibold text-white hover:bg-[#129970] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Packaging...' : 'Download .ZIP Project'}
            </button>
            <button onClick={onClose} className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
          <div className="bfs-scroll min-h-0 border-b border-slate-400/15 p-3 md:col-span-4 md:border-b-0 md:border-r overflow-y-auto space-y-1">
            {files.map((f) => (
              <button
                key={f.path}
                onClick={() => setSelectedPath(f.path)}
                className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs font-mono-num transition-colors ${
                  selectedPath === f.path
                    ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{f.path}</span>
              </button>
            ))}
          </div>

          <div className="bfs-scroll md:col-span-8 overflow-auto bg-[#080d12] p-4">
            <div className="mb-2 text-[11px] font-mono-num text-slate-400">{selectedFile.path}</div>
            <pre className="whitespace-pre font-mono-num text-xs leading-relaxed text-slate-200">
              {selectedFile.content}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
