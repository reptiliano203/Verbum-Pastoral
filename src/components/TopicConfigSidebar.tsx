import { Globe, Loader2, Sparkles, Upload } from 'lucide-react';
import type { PastoralSource, SectionId } from '../types/pastoral';
import { AUDIENCE_PRESETS, PASTORAL_SECTIONS } from '../utils/pastoralLogic';

interface TopicConfigSidebarProps {
  topic: string;
  onTopicChange: (val: string) => void;
  audience: string;
  onAudienceChange: (val: string) => void;
  context: string;
  onContextChange: (val: string) => void;
  durationMinutes: number;
  onDurationChange: (val: number) => void;
  depthLevel: 'esencial' | 'profundo' | 'academico_pastoral';
  onDepthLevelChange: (val: 'esencial' | 'profundo' | 'academico_pastoral') => void;
  selectedSectionIds: SectionId[];
  onToggleSection: (id: SectionId) => void;
  onSelectPresetSections: (mode: 'all' | 'core' | 'none') => void;
  useWebGrounding: boolean;
  onToggleWebGrounding: (val: boolean) => void;
  sources: PastoralSource[];
  onOpenSourcesTab: () => void;
  onGenerate: () => void;
  isGenerating: boolean;
  validationErrors: string[];
  generationError: string | null;
}

export function TopicConfigSidebar({
  topic,
  onTopicChange,
  audience,
  onAudienceChange,
  context,
  onContextChange,
  durationMinutes,
  onDurationChange,
  depthLevel,
  onDepthLevelChange,
  selectedSectionIds,
  onToggleSection,
  onSelectPresetSections,
  useWebGrounding,
  onToggleWebGrounding,
  sources,
  onOpenSourcesTab,
  onGenerate,
  isGenerating,
  validationErrors,
  generationError,
}: TopicConfigSidebarProps) {
  return (
    <aside className="rounded-lg border border-[#E5DFD3] bg-[#F3EFE6]/65 p-5">
      <div className="border-b border-[#E5DFD3] pb-3">
        <p className="font-mono text-[11px] tracking-widest text-[#78350F]">
          CONFIGURACIÓN DEL TEMA
        </p>
      </div>

      <div className="mt-4 space-y-4">
        {/* Topic */}
        <div>
          <label htmlFor="topic-input" className="block text-xs font-semibold text-[#1C1917]">
            Tema o título pastoral
          </label>
          <textarea
            id="topic-input"
            rows={2}
            value={topic}
            onChange={(e) => onTopicChange(e.target.value)}
            placeholder="Escribe el tema o título pastoral que deseas preparar"
            className="mt-1.5 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
          />
        </div>

        {/* Audience & Context */}
        <div className="grid grid-cols-1 gap-3">
          <div>
            <label htmlFor="audience-select" className="block text-xs font-semibold text-[#1C1917]">
              Público destinatario
            </label>
            <select
              id="audience-select"
              value={audience}
              onChange={(e) => onAudienceChange(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
            >
              {AUDIENCE_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="context-input" className="block text-xs font-semibold text-[#1C1917]">
              Contexto pastoral (opcional)
            </label>
            <input
              id="context-input"
              type="text"
              value={context}
              onChange={(e) => onContextChange(e.target.value)}
              placeholder="Indica el contexto de tu encuentro o comunidad"
              className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>
        </div>

        {/* Duration & Depth */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="duration-input" className="block text-xs font-semibold text-[#1C1917]">
              Duración (min)
            </label>
            <input
              id="duration-input"
              type="number"
              min={15}
              max={480}
              step={5}
              value={durationMinutes}
              onChange={(e) => onDurationChange(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="depth-select" className="block text-xs font-semibold text-[#1C1917]">
              Profundidad
            </label>
            <select
              id="depth-select"
              value={depthLevel}
              onChange={(e) =>
                onDepthLevelChange(e.target.value as 'esencial' | 'profundo' | 'academico_pastoral')
              }
              className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
            >
              <option value="esencial">Esencial</option>
              <option value="profundo">Muy vasto</option>
              <option value="academico_pastoral">Académico-Pastoral</option>
            </select>
          </div>
        </div>

        {/* Sources summary + Web grounding */}
        <div className="rounded-md border border-[#E5DFD3] bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1C1917]">
              Fuentes cargadas ({sources.length})
            </span>
            <button
              type="button"
              onClick={onOpenSourcesTab}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Subir / gestionar</span>
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#57534E]">
            {sources.length > 0
              ? sources.map((s, i) => `[F${i + 1}] ${s.title}`).join(' · ')
              : 'Sin archivos subidos; se fundamentará en Escritura, Tradición y Magisterio.'}
          </p>

          <label className="mt-3 flex cursor-pointer items-start gap-2.5 border-t border-[#E5DFD3] pt-3">
            <input
              type="checkbox"
              checked={useWebGrounding}
              onChange={(e) => onToggleWebGrounding(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A] focus:ring-[#1E3A8A]"
            />
            <span className="text-xs leading-snug text-[#44403C]">
              <span className="inline-flex items-center gap-1 font-medium text-[#1C1917]">
                <Globe className="h-3 w-3 text-[#1E3A8A]" aria-hidden="true" />
                Búsqueda web verificada
              </span>
              <span className="block text-[11px] text-[#57534E]">
                Consulta documentos oficiales y cita enlaces verificables.
              </span>
            </span>
          </label>
        </div>

        {/* 13 Sections Checklist */}
        <div className="rounded-md border border-[#E5DFD3] bg-white p-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5DFD3] pb-2.5">
            <span className="text-xs font-semibold text-[#1C1917]">
              Secciones a generar ({selectedSectionIds.length}/13)
            </span>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => onSelectPresetSections('all')}
                className="font-medium text-[#1E3A8A] hover:underline"
              >
                Todas
              </button>
              <span aria-hidden="true" className="text-[#D6CEBE]">/</span>
              <button
                type="button"
                onClick={() => onSelectPresetSections('core')}
                className="font-medium text-[#57534E] hover:text-[#1C1917]"
              >
                Esencial
              </button>
              <span aria-hidden="true" className="text-[#D6CEBE]">/</span>
              <button
                type="button"
                onClick={() => onSelectPresetSections('none')}
                className="font-medium text-[#57534E] hover:text-[#1C1917]"
              >
                Ninguna
              </button>
            </div>
          </div>

          <div className="mt-2.5 max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
            {PASTORAL_SECTIONS.map((sec) => {
              const checked = selectedSectionIds.includes(sec.id);
              return (
                <label
                  key={sec.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded px-2 py-1.5 transition-colors ${
                    checked ? 'bg-[#FBF9F5]' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleSection(sec.id)}
                    className="mt-0.5 h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                  <span className="min-w-0 flex-1 text-xs leading-snug">
                    <span className="font-medium text-[#1C1917]">
                      {String(sec.order).padStart(2, '0')}. {sec.title}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Validation & generation errors */}
        {validationErrors.length > 0 && (
          <div role="alert" className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 p-3 text-xs text-[#9A3412]">
            {validationErrors.map((err) => (
              <p key={err}>{err}</p>
            ))}
          </div>
        )}

        {generationError && (
          <div role="alert" className="rounded-md border border-[#9A3412]/35 bg-[#9A3412]/5 p-3 text-xs text-[#9A3412]">
            <p className="font-semibold">Error al generar el tema:</p>
            <p className="mt-0.5">{generationError}</p>
          </div>
        )}

        {/* Generate CTA */}
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172554] disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Preparando tema y justificaciones...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Generar tema con IA</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
