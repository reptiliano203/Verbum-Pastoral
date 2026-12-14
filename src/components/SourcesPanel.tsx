import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  Library,
  Link2,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BibliotecaCatalogItem, PastoralSource } from '../types/pastoral';
import { formatSourceSize } from '../utils/pastoralLogic';

interface SourcesPanelProps {
  sources: PastoralSource[];
  onAddSource: (source: PastoralSource) => void;
  onRemoveSource: (id: string) => void;
  onGoToPreparador: () => void;
}

export function SourcesPanel({
  sources,
  onAddSource,
  onRemoveSource,
  onGoToPreparador,
}: SourcesPanelProps) {
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(sources[0]?.id ?? null);

  // Biblioteca San José search state
  const [bsjQuery, setBsjQuery] = useState('');
  const [bsjRepo, setBsjRepo] = useState<'all' | 'mega' | 'drive'>('all');
  const [bsjFaculty, setBsjFaculty] = useState('');
  const [bsjFaculties, setBsjFaculties] = useState<string[]>([]);
  const [bsjResults, setBsjResults] = useState<BibliotecaCatalogItem[]>([]);
  const [bsjTotalCatalog, setBsjTotalCatalog] = useState<number | null>(null);
  const [bsjTotalMatches, setBsjTotalMatches] = useState<number>(0);
  const [bsjSearching, setBsjSearching] = useState(false);
  const [bsjHasSearched, setBsjHasSearched] = useState(false);
  const [bsjError, setBsjError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [importedFileNames, setImportedFileNames] = useState<Record<string, boolean>>({});

  // Preload faculties list on mount without displaying unsolicited sample items
  useEffect(() => {
    let active = true;
    fetch('/api/biblioteca/search?limit=5')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            totalCatalog?: number;
            faculties?: string[];
          } | null,
        ) => {
          if (!active || !data) return;
          if (typeof data.totalCatalog === 'number') setBsjTotalCatalog(data.totalCatalog);
          if (Array.isArray(data.faculties)) setBsjFaculties(data.faculties);
        },
      )
      .catch(() => {
        // Silent preload failure; user can retry via search button
      });
    return () => {
      active = false;
    };
  }, []);

  const executeBibliotecaSearch = async (
    nextQuery: string,
    nextRepo: 'all' | 'mega' | 'drive',
    nextFaculty: string,
  ) => {
    setBsjSearching(true);
    setBsjError(null);
    setBsjHasSearched(true);

    try {
      const params = new URLSearchParams({
        q: nextQuery.trim(),
        repository: nextRepo,
        faculty: nextFaculty,
        limit: '30',
      });
      const resp = await fetch(`/api/biblioteca/search?${params.toString()}`);
      const data = (await resp.json()) as {
        totalCatalog?: number;
        totalMatches?: number;
        faculties?: string[];
        items?: BibliotecaCatalogItem[];
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'No se pudo consultar Biblioteca San José.');
      }

      setBsjTotalCatalog(data.totalCatalog ?? 0);
      setBsjTotalMatches(data.totalMatches ?? 0);
      if (Array.isArray(data.faculties) && data.faculties.length > 0) {
        setBsjFaculties(data.faculties);
      }
      setBsjResults(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setBsjError(
        err instanceof Error
          ? err.message
          : 'Error al conectar con Biblioteca San José.',
      );
    } finally {
      setBsjSearching(false);
    }
  };

  const handleBibliotecaSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    executeBibliotecaSearch(bsjQuery, bsjRepo, bsjFaculty);
  };

  const handleImportBibliotecaItem = async (item: BibliotecaCatalogItem) => {
    setImportingId(item.id);
    setBsjError(null);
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
      setExpandedId(data.source.id);
      setImportedFileNames((prev) => ({ ...prev, [item.fileName]: true }));
    } catch (err) {
      setBsjError(
        err instanceof Error ? err.message : 'No se pudo importar la fuente seleccionada.',
      );
    } finally {
      setImportingId(null);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setUploadError(null);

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
        setExpandedId(newSource.id);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error al procesar el archivo.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddText = (e: FormEvent) => {
    e.preventDefault();
    if (!textTitle.trim() || !textContent.trim()) return;

    const newSource: PastoralSource = {
      id: `src-${Date.now()}`,
      title: textTitle.trim(),
      kind: 'text',
      content: textContent.trim(),
      addedAt: new Date().toISOString(),
    };
    onAddSource(newSource);
    setExpandedId(newSource.id);
    setTextTitle('');
    setTextContent('');
  };

  const handleAddUrl = (e: FormEvent) => {
    e.preventDefault();
    if (!urlValue.trim()) return;
    let formattedUrl = urlValue.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const newSource: PastoralSource = {
      id: `src-${Date.now()}`,
      title: urlTitle.trim() || formattedUrl,
      kind: 'url',
      url: formattedUrl,
      content: `Enlace de referencia aportado por el expositor: ${formattedUrl}`,
      addedAt: new Date().toISOString(),
    };
    onAddSource(newSource);
    setExpandedId(newSource.id);
    setUrlTitle('');
    setUrlValue('');
  };

  const isSourceAlreadyAdded = (item: BibliotecaCatalogItem): boolean => {
    if (importedFileNames[item.fileName]) return true;
    return sources.some(
      (s) => s.fileName === item.fileName || s.title.includes(item.title),
    );
  };

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-stretch gap-8 border-b border-[#E5DFD3] pb-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="font-mono text-xs tracking-widest text-[#78350F]">
              BIBLIOTECA BASE DEL EXPOSITOR
            </p>
            <h1 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl [text-wrap:balance]">
              Fuentes documentales para fundamentar cada sección
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#57534E] sm:text-base">
              Busca libros y documentos en Biblioteca San José, sube archivos parroquiales en PDF o Word, pega apuntes o agrega enlaces. La inteligencia artificial citará explícitamente estas fuentes ([F1], [F2]…) en temas y reflexiones.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-[#57534E]">
            <span className="tabular-nums font-medium text-[#1C1917]">
              {sources.length} {sources.length === 1 ? 'fuente activa' : 'fuentes activas'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Biblioteca San José, PDF, DOCX, TXT, MD y URL</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onGoToPreparador}
              className="font-medium text-[#1E3A8A] underline-offset-4 hover:underline"
            >
              Volver al preparador de temas
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#E5DFD3] bg-[#F3EFE6] lg:col-span-5">
          <img
            src="/src/assets/images/liturgical_library_archive_1797262817326.jpg"
            alt="Biblioteca teológica y archivo documental pastoral"
            referrerPolicy="no-referrer"
            className="h-52 w-full object-cover lg:h-full"
          />
        </div>
      </div>

      {/* Biblioteca San José Live Searcher */}
      <div className="mt-8 rounded-lg border border-[#E5DFD3] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5DFD3] pb-4">
          <div>
            <div className="flex items-center gap-2 text-[#78350F]">
              <Library className="h-4 w-4" aria-hidden="true" />
              <span className="font-mono text-[11px] font-medium tracking-widest uppercase">
                Conector directo · Biblioteca San José
              </span>
            </div>
            <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#1C1917]">
              Buscar fuentes en Biblioteca San José
            </h2>
            <p className="mt-1 text-xs text-[#57534E]">
              Explora el catálogo teológico y litúrgico disponible en{' '}
              <a
                href="https://biblioteca-san-jos.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#1E3A8A] underline-offset-2 hover:underline"
              >
                biblioteca-san-jos.vercel.app
              </a>{' '}
              e incorpora libros o partituras directamente a tus fuentes activas.
            </p>
          </div>

          {bsjTotalCatalog !== null && (
            <span className="font-mono text-xs tabular-nums text-[#57534E]">
              {bsjTotalCatalog.toLocaleString('es-MX')} recursos indexados
            </span>
          )}
        </div>

        <form onSubmit={handleBibliotecaSearchSubmit} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="bsj-query-input" className="block text-xs font-medium text-[#1C1917]">
              Título, autor o palabra clave
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#78716C]"
                aria-hidden="true"
              />
              <input
                id="bsj-query-input"
                type="text"
                value={bsjQuery}
                onChange={(e) => setBsjQuery(e.target.value)}
                placeholder="Buscar libro, autor, tema o documento"
                className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] py-2 pr-3 pl-9 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="bsj-repo-select" className="block text-xs font-medium text-[#1C1917]">
              Repositorio
            </label>
            <select
              id="bsj-repo-select"
              value={bsjRepo}
              onChange={(e) => setBsjRepo(e.target.value as 'all' | 'mega' | 'drive')}
              className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
            >
              <option value="all">Todos los catálogos</option>
              <option value="mega">Biblioteca Teológica (Mega)</option>
              <option value="drive">Cantos Litúrgicos (Drive)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="bsj-faculty-select" className="block text-xs font-medium text-[#1C1917]">
              Colección / Facultad
            </label>
            <select
              id="bsj-faculty-select"
              value={bsjFaculty}
              onChange={(e) => setBsjFaculty(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
            >
              <option value="">Todas</option>
              {bsjFaculties.map((fac) => (
                <option key={fac} value={fac}>
                  {fac}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={bsjSearching}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172554] disabled:opacity-60 whitespace-nowrap"
            >
              {bsjSearching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Buscando…</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Buscar</span>
                </>
              )}
            </button>
          </div>
        </form>

        {bsjError && (
          <p role="alert" className="mt-3 text-xs font-medium text-[#9A3412]">
            {bsjError}
          </p>
        )}

        {bsjHasSearched && !bsjSearching && !bsjError && (
          <div className="mt-5 border-t border-[#E5DFD3] pt-4">
            <div className="flex items-center justify-between text-xs text-[#57534E]">
              <span className="tabular-nums font-medium text-[#1C1917]">
                {bsjTotalMatches}{' '}
                {bsjTotalMatches === 1 ? 'resultado encontrado' : 'resultados encontrados'}
                {bsjTotalMatches > bsjResults.length
                  ? ` (mostrando los primeros ${bsjResults.length})`
                  : ''}
              </span>
            </div>

            {bsjResults.length === 0 ? (
              <p className="mt-4 text-sm text-[#57534E]">
                No se encontraron documentos con esa búsqueda en Biblioteca San José. Intenta con otro término o selecciona «Todas» en colección.
              </p>
            ) : (
              <ul className="mt-3 max-h-[380px] divide-y divide-[#E5DFD3] overflow-y-auto pr-1">
                {bsjResults.map((item) => {
                  const isImporting = importingId === item.id;
                  const added = isSourceAlreadyAdded(item);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#57534E]">
                          <span className="font-mono font-medium text-[#78350F]">
                            {item.origin === 'mega' ? 'Teología' : 'Liturgia'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.folderPath.join(' / ') || item.faculty}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono uppercase">{item.extension}</span>
                          {item.sizeBytes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{formatSourceSize(item.sizeBytes)}</span>
                            </>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm font-semibold text-[#1C1917]">{item.title}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Abrir ${item.title} en enlace externo`}
                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] px-2.5 py-1.5 text-xs font-medium text-[#57534E] hover:border-[#1C1917] hover:text-[#1C1917]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ver</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleImportBibliotecaItem(item)}
                          disabled={isImporting || importingId !== null || added}
                          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            added
                              ? 'border border-[#14532D]/30 bg-[#14532D]/5 text-[#14532D]'
                              : 'bg-[#1E3A8A] text-white hover:bg-[#172554] disabled:opacity-55'
                          }`}
                        >
                          {isImporting ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              <span>Importando…</span>
                            </>
                          ) : added ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Agregada</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Agregar como fuente</span>
                            </>
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Input Column */}
        <div className="space-y-6 lg:col-span-5">
          {/* Upload files */}
          <div className="rounded-lg border border-[#E5DFD3] bg-white p-5">
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              1. Subir archivo documental
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Extrae automáticamente texto de Word (.docx), texto plano (.txt, .md) o analiza documentos PDF completos.
            </p>

            <label
              htmlFor="pastoral-file-upload"
              className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[#D6CEBE] bg-[#FBF9F5] px-4 py-6 text-center transition-colors hover:border-[#1E3A8A] hover:bg-[#F3EFE6]/60"
            >
              <Upload className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
              <span className="mt-2 text-sm font-medium text-[#1C1917]">
                {uploading ? 'Extrayendo contenido del archivo...' : 'Seleccionar PDF, DOCX, TXT o MD'}
              </span>
              <span className="mt-1 text-xs text-[#57534E]">Máximo 15 MB por documento</span>
              <input
                id="pastoral-file-upload"
                type="file"
                accept=".pdf,.txt,.md,.csv,.docx"
                multiple
                disabled={uploading}
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {uploadError && (
              <p role="alert" className="mt-3 text-xs font-medium text-[#9A3412]">
                {uploadError}
              </p>
            )}
          </div>

          {/* Paste text */}
          <form onSubmit={handleAddText} className="rounded-lg border border-[#E5DFD3] bg-white p-5">
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              2. Pegar texto, cita o apuntes
            </h2>
            <div className="mt-3 space-y-3">
              <div>
                <label htmlFor="source-text-title" className="block text-xs font-medium text-[#1C1917]">
                  Título de la fuente
                </label>
                <input
                  id="source-text-title"
                  type="text"
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                  placeholder="Nombre descriptivo de tus apuntes o documento"
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="source-text-body" className="block text-xs font-medium text-[#1C1917]">
                  Contenido o fragmentos
                </label>
                <textarea
                  id="source-text-body"
                  rows={4}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Pega aquí párrafos de documentos, encuestas comunitarias, textos de estudio o guías previas..."
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!textTitle.trim() || !textContent.trim()}
                className="inline-flex items-center gap-2 rounded-md border border-[#1E3A8A] bg-white px-4 py-2 text-xs font-medium text-[#1E3A8A] transition-colors hover:bg-[#1E3A8A] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Agregar texto como fuente</span>
              </button>
            </div>
          </form>

          {/* Add URL */}
          <form onSubmit={handleAddUrl} className="rounded-lg border border-[#E5DFD3] bg-white p-5">
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              3. Agregar enlace web de referencia
            </h2>
            <div className="mt-3 space-y-3">
              <div>
                <label htmlFor="source-url-title" className="block text-xs font-medium text-[#1C1917]">
                  Nombre descriptivo (opcional)
                </label>
                <input
                  id="source-url-title"
                  type="text"
                  value={urlTitle}
                  onChange={(e) => setUrlTitle(e.target.value)}
                  placeholder="Título del documento o sitio de referencia"
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="source-url-href" className="block text-xs font-medium text-[#1C1917]">
                  Dirección URL
                </label>
                <input
                  id="source-url-href"
                  type="url"
                  value={urlValue}
                  onChange={(e) => setUrlValue(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!urlValue.trim()}
                className="inline-flex items-center gap-2 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Añadir enlace</span>
              </button>
            </div>
          </form>
        </div>

        {/* Active Sources List */}
        <div className="lg:col-span-7">
          <div className="rounded-lg border border-[#E5DFD3] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#1C1917]">
                  Fuentes cargadas para trabajar
                </h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  Cada fuente recibe un código ([F1], [F2]…) que aparecerá en las justificaciones de temas y reflexiones.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#57534E]">
                {sources.length} en total
              </span>
            </div>

            {sources.length === 0 ? (
              <div className="py-12 text-center">
                <BookOpen className="mx-auto h-7 w-7 text-[#A8A29E]" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-[#1C1917]">
                  No hay fuentes propias cargadas todavía
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  Busca un recurso en Biblioteca San José arriba o sube archivos y apuntes desde la columna izquierda.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E5DFD3]">
                {sources.map((src, index) => {
                  const code = `F${index + 1}`;
                  const isOpen = expandedId === src.id;
                  return (
                    <li key={src.id} className="py-4 first:pt-4 last:pb-0">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-[#57534E]">
                            <span className="font-mono font-medium text-[#1E3A8A]">[{code}]</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {src.kind === 'file'
                                ? `Archivo (${formatSourceSize(src.sizeBytes)})`
                                : src.kind === 'url'
                                  ? 'Enlace web'
                                  : 'Texto aportado'}
                            </span>
                            {src.base64Data && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>PDF íntegro listo para análisis</span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
                            <FileText className="h-4 w-4 shrink-0 text-[#78350F]" aria-hidden="true" />
                            <span className="truncate">{src.title}</span>
                          </h3>
                          {src.url && (
                            <p className="mt-0.5 truncate font-mono text-xs text-[#1E3A8A]">{src.url}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : src.id)}
                            aria-expanded={isOpen}
                            className="rounded border border-[#D6CEBE] px-2.5 py-1 text-xs font-medium text-[#57534E] hover:border-[#1C1917] hover:text-[#1C1917]"
                          >
                            {isOpen ? 'Ocultar' : 'Ver extracto'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveSource(src.id)}
                            aria-label={`Eliminar fuente ${src.title}`}
                            className="rounded border border-transparent p-1.5 text-[#78716C] hover:border-[#E5DFD3] hover:text-[#9A3412]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="mt-3 rounded-md border border-[#E5DFD3] bg-[#FBF9F5] p-3 text-xs leading-relaxed text-[#44403C]">
                          <p className="whitespace-pre-wrap">
                            {src.content ? src.content.slice(0, 1400) : 'Sin vista previa textual.'}
                            {src.content && src.content.length > 1400 ? '…' : ''}
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
