import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookHeart,
  Check,
  Edit3,
  FileDown,
  Library,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BibliotecaCatalogItem,
  PastoralReflection,
  PastoralSource,
  ReflectionFormat,
  ReflectionLength,
} from '../types/pastoral';
import { exportReflectionToPdf } from '../utils/exportPdf';
import {
  AUDIENCE_PRESETS,
  formatCitationTypeLabel,
  formatSourceSize,
  prepareSourcesForRequest,
  validateReflectionInput,
} from '../utils/pastoralLogic';

interface ReflectionsStudioProps {
  reflections: PastoralReflection[];
  activeReflection: PastoralReflection | null;
  onSelectReflection: (id: string) => void;
  onAddReflection: (reflection: PastoralReflection) => void;
  onUpdateReflection: (updated: PastoralReflection) => void;
  onDeleteReflection: (id: string) => void;
  sources: PastoralSource[];
  onAddSource: (source: PastoralSource) => void;
  onOpenSourcesTab: () => void;
}

const FORMAT_OPTIONS: Array<{ id: ReflectionFormat; label: string }> = [
  { id: 'meditacion_lectio', label: 'Meditación breve / Lectio Divina' },
  { id: 'homilia_exhortacion', label: 'Homilía o exhortación pastoral' },
  { id: 'hora_santa_retiro', label: 'Reflexión para Hora Santa / Retiro' },
  { id: 'mensaje_comunidad', label: 'Mensaje para comunidad / boletín' },
];

const LENGTH_OPTIONS: Array<{ id: ReflectionLength; label: string }> = [
  { id: 'breve', label: 'Breve (2–3 min)' },
  { id: 'profunda', label: 'Profunda (5–7 min)' },
  { id: 'extensa', label: 'Extensa (8–12 min)' },
];

function getFormatLabel(format: ReflectionFormat): string {
  return FORMAT_OPTIONS.find((f) => f.id === format)?.label || 'Reflexión pastoral';
}

