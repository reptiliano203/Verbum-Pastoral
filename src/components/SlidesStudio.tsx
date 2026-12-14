import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Loader2,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DeckThemeId,
  PastoralSlide,
  PastoralTheme,
  SlideDeck,
  SlideLayout,
} from '../types/pastoral';
import { exportDeckToPptx } from '../utils/exportPptx';

interface SlidesStudioProps {
  theme: PastoralTheme | null;
  deck: SlideDeck | null;
  onDeckChange: (deck: SlideDeck) => void;
}

const DECK_THEME_OPTIONS: Array<{ id: DeckThemeId; label: string; swatch: string }> = [
  { id: 'lapis_liturgico', label: 'Lapis Litúrgico', swatch: 'bg-[#172554]' },
  { id: 'pergamino_clasico', label: 'Pergamino Clásico', swatch: 'bg-[#78350F]' },
  { id: 'oliva_pastoral', label: 'Oliva Pastoral', swatch: 'bg-[#14532D]' },
];

export function SlidesStudio({ theme, deck, onDeckChange }: SlidesStudioProps) {
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);
  const [slideCountTarget, setSlideCountTarget] = useState(11);
  const [deckTheme, setDeckTheme] = useState<DeckThemeId>(deck?.deckTheme ?? 'lapis_liturgico');
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeDeck = deck;
  const safeIndex = activeDeck
    ? Math.min(selectedSlideIndex, Math.max(0, activeDeck.slides.length - 1))
    : 0;
  const activeSlide = activeDeck?.slides[safeIndex] ?? null;

  const handleGenerateSlides = async () => {
    if (!theme) return;
    setGenerating(true);
    setError(null);
    try {
      const resp = await fetch('/api/slides/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme,
          slideCountTarget,
          deckTheme,
        }),
      });
      const rawText = await resp.text();
      let data: { deck?: SlideDeck; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { deck?: SlideDeck; error?: string };
      } catch {
        throw new Error(
          resp.ok
            ? 'Respuesta inesperada del servidor.'
            : `Error del servidor (${resp.status}). Intenta de nuevo en unos segundos.`,
        );
      }
      if (!resp.ok || !data.deck) {
        throw new Error(data.error || 'No se pudieron generar las diapositivas.');
      }
      onDeckChange(data.deck);
      setSelectedSlideIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar la presentación.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPptx = async () => {
    if (!activeDeck) return;
    setExporting(true);
    setError(null);
    try {
      await exportDeckToPptx({ ...activeDeck, deckTheme });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo exportar el archivo PPTX.');
    } finally {
      setExporting(false);
    }
  };

  const updateActiveSlide = (patch: Partial<PastoralSlide>) => {
    if (!activeDeck || !activeSlide) return;
    const nextSlides = activeDeck.slides.map((s, idx) =>
      idx === safeIndex ? { ...s, ...patch } : s,
    );
    onDeckChange({ ...activeDeck, deckTheme, slides: nextSlides });
  };

  const handleAddSlide = () => {
    if (!activeDeck) return;
    const newSlide: PastoralSlide = {
      id: `slide-${Date.now()}`,
      order: activeDeck.slides.length + 1,
      layout: 'bullets',
      kicker: `Diapositiva ${activeDeck.slides.length + 1}`,
      title: 'Nuevo punto pastoral',
      subtitle: 'Desarrollo complementario',
      bullets: ['Idea principal para compartir con el grupo', 'Aplicación práctica'],
      speakerNotes: 'Ampliar este punto con ejemplos de la comunidad.',
      sourceJustification: 'Diapositiva añadida manualmente por el expositor.',
    };
    const nextSlides = [...activeDeck.slides, newSlide];
    onDeckChange({ ...activeDeck, slides: nextSlides });
    setSelectedSlideIndex(nextSlides.length - 1);
  };

  const handleMoveSlide = (idx: number, direction: -1 | 1) => {
    if (!activeDeck) return;
    const target = idx + direction;
    if (target < 0 || target >= activeDeck.slides.length) return;
    const copy = [...activeDeck.slides];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    const reordered = copy.map((s, i) => ({ ...s, order: i + 1 }));
    onDeckChange({ ...activeDeck, slides: reordered });
    setSelectedSlideIndex(target);
  };

  const handleDeleteSlide = (idx: number) => {
    if (!activeDeck || activeDeck.slides.length <= 1) return;
    const copy = activeDeck.slides.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i + 1 }));
    onDeckChange({ ...activeDeck, slides: copy });
    setSelectedSlideIndex(Math.max(0, Math.min(idx, copy.length - 1)));
  };

  const handleThemeSelect = (nextTheme: DeckThemeId) => {
    setDeckTheme(nextTheme);
    if (activeDeck) {
      onDeckChange({ ...activeDeck, deckTheme: nextTheme });
    }
  };

  const previewThemeColors =
    deckTheme === 'pergamino_clasico'
      ? {
          bg: 'bg-[#FAF6EE]',
          surface: 'bg-[#EFE8D8]',
          accentText: 'text-[#78350F]',
          accentBar: 'bg-[#78350F]',
          coverBg: 'bg-[#292524]',
        }
      : deckTheme === 'oliva_pastoral'
        ? {
            bg: 'bg-[#F8FAF8]',
            surface: 'bg-[#EBF1EC]',
            accentText: 'text-[#14532D]',
            accentBar: 'bg-[#14532D]',
            coverBg: 'bg-[#14532D]',
          }
        : {
            bg: 'bg-[#FBF9F5]',
            surface: 'bg-[#F3EFE6]',
            accentText: 'text-[#1E3A8A]',
            accentBar: 'bg-[#1E3A8A]',
            coverBg: 'bg-[#172554]',
          };

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      {/* Studio Toolbar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5DFD3] pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-xs tracking-widest text-[#78350F]">
            GENERADOR DE PRESENTACIONES PPTX
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#1C1917] sm:text-4xl">
            Estudio de Diapositivas Pastorales
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {theme
              ? `Basado en el tema activo: «${theme.title}»`
              : 'Primero genera o selecciona un tema en el Preparador.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-md border border-[#E5DFD3] bg-white px-3 py-1.5">
            <label htmlFor="slide-count-select" className="text-xs font-medium text-[#57534E]">
              Diapositivas:
            </label>
            <select
              id="slide-count-select"
              value={slideCountTarget}
              onChange={(e) => setSlideCountTarget(Number(e.target.value))}
              className="bg-transparent font-mono text-xs font-semibold tabular-nums text-[#1C1917] focus:outline-none"
            >
              <option value={8}>8</option>
              <option value={11}>11</option>
              <option value={15}>15</option>
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-[#E5DFD3] bg-white p-1">
            {DECK_THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleThemeSelect(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  deckTheme === opt.id
                    ? 'bg-[#F3EFE6] text-[#1C1917]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${opt.swatch}`} aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleGenerateSlides}
            disabled={!theme || generating}
            className="inline-flex items-center gap-2 rounded-md border border-[#1E3A8A] bg-white px-4 py-2 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-[#1E3A8A] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{generating ? 'Diseñando diapositivas...' : 'Generar diapositivas con IA'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPptx}
            disabled={!activeDeck || exporting}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#172554] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Descargar PPTX</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 p-3 text-xs text-[#9A3412]">
          {error}
        </div>
      )}

      {!activeDeck ? (
        <div className="mt-8 rounded-lg border border-[#E5DFD3] bg-white p-12 text-center">
          <Presentation className="mx-auto h-8 w-8 text-[#1E3A8A]" aria-hidden="true" />
          <h2 className="mt-3 font-editorial text-2xl font-semibold text-[#1C1917]">
            Aún no hay diapositivas generadas para este tema
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-[#57534E]">
            Presiona «Generar diapositivas con IA» para convertir automáticamente el tema pastoral, sus citas y el esquema del expositor en una presentación editable lista para descargar en formato PowerPoint (.pptx).
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Filmstrip Column */}
          <div className="lg:col-span-3">
            <div className="rounded-lg border border-[#E5DFD3] bg-white p-3">
              <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-2.5">
                <span className="font-mono text-xs tabular-nums text-[#57534E]">
                  {activeDeck.slides.length} DIAPOSITIVAS
                </span>
                <button
                  type="button"
                  onClick={handleAddSlide}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Añadir</span>
                </button>
              </div>

              <ul className="mt-2.5 max-h-[580px] space-y-2 overflow-y-auto pr-1">
                {activeDeck.slides.map((sl, idx) => {
                  const selected = idx === safeIndex;
                  return (
                    <li
                      key={sl.id}
                      className={`rounded-md border p-2.5 transition-colors ${
                        selected
                          ? 'border-[#1E3A8A] bg-[#FBF9F5]'
                          : 'border-[#E5DFD3] bg-white hover:border-[#D6CEBE]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedSlideIndex(idx)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="block font-mono text-[11px] tabular-nums text-[#78350F]">
                            {String(idx + 1).padStart(2, '0')} · {sl.layout}
                          </span>
                          <span className="mt-0.5 block truncate text-xs font-semibold text-[#1C1917]">
                            {sl.title}
                          </span>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveSlide(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Subir diapositiva ${idx + 1}`}
                            className="p-1 text-[#57534E] hover:text-[#1C1917] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSlide(idx, 1)}
                            disabled={idx === activeDeck.slides.length - 1}
                            aria-label={`Bajar diapositiva ${idx + 1}`}
                            className="p-1 text-[#57534E] hover:text-[#1C1917] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSlide(idx)}
                            disabled={activeDeck.slides.length <= 1}
                            aria-label={`Eliminar diapositiva ${idx + 1}`}
                            className="p-1 text-[#57534E] hover:text-[#9A3412] disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Live 16:9 Preview + Editor */}
          <div className="space-y-6 lg:col-span-9">
            {activeSlide && (
              <>
                {/* 16:9 Slide Stage */}
                <div className="max-w-4xl overflow-hidden rounded-lg border border-[#D6CEBE] bg-white shadow-sm">
                  {activeSlide.layout === 'cover' ? (
                    <div
                      className={`flex aspect-video flex-col justify-between p-8 text-[#FBF9F5] sm:p-12 ${previewThemeColors.coverBg}`}
                    >
                      <div>
                        <div className="h-0.5 w-16 bg-[#D6CEBE]" />
                        <p className="mt-5 font-mono text-xs tracking-widest text-[#D6CEBE] uppercase">
                          {activeSlide.kicker}
                        </p>
                        <h2 className="mt-4 max-w-3xl font-editorial text-3xl font-semibold leading-tight sm:text-5xl">
                          {activeSlide.title}
                        </h2>
                        {activeSlide.subtitle && (
                          <p className="mt-4 max-w-2xl text-sm text-[#E7E5E4] sm:text-lg">
                            {activeSlide.subtitle}
                          </p>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-[#D6CEBE]">
                        Fuente: {activeSlide.sourceJustification}
                      </p>
                    </div>
                  ) : (
                    <div
                      className={`relative flex aspect-video flex-col justify-between p-7 sm:p-10 ${previewThemeColors.bg}`}
                    >
                      <div className={`absolute inset-x-0 top-0 h-1.5 ${previewThemeColors.accentBar}`} />

                      <div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="font-mono text-xs font-medium text-[#9A3412]">
                            {activeSlide.kicker}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#57534E]">
                            {String(activeSlide.order).padStart(2, '0')} /{' '}
                            {String(activeDeck.slides.length).padStart(2, '0')}
                          </span>
                        </div>

                        <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#1C1917] sm:text-4xl">
                          {activeSlide.title}
                        </h2>
                        {activeSlide.subtitle && activeSlide.layout !== 'quote' && (
                          <p className="mt-1 text-sm italic text-[#57534E]">
                            {activeSlide.subtitle}
                          </p>
                        )}

                        {activeSlide.layout === 'quote' ? (
                          <div className={`mt-6 rounded-md border border-[#D6CEBE] p-6 sm:p-8 ${previewThemeColors.surface}`}>
                            <blockquote className="font-editorial text-xl italic leading-relaxed text-[#1C1917] sm:text-2xl">
                              {activeSlide.quoteText || activeSlide.bullets.join(' ')}
                            </blockquote>
                            {activeSlide.quoteAttribution && (
                              <p className={`mt-4 text-right text-sm font-semibold ${previewThemeColors.accentText}`}>
                                — {activeSlide.quoteAttribution}
                              </p>
                            )}
                          </div>
                        ) : activeSlide.layout === 'two-column' ? (
                          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                            <div className="rounded-md border border-[#E5DFD3] bg-white p-5">
                              <ul className="space-y-2.5 text-sm text-[#1C1917]">
                                {activeSlide.bullets.map((b, i) => (
                                  <li key={i} className="flex items-start gap-2">
                                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1C1917]" />
                                    <span>{b}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div className={`rounded-md border border-[#D6CEBE] p-5 ${previewThemeColors.surface}`}>
                              {activeSlide.rightColumnTitle && (
                                <h3 className={`font-editorial text-xl font-semibold ${previewThemeColors.accentText}`}>
                                  {activeSlide.rightColumnTitle}
                                </h3>
                              )}
                              <ul className="mt-3 space-y-2.5 text-sm text-[#1C1917]">
                                {(activeSlide.rightColumnBullets || []).map((b, i) => (
                                  <li key={i} className="flex items-start gap-2">
                                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E3A8A]" />
                                    <span>{b}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`mt-6 rounded-md p-5 ${
                              activeSlide.layout === 'activity' || activeSlide.layout === 'closing'
                                ? `border border-[#D6CEBE] ${previewThemeColors.surface}`
                                : ''
                            }`}
                          >
                            <ul className="space-y-3 text-sm text-[#1C1917] sm:text-base">
                              {activeSlide.bullets.map((b, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E3A8A]" />
                                  <span>{b}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="border-t border-[#E5DFD3] pt-2.5 text-[11px] italic text-[#57534E]">
                        Justificación y fuente: {activeSlide.sourceJustification}
                      </div>
                    </div>
                  )}
                </div>

                {/* Slide Properties Editor */}
                <div className="rounded-lg border border-[#E5DFD3] bg-white p-5">
                  <h3 className="font-editorial text-xl font-semibold text-[#1C1917]">
                    Editar diapositiva {activeSlide.order}
                  </h3>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="slide-layout-select" className="block text-xs font-semibold text-[#1C1917]">
                        Diseño
                      </label>
                      <select
                        id="slide-layout-select"
                        value={activeSlide.layout}
                        onChange={(e) => updateActiveSlide({ layout: e.target.value as SlideLayout })}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                      >
                        <option value="cover">Portada</option>
                        <option value="bullets">Lista de puntos</option>
                        <option value="quote">Cita destacada</option>
                        <option value="two-column">Dos columnas</option>
                        <option value="activity">Dinámica / Taller</option>
                        <option value="closing">Cierre / Envío</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="slide-kicker" className="block text-xs font-semibold text-[#1C1917]">
                        Encabezado breve
                      </label>
                      <input
                        id="slide-kicker"
                        type="text"
                        value={activeSlide.kicker}
                        onChange={(e) => updateActiveSlide({ kicker: e.target.value })}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label htmlFor="slide-subtitle" className="block text-xs font-semibold text-[#1C1917]">
                        Subtítulo
                      </label>
                      <input
                        id="slide-subtitle"
                        type="text"
                        value={activeSlide.subtitle || ''}
                        onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label htmlFor="slide-title" className="block text-xs font-semibold text-[#1C1917]">
                      Título de la diapositiva
                    </label>
                    <input
                      id="slide-title"
                      type="text"
                      value={activeSlide.title}
                      onChange={(e) => updateActiveSlide({ title: e.target.value })}
                      className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm font-medium text-[#1C1917]"
                    />
                  </div>

                  {activeSlide.layout === 'quote' ? (
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label htmlFor="slide-quote" className="block text-xs font-semibold text-[#1C1917]">
                          Texto de la cita
                        </label>
                        <textarea
                          id="slide-quote"
                          rows={3}
                          value={activeSlide.quoteText || ''}
                          onChange={(e) => updateActiveSlide({ quoteText: e.target.value })}
                          className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                        />
                      </div>
                      <div>
                        <label htmlFor="slide-quote-attr" className="block text-xs font-semibold text-[#1C1917]">
                          Referencia / Autor
                        </label>
                        <input
                          id="slide-quote-attr"
                          type="text"
                          value={activeSlide.quoteAttribution || ''}
                          onChange={(e) => updateActiveSlide({ quoteAttribution: e.target.value })}
                          className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                        />
                      </div>
                    </div>
                  ) : activeSlide.layout !== 'cover' ? (
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="slide-bullets" className="block text-xs font-semibold text-[#1C1917]">
                          Viñetas principales (una por línea)
                        </label>
                        <textarea
                          id="slide-bullets"
                          rows={4}
                          value={activeSlide.bullets.join('\n')}
                          onChange={(e) =>
                            updateActiveSlide({
                              bullets: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                            })
                          }
                          className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                        />
                      </div>
                      {activeSlide.layout === 'two-column' && (
                        <div>
                          <label htmlFor="slide-right-title" className="block text-xs font-semibold text-[#1C1917]">
                            Título columna derecha y viñetas
                          </label>
                          <input
                            id="slide-right-title"
                            type="text"
                            value={activeSlide.rightColumnTitle || ''}
                            onChange={(e) => updateActiveSlide({ rightColumnTitle: e.target.value })}
                            placeholder="Título columna derecha"
                            className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-sm text-[#1C1917]"
                          />
                          <textarea
                            aria-label="Viñetas columna derecha"
                            rows={3}
                            value={(activeSlide.rightColumnBullets || []).join('\n')}
                            onChange={(e) =>
                              updateActiveSlide({
                                rightColumnBullets: e.target.value
                                  .split('\n')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            className="mt-2 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                          />
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="slide-notes" className="block text-xs font-semibold text-[#1C1917]">
                        Notas del expositor (se exportan al PPTX)
                      </label>
                      <textarea
                        id="slide-notes"
                        rows={3}
                        value={activeSlide.speakerNotes}
                        onChange={(e) => updateActiveSlide({ speakerNotes: e.target.value })}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label htmlFor="slide-source" className="block text-xs font-semibold text-[#1C1917]">
                        Justificación / Fuente de la diapositiva
                      </label>
                      <textarea
                        id="slide-source"
                        rows={3}
                        value={activeSlide.sourceJustification}
                        onChange={(e) => updateActiveSlide({ sourceJustification: e.target.value })}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
