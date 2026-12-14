export type SectionId =
  | 'oracion_inicial'
  | 'objetivo'
  | 'rompe_hielos'
  | 'dinamica_integracion'
  | 'profundizacion'
  | 'iluminacion_biblica'
  | 'iluminacion_tradicion'
  | 'iluminacion_magisterio'
  | 'trabajo_clase'
  | 'conclusiones'
  | 'oracion_final'
  | 'bibliografia'
  | 'esquema_expositor';

export type SourceKind = 'file' | 'text' | 'url';

export type CitationOrigin =
  | 'uploaded'
  | 'url'
  | 'scripture'
  | 'tradition'
  | 'magisterium'
  | 'web';

export interface PastoralSource {
  id: string;
  title: string;
  kind: SourceKind;
  content: string; // extracted text or pasted notes or URL description
  url?: string;
  fileName?: string;
  mimeType?: string;
  base64Data?: string; // for PDFs sent directly to Gemini multimodal
  sizeBytes?: number;
  addedAt: string;
}

export interface SourceCitation {
  id: string;
  sourceTitle: string;
  sourceType: CitationOrigin;
  reference: string;
  excerptOrBasis: string;
  justification: string;
}

export interface PastoralSection {
  id: SectionId;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  content: string;
  keyPoints: string[];
  citations: SourceCitation[];
  overallJustification: string;
}

export interface WebGroundingSource {
  title: string;
  url: string;
}

export interface PastoralTheme {
  id: string;
  title: string;
  subtitle: string;
  audience: string;
  context: string;
  durationMinutes: number;
  depthLevel: 'esencial' | 'profundo' | 'academico_pastoral';
  createdAt: string;
  updatedAt: string;
  selectedSectionIds: SectionId[];
  sections: PastoralSection[];
  sourceSummary: string;
  webGroundingSources: WebGroundingSource[];
  groundingNotice?: string;
}

export type SlideLayout =
  | 'cover'
  | 'bullets'
  | 'quote'
  | 'two-column'
  | 'activity'
  | 'closing';

export type DeckThemeId = 'lapis_liturgico' | 'pergamino_clasico' | 'oliva_pastoral';

export interface PastoralSlide {
  id: string;
  order: number;
  sectionId?: SectionId;
  layout: SlideLayout;
  kicker: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  rightColumnTitle?: string;
  rightColumnBullets?: string[];
  quoteText?: string;
  quoteAttribution?: string;
  speakerNotes: string;
  sourceJustification: string;
}

export interface SlideDeck {
  id: string;
  themeTitle: string;
  deckTheme: DeckThemeId;
  generatedAt: string;
  slides: PastoralSlide[];
}

export interface GenerateThemePayload {
  topic: string;
  audience: string;
  context: string;
  durationMinutes: number;
  depthLevel: 'esencial' | 'profundo' | 'academico_pastoral';
  selectedSectionIds: SectionId[];
  sources: PastoralSource[];
  useWebGrounding: boolean;
}

export type ReflectionFormat =
  | 'meditacion_lectio'
  | 'homilia_exhortacion'
  | 'hora_santa_retiro'
  | 'mensaje_comunidad';

export type ReflectionLength = 'breve' | 'profunda' | 'extensa';

export interface PastoralReflection {
  id: string;
  title: string;
  topicPrompt: string;
  format: ReflectionFormat;
  length: ReflectionLength;
  audience: string;
  biblicalQuote: string;
  biblicalReference: string;
  body: string;
  reflectionQuestions: string[];
  closingPrayer: string;
  citations: SourceCitation[];
  overallJustification: string;
  createdAt: string;
  updatedAt: string;
}

export interface BibliotecaCatalogItem {
  id: string;
  origin: 'mega' | 'drive';
  title: string;
  fileName: string;
  folderPath: string[];
  faculty: string;
  extension: string;
  sizeBytes: number;
  externalUrl: string;
}