export function ReflectionsStudio({
  reflections,
  activeReflection,
  onSelectReflection,
  onAddReflection,
  onUpdateReflection,
  onDeleteReflection,
  sources,
  onAddSource,
  onOpenSourcesTab,
}: ReflectionsStudioProps) {
  const [topicPrompt, setTopicPrompt] = useState('');
  const [format, setFormat] = useState<ReflectionFormat>('meditacion_lectio');
  const [length, setLength] = useState<ReflectionLength>('profunda');
  const [audience, setAudience] = useState(AUDIENCE_PRESETS[1]);

  // Selected source IDs for this reflection (auto-includes newly added sources)
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>(() =>
    sources.map((s) => s.id),
  );
  const knownSourceIdsRef = useRef<Set<string>>(new Set(sources.map((s) => s.id)));

  useEffect(() => {
    const newIds = sources
      .filter((s) => !knownSourceIdsRef.current.has(s.id))
      .map((s) => s.id);
    const validSet = new Set(sources.map((s) => s.id));
    knownSourceIdsRef.current = validSet;

    if (newIds.length > 0) {
      setSelectedSourceIds((prev) => Array.from(new Set([...prev, ...newIds])));
    } else {
      setSelectedSourceIds((prev) => prev.filter((id) => validSet.has(id)));
    }
  }, [sources]);

  // Inline source adder inside Reflections
  const [sourceAddMode, setSourceAddMode] = useState<'none' | 'text' | 'biblioteca'>('none');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sourceActionError, setSourceActionError] = useState<string | null>(null);
  const [quickTextTitle, setQuickTextTitle] = useState('');
  const [quickTextBody, setQuickTextBody] = useState('');

  const [bsjQuery, setBsjQuery] = useState('');
  const [bsjSearching, setBsjSearching] = useState(false);
  const [bsjResults, setBsjResults] = useState<BibliotecaCatalogItem[]>([]);
  const [bsjHasSearched, setBsjHasSearched] = useState(false);
  const [bsjImportingId, setBsjImportingId] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [generationError, setGenerationError] = useState<string | null>(null);

  // Inline edit state
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftQuote, setDraftQuote] = useState('');
  const [draftQuoteRef, setDraftQuoteRef] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftQuestions, setDraftQuestions] = useState('');
  const [draftPrayer, setDraftPrayer] = useState('');

  const activeSourcesForReflection = sources.filter((s) =>
    selectedSourceIds.includes(s.id),
  );

  const toggleSourceSelection = (id: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleQuickFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingFile(true);
    setSourceActionError(null);
    try {
      for (const file of Array.from(files)) {
        if (file.size > 15 * 1024 * 1024) {
          throw new Error(`El archivo "${file.name}" supera el límite de 15 MB.`);
        }
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        const base64Data = btoa(binary);

        const resp = await fetch('/api/sources/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            base64Data,
          }),
        });
        const data = (await resp.json()) as {
          extractedText?: string;
          keepBinary?: boolean;
          error?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || `No se pudo leer "${file.name}".`);
        }

        const newSource: PastoralSource = {
          id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: file.name.replace(/\.[^.]+$/, ''),
          kind: 'file',
          fileName: file.name,
          mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain'),
          sizeBytes: file.size,
          content: data.extractedText || '',
          base64Data: data.keepBinary ? base64Data : undefined,
          addedAt: new Date().toISOString(),
        };
        onAddSource(newSource);
      }
    } catch (err) {
      setSourceActionError(
        err instanceof Error ? err.message : 'No se pudo cargar el archivo.',
      );
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleQuickTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!quickTextTitle.trim() || !quickTextBody.trim()) return;
    const newSource: PastoralSource = {
      id: `src-${Date.now()}`,
      title: quickTextTitle.trim(),
      kind: 'text',
      content: quickTextBody.trim(),
      addedAt: new Date().toISOString(),
    };
    onAddSource(newSource);
    setQuickTextTitle('');
    setQuickTextBody('');
    setSourceAddMode('none');
  };

  const handleBsjSearch = async (e: FormEvent) => {
    e.preventDefault();
    setBsjSearching(true);
    setSourceActionError(null);
    setBsjHasSearched(true);
    try {
      const params = new URLSearchParams({
        q: bsjQuery.trim(),
        repository: 'all',
        limit: '12',
      });
      const resp = await fetch(`/api/biblioteca/search?${params.toString()}`);
      const data = (await resp.json()) as {
        items?: BibliotecaCatalogItem[];
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'No se pudo consultar Biblioteca San José.');
      }
      setBsjResults(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setSourceActionError(
        err instanceof Error ? err.message : 'Error al buscar en Biblioteca San José.',
      );
    } finally {
      setBsjSearching(false);
    }
  };

  const handleBsjImport = async (item: BibliotecaCatalogItem) => {
    setBsjImportingId(item.id);
    setSourceActionError(null);
    try {
      const resp = await fetch('/api/biblioteca/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      const data = (await resp.json()) as {
        source?: PastoralSource;
        error?: string;
      };
      if (!resp.ok || !data.source) {
        throw new Error(data.error || `No se pudo importar "${item.title}".`);
      }
      onAddSource(data.source);
    } catch (err) {
      setSourceActionError(
        err instanceof Error ? err.message : 'Error al importar la fuente.',
      );
    } finally {
      setBsjImportingId(null);
    }
  };

  const handleGenerate = async () => {
    const check = validateReflectionInput({ topicPrompt });
    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }

    setValidationErrors([]);
    setGenerationError(null);
    setIsGenerating(true);
    setIsEditing(false);

    try {
      const resp = await fetch('/api/reflections/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicPrompt: topicPrompt.trim(),
          format,
          length,
          audience,
          sources: prepareSourcesForRequest(activeSourcesForReflection),
        }),
      });

      const rawText = await resp.text();
      let data: { reflection?: PastoralReflection; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { reflection?: PastoralReflection; error?: string };
      } catch {
        throw new Error(
          resp.ok
            ? 'Respuesta inesperada del servidor.'
            : `Error del servidor (${resp.status}). Intenta de nuevo en unos segundos.`,
        );
      }

      if (!resp.ok || !data.reflection) {
        throw new Error(data.error || 'No se pudo generar la reflexión.');
      }

      onAddReflection(data.reflection);
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : 'Error inesperado al generar la reflexión.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const startEditing = () => {
    if (!activeReflection) return;
    setDraftTitle(activeReflection.title);
    setDraftQuote(activeReflection.biblicalQuote);
    setDraftQuoteRef(activeReflection.biblicalReference);
    setDraftBody(activeReflection.body);
    setDraftQuestions(activeReflection.reflectionQuestions.join('\n'));
    setDraftPrayer(activeReflection.closingPrayer);
    setIsEditing(true);
  };

  const saveEditing = () => {
    if (!activeReflection) return;
    const updated: PastoralReflection = {
      ...activeReflection,
      title: draftTitle.trim() || activeReflection.title,
      biblicalQuote: draftQuote.trim(),
      biblicalReference: draftQuoteRef.trim(),
      body: draftBody.trim(),
      reflectionQuestions: draftQuestions
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      closingPrayer: draftPrayer.trim(),
      updatedAt: new Date().toISOString(),
    };
    onUpdateReflection(updated);
    setIsEditing(false);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Config Sidebar */}
        <div className="lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3">
          <aside className="rounded-lg border border-[#E5DFD3] bg-[#F3EFE6]/65 p-5">
            <div className="border-b border-[#E5DFD3] pb-3">
              <p className="font-mono text-[11px] tracking-widest text-[#78350F]">
                CONFIGURACIÓN DE REFLEXIÓN
              </p>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="reflection-prompt-input"
                  className="block text-xs font-semibold text-[#1C1917]"
                >
                  Tema, pasaje bíblico o intención
                </label>
                <textarea
                  id="reflection-prompt-input"
                  rows={3}
                  value={topicPrompt}
                  onChange={(e) => setTopicPrompt(e.target.value)}
                  placeholder="Escribe el tema, cita bíblica o motivo espiritual de la reflexión"
                  className="mt-1.5 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="reflection-format-select"
                  className="block text-xs font-semibold text-[#1C1917]"
                >
                  Formato de reflexión
                </label>
                <select
                  id="reflection-format-select"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as ReflectionFormat)}
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="reflection-length-select"
                  className="block text-xs font-semibold text-[#1C1917]"
                >
                  Extensión
                </label>
                <select
                  id="reflection-length-select"
                  value={length}
                  onChange={(e) => setLength(e.target.value as ReflectionLength)}
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                >
                  {LENGTH_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="reflection-audience-select"
                  className="block text-xs font-semibold text-[#1C1917]"
                >
                  Público destinatario
                </label>
                <select
                  id="reflection-audience-select"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                >
                  {AUDIENCE_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>
              </div>

              {/* Interactive Sources Selector + Quick Add */}
              <div className="rounded-md border border-[#E5DFD3] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-[#E5DFD3] pb-2">
                  <span className="text-xs font-semibold text-[#1C1917]">
                    Fuentes a usar ({activeSourcesForReflection.length}/{sources.length})
                  </span>
                  {sources.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSelectedSourceIds(sources.map((s) => s.id))}
                        className="font-medium text-[#1E3A8A] hover:underline"
                      >
                        Todas
                      </button>
                      <span aria-hidden="true" className="text-[#D6CEBE]">/</span>
                      <button
                        type="button"
                        onClick={() => setSelectedSourceIds([])}
                        className="font-medium text-[#57534E] hover:text-[#1C1917]"
                      >
                        Ninguna
                      </button>
                    </div>
                  )}
                </div>

                {sources.length > 0 ? (
                  <div className="mt-2 max-h-[170px] space-y-1.5 overflow-y-auto pr-1">
                    {sources.map((src, idx) => {
                      const checked = selectedSourceIds.includes(src.id);
                      return (
                        <label
                          key={src.id}
                          className={`flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-xs transition-colors ${
                            checked ? 'bg-[#FBF9F5]' : 'opacity-65 hover:opacity-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSourceSelection(src.id)}
                            className="mt-0.5 h-3.5 w-3.5 rounded border-[#D6CEBE] text-[#1E3A8A] focus:ring-[#1E3A8A]"
                          />
                          <span className="min-w-0 flex-1 leading-snug text-[#1C1917]">
                            <span className="font-mono text-[11px] font-medium text-[#1E3A8A]">
                              [F{idx + 1}]
                            </span>{' '}
                            <span className="break-words">{src.title}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] leading-snug text-[#57534E]">
                    Aún no has cargado fuentes propias. Sube un archivo, pega un texto o busca en Biblioteca San José abajo.
                  </p>
                )}

                {/* Quick Source Actions inside Reflexiones */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E5DFD3] pt-2.5">
                  <label
                    htmlFor="refl-quick-file"
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2 py-1 text-[11px] font-medium text-[#1C1917] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                  >
                    <Upload className="h-3 w-3" aria-hidden="true" />
                    <span>{uploadingFile ? 'Subiendo…' : 'Archivo'}</span>
                    <input
                      id="refl-quick-file"
                      type="file"
                      accept=".pdf,.txt,.md,.csv,.docx"
                      multiple
                      disabled={uploadingFile}
                      onChange={handleQuickFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      setSourceAddMode(sourceAddMode === 'text' ? 'none' : 'text')
                    }
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                      sourceAddMode === 'text'
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:border-[#1E3A8A]'
                    }`}
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Texto</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSourceAddMode(sourceAddMode === 'biblioteca' ? 'none' : 'biblioteca')
                    }
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                      sourceAddMode === 'biblioteca'
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:border-[#1E3A8A]'
                    }`}
                  >
                    <Library className="h-3 w-3" aria-hidden="true" />
                    <span>Biblioteca San José</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenSourcesTab}
                    className="ml-auto text-[11px] font-medium text-[#1E3A8A] hover:underline"
                  >
                    Gestionar todas
                  </button>
                </div>

                {sourceActionError && (
                  <p role="alert" className="mt-2 text-[11px] text-[#9A3412]">
                    {sourceActionError}
                  </p>
                )}

                {sourceAddMode === 'text' && (
                  <form onSubmit={handleQuickTextSubmit} className="mt-3 space-y-2 border-t border-[#E5DFD3] pt-2.5">
                    <input
                      type="text"
                      value={quickTextTitle}
                      onChange={(e) => setQuickTextTitle(e.target.value)}
                      placeholder="Título de la cita o texto"
                      className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs text-[#1C1917]"
                    />
                    <textarea
                      rows={3}
                      value={quickTextBody}
                      onChange={(e) => setQuickTextBody(e.target.value)}
                      placeholder="Pega aquí el documento, homilía o pasaje a utilizar..."
                      className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs text-[#1C1917]"
                    />
                    <button
                      type="submit"
                      disabled={!quickTextTitle.trim() || !quickTextBody.trim()}
                      className="w-full rounded bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45"
                    >
                      Usar este texto como fuente
                    </button>
                  </form>
                )}

                {sourceAddMode === 'biblioteca' && (
                  <div className="mt-3 space-y-2 border-t border-[#E5DFD3] pt-2.5">
                    <form onSubmit={handleBsjSearch} className="flex gap-1.5">
                      <input
                        type="text"
                        value={bsjQuery}
                        onChange={(e) => setBsjQuery(e.target.value)}
                        placeholder="Buscar libro o autor..."
                        className="min-w-0 flex-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs text-[#1C1917]"
                      />
                      <button
                        type="submit"
                        disabled={bsjSearching}
                        aria-label="Buscar en Biblioteca San José"
                        className="inline-flex items-center justify-center rounded bg-[#1E3A8A] px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                      >
                        {bsjSearching ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </form>

                    {bsjHasSearched && !bsjSearching && (
                      <ul className="max-h-[180px] divide-y divide-[#E5DFD3] overflow-y-auto text-xs">
                        {bsjResults.length === 0 ? (
                          <li className="py-2 text-[11px] text-[#57534E]">
                            Sin coincidencias en Biblioteca San José.
                          </li>
                        ) : (
                          bsjResults.map((item) => {
                            const added = sources.some(
                              (s) => s.fileName === item.fileName || s.title.includes(item.title),
                            );
                            const importing = bsjImportingId === item.id;
                            return (
                              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-medium text-[#1C1917]">{item.title}</p>
                                  <p className="truncate text-[10px] text-[#57534E]">
                                    {item.faculty} · {formatSourceSize(item.sizeBytes)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={added || importing || bsjImportingId !== null}
                                  onClick={() => handleBsjImport(item)}
                                  className="shrink-0 rounded bg-[#1E3A8A] px-2 py-1 text-[10px] font-medium text-white disabled:bg-[#14532D]/15 disabled:text-[#14532D]"
                                >
                                  {importing ? '…' : added ? 'Lista' : '+ Usar'}
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 p-3 text-xs text-[#9A3412]"
                >
                  {validationErrors.map((err) => (
                    <p key={err}>{err}</p>
                  ))}
                </div>
              )}

              {generationError && (
                <div
                  role="alert"
                  className="rounded-md border border-[#9A3412]/35 bg-[#9A3412]/5 p-3 text-xs text-[#9A3412]"
                >
                  <p className="font-semibold">Error al generar la reflexión:</p>
                  <p className="mt-0.5">{generationError}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172554] disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Redactando reflexión...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Generar reflexión con IA</span>
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>

        {/* Right Canvas */}
        <div className="space-y-6 lg:col-span-8 xl:col-span-9">
          {generationError && (
            <div
              role="alert"
              className="rounded-lg border border-[#9A3412]/35 bg-[#9A3412]/5 p-4 text-sm text-[#9A3412]"
            >
              <p className="font-semibold">No se pudo completar la generación de la reflexión</p>
              <p className="mt-1 text-xs">{generationError}</p>
            </div>
          )}

          {reflections.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-[#78716C]">
                  REFLEXIONES ({reflections.length}):
                </span>
                {reflections.map((item) => {
                  const selected = activeReflection?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectReflection(item.id);
                        setIsEditing(false);
                      }}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[#1E3A8A] text-white'
                          : 'bg-[#F3EFE6] text-[#44403C] hover:text-[#1C1917]'
                      }`}
                    >
                      {item.title.length > 36 ? `${item.title.slice(0, 36)}…` : item.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isGenerating ? (
            <div className="rounded-lg border border-[#E5DFD3] bg-white p-8">
              <div className="flex items-center gap-3 text-[#1E3A8A]">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <p className="font-editorial text-2xl font-semibold text-[#1C1917]">
                  Preparando reflexión pastoral y justificación documental…
                </p>
              </div>
              <p className="mt-2 text-sm text-[#57534E]">
                Se está redactando la meditación con las fuentes seleccionadas, cita bíblica, preguntas de interiorización, oración final y trazabilidad.
              </p>
              <div className="mt-6 space-y-3">
                <div className="h-6 w-2/5 animate-pulse rounded bg-[#F3EFE6]" />
                <div className="h-4 w-full animate-pulse rounded bg-[#FBF9F5]" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-[#FBF9F5]" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-[#FBF9F5]" />
              </div>
            </div>
          ) : !activeReflection ? (
            <div className="rounded-lg border border-[#E5DFD3] bg-white p-12 text-center">
              <BookHeart className="mx-auto h-8 w-8 text-[#78350F]" aria-hidden="true" />
              <h1 className="mt-4 font-editorial text-3xl font-semibold text-[#1C1917]">
                Espacio para generar reflexiones pastorales
              </h1>
              <p className="mx-auto mt-2 max-w-lg text-sm text-[#57534E]">
                Escribe un tema, pasaje bíblico o intención espiritual en el panel izquierdo, selecciona o carga las fuentes que deseas usar y genera una reflexión completa con citas justificadas.
              </p>
            </div>
          ) : (
            <article className="overflow-hidden rounded-lg border border-[#E5DFD3] bg-white">
              {/* Header */}
              <div className="border-b border-[#E5DFD3] p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] tracking-widest text-[#78350F] uppercase">
                      {getFormatLabel(activeReflection.format)}
                    </p>
                    <h1 className="mt-2 font-editorial text-3xl font-semibold leading-tight text-[#1C1917] sm:text-4xl [text-wrap:balance]">
                      {activeReflection.title}
                    </h1>
                    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#57534E]">
                      <span className="font-medium text-[#1C1917]">{activeReflection.audience}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {activeReflection.citations.length} fuentes justificadas
                      </span>
                    </div>
                  </div>

                  {!isEditing && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={startEditing}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:border-[#1C1917] whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Modificar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportReflectionToPdf(activeReflection)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172554] whitespace-nowrap shrink-0"
                      >
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Descargar PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteReflection(activeReflection.id);
                          setIsEditing(false);
                        }}
                        aria-label={`Eliminar reflexión ${activeReflection.title}`}
                        className="rounded-md border border-[#E5DFD3] p-2 text-[#78716C] hover:border-[#9A3412]/40 hover:text-[#9A3412]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-4 bg-[#FBF9F5] p-6 sm:p-8">
                  <div>
                    <label htmlFor="edit-refl-title" className="block text-xs font-semibold text-[#1C1917]">
                      Título de la reflexión
                    </label>
                    <input
                      id="edit-refl-title"
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm font-medium text-[#1C1917]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="edit-refl-quote" className="block text-xs font-semibold text-[#1C1917]">
                        Cita bíblica inspiradora
                      </label>
                      <input
                        id="edit-refl-quote"
                        type="text"
                        value={draftQuote}
                        onChange={(e) => setDraftQuote(e.target.value)}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-refl-ref" className="block text-xs font-semibold text-[#1C1917]">
                        Referencia bíblica
                      </label>
                      <input
                        id="edit-refl-ref"
                        type="text"
                        value={draftQuoteRef}
                        onChange={(e) => setDraftQuoteRef(e.target.value)}
                        className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-refl-body" className="block text-xs font-semibold text-[#1C1917]">
                      Texto completo de la reflexión
                    </label>
                    <textarea
                      id="edit-refl-body"
                      rows={11}
                      value={draftBody}
                      onChange={(e) => setDraftBody(e.target.value)}
                      className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2.5 text-sm leading-relaxed text-[#1C1917]"
                    />
                  </div>

                  <div>
                    <label htmlFor="edit-refl-questions" className="block text-xs font-semibold text-[#1C1917]">
                      Preguntas para interiorizar (una por línea)
                    </label>
                    <textarea
                      id="edit-refl-questions"
                      rows={3}
                      value={draftQuestions}
                      onChange={(e) => setDraftQuestions(e.target.value)}
                      className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917]"
                    />
                  </div>

                  <div>
                    <label htmlFor="edit-refl-prayer" className="block text-xs font-semibold text-[#1C1917]">
                      Oración final
                    </label>
                    <textarea
                      id="edit-refl-prayer"
                      rows={4}
                      value={draftPrayer}
                      onChange={(e) => setDraftPrayer(e.target.value)}
                      className="mt-1 w-full rounded border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#1C1917]"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={saveEditing}
                      className="inline-flex items-center gap-1.5 rounded bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#172554]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Guardar cambios</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-white px-4 py-2 text-xs font-medium text-[#57534E]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cancelar</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12">
                  <div className="space-y-6 lg:col-span-8">
                    {activeReflection.biblicalQuote && (
                      <blockquote className="rounded-md border border-[#E5DFD3] bg-[#FBF9F5] p-5">
                        <p className="font-editorial text-xl italic leading-relaxed text-[#1C1917]">
                          «{activeReflection.biblicalQuote}»
                        </p>
                        {activeReflection.biblicalReference && (
                          <footer className="mt-2 font-mono text-xs font-medium text-[#1E3A8A]">
                            — {activeReflection.biblicalReference}
                          </footer>
                        )}
                      </blockquote>
                    )}

                    <div className="max-w-[70ch] space-y-4 text-[15.5px] leading-[1.78] text-[#1C1917]">
                      {activeReflection.body.split('\n\n').map((para, idx) => (
                        <p key={idx} className="whitespace-pre-line">
                          {para}
                        </p>
                      ))}
                    </div>

                    {activeReflection.reflectionQuestions.length > 0 && (
                      <div className="border-t border-[#E5DFD3] pt-5">
                        <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
                          Preguntas para la interiorización
                        </h2>
                        <ol className="mt-3 space-y-2 text-sm leading-relaxed text-[#44403C]">
                          {activeReflection.reflectionQuestions.map((q, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span className="font-mono text-xs font-semibold text-[#78350F]">
                                {idx + 1}.
                              </span>
                              <span>{q}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {activeReflection.closingPrayer && (
                      <div className="rounded-md border border-[#E5DFD3] bg-[#F3EFE6]/55 p-5">
                        <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[#1E3A8A]">
                          ORACIÓN FINAL
                        </h2>
                        <p className="mt-2 whitespace-pre-line text-sm italic leading-relaxed text-[#1C1917]">
                          {activeReflection.closingPrayer}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Justification Rail */}
                  <aside className="rounded-md border border-[#E5DFD3] bg-[#FBF9F5] p-4 lg:col-span-4 lg:self-start">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#78350F]" aria-hidden="true" />
                      <h2 className="font-mono text-[11px] font-medium tracking-wider text-[#78350F]">
                        JUSTIFICACIÓN Y FUENTES
                      </h2>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#44403C]">
                      {activeReflection.overallJustification}
                    </p>

                    {activeReflection.citations.length > 0 && (
                      <ul className="mt-4 space-y-3 border-t border-[#E5DFD3] pt-3">
                        {activeReflection.citations.map((cit) => (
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
                              <p className="mt-1 italic text-[#57534E]">{cit.excerptOrBasis}</p>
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
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
