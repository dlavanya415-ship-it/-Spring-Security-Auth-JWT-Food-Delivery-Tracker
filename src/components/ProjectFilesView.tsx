import { useMemo, useState } from 'react';
import { Copy, Download, FileCode2 } from 'lucide-react';
import { PROJECT_FILES, ProjectFileEntry } from '../data/projectFiles';

const GROUPS: Array<ProjectFileEntry['group']> = [
  'Build & Ops',
  'Configuration',
  'Security & JWT',
  'API & Domain',
  'Tests',
];

export function ProjectFilesView() {
  const [selectedPath, setSelectedPath] = useState('pom.xml');
  const [copied, setCopied] = useState(false);

  const selectedFile = useMemo(
    () => PROJECT_FILES.find((f) => f.path === selectedPath) ?? PROJECT_FILES[0],
    [selectedPath]
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = selectedFile.path.split('/').pop() ?? 'file.txt';
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const lines = useMemo(() => selectedFile.content.split('\n'), [selectedFile]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Java 21 / Spring Boot 3 Project Files</h1>
        <p className="text-sm text-slate-600 mt-1">
          Loaded directly from the workspace repository ({PROJECT_FILES.length} files). Select any file to inspect, copy, or download.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-3 space-y-4 max-h-[70vh] overflow-y-auto">
          {GROUPS.map((group) => {
            const items = PROJECT_FILES.filter((f) => f.group === group);
            return (
              <div key={group} className="space-y-1">
                <p className="px-2 text-xs font-semibold text-slate-500">{group}</p>
                <div className="space-y-0.5">
                  {items.map((file) => {
                    const shortName = file.path.split('/').pop() ?? file.path;
                    const active = file.path === selectedFile.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        title={file.path}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white font-medium'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-slate-200' : 'text-slate-400'}`} />
                        <span className="font-mono truncate">{shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>

        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-mono text-slate-900 truncate">{selectedFile.path}</p>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                {selectedFile.language} · {lines.length} lines
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
          <div className="bg-slate-950 text-slate-100 overflow-x-auto max-h-[65vh] overflow-y-auto">
            <table className="w-full text-xs font-mono leading-5 border-collapse">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className="hover:bg-slate-900/70">
                    <td className="select-none text-right pr-4 pl-3 text-slate-500 w-12 align-top tabular-nums">
                      {index + 1}
                    </td>
                    <td className="pr-4 whitespace-pre">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
