import { FileDown } from 'lucide-react';

export type WorkspaceTab = 'preparador' | 'reflexiones' | 'fuentes' | 'diapositivas' | 'archivo';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onExportPdf: () => void;
  canExportPdf: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'preparador', label: 'Preparador' },
  { id: 'reflexiones', label: 'Reflexiones' },
  { id: 'fuentes', label: 'Fuentes' },
  { id: 'diapositivas', label: 'Diapositivas' },
  { id: 'archivo', label: 'Archivo' },
];

export function TopBar({ activeTab, onSelectTab, onExportPdf, canExportPdf }: TopBarProps) {
  return (
    <header className="border-b border-[#E5DFD3] bg-[#FBF9F5]/95 backdrop-blur-sm md:sticky md:top-0 md:z-30">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6 md:gap-8 md:py-3.5 lg:px-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('preparador');
          }}
          className="font-editorial text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 sm:text-2xl"
        >
          Verbum Pastoral
        </a>

        <nav aria-label="Navegación principal" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] ${
                  isActive ? 'text-[#1E3A8A]' : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#1E3A8A]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onExportPdf}
            disabled={!canExportPdf}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#172554] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] sm:px-4"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exportar PDF</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Navegación móvil"
        className="flex items-center justify-between gap-2 border-t border-[#E5DFD3] px-3 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-b-2 border-[#1E3A8A] text-[#1E3A8A]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
