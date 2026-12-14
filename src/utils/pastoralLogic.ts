import type {
  PastoralSection,
  PastoralSlide,
  PastoralSource,
  PastoralTheme,
  SectionId,
  SourceCitation,
} from '../types/pastoral';

export interface SectionDefinition {
  id: SectionId;
  order: number;
  title: string;
  shortTitle: string;
  category: 'apertura' | 'desarrollo' | 'iluminacion' | 'cierre' | 'expositor';
  description: string;
  defaultMinutes: number;
  defaultSelected: boolean;
}

export const PASTORAL_SECTIONS: SectionDefinition[] = [
  {
    id: 'oracion_inicial',
    order: 1,
    title: 'Oración inicial',
    shortTitle: 'Oración inicial',
    category: 'apertura',
    description: 'Plegaria de apertura conectada al misterio del tema para disponer el corazón.',
    defaultMinutes: 5,
    defaultSelected: true,
  },
  {
    id: 'objetivo',
    order: 2,
    title: 'Objetivo',
    shortTitle: 'Objetivo',
    category: 'apertura',
    description: 'Propósito pastoral, doctrinal y vivencial que orienta toda la sesión.',
    defaultMinutes: 3,
    defaultSelected: true,
  },
  {
    id: 'rompe_hielos',
    order: 3,
    title: 'Pregunta rompe hielos',
    shortTitle: 'Rompe hielos',
    category: 'apertura',
    description: 'Pregunta detonante abierta que vincula la experiencia humana con el tema.',
    defaultMinutes: 8,
    defaultSelected: true,
  },
  {
    id: 'dinamica_integracion',
    order: 4,
    title: 'Dinámica de integración',
    shortTitle: 'Dinámica',
    category: 'apertura',
    description: 'Actividad participativa con materiales, pasos, tiempo y sentido pastoral.',
    defaultMinutes: 12,
    defaultSelected: true,
  },
  {
    id: 'profundizacion',
    order: 5,
    title: 'Profundización',
    shortTitle: 'Profundización',
    category: 'desarrollo',
    description: 'Desarrollo teológico, antropológico y pastoral amplio con argumentos claros.',
    defaultMinutes: 20,
    defaultSelected: true,
  },
  {
    id: 'iluminacion_biblica',
    order: 6,
    title: 'Iluminación Bíblica',
    shortTitle: 'Ilum. Bíblica',
    category: 'iluminacion',
    description: 'Perícopa central, contexto literario-histórico, exégesis y aplicación.',
    defaultMinutes: 15,
    defaultSelected: true,
  },
  {
    id: 'iluminacion_tradicion',
    order: 7,
    title: 'Iluminación de la Tradición de la Iglesia',
    shortTitle: 'Tradición',
    category: 'iluminacion',
    description: 'Testimonio de los Padres de la Iglesia, liturgia y santos sobre el tema.',
    defaultMinutes: 10,
    defaultSelected: true,
  },
  {
    id: 'iluminacion_magisterio',
    order: 8,
    title: 'Iluminación del magisterio de la Iglesia',
    shortTitle: 'Magisterio',
    category: 'iluminacion',
    description: 'Catecismo, Concilio Vaticano II, encíclicas y documentos recientes citados.',
    defaultMinutes: 12,
    defaultSelected: true,
  },
  {
    id: 'trabajo_clase',
    order: 9,
    title: 'Trabajo en clase',
    shortTitle: 'Trabajo en clase',
    category: 'desarrollo',
    description: 'Taller grupal, estudio de caso o guía de diálogo con preguntas concretas.',
    defaultMinutes: 15,
    defaultSelected: true,
  },
  {
    id: 'conclusiones',
    order: 10,
    title: 'Conclusiones',
    shortTitle: 'Conclusiones',
    category: 'cierre',
    description: 'Síntesis doctrinal y compromisos prácticos para la vida cotidiana.',
    defaultMinutes: 7,
    defaultSelected: true,
  },
  {
    id: 'oracion_final',
    order: 11,
    title: 'Oración final',
    shortTitle: 'Oración final',
    category: 'cierre',
    description: 'Oración de envío y acción de gracias alineada con los compromisos.',
    defaultMinutes: 5,
    defaultSelected: true,
  },
  {
    id: 'bibliografia',
    order: 12,
    title: 'Bibliografía para el expositor',
    shortTitle: 'Bibliografía',
    category: 'expositor',
    description: 'Fuentes comentadas, citas exactas y lecturas recomendadas para profundizar.',
    defaultMinutes: 0,
    defaultSelected: true,
  },
  {
    id: 'esquema_expositor',
    order: 13,
    title: 'Esquema para el expositor',
    shortTitle: 'Esquema expositor',
    category: 'expositor',
    description: 'Guion minuto a minuto, transiciones clave y consejos pedagógicos.',
    defaultMinutes: 0,
    defaultSelected: true,
  },
];

