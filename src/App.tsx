import { useEffect, useState } from 'react';
import { LibraryArchiveView } from './components/LibraryArchiveView';
import { ReflectionsStudio } from './components/ReflectionsStudio';
import { SlidesStudio } from './components/SlidesStudio';
import { SourcesPanel } from './components/SourcesPanel';
import { ThemeEditorCanvas } from './components/ThemeEditorCanvas';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { TopicConfigSidebar } from './components/TopicConfigSidebar';
import type {
  PastoralReflection,
  PastoralSection,
  PastoralSource,
  PastoralTheme,
  SectionId,
  SlideDeck,
} from './types/pastoral';
import { exportReflectionToPdf, exportThemeToPdf } from './utils/exportPdf';
import {
  AUDIENCE_PRESETS,
  PASTORAL_SECTIONS,
  prepareSourcesForRequest,
  sortSectionsCanonically,
  validateGenerationInput,
} from './utils/pastoralLogic';

const STORAGE_THEMES_KEY = 'verbum_pastoral_themes_v2';
const STORAGE_SOURCES_KEY = 'verbum_pastoral_sources_v2';
const STORAGE_ACTIVE_ID_KEY = 'verbum_pastoral_active_id_v2';
const STORAGE_DECK_KEY = 'verbum_pastoral_deck_v2';
const STORAGE_REFLECTIONS_KEY = 'verbum_pastoral_reflections_v2';
const STORAGE_ACTIVE_REFLECTION_KEY = 'verbum_pastoral_active_reflection_v2';

