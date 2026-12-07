import { useEffect, useState } from 'react';
import { Check, Copy, Download, Smartphone } from 'lucide-react';

interface FlutterFile {
  path: string;
  language: string;
  description: string;
  content: string;
}

export function FlutterExportPanel() {
  const [files, setFiles] = useState<FlutterFile[]>([]);
  const [backendUrl, setBackendUrl] = useState('');
  const [selectedPath, setSelectedPath] = useState('lib/main.dart');
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/flutter/files')
      .then((r) => r.json())
      .then((data: { backendUrl: string; files: FlutterFile[] }) => {
        if (!active) return;
        setBackendUrl(data.backendUrl);
        setFiles(data.files);
        if (data.files.length > 0) {
          const mainFile = data.files.find((f) => f.path === 'lib/main.dart');
          setSelectedPath(mainFile ? mainFile.path : data.files[0].path);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentFile = files.find((f) => f.path === selectedPath) || files[0];

  async function handleCopy() {
    if (!currentFile) return;
    await navigator.clipboard.writeText(currentFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      {/* Overview Header */}
      <div className="rounded-xl bg-[#131A26] border border-white/8 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          {!imgError ? (
            <img
              src="/src/assets/images/oneodds_app_icon_1795790337740.jpg"
              alt="Pictograma aplicației mobile Flutter OneOdds Bot"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-white/10"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#0B0F17] border border-white/10 flex items-center justify-center shrink-0">
              <Smartphone className="w-7 h-7 text-emerald-400" />
            </div>
          )}

          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-white [text-wrap:balance]">
              Proiect Mobil Flutter — iOS & Android
            </h1>
            <p className="mt-1 text-sm text-slate-300 max-w-2xl">
              Codul sursă complet Dart/Flutter pregătit pentru compilare pe iPhone și Android, preconfigurat să comunice în timp real cu acest backend ({backendUrl || 'server activ'}).
            </p>
            <div className="mt-2 text-xs text-slate-400">
              Include SSE cote live · Microfon AAC/M4A · Redare audio WAV · Notificări locale iOS & Android
            </div>
          </div>
        </div>

        <a
          href="/api/flutter/zip"
          download="oneodds_flutter_app.zip"
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Descarcă Proiect (.zip)
        </a>
      </div>

      {/* Build Instructions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#131A26] border border-white/8 p-4">
          <div className="text-xs font-mono text-emerald-400">01. Pregătire</div>
          <h2 className="mt-1 text-sm font-semibold text-white">
            Extrage arhiva ZIP
          </h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Dezarhivează <code className="font-mono text-slate-200">oneodds_flutter_app.zip</code> și rulează{' '}
            <code className="font-mono text-slate-200">flutter create --platforms=ios,android .</code> în folder.
          </p>
        </div>

        <div className="rounded-xl bg-[#131A26] border border-white/8 p-4">
          <div className="text-xs font-mono text-emerald-400">02. Pachete</div>
          <h2 className="mt-1 text-sm font-semibold text-white">
            Instalează dependințele
          </h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Rulează <code className="font-mono text-slate-200">flutter pub get</code> pentru a instala clientul HTTP/SSE, înregistrarea vocală, playerul audio și notificările.
          </p>
        </div>

        <div className="rounded-xl bg-[#131A26] border border-white/8 p-4">
          <div className="text-xs font-mono text-emerald-400">03. iPhone & Android</div>
          <h2 className="mt-1 text-sm font-semibold text-white">
            Rulează pe dispozitiv
          </h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Permisiunile de microfon și notificări sunt incluse în <code className="font-mono text-slate-200">Info.plist</code> și <code className="font-mono text-slate-200">AndroidManifest.xml</code>. Rulează <code className="font-mono text-slate-200">flutter run</code>.
          </p>
        </div>
      </div>

      {/* Interactive Code Explorer */}
      <div className="rounded-xl bg-[#131A26] border border-white/8 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/8 p-3 space-y-1">
          <div className="px-2 py-1.5 text-xs font-medium text-slate-400">
            Fișiere proiect ({files.length})
          </div>
          {loading ? (
            <div className="px-2 py-4 text-xs text-slate-400">Se încarcă fișierele...</div>
          ) : (
            files.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                  selectedPath === file.path
                    ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <div className="truncate">{file.path}</div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          {currentFile && (
            <>
              <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-white truncate">
                    {currentFile.path}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {currentFile.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-xs text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copiat
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiază
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 overflow-x-auto max-h-[520px] text-xs font-mono leading-relaxed text-slate-200 bg-[#0B0F17]">
                <code>{currentFile.content}</code>
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