export const SECTION_ORDER_MAP: Record<SectionId, number> = PASTORAL_SECTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.order;
    return acc;
  },
  {} as Record<SectionId, number>,
);

export const AUDIENCE_PRESETS = [
  'Jóvenes (16–25 años)',
  'Adultos y comunidad parroquial',
  'Adolescentes / Confirmación',
  'Matrimonios y familias',
  'Agentes de pastoral y catequistas',
  'Retiro espiritual abierto',
];

export function validateGenerationInput(input: {
  topic: string;
  selectedSectionIds: SectionId[];
  durationMinutes: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.topic || input.topic.trim().length < 3) {
    errors.push('Escribe un tema o título pastoral de al menos 3 caracteres.');
  }
  if (!input.selectedSectionIds || input.selectedSectionIds.length === 0) {
    errors.push('Selecciona al menos una sección para generar el tema.');
  }
  if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 15 || input.durationMinutes > 480) {
    errors.push('La duración estimada debe estar entre 15 y 480 minutos.');
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function sortSectionsCanonically(sections: PastoralSection[]): PastoralSection[] {
  return [...sections].sort((a, b) => {
    const orderA = SECTION_ORDER_MAP[a.id] ?? 99;
    const orderB = SECTION_ORDER_MAP[b.id] ?? 99;
    return orderA - orderB;
  });
}

export function calculateThemeMetrics(theme: PastoralTheme): {
  totalSections: number;
  totalMinutes: number;
  totalWords: number;
  totalCitations: number;
  justifiedSectionRatio: number;
  uploadedSourceMatches: number;
} {
  const totalSections = theme.sections.length;
  let totalMinutes = 0;
  let totalWords = 0;
  let totalCitations = 0;
  let justifiedSections = 0;
  let uploadedSourceMatches = 0;

  for (const sec of theme.sections) {
    totalMinutes += Number.isFinite(sec.estimatedMinutes) ? sec.estimatedMinutes : 0;
    const words = sec.content.trim() ? sec.content.trim().split(/\s+/).length : 0;
    totalWords += words;
    const citations = Array.isArray(sec.citations) ? sec.citations : [];
    totalCitations += citations.length;
    if (citations.length > 0 && sec.overallJustification.trim().length > 0) {
      justifiedSections += 1;
    }
    uploadedSourceMatches += citations.filter((c) => c.sourceType === 'uploaded' || c.sourceType === 'url').length;
  }

  return {
    totalSections,
    totalMinutes,
    totalWords,
    totalCitations,
    justifiedSectionRatio: totalSections > 0 ? Math.round((justifiedSections / totalSections) * 100) : 0,
    uploadedSourceMatches,
  };
}

export function formatSourceSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Texto';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeCitationOrigin(raw?: string): SourceCitation['sourceType'] {
  const value = (raw || '').toLowerCase();
  if (value.includes('upload') || value.includes('archivo') || value.includes('subid')) return 'uploaded';
  if (value.includes('url') || value.includes('enlace')) return 'url';
  if (value.includes('bib') || value.includes('script') || value.includes('escrit')) return 'scripture';
  if (value.includes('trad') || value.includes('patr')) return 'tradition';
  if (value.includes('magist') || value.includes('cic') || value.includes('concil')) return 'magisterium';
  if (value.includes('web') || value.includes('busq')) return 'web';
  return 'magisterium';
}

export function formatCitationTypeLabel(type: SourceCitation['sourceType']): string {
  switch (type) {
    case 'uploaded':
      return 'Fuente subida';
    case 'url':
      return 'Enlace aportado';
    case 'scripture':
      return 'Sagrada Escritura';
    case 'tradition':
      return 'Tradición eclesial';
    case 'magisterium':
      return 'Magisterio';
    case 'web':
      return 'Búsqueda verificada';
  }
}

export function buildSourceDigestForPrompt(sources: PastoralSource[]): string {
  if (!sources || sources.length === 0) {
    return 'No se adjuntaron documentos propios del expositor. Fundamenta cada sección en Sagrada Escritura, Tradición Patrística y Magisterio de la Iglesia verificado, indicando referencias exactas.';
  }

  return sources
    .map((src, idx) => {
      const code = `F${idx + 1}`;
      const header = `[${code}] "${src.title}" (${src.kind === 'file' ? `Archivo: ${src.fileName || src.title}` : src.kind === 'url' ? `URL: ${src.url || ''}` : 'Texto aportado'})`;
      const excerpt = src.content ? src.content.slice(0, 12000) : '[Archivo binario adjunto para análisis multimodal]';
      return `${header}\n${excerpt}`;
    })
    .join('\n\n---\n\n');
}

