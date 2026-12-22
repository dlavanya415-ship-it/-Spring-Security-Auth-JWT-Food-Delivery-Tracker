import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Database,
  FileCode2,
  KeyRound,
  LayoutDashboard,
} from 'lucide-react';
import { DeliveryExplorerView } from './components/DeliveryExplorerView';
import { JwtWorkbenchView } from './components/JwtWorkbenchView';
import { OverviewView } from './components/OverviewView';
import { ProjectFilesView } from './components/ProjectFilesView';
import { SecurityChecksView } from './components/SecurityChecksView';
import { TRACKER_CONFIG } from './data/trackerConfig';
import { DeliveryStore } from './lib/deliveryEngine';

type NavTab = 'overview' | 'explorer' | 'jwt' | 'checks' | 'files';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explorer', label: 'Delivery Explorer', icon: Database },
  { id: 'jwt', label: 'JWT Workbench', icon: KeyRound },
  { id: 'checks', label: 'Security Checks', icon: CheckSquare },
  { id: 'files', label: 'Project Files', icon: FileCode2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [seedVersion, setSeedVersion] = useState(0);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const store = useMemo(() => {
    const instance = new DeliveryStore();
    instance.seed(TRACKER_CONFIG.dataset.size, TRACKER_CONFIG.dataset.seed);
    return instance;
  }, [seedVersion]);

  const activeLabel = NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'Overview';

  const handleCopyRunCmd = async () => {
    await navigator.clipboard.writeText('USE_EPHEMERAL_DEV_SECRET=true ./run.sh');
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1600);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      <aside className="w-full lg:w-60 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200">
          <span className="font-semibold text-base tracking-tight text-slate-900 whitespace-nowrap block">
            FoodTracker Auth
          </span>
        </div>
        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white font-medium'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-6 shrink-0">
          <p className="text-sm text-slate-500 truncate">
            <span>Spring Security &amp; JWT</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">/</span>
            <span className="font-medium text-slate-900">{activeLabel}</span>
          </p>
          <button
            type="button"
            onClick={() => void handleCopyRunCmd()}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedCmd ? 'Copied ./run.sh command' : 'Copy ./run.sh'}
          </button>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
          {activeTab === 'overview' && (
            <OverviewView
              seedTimeMs={store.seedTimeMs}
              datasetCount={store.getCount()}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}
          {activeTab === 'explorer' && (
            <DeliveryExplorerView
              store={store}
              onReseed={() => setSeedVersion((v) => v + 1)}
            />
          )}
          {activeTab === 'jwt' && <JwtWorkbenchView />}
          {activeTab === 'checks' && <SecurityChecksView store={store} />}
          {activeTab === 'files' && <ProjectFilesView />}
        </main>
      </div>
    </div>
  );
}