function loadInitialThemes(): PastoralTheme[] {
  try {
    const raw = localStorage.getItem(STORAGE_THEMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PastoralTheme[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage read error
  }
  return [];
}

function loadInitialSources(): PastoralSource[] {
  try {
    const raw = localStorage.getItem(STORAGE_SOURCES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PastoralSource[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function loadInitialDeck(): SlideDeck | null {
  try {
    const raw = localStorage.getItem(STORAGE_DECK_KEY);
    if (raw) return JSON.parse(raw) as SlideDeck;
  } catch {
    // ignore
  }
  return null;
}

function loadInitialReflections(): PastoralReflection[] {
  try {
    const raw = localStorage.getItem(STORAGE_REFLECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PastoralReflection[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('preparador');

  const [savedThemes, setSavedThemes] = useState<PastoralTheme[]>(loadInitialThemes);
  const [activeThemeId, setActiveThemeId] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
      if (stored) return stored;
    } catch {
      // ignore
    }
    return null;
  });

  const [sources, setSources] = useState<PastoralSource[]>(loadInitialSources);
  const [deck, setDeck] = useState<SlideDeck | null>(loadInitialDeck);

  const [reflections, setReflections] = useState<PastoralReflection[]>(loadInitialReflections);
  const [activeReflectionId, setActiveReflectionId] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_ACTIVE_REFLECTION_KEY);
      if (stored) return stored;
    } catch {
      // ignore
    }
    return null;
  });

  // Generation Form State (starts empty)
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState(AUDIENCE_PRESETS[0]);
  const [context, setContext] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [depthLevel, setDepthLevel] = useState<'esencial' | 'profundo' | 'academico_pastoral'>('profundo');
  const [selectedSectionIds, setSelectedSectionIds] = useState<SectionId[]>(
    PASTORAL_SECTIONS.map((s) => s.id),
  );
  const [useWebGrounding, setUseWebGrounding] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const activeTheme =
    savedThemes.find((t) => t.id === activeThemeId) ?? savedThemes[0] ?? null;

  const activeReflection =
    reflections.find((r) => r.id === activeReflectionId) ?? reflections[0] ?? null;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_THEMES_KEY, JSON.stringify(savedThemes));
    } catch {
      // ignore quota limits
    }
  }, [savedThemes]);

  useEffect(() => {
    try {
      if (activeThemeId) {
        localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeThemeId);
      } else {
        localStorage.removeItem(STORAGE_ACTIVE_ID_KEY);
      }
    } catch {
      // ignore
    }
  }, [activeThemeId]);

  useEffect(() => {
    try {
      // Avoid storing huge PDF base64 blobs in localStorage if they exceed quota
      const compactSources = sources.map((s) =>
        s.base64Data && s.base64Data.length > 250000
          ? { ...s, base64Data: undefined }
          : s,
      );
      localStorage.setItem(STORAGE_SOURCES_KEY, JSON.stringify(compactSources));
    } catch {
      // ignore
    }
  }, [sources]);

  useEffect(() => {
    try {
      if (deck) {
        localStorage.setItem(STORAGE_DECK_KEY, JSON.stringify(deck));
      } else {
        localStorage.removeItem(STORAGE_DECK_KEY);
      }
    } catch {
      // ignore
    }
  }, [deck]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_REFLECTIONS_KEY, JSON.stringify(reflections));
    } catch {
      // ignore
    }
  }, [reflections]);

  useEffect(() => {
    try {
      if (activeReflectionId) {
        localStorage.setItem(STORAGE_ACTIVE_REFLECTION_KEY, activeReflectionId);
      } else {
        localStorage.removeItem(STORAGE_ACTIVE_REFLECTION_KEY);
      }
    } catch {
      // ignore
    }
  }, [activeReflectionId]);

  const handleToggleSection = (id: SectionId) => {
    setSelectedSectionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectPresetSections = (mode: 'all' | 'core' | 'none') => {
    if (mode === 'all') {
      setSelectedSectionIds(PASTORAL_SECTIONS.map((s) => s.id));
    } else if (mode === 'core') {
      setSelectedSectionIds([
        'oracion_inicial',
        'objetivo',
        'profundizacion',
        'iluminacion_biblica',
        'iluminacion_magisterio',
        'oracion_final',
      ]);
    } else {
      setSelectedSectionIds([]);
    }
  };

  const handleGenerateTheme = async () => {
    const check = validateGenerationInput({
      topic,
      selectedSectionIds,
      durationMinutes,
    });
    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }

    setValidationErrors([]);
    setGenerationError(null);
    setIsGenerating(true);

    try {
      const resp = await fetch('/api/theme/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          audience,
          context: context.trim(),
          durationMinutes,
          depthLevel,
          selectedSectionIds,
          sources: prepareSourcesForRequest(sources),
          useWebGrounding,
        }),
      });

      const rawText = await resp.text();
      let data: { theme?: PastoralTheme; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { theme?: PastoralTheme; error?: string };
      } catch {
        throw new Error(
          resp.ok
            ? 'Respuesta inesperada del servidor.'
            : `Error del servidor (${resp.status}). Intenta de nuevo en unos segundos.`,
        );
      }

      if (!resp.ok || !data.theme) {
        throw new Error(data.error || 'No se pudo generar el tema pastoral.');
      }

      const generated = data.theme;
      setSavedThemes((prev) => [generated, ...prev]);
      setActiveThemeId(generated.id);
      if (window.innerWidth < 1024) {
        setTimeout(() => {
          document.getElementById('theme-editor-canvas')?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : 'Error inesperado al generar el tema.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateThemeMeta = (patch: Partial<Pick<PastoralTheme, 'title' | 'subtitle'>>) => {
    if (!activeTheme) return;
    setSavedThemes((prev) =>
      prev.map((t) =>
        t.id === activeTheme.id
          ? { ...t, ...patch, updatedAt: new Date().toISOString() }
          : t,
      ),
    );
  };

  const handleUpdateSection = (sectionId: SectionId, updated: PastoralSection) => {
    if (!activeTheme) return;
    setSavedThemes((prev) =>
      prev.map((t) => {
        if (t.id !== activeTheme.id) return t;
        const nextSections = sortSectionsCanonically(
          t.sections.map((s) => (s.id === sectionId ? updated : s)),
        );
        return {
          ...t,
          sections: nextSections,
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  };

  const handleExportPdf = () => {
    if (activeTab === 'reflexiones') {
      if (activeReflection) exportReflectionToPdf(activeReflection);
      return;
    }
    if (activeTheme) exportThemeToPdf(activeTheme);
  };

  const canExportPdf =
    activeTab === 'reflexiones' ? Boolean(activeReflection) : Boolean(activeTheme);

  const handleDeleteTheme = (id: string) => {
    setSavedThemes((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (activeThemeId === id) {
        setActiveThemeId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleAddReflection = (reflection: PastoralReflection) => {
    setReflections((prev) => [reflection, ...prev]);
    setActiveReflectionId(reflection.id);
  };

  const handleUpdateReflection = (updated: PastoralReflection) => {
    setReflections((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleDeleteReflection = (id: string) => {
    setReflections((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      if (activeReflectionId === id) {
        setActiveReflectionId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  return (
    <div id="top" className="min-h-screen bg-[#FBF9F5] text-[#1C1917]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportPdf={handleExportPdf}
        canExportPdf={canExportPdf}
      />

      <main className="pb-16">
        {activeTab === 'preparador' && (
          <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              <div className="lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3">
                <TopicConfigSidebar
                  topic={topic}
                  onTopicChange={setTopic}
                  audience={audience}
                  onAudienceChange={setAudience}
                  context={context}
                  onContextChange={setContext}
                  durationMinutes={durationMinutes}
                  onDurationChange={setDurationMinutes}
                  depthLevel={depthLevel}
                  onDepthLevelChange={setDepthLevel}
                  selectedSectionIds={selectedSectionIds}
                  onToggleSection={handleToggleSection}
                  onSelectPresetSections={handleSelectPresetSections}
                  useWebGrounding={useWebGrounding}
                  onToggleWebGrounding={setUseWebGrounding}
                  sources={sources}
                  onOpenSourcesTab={() => setActiveTab('fuentes')}
                  onGenerate={handleGenerateTheme}
                  isGenerating={isGenerating}
                  validationErrors={validationErrors}
                  generationError={generationError}
                />
              </div>

              <div className="lg:col-span-8 xl:col-span-9">
                <ThemeEditorCanvas
                  theme={activeTheme}
                  sources={sources}
                  isGenerating={isGenerating}
                  generationError={generationError}
                  onUpdateThemeMeta={handleUpdateThemeMeta}
                  onUpdateSection={handleUpdateSection}
                  onExportPdf={() => activeTheme && exportThemeToPdf(activeTheme)}
                  onOpenSlidesStudio={() => setActiveTab('diapositivas')}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reflexiones' && (
          <ReflectionsStudio
            reflections={reflections}
            activeReflection={activeReflection}
            onSelectReflection={setActiveReflectionId}
            onAddReflection={handleAddReflection}
            onUpdateReflection={handleUpdateReflection}
            onDeleteReflection={handleDeleteReflection}
            sources={sources}
            onAddSource={(src) => setSources((prev) => [src, ...prev])}
            onOpenSourcesTab={() => setActiveTab('fuentes')}
          />
        )}

        {activeTab === 'fuentes' && (
          <SourcesPanel
            sources={sources}
            onAddSource={(src) => setSources((prev) => [src, ...prev])}
            onRemoveSource={(id) => setSources((prev) => prev.filter((s) => s.id !== id))}
            onGoToPreparador={() => setActiveTab('preparador')}
          />
        )}

        {activeTab === 'diapositivas' && (
          <SlidesStudio
            theme={activeTheme}
            deck={deck}
            onDeckChange={setDeck}
          />
        )}

        {activeTab === 'archivo' && (
          <LibraryArchiveView
            savedThemes={savedThemes}
            activeThemeId={activeTheme?.id ?? null}
            onSelectTheme={(t) => {
              setActiveThemeId(t.id);
              setActiveTab('preparador');
            }}
            onDeleteTheme={handleDeleteTheme}
          />
        )}
      </main>

      <footer className="border-t border-[#E5DFD3] bg-[#FBF9F5] py-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#57534E] sm:px-6 lg:px-8">
          <p className="font-editorial text-sm font-medium text-[#1C1917]">
            Verbum Pastoral — Estudio de preparación teológica y catequética
          </p>
          <p>
            Toda generación doctrinal incluye trazabilidad explícita hacia sus fuentes documentales, bíblicas y magisteriales.
          </p>
        </div>
      </footer>
    </div>
  );
}