export function normalizeSlides(rawSlides: Partial<PastoralSlide>[], themeTitle: string): PastoralSlide[] {
  if (!Array.isArray(rawSlides) || rawSlides.length === 0) {
    return [
      {
        id: 'slide-1',
        order: 1,
        layout: 'cover',
        kicker: 'Tema Pastoral',
        title: themeTitle || 'Encuentro Pastoral',
        subtitle: 'Presentación preparada con fuentes justificadas',
        bullets: [],
        speakerNotes: 'Dar la bienvenida a los participantes y presentar el propósito del encuentro.',
        sourceJustification: 'Portada derivada del título y objetivo general del tema.',
      },
    ];
  }

  return rawSlides.map((s, idx) => ({
    id: s.id && s.id.trim() ? s.id : `slide-${idx + 1}`,
    order: idx + 1,
    sectionId: s.sectionId,
    layout: s.layout || (idx === 0 ? 'cover' : 'bullets'),
    kicker: (s.kicker || `Diapositiva ${idx + 1}`).trim(),
    title: (s.title || themeTitle).trim(),
    subtitle: s.subtitle?.trim() || undefined,
    bullets: Array.isArray(s.bullets)
      ? s.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 6)
      : [],
    rightColumnTitle: s.rightColumnTitle?.trim() || undefined,
    rightColumnBullets: Array.isArray(s.rightColumnBullets)
      ? s.rightColumnBullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 6)
      : undefined,
    quoteText: s.quoteText?.trim() || undefined,
    quoteAttribution: s.quoteAttribution?.trim() || undefined,
    speakerNotes: (s.speakerNotes || 'Desarrollar los puntos clave con el grupo.').trim(),
    sourceJustification: (s.sourceJustification || 'Basado en las secciones y citas del tema pastoral.').trim(),
  }));
}

export function getEffectiveSectionsForExport(theme: PastoralTheme): PastoralSection[] {
  const allowed = new Set(theme.selectedSectionIds);
  const filtered = theme.sections.filter((s) => allowed.has(s.id));
  return sortSectionsCanonically(filtered.length > 0 ? filtered : theme.sections);
}

export function validateReflectionInput(input: {
  topicPrompt: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.topicPrompt || input.topicPrompt.trim().length < 3) {
    errors.push('Escribe un tema, cita bíblica o motivo de reflexión de al menos 3 caracteres.');
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function cleanBibliotecaTitle(rawName: string): string {
  const noExt = rawName.replace(/\.[a-z0-9]{2,5}$/i, '');
  // Insert spaces in PascalCase / camelCase or underscores/hyphens when filenames are concatenated
  return noExt
    .replace(/[_]+/g, ' ')
    .replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2')
    .replace(/([A-Za-zÁÉÍÓÚáéíóúÑñ])(\d{4})/g, '$1 $2')
    .replace(/(\d{4})([A-Za-zÁÉÍÓÚáéíóúÑñ])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function filterBibliotecaItems<
  T extends { title: string; fileName: string; faculty: string; folderPath: string[]; origin: string },
>(items: T[], query: string, repository: 'all' | 'mega' | 'drive' = 'all', faculty = ''): T[] {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  const normFaculty = normalizeSearchText(faculty);

  return items.filter((item) => {
    if (repository !== 'all' && item.origin !== repository) return false;
    if (normFaculty && !normalizeSearchText(item.faculty).includes(normFaculty)) return false;
    if (tokens.length === 0) return true;
    const haystack = normalizeSearchText(
      `${item.title} ${item.fileName} ${item.faculty} ${item.folderPath.join(' ')}`,
    );
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function prepareSourcesForRequest(sources: PastoralSource[]): PastoralSource[] {
  return sources.map((s) => {
    const hasExtractedText =
      Boolean(s.content) &&
      s.content.length >= 200 &&
      !s.content.startsWith('Documento PDF cargado');
    return hasExtractedText && s.base64Data ? { ...s, base64Data: undefined } : s;
  });
}

export function resolveActiveAiEngine(env: {
  openaiApiKey?: string;
  openaiModel?: string;
  geminiApiKey?: string;
}): {
  provider: 'openai' | 'gemini' | 'none';
  model: string;
} {
  const cleanedOpenAiKey = (env.openaiApiKey || '').trim().replace(/^["']|["']$/g, '').trim();
  const isRealOpenAiKey =
    cleanedOpenAiKey.length > 15 &&
    cleanedOpenAiKey.startsWith('sk-');

  if (isRealOpenAiKey) {
    return {
      provider: 'openai',
      model: env.openaiModel?.trim() || 'gpt-4o-mini',
    };
  }
  if (env.geminiApiKey && env.geminiApiKey.trim().length > 0) {
    return {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
    };
  }
  return {
    provider: 'none',
    model: '',
  };
}


