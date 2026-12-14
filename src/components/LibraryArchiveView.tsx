import { BookOpen, Trash2 } from 'lucide-react';
import type { PastoralTheme } from '../types/pastoral';
import { calculateThemeMetrics } from '../utils/pastoralLogic';

interface LibraryArchiveViewProps {
  savedThemes: PastoralTheme[];
  activeThemeId: string | null;
  onSelectTheme: (theme: PastoralTheme) => void;
  onDeleteTheme: (id: string) => void;
}

export function LibraryArchiveView({
  savedThemes,
  activeThemeId,
  onSelectTheme,
  onDeleteTheme,
}: LibraryArchiveViewProps) {
  return (
    <section className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5DFD3] pb-6">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#78350F]">
            ARCHIVO PERSONAL DE TEMAS
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#1C1917] sm:text-4xl">
            Temas guardados en este navegador
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Tus borradores y ediciones se conservan localmente para continuar modificándolos o exportarlos cuando los necesites.
          </p>
        </div>
      </div>

      {savedThemes.length === 0 ? (
        <div className="mt-8 rounded-lg border border-[#E5DFD3] bg-white p-12 text-center">
          <BookOpen className="mx-auto h-7 w-7 text-[#A8A29E]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#1C1917]">No hay temas archivados aún</p>
          <p className="mt-1 text-xs text-[#57534E]">
            Genera un nuevo tema en el Preparador para guardarlo automáticamente en tu archivo.
          </p>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-[#E5DFD3] rounded-lg border border-[#E5DFD3] bg-white px-6">
          {savedThemes.map((item) => {
            const metrics = calculateThemeMetrics(item);
            const isCurrent = item.id === activeThemeId;
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                    <span>{item.audience}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{metrics.totalSections} secciones</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{metrics.totalCitations} citas</span>
                    {isCurrent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#1E3A8A]">Activo en editor</span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1 font-editorial text-xl font-semibold text-[#1C1917]">
                    {item.title}
                  </h2>
                  {item.subtitle && (
                    <p className="mt-0.5 truncate text-xs text-[#57534E]">{item.subtitle}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectTheme(item)}
                    className="rounded-md bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172554] whitespace-nowrap shrink-0"
                  >
                    Abrir en preparador
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTheme(item.id)}
                    aria-label={`Eliminar tema ${item.title}`}
                    className="rounded-md border border-[#E5DFD3] p-2 text-[#78716C] hover:border-[#9A3412]/40 hover:text-[#9A3412]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
