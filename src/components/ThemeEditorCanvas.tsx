import { useState } from 'react';
import {
  BookMarked,
  Check,
  Edit3,
  ExternalLink,
  FileDown,
  Loader2,
  Presentation,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PastoralSection, PastoralSource, PastoralTheme, SectionId } from '../types/pastoral';
import {
  calculateThemeMetrics,
  formatCitationTypeLabel,
  prepareSourcesForRequest,
} from '../utils/pastoralLogic';

interface ThemeEditorCanvasProps {
  theme: PastoralTheme | null;
  sources: PastoralSource[];
  isGenerating: boolean;
  generationError: string | null;
  onUpdateThemeMeta: (patch: Partial<Pick<PastoralTheme, 'title' | 'subtitle'>>) => void;
  onUpdateSection: (sectionId: SectionId, updated: PastoralSection) => void;
  onExportPdf: () => void;
  onOpenSlidesStudio: () => void;
}

export function ThemeEditorCanvas({
  theme,
  sources,
  isGenerating,
  generationError,
  onUpdateThemeMeta,
  onUpdateSection,
  onExportPdf,
  onOpenSlidesStudio,
}: ThemeEditorCanvasProps) {
  const [editingHeader, setEditingHeader] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState('');
  const [headerSubtitleDraft, setHeaderSubtitleDraft] = useState('');

  const [editingSectionId, setEditingSectionId] = useState<SectionId | null>(null);
  const [sectionDraftContent, setSectionDraftContent] = useState('');
  const [sectionDraftSubtitle, setSectionDraftSubtitle] = useState('');
  const [sectionDraftMinutes, setSectionDraftMinutes] = useState(5);
  const [sectionDraftKeyPoints, setSectionDraftKeyPoints] = useState('');

  const [refiningSectionId, setRefiningSectionId] = useState<SectionId | null>(null);
  const [refineInstruction, setRefineInstruction] = useState('');
  const [refiningLoading, setRefiningLoading] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);

  if (isGenerating) {
    return (
      <div id="theme-editor-canvas" className="rounded-lg border border-[#E5DFD3] bg-white p-8">
        <div className="flex items-center gap-3 text-[#1E3A8A]">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          <p className="font-editorial text-2xl font-semibold text-[#1C1917]">
            Redactando tema pastoral y verificando citas…
          </p>
        </div>
        <p className="mt-2 text-sm text-[#57534E]">
          La inteligencia artificial está analizando tus fuentes, contrastando referencias bíblicas y magisteriales y preparando las justificaciones de cada sección.
        </p>
        <div className="mt-8 space-y-6">
          {[1, 2, 3].map((item) => (
            <div key={item} className="space-y-3 border-t border-[#E5DFD3] pt-6">
              <div className="h-6 w-1/3 animate-pulse rounded bg-[#F3EFE6]" />
              <div className="h-4 w-full animate-pulse rounded bg-[#FBF9F5]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-[#FBF9F5]" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-[#FBF9F5]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!theme) {
    return (
      <div id="theme-editor-canvas" className="space-y-4">
        {generationError && (
          <div
            role="alert"
            className="rounded-lg border border-[#9A3412]/35 bg-[#9A3412]/5 p-4 text-sm text-[#9A3412]"
          >
            <p className="font-semibold">No se pudo completar la generación con IA</p>
            <p className="mt-1 text-xs">{generationError}</p>
          </div>
        )}
        <div className="rounded-lg border border-[#E5DFD3] bg-white p-10 text-center">
          <BookMarked className="mx-auto h-8 w-8 text-[#78350F]" aria-hidden="true" />
          <h2 className="mt-4 font-editorial text-2xl font-semibold text-[#1C1917]">
            Aún no hay un tema activo
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
            Completa el título pastoral en el panel izquierdo, elige las secciones que deseas incluir y presiona «Generar tema con IA».
          </p>
        </div>
      </div>
    );
  }

  const metrics = calculateThemeMetrics(theme);

  const startHeaderEdit = () => {
    setHeaderTitleDraft(theme.title);
    setHeaderSubtitleDraft(theme.subtitle);
    setEditingHeader(true);
  };

  const saveHeaderEdit = () => {
    if (headerTitleDraft.trim()) {
      onUpdateThemeMeta({
        title: headerTitleDraft.trim(),
        subtitle: headerSubtitleDraft.trim(),
      });
    }
    setEditingHeader(false);
  };

  const startSectionEdit = (sec: PastoralSection) => {
    setEditingSectionId(sec.id);
    setSectionDraftContent(sec.content);
    setSectionDraftSubtitle(sec.subtitle);
    setSectionDraftMinutes(sec.estimatedMinutes);
    setSectionDraftKeyPoints(sec.keyPoints.join('\n'));
  };

  const saveSectionEdit = (sec: PastoralSection) => {
    const keyPoints = sectionDraftKeyPoints
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    onUpdateSection(sec.id, {
      ...sec,
      subtitle: sectionDraftSubtitle.trim(),
      estimatedMinutes: Number.isFinite(sectionDraftMinutes) ? Math.max(0, sectionDraftMinutes) : sec.estimatedMinutes,
      content: sectionDraftContent.trim(),
      keyPoints,
    });
    setEditingSectionId(null);
  };

  const handleRefineSection = async (sec: PastoralSection) => {
    setRefiningLoading(true);
    setRefineError(null);
    try {
      const resp = await fetch('/api/theme/regenerate-section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          themeTitle: theme.title,
          audience: theme.audience,
          section: sec,
          instruction: refineInstruction.trim() || 'Profundiza y enriquece el desarrollo manteniendo citas justificadas.',
          sources: prepareSourcesForRequest(sources),
        }),
      });
      const rawText = await resp.text();
      let data: { section?: PastoralSection; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { section?: PastoralSection; error?: string };
      } catch {
        throw new Error(
          resp.ok
            ? 'Respuesta inesperada del servidor.'
            : `Error del servidor (${resp.status}). Intenta de nuevo en unos segundos.`,
        );
      }
      if (!resp.ok || !data.section) {
        throw new Error(data.error || 'No se pudo refinar la sección.');
      }
      onUpdateSection(sec.id, data.section);
      setRefiningSectionId(null);
      setRefineInstruction('');
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Error al refinar la sección.');
    } finally {
      setRefiningLoading(false);
    }
  };

  return (
    <div id="theme-editor-canvas" className="space-y-6">
      {generationError && (
        <div
          role="alert"
          className="rounded-lg border border-[#9A3412]/35 bg-[#9A3412]/5 p-4 text-sm text-[#9A3412]"
        >
          <p className="font-semibold">No se pudo completar la generación con IA</p>
          <p className="mt-1 text-xs">{generationError}</p>
        </div>
      )}

      {/* Editorial Dossier Masthead */}
      <article className="overflow-hidden rounded-lg border border-[#E5DFD3] bg-white">
        <div className="grid grid-cols-1 items-stretch border-b border-[#E5DFD3] md:grid-cols-12">
          <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-8">
            <div>
              <p className="font-mono text-[11px] tracking-widest text-[#78350F]">
                DOSSIER PASTORAL PREPARADO · {theme.depthLevel.replace('_', ' ').toUpperCase()}
              </p>

              {editingHeader ? (
                <div className="mt-3 space-y-3">
                  <input
                    type="text"
                    aria-label="Título del tema"
                    value={headerTitleDraft}
                    onChange={(e) => setHeaderTitleDraft(e.target.value)}
                    className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-editorial text-2xl font-semibold text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                  />
                  <input
                    type="text"
                    aria-label="Subtítulo del tema"
                    value={headerSubtitleDraft}
                    onChange={(e) => setHeaderSubtitleDraft(e.target.value)}
                    className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#57534E] focus:border-[#1E3A8A] focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={saveHeaderEdit}
                      className="inline-flex items-center gap-1.5 rounded bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Guardar título</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingHeader(false)}
                      className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] px-3 py-1.5 text-xs font-medium text-[#57534E]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cancelar</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h1 className="mt-2 font-editorial text-3xl font-semibold leading-tight text-[#1C1917] sm:text-4xl [text-wrap:balance]">
                    {theme.title}
                  </h1>
                  {theme.subtitle && (
                    <p className="mt-2 text-sm leading-relaxed text-[#57534E] sm:text-base">
                      {theme.subtitle}
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="mt-6 space-y-4">
              {/* Unboxed typographic metadata */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#57534E]">
                <span className="font-medium text-[#1C1917]">{theme.audience}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{metrics.totalMinutes || theme.durationMinutes} min estimados</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{metrics.totalSections} secciones</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{metrics.totalWords} palabras</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-medium text-[#1E3A8A]">
                  {metrics.totalCitations} citas ({metrics.justifiedSectionRatio}% justificado)
                </span>
              </div>

              {/* Action row */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenSlidesStudio}
                  className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#172554] whitespace-nowrap shrink-0"
                >
                  <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Crear diapositivas PPTX</span>
                </button>
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="inline-flex items-center gap-2 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917] whitespace-nowrap shrink-0"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Descargar PDF</span>
                </button>
                {!editingHeader && (
                  <button
                    type="button"
                    onClick={startHeaderEdit}
                    className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Editar título</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="relative min-h-[190px] bg-[#F3EFE6] md:col-span-4">
            <img
              src="/src/assets/images/pastoral_study_hero_1797262818925.jpg"
              alt="Mesa de estudio pastoral con Sagrada Escritura y manuscritos"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Global Source Summary & Grounding Links */}
        <div className="border-b border-[#E5DFD3] bg-[#FBF9F5] px-6 py-4 sm:px-8">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#78350F]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 className="text-xs font-semibold tracking-wide text-[#78350F]">
                Trazabilidad general y origen de la información
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#44403C]">
                {theme.sourceSummary}
              </p>

              {theme.groundingNotice && (
                <p className="mt-2 text-xs leading-relaxed text-[#78350F]">
                  {theme.groundingNotice}
                </p>
              )}

              {theme.webGroundingSources && theme.webGroundingSources.length > 0 && (
                <div className="mt-3 border-t border-[#E5DFD3] pt-2.5">
                  <p className="text-[11px] font-medium text-[#57534E]">
                    Enlaces consultados mediante búsqueda verificada:
                  </p>
                  <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                    {theme.webGroundingSources.map((w, idx) => (
                      <li key={`${w.url}-${idx}`}>
                        <a
                          href={w.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#1E3A8A] underline-offset-2 hover:underline"
                        >
                          <span>{w.title}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Quick Section Index */}
        <nav aria-label="Índice del tema" className="border-b border-[#E5DFD3] bg-white px-6 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="font-mono text-[11px] text-[#78716C]">ÍNDICE:</span>
            {theme.sections.map((sec, idx) => (
              <a
                key={sec.id}
                href={`#sec-${sec.id}`}
                className="text-[#57534E] transition-colors hover:text-[#1E3A8A] hover:underline"
              >
                <span className="font-mono text-[11px] text-[#78716C]">
                  {String(idx + 1).padStart(2, '0')}.
                </span>{' '}
                {sec.title}
              </a>
            ))}
          </div>
        </nav>

        {/* Sections Content */}
        <div className="divide-y divide-[#E5DFD3] px-6 sm:px-8">
          {theme.sections.map((sec, idx) => {
            const isEditing = editingSectionId === sec.id;
            const isRefining = refiningSectionId === sec.id;

            return (
              <section
                key={sec.id}
                id={`sec-${sec.id}`}
                className="py-8 scroll-mt-20"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#57534E]">
                      <span className="font-mono font-medium text-[#78350F]">
                        SECCIÓN {String(idx + 1).padStart(2, '0')}
                      </span>
                      {sec.estimatedMinutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{sec.estimatedMinutes} min sugeridos</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{sec.citations.length} fuentes citadas</span>
                    </div>
                    <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#1C1917] sm:text-3xl">
                      {sec.title}
                    </h2>
                    {sec.subtitle && !isEditing && (
                      <p className="mt-1 text-sm italic text-[#57534E]">{sec.subtitle}</p>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startSectionEdit(sec)}
                        aria-label={`Modificar sección ${sec.title}`}
                        className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917] whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Modificar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRefiningSectionId(isRefining ? null : sec.id);
                          setRefineError(null);
                        }}
                        aria-expanded={isRefining}
                        aria-label={`Refinar con IA ${sec.title}`}
                        className="inline-flex items-center gap-1.5 rounded border border-[#1E3A8A]/30 bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1E3A8A] transition-colors hover:bg-[#1E3A8A] hover:text-white whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Refinar con IA</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* AI Refine Inline Bar */}
                {isRefining && (
                  <div className="mt-4 rounded-md border border-[#1E3A8A]/30 bg-[#FBF9F5] p-4">
                    <label
                      htmlFor={`refine-${sec.id}`}
                      className="block text-xs font-semibold text-[#1C1917]"
                    >
                      Indica qué deseas ampliar, adaptar o ajustar en «{sec.title}»
                    </label>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        id={`refine-${sec.id}`}
                        type="text"
                        value={refineInstruction}
                        onChange={(e) => setRefineInstruction(e.target.value)}
                        placeholder="Ej. Agrega una cita del Papa Francisco y hazlo más práctico para jóvenes..."
                        className="flex-1 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRefineSection(sec)}
                          disabled={refiningLoading}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#172554] disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          {refiningLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{refiningLoading ? 'Refinando...' : 'Aplicar con IA'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRefiningSectionId(null)}
                          className="rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#57534E]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                    {refineError && (
                      <p role="alert" className="mt-2 text-xs text-[#9A3412]">
                        {refineError}
                      </p>
                    )}
                  </div>
                )}

                {/* Edit Mode vs Reading Mode */}
                {isEditing ? (
                  <div className="mt-4 space-y-4 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`edit-sub-${sec.id}`}
                          className="block text-xs font-semibold text-[#1C1917]"
                        >
                          Subtítulo o enfoque
                        </label>
                        <input
                          id={`edit-sub-${sec.id}`}
                          type="text"
                          value={sectionDraftSubtitle}
                          onChange={(e) => setSectionDraftSubtitle(e.target.value)}
                          className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-min-${sec.id}`}
                          className="block text-xs font-semibold text-[#1C1917]"
                        >
                          Minutos
                        </label>
                        <input
                          id={`edit-min-${sec.id}`}
                          type="number"
                          min={0}
                          max={240}
                          value={sectionDraftMinutes}
                          onChange={(e) => setSectionDraftMinutes(Number(e.target.value))}
                          className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 font-mono text-sm tabular-nums text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-body-${sec.id}`}
                        className="block text-xs font-semibold text-[#1C1917]"
                      >
                        Contenido completo de la sección
                      </label>
                      <textarea
                        id={`edit-body-${sec.id}`}
                        rows={10}
                        value={sectionDraftContent}
                        onChange={(e) => setSectionDraftContent(e.target.value)}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2.5 text-sm leading-relaxed text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-kp-${sec.id}`}
                        className="block text-xs font-semibold text-[#1C1917]"
                      >
                        Puntos clave (uno por línea)
                      </label>
                      <textarea
                        id={`edit-kp-${sec.id}`}
                        rows={3}
                        value={sectionDraftKeyPoints}
                        onChange={(e) => setSectionDraftKeyPoints(e.target.value)}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveSectionEdit(sec)}
                        className="inline-flex items-center gap-1.5 rounded bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#172554]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Guardar cambios</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSectionId(null)}
                        className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-white px-4 py-2 text-xs font-medium text-[#57534E]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-12">
                    {/* Main Reading Prose Column */}
                    <div className="lg:col-span-8">
                      <div className="max-w-[70ch] space-y-4 text-[15.5px] leading-[1.75] text-[#1C1917]">
                        {sec.content.split('\n\n').map((para, pIdx) => (
                          <p key={pIdx} className="whitespace-pre-line">
                            {para}
                          </p>
                        ))}
                      </div>

                      {sec.keyPoints && sec.keyPoints.length > 0 && (
                        <div className="mt-6 border-t border-[#E5DFD3] pt-4">
                          <h3 className="text-xs font-semibold tracking-wide text-[#57534E]">
                            Ideas fuerza para la exposición
                          </h3>
                          <ul className="mt-2 space-y-1.5 text-sm text-[#44403C]">
                            {sec.keyPoints.map((kp, kIdx) => (
                              <li key={kIdx} className="flex items-start gap-2">
                                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E3A8A]" />
                                <span>{kp}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Justification & Source Attribution Rail */}
                    <aside className="rounded-md border border-[#E5DFD3] bg-[#FBF9F5] p-4 lg:col-span-4 lg:self-start">
                      <h3 className="font-mono text-[11px] font-medium tracking-wider text-[#78350F]">
                        JUSTIFICACIÓN Y FUENTES
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#44403C]">
                        {sec.overallJustification}
                      </p>

                      {sec.citations && sec.citations.length > 0 && (
                        <ul className="mt-4 space-y-3 border-t border-[#E5DFD3] pt-3">
                          {sec.citations.map((cit) => (
                            <li key={cit.id} className="text-xs">
                              <div className="flex items-center gap-1.5 text-[11px] text-[#57534E]">
                                <span className="font-mono font-semibold text-[#1E3A8A]">
                                  [{cit.id}]
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatCitationTypeLabel(cit.sourceType)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{cit.reference}</span>
                              </div>
                              <p className="mt-0.5 font-semibold text-[#1C1917]">
                                {cit.sourceTitle}
                              </p>
                              {cit.excerptOrBasis && (
                                <p className="mt-1 italic text-[#57534E]">
                                  {cit.excerptOrBasis}
                                </p>
                              )}
                              <p className="mt-1 text-[#44403C]">
                                <span className="font-medium text-[#78350F]">Por qué se usa: </span>
                                {cit.justification}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </aside>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </article>
    </div>
  );
}
