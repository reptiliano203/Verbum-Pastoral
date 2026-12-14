import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import mammoth from 'mammoth';
import { File as MegaFile } from 'megajs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  BibliotecaCatalogItem,
  GenerateThemePayload,
  PastoralReflection,
  PastoralSection,
  PastoralSource,
  PastoralTheme,
  ReflectionFormat,
  ReflectionLength,
  SectionId,
  WebGroundingSource,
} from './src/types/pastoral.ts';
import {
  PASTORAL_SECTIONS,
  buildSourceDigestForPrompt,
  cleanBibliotecaTitle,
  filterBibliotecaItems,
  normalizeCitationOrigin,
  normalizeSlides,
  resolveActiveAiEngine,
  sortSectionsCanonically,
} from './src/utils/pastoralLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

let rejectedOpenAiKey: string | null = null;

function getCleanOpenAiKey(): string {
  return (process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '').trim();
}

function getActiveEngine() {
  const currentOpenAi = getCleanOpenAiKey();
  return resolveActiveAiEngine({
    openaiApiKey: currentOpenAi && currentOpenAi === rejectedOpenAiKey ? undefined : currentOpenAi,
    openaiModel: process.env.OPENAI_MODEL,
    geminiApiKey: process.env.GEMINI_API_KEY,
  });
}

function isOpenAiKeyFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('OPENAI_HTTP_401') || msg.includes('OPENAI_HTTP_403') || msg.includes('OPENAI_HTTP_429');
}

async function runWithActiveAi(params: {
  runOpenAI: () => Promise<string>;
  runGemini: () => Promise<string>;
}): Promise<string> {
  const engine = getActiveEngine();
  if (engine.provider === 'openai') {
    const usedKey = getCleanOpenAiKey();
    try {
      return await params.runOpenAI();
    } catch (err) {
      if (isOpenAiKeyFailure(err) && process.env.GEMINI_API_KEY?.trim()) {
        rejectedOpenAiKey = usedKey;
        return await params.runGemini();
      }
      throw err;
    }
  }
  return await params.runGemini();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el entorno del servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callOpenAIChat(params: {
  systemInstruction: string;
  userPrompt: string;
  pdfAttachments?: Array<{ fileName: string; base64Data: string }>;
  expectJson?: boolean;
  timeoutMs?: number;
}): Promise<string> {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '').trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY no está configurada en Secrets.');
  }
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';

  const userContent: Array<Record<string, unknown>> = [];
  for (const pdf of params.pdfAttachments || []) {
    userContent.push({
      type: 'file',
      file: {
        filename: pdf.fileName || 'documento.pdf',
        file_data: `data:application/pdf;base64,${pdf.base64Data}`,
      },
    });
  }
  userContent.push({ type: 'text', text: params.userPrompt });

  const delays = [900, 2100];
  let lastErr: unknown;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs || 42000);
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: params.systemInstruction },
            { role: 'user', content: userContent.length === 1 ? params.userPrompt : userContent },
          ],
          ...(params.expectJson ? { response_format: { type: 'json_object' } } : {}),
        }),
      });

      const bodyText = await resp.text();
      if (!resp.ok) {
        const retryable = resp.status === 429 || resp.status === 502 || resp.status === 503 || resp.status === 504;
        const err = new Error(`OPENAI_HTTP_${resp.status}: ${bodyText.slice(0, 300)}`);
        if (retryable && attempt < delays.length) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, delays[attempt]));
          continue;
        }
        throw err;
      }

      const data = JSON.parse(bodyText) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return (data.choices?.[0]?.message?.content || '').trim();
    } catch (err) {
      lastErr = err instanceof Error && err.name === 'AbortError' ? new Error('TIMEOUT') : err;
      const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
      const retryable = msg.includes('TIMEOUT') || msg.includes('OPENAI_HTTP_429') || msg.includes('OPENAI_HTTP_503');
      if (!retryable || attempt === delays.length) {
        throw lastErr;
      }
      await new Promise((r) => setTimeout(r, delays[attempt]));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY') || msg.includes('OPENAI_API_KEY')) {
    return { status: 500, message: msg };
  }
  if (msg.includes('OPENAI_HTTP_401') || msg.includes('OPENAI_HTTP_403')) {
    return {
      status: 502,
      message:
        'OpenAI rechazó la clave OPENAI_API_KEY (clave inválida, sin facturación o sin acceso al modelo). Verifica tu clave sk-... en Secrets de AI Studio o elimínala para usar el motor predeterminado.',
    };
  }
  if (msg.includes('OPENAI_HTTP_429')) {
    return {
      status: 429,
      message: 'Se alcanzó el límite de cuota o créditos de OpenAI API. Revisa tu cuenta de OpenAI.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 502,
      message: 'La clave de API de Gemini no es válida o no tiene permisos. Verifica Secrets en AI Studio.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Se alcanzó el límite de cuota de Gemini API. Espera unos segundos antes de reintentar o selecciona una clave con facturación habilitada en Settings > Secrets.',
    };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand') || msg.includes('TIMEOUT')) {
    return {
      status: 503,
      message:
        'El servicio de inteligencia artificial está experimentando alta demanda en este momento. Por favor intenta nuevamente en unos segundos.',
    };
  }
  return {
    status: 500,
    message: msg.startsWith('{') ? 'Error temporal al procesar la solicitud de IA.' : msg || 'Error al procesar la solicitud de IA.',
  };
}

function shouldFallbackModel(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('TIMEOUT') ||
    msg.includes('high demand')
  );
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let primaryCooldownUntil = 0;
const PRIMARY_COOLDOWN_MS = 3 * 60 * 1000;
const PRIMARY_QUOTA_COOLDOWN_MS = 60 * 60 * 1000;

async function runWithResilience<T>(
  fn: (model: string) => Promise<T>,
  primaryTimeoutMs = 10000,
): Promise<T> {
  if (Date.now() >= primaryCooldownUntil) {
    try {
      return await withTimeout(fn(PRIMARY_MODEL), primaryTimeoutMs);
    } catch (err) {
      if (!shouldFallbackModel(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isQuota = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
      primaryCooldownUntil = Date.now() + (isQuota ? PRIMARY_QUOTA_COOLDOWN_MS : PRIMARY_COOLDOWN_MS);
    }
  }

  const delays = [900, 2100];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await withTimeout(fn(FALLBACK_MODEL), 38000);
    } catch (fallbackErr) {
      lastErr = fallbackErr;
      if (!shouldFallbackModel(fallbackErr) || attempt === delays.length) {
        throw fallbackErr;
      }
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
  }
  throw lastErr;
}

function parseGeminiJson<T>(rawText: string): T {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('La respuesta generada no tuvo un formato JSON válido. Intenta nuevamente.');
  }
}

const app = express();
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  const engine = getActiveEngine();
  res.json({
    ok: true,
    provider: engine.provider,
    model: engine.model,
    openaiConfigured: engine.provider === 'openai',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

async function extractPdfTextWithActiveAi(base64Data: string, fileName: string, prompt: string): Promise<string> {
  return runWithActiveAi({
    runOpenAI: () =>
      callOpenAIChat({
        systemInstruction: 'Eres un asistente experto en teología y lectura documental en español.',
        userPrompt: prompt,
        pdfAttachments: [{ fileName, base64Data }],
        expectJson: false,
      }),
    runGemini: async () => {
      const ai = getGeminiClient();
      const response = await runWithResilience((model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType: 'application/pdf', data: base64Data } },
              { text: prompt },
            ],
          },
          config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        }),
      );
      return (response.text || '').trim();
    },
  });
}

app.post('/api/sources/extract', async (req, res) => {
  try {
    const { fileName, mimeType, base64Data } = req.body as {
      fileName: string;
      mimeType: string;
      base64Data: string;
    };

    if (!fileName || !base64Data) {
      res.status(400).json({ error: 'Faltan datos del archivo para extraer.' });
      return;
    }

    const buffer = Buffer.from(base64Data, 'base64');
    const lowerName = fileName.toLowerCase();

    if (lowerName.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
      const result = await mammoth.extractRawText({ buffer });
      res.json({
        extractedText: result.value.trim(),
        keepBinary: false,
      });
      return;
    }

    if (lowerName.endsWith('.pdf') || mimeType === 'application/pdf') {
      const engine = getActiveEngine();
      if (engine.provider !== 'none') {
        const extractedText = await extractPdfTextWithActiveAi(
          base64Data,
          fileName,
          'Extrae de manera fiel y estructurada las ideas principales, citas textuales clave, referencias bíblicas o magisteriales y numerales de este documento PDF para utilizarlo como fuente pastoral verificada. Incluye secciones o páginas aproximadas si son visibles. Responde en español.',
        );
        res.json({
          extractedText,
          keepBinary: extractedText.length < 200,
        });
        return;
      }

      res.json({
        extractedText: `Documento PDF cargado (${fileName}). Se enviará íntegro al motor de análisis al generar el tema.`,
        keepBinary: true,
      });
      return;
    }

    // Default text-based files (.txt, .md, .csv, etc.)
    const text = buffer.toString('utf-8').trim();
    res.json({
      extractedText: text,
      keepBinary: false,
    });
  } catch (err) {
    const friendly = getFriendlyGeminiError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

app.post('/api/theme/generate', async (req, res) => {
  try {
    const payload = req.body as GenerateThemePayload;
    if (!payload?.topic?.trim() || !Array.isArray(payload.selectedSectionIds) || payload.selectedSectionIds.length === 0) {
      res.status(400).json({ error: 'Debes indicar un tema y seleccionar al menos una sección.' });
      return;
    }

    const engine = getActiveEngine();
    if (engine.provider === 'none') {
      res.status(500).json({
        error: 'No hay un motor de IA configurado. Agrega OPENAI_API_KEY o GEMINI_API_KEY en Secrets.',
      });
      return;
    }

    const sources = Array.isArray(payload.sources) ? payload.sources : [];
    const urlSources = sources.filter((s) => s.kind === 'url' && s.url?.trim());
    const pdfSources = sources.filter(
      (s) =>
        s.kind === 'file' &&
        s.base64Data &&
        s.mimeType === 'application/pdf' &&
        (!s.content || s.content.length < 200 || s.content.startsWith('Documento PDF cargado')),
    );

    let webResearchNotes = '';
    let groundingNotice: string | undefined;
    const webGroundingSources: WebGroundingSource[] = [];

    // Pass 1: Grounded web & URL context retrieval when using Gemini with web grounding or URLs
    if (engine.provider === 'gemini' && (payload.useWebGrounding || urlSources.length > 0)) {
      const ai = getGeminiClient();
      const tools: Array<Record<string, unknown>> = [];
      if (payload.useWebGrounding) tools.push({ googleSearch: {} });
      if (urlSources.length > 0) tools.push({ urlContext: {} });

      const urlListText =
        urlSources.length > 0
          ? `Enlaces específicos aportados por el usuario para analizar:\n${urlSources.map((u, i) => `- [U${i + 1}] ${u.title}: ${u.url}`).join('\n')}`
          : '';

      const researchPrompt = `Investiga y recopila información teológica, bíblica, patrística y magisterial verificada en español para preparar un tema pastoral titulado: "${payload.topic}".
Público destinatario: ${payload.audience}.
Contexto pastoral: ${payload.context || 'Encuentro formativo parroquial / grupo pastoral'}.
${urlListText}

Entrega citas exactas (libro, capítulo, versículo; Catecismo §; documentos del Concilio Vaticano II, encíclicas, Padres de la Iglesia) y puntos clave verificados que puedan usarse como respaldo riguroso.`;

      try {
        const groundingResp = await runWithResilience(
          (model) =>
            ai.models.generateContent({
              model,
              contents: researchPrompt,
              config: {
                tools: tools as never,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
          10000,
        );

        webResearchNotes = (groundingResp.text || '').trim();
        const chunks = groundingResp.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const chunk of chunks) {
            const web = (chunk as { web?: { uri?: string; title?: string } }).web;
            if (web?.uri) {
              webGroundingSources.push({
                title: web.title || web.uri,
                url: web.uri,
              });
            }
          }
        }
      } catch (groundingErr) {
        const errMsg = groundingErr instanceof Error ? groundingErr.message : String(groundingErr);
        const isQuota = errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED');
        groundingNotice = isQuota
          ? 'La búsqueda web en tiempo real no estuvo disponible por límite de cuota; el tema se redactó fundamentado en tus fuentes aportadas, la Sagrada Escritura, la Tradición y el Magisterio.'
          : 'No se pudo completar la consulta web adicional; el tema se fundamentó directamente en tus fuentes y el depósito doctrinal.';
      }
    }

    const selectedDefs = PASTORAL_SECTIONS.filter((d) => payload.selectedSectionIds.includes(d.id));
    const sourceDigest = buildSourceDigestForPrompt(sources);

    const depthInstruction =
      payload.depthLevel === 'academico_pastoral'
        ? 'Nivel académico-pastoral exhaustivo: cada sección doctrinal (Profundización, Iluminación Bíblica, Tradición, Magisterio) debe contener de 4 a 6 párrafos densos, exégesis cuidada, términos teológicos explicados con claridad y múltiples citas verificables.'
        : payload.depthLevel === 'profundo'
          ? 'Nivel profundo y muy vasto: desarrolla ampliamente cada sección con riqueza pastoral, ejemplos concretos, citas textuales amplias y guías paso a paso listas para exponer sin improvisar.'
          : 'Nivel esencial bien fundamentado: claro, directo, pero completo en citas y aplicación práctica.';

    const systemInstruction = `Eres un teólogo pastoral, biblista y pedagogo catequético experto en lengua española.
Tu misión es preparar un tema pastoral MUY BASTO, profundo, fiel a la doctrina católica/cristiana y pedagógicamente listo para un expositor.

REGLA CRÍTICA DE JUSTIFICACIÓN Y TRAZABILIDAD:
- Absolutamente TODO lo que generes debe estar justificado.
- En cada sección debes incluir el arreglo "citations" con referencias precisas y un campo "overallJustification" explicando claramente DE DÓNDE sacaste la información (por ejemplo: de la fuente subida [F1], del enlace [U1], de la Sagrada Escritura indicando libro/capítulo/versículo, de la Tradición indicando Padre de la Iglesia y obra, del Magisterio indicando documento y numeral exacto como CIC §..., o de las fuentes web verificadas).
- Si el usuario subió fuentes [F1], [F2]..., prioriza extraer ideas de ellas e indícalo explícitamente en las citas con sourceType="uploaded" y la referencia exacta. Nunca inventes citas falsas ni numerales inexistentes.
- ${depthInstruction}
- Genera EXCLUSIVAMENTE las secciones solicitadas por el usuario.`;

    const sectionSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        sourceSummary: {
          type: Type.STRING,
          description:
            'Resumen transparente de cómo se utilizaron las fuentes subidas, bíblicas, patrísticas, magisteriales y web en la construcción del tema.',
        },
        sections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
              content: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              overallJustification: { type: Type.STRING },
              citations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    sourceTitle: { type: Type.STRING },
                    sourceType: {
                      type: Type.STRING,
                      description: 'uploaded | url | scripture | tradition | magisterium | web',
                    },
                    reference: { type: Type.STRING },
                    excerptOrBasis: { type: Type.STRING },
                    justification: { type: Type.STRING },
                  },
                  required: ['id', 'sourceTitle', 'sourceType', 'reference', 'excerptOrBasis', 'justification'],
                },
              },
            },
            required: [
              'id',
              'title',
              'subtitle',
              'estimatedMinutes',
              'content',
              'keyPoints',
              'overallJustification',
              'citations',
            ],
          },
        },
      },
      required: ['title', 'subtitle', 'sourceSummary', 'sections'],
    };

    const pdfParts: Array<Record<string, unknown>> = [];
    let attachedBytes = 0;
    for (const pdf of pdfSources) {
      if (pdf.base64Data && attachedBytes + pdf.base64Data.length < 10_000_000) {
        attachedBytes += pdf.base64Data.length;
        pdfParts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: pdf.base64Data,
          },
        });
      }
    }

    // Split sections into parallel batches so full 13-section themes finish in ~8-14s with rich content
    const batchCount = selectedDefs.length > 9 ? 3 : selectedDefs.length > 5 ? 2 : 1;
    const batchSize = Math.ceil(selectedDefs.length / batchCount);
    const batches = Array.from({ length: batchCount }, (_, i) =>
      selectedDefs.slice(i * batchSize, (i + 1) * batchSize),
    ).filter((b) => b.length > 0);

    const runBatch = async (batchDefs: typeof selectedDefs, batchIdx: number) => {
      const batchPromptList = batchDefs
        .map(
          (d) =>
            `- id: "${d.id}" | Título: "${d.title}" | Enfoque: ${d.description} | Duración sugerida base: ${d.defaultMinutes} min`,
        )
        .join('\n');

      const userPromptText = `Prepara el bloque ${batchIdx + 1} de ${batches.length} del tema pastoral en JSON estructurado.
IMPORTANTE: Los campos "title" y "subtitle" del JSON deben corresponder al tema pastoral COMPLETO (nunca escribas "Bloque ${batchIdx + 1}" ni "Parte ${batchIdx + 1}" en el título o subtítulo).

DATOS DEL TEMA:
- Título / Tema: ${payload.topic}
- Público destinatario: ${payload.audience}
- Contexto pastoral: ${payload.context || 'Encuentro formativo pastoral'}
- Duración total objetivo: ${payload.durationMinutes} minutos
- Nivel de profundidad: ${payload.depthLevel}

SECCIONES SOLICITADAS EN ESTE BLOQUE (genera exactamente estas ${batchDefs.length} secciones en el arreglo "sections"):
${batchPromptList}

FUENTES APORTADAS POR EL EXPOSITOR:
${sourceDigest}

${webResearchNotes ? `INVESTIGACIÓN WEB Y ENLACES VERIFICADOS:\n${webResearchNotes}` : ''}

${
  webGroundingSources.length > 0
    ? `URLS VERIFICADAS EN BÚSQUEDA:\n${webGroundingSources.map((w, i) => `[W${i + 1}] ${w.title} (${w.url})`).join('\n')}`
    : ''
}

REQUISITOS DE CONTENIDO POR TIPO DE SECCIÓN:
- Para "oracion_inicial" y "oracion_final": oración completa lista para rezar en voz alta (con invocación, cuerpo meditativo, petición y conclusión trinitaria o comunitaria).
- Para "dinamica_integracion" y "trabajo_clase": objetivo específico, materiales necesarios, pasos numerados claros, preguntas guía y cierre reflexivo.
- Para "profundizacion", "iluminacion_biblica", "iluminacion_tradicion", "iluminacion_magisterio": exposición muy vasta en varios párrafos bien articulados, citas textuales entrecomilladas, contexto histórico/teológico y bajada pastoral a la vida real del público (${payload.audience}).
- Para "esquema_expositor": guion estructurado con tiempos, transiciones entre momentos y consejos de comunicación para el expositor.
- Para "bibliografia": listado comentado de todas las fuentes empleadas (tanto las subidas como bíblicas, patrísticas, magisteriales y libros recomendados).

ESTRUCTURA JSON OBLIGATORIA:
{
  "title": "string",
  "subtitle": "string",
  "sourceSummary": "string",
  "sections": [
    {
      "id": "uno de los id solicitados",
      "title": "string",
      "subtitle": "string",
      "estimatedMinutes": 10,
      "content": "string",
      "keyPoints": ["string"],
      "overallJustification": "string",
      "citations": [
        {
          "id": "C1",
          "sourceTitle": "string",
          "sourceType": "uploaded | url | scripture | tradition | magisterium | web",
          "reference": "string",
          "excerptOrBasis": "string",
          "justification": "string"
        }
      ]
    }
  ]
}`;

      const rawJsonText = await runWithActiveAi({
        runOpenAI: () => {
          const pdfAttachments = pdfSources
            .filter((p) => p.base64Data && p.base64Data.length < 10_000_000)
            .slice(0, 2)
            .map((p) => ({ fileName: p.fileName || `${p.title}.pdf`, base64Data: p.base64Data! }));

          return callOpenAIChat({
            systemInstruction,
            userPrompt: userPromptText,
            pdfAttachments,
            expectJson: true,
          });
        },
        runGemini: async () => {
          const ai = getGeminiClient();
          const response = await runWithResilience(
            (model) =>
              ai.models.generateContent({
                model,
                contents: { parts: [...pdfParts, { text: userPromptText }] as never },
                config: {
                  systemInstruction,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  responseMimeType: 'application/json',
                  responseSchema: sectionSchema,
                },
              }),
            9000,
          );
          return response.text || '{}';
        },
      });

      return parseGeminiJson<{
        title?: string;
        subtitle?: string;
        sourceSummary?: string;
        sections?: PastoralSection[];
      }>(rawJsonText || '{}');
    };

    const settled = await Promise.allSettled(
      batches.map(async (b, idx) => {
        if (idx > 0) await new Promise((r) => setTimeout(r, idx * 200));
        return runBatch(b, idx);
      }),
    );

    const batchResults: Array<{
      title?: string;
      subtitle?: string;
      sourceSummary?: string;
      sections?: PastoralSection[];
    }> = [];

    for (let idx = 0; idx < settled.length; idx++) {
      const resItem = settled[idx];
      if (resItem.status === 'fulfilled') {
        batchResults.push(resItem.value);
      } else {
        // Sequential recovery attempt for any batch hit by a parallel transient spike
        await new Promise((r) => setTimeout(r, 1000));
        batchResults.push(await runBatch(batches[idx], idx));
      }
    }

    const firstResult = batchResults[0] || {};
    const parsed = {
      title: firstResult.title,
      subtitle: firstResult.subtitle,
      sourceSummary: firstResult.sourceSummary,
      sections: batchResults.flatMap((r) => r.sections || []),
    };

    const allowedSet = new Set<SectionId>(payload.selectedSectionIds);
    const seenIds = new Set<SectionId>();
    const normalizedSections: PastoralSection[] = (parsed.sections || [])
      .filter((s) => {
        const sid = s.id as SectionId;
        if (!allowedSet.has(sid) || seenIds.has(sid)) return false;
        seenIds.add(sid);
        return true;
      })
      .map((s) => {
        const def = PASTORAL_SECTIONS.find((d) => d.id === s.id);
        return {
          id: s.id as SectionId,
          title: def?.title || s.title,
          subtitle: s.subtitle || def?.description || '',
          estimatedMinutes: Number.isFinite(s.estimatedMinutes) ? s.estimatedMinutes : def?.defaultMinutes || 5,
          content: (s.content || '').trim(),
          keyPoints: Array.isArray(s.keyPoints) ? s.keyPoints.filter(Boolean) : [],
          overallJustification: (s.overallJustification || '').trim(),
          citations: Array.isArray(s.citations)
            ? s.citations.map((c, idx) => ({
                id: c.id || `C${idx + 1}`,
                sourceTitle: c.sourceTitle || 'Fuente pastoral',
                sourceType: normalizeCitationOrigin(c.sourceType),
                reference: c.reference || 'Referencia general',
                excerptOrBasis: c.excerptOrBasis || '',
                justification: c.justification || 'Respalda el desarrollo doctrinal de la sección.',
              }))
            : [],
        };
      });

    const stripBatchPrefix = (value?: string) =>
      (value || '').replace(/^(?:Bloque|Parte)\s+\d+(?:\s+de\s+\d+)?\s*[:.\-–]\s*/i, '').trim();

    const cleanTitle = stripBatchPrefix(parsed.title) || payload.topic.trim();
    const cleanSubtitle = stripBatchPrefix(parsed.subtitle) || `Preparación pastoral para ${payload.audience}`;

    const theme: PastoralTheme = {
      id: `theme-${Date.now()}`,
      title: cleanTitle,
      subtitle: cleanSubtitle,
      audience: payload.audience,
      context: payload.context || 'Encuentro pastoral',
      durationMinutes: payload.durationMinutes,
      depthLevel: payload.depthLevel,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      selectedSectionIds: payload.selectedSectionIds,
      sections: sortSectionsCanonically(normalizedSections),
      sourceSummary: (parsed.sourceSummary || 'Tema fundamentado en las fuentes aportadas, Sagrada Escritura y Magisterio.').trim(),
      webGroundingSources,
      groundingNotice,
    };

    res.json({ theme });
  } catch (err) {
    const friendly = getFriendlyGeminiError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

app.post('/api/theme/regenerate-section', async (req, res) => {
  try {
    const { themeTitle, audience, section, instruction, sources } = req.body as {
      themeTitle: string;
      audience: string;
      section: PastoralSection;
      instruction: string;
      sources: PastoralSource[];
    };

    if (!section?.id || !themeTitle) {
      res.status(400).json({ error: 'Faltan datos de la sección a refinar.' });
      return;
    }

    const engine = getActiveEngine();
    if (engine.provider === 'none') {
      res.status(500).json({ error: 'No hay un motor de IA configurado en el servidor.' });
      return;
    }
    const sourceDigest = buildSourceDigestForPrompt(sources || []);
    const refineSystem =
      'Eres un experto en teología pastoral y pedagogía. Responde siempre en español con profundidad, rigor y justificación documental completa en formato JSON.';
    const refinePrompt = `Refina y mejora la siguiente sección de un tema pastoral.
Tema general: "${themeTitle}"
Público: ${audience}
Sección: "${section.title}" (${section.id})
Contenido actual:
${section.content}

Instrucción del expositor para mejorarla:
${instruction || 'Enriquece teológica y pastoralmente esta sección manteniendo total fidelidad a las fuentes.'}

Fuentes disponibles:
${sourceDigest}

Devuelve la sección actualizada en JSON con la estructura:
{
  "subtitle": "string",
  "estimatedMinutes": 10,
  "content": "string",
  "keyPoints": ["string"],
  "overallJustification": "string",
  "citations": [{ "id": "C1", "sourceTitle": "string", "sourceType": "uploaded | url | scripture | tradition | magisterium | web", "reference": "string", "excerptOrBasis": "string", "justification": "string" }]
}`;

    const rawRefine = await runWithActiveAi({
      runOpenAI: () =>
        callOpenAIChat({
          systemInstruction: refineSystem,
          userPrompt: refinePrompt,
          expectJson: true,
        }),
      runGemini: async () => {
        const ai = getGeminiClient();
        const response = await runWithResilience((model) =>
          ai.models.generateContent({
            model,
            contents: refinePrompt,
            config: {
              systemInstruction: refineSystem,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  subtitle: { type: Type.STRING },
                  estimatedMinutes: { type: Type.INTEGER },
                  content: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  overallJustification: { type: Type.STRING },
                  citations: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        sourceTitle: { type: Type.STRING },
                        sourceType: { type: Type.STRING },
                        reference: { type: Type.STRING },
                        excerptOrBasis: { type: Type.STRING },
                        justification: { type: Type.STRING },
                      },
                      required: ['id', 'sourceTitle', 'sourceType', 'reference', 'excerptOrBasis', 'justification'],
                    },
                  },
                },
                required: ['subtitle', 'estimatedMinutes', 'content', 'keyPoints', 'overallJustification', 'citations'],
              },
            },
          }),
        );
        return response.text || '{}';
      },
    });

    const parsed = parseGeminiJson<Partial<PastoralSection>>(rawRefine || '{}');
    const updated: PastoralSection = {
      ...section,
      subtitle: parsed.subtitle || section.subtitle,
      estimatedMinutes: Number.isFinite(parsed.estimatedMinutes) ? Number(parsed.estimatedMinutes) : section.estimatedMinutes,
      content: (parsed.content || section.content).trim(),
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : section.keyPoints,
      overallJustification: (parsed.overallJustification || section.overallJustification).trim(),
      citations: Array.isArray(parsed.citations)
        ? parsed.citations.map((c, idx) => ({
            id: c.id || `C${idx + 1}`,
            sourceTitle: c.sourceTitle,
            sourceType: normalizeCitationOrigin(c.sourceType),
            reference: c.reference,
            excerptOrBasis: c.excerptOrBasis,
            justification: c.justification,
          }))
        : section.citations,
    };

    res.json({ section: updated });
  } catch (err) {
    const friendly = getFriendlyGeminiError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

app.post('/api/slides/generate', async (req, res) => {
  try {
    const { theme, slideCountTarget, deckTheme } = req.body as {
      theme: PastoralTheme;
      slideCountTarget?: number;
      deckTheme?: 'lapis_liturgico' | 'pergamino_clasico' | 'oliva_pastoral';
    };

    if (!theme?.title || !Array.isArray(theme.sections) || theme.sections.length === 0) {
      res.status(400).json({ error: 'Se requiere un tema pastoral generado para crear las diapositivas.' });
      return;
    }

    const engine = getActiveEngine();
    if (engine.provider === 'none') {
      res.status(500).json({ error: 'No hay un motor de IA configurado en el servidor.' });
      return;
    }
    const targetCount = Math.min(Math.max(slideCountTarget || 11, 6), 18);

    const dossierText = theme.sections
      .map((s) => {
        const citas = s.citations.map((c) => `[${c.id}] ${c.sourceTitle} (${c.reference})`).join('; ');
        return `### ${s.title} (${s.estimatedMinutes} min)\nPuntos clave: ${s.keyPoints.join(' | ')}\nContenido:\n${s.content.slice(0, 2600)}\nFuentes: ${citas || s.overallJustification}`;
      })
      .join('\n\n');

    const slidesSystem =
      'Eres un diseñador pedagógico de presentaciones pastorales y teológicas. Creas diapositivas claras, sobrias y fieles a las fuentes citadas en formato JSON.';
    const slidesPrompt = `Diseña una presentación profesional en diapositivas (.pptx) de aproximadamente ${targetCount} diapositivas para exponer el tema pastoral "${theme.title}" ante ${theme.audience}.

DOSSIER COMPLETO DEL TEMA:
${dossierText}

REGLAS DE DISEÑO PARA LAS DIAPOSITIVAS:
1. La diapositiva 1 debe ser layout="cover" con el título del tema, subtítulo pastoral y público.
2. Alterna inteligentemente los layouts: "bullets", "quote" (para citas bíblicas, patrísticas o del magisterio), "two-column" (por ejemplo comparación o dinámica/trabajo en clase), "activity" (para rompe hielos, dinámica o trabajo grupal), y termina con "closing" (conclusiones + oración final).
3. Cada diapositiva debe tener texto visualmente limpio y escaneable (máximo 4-5 viñetas breves por columna, sin muros de texto), pero en "speakerNotes" incluye notas muy completas y útiles para el expositor.
4. En "sourceJustification" indica claramente de qué sección y de qué fuente específica (Biblia, Catecismo, documento subido, Padre de la Iglesia) proviene el contenido de esa diapositiva.

ESTRUCTURA JSON OBLIGATORIA:
{
  "slides": [
    {
      "layout": "cover | bullets | quote | two-column | activity | closing",
      "sectionId": "string",
      "kicker": "string",
      "title": "string",
      "subtitle": "string",
      "bullets": ["string"],
      "rightColumnTitle": "string",
      "rightColumnBullets": ["string"],
      "quoteText": "string",
      "quoteAttribution": "string",
      "speakerNotes": "string",
      "sourceJustification": "string"
    }
  ]
}`;

    const rawSlides = await runWithActiveAi({
      runOpenAI: () =>
        callOpenAIChat({
          systemInstruction: slidesSystem,
          userPrompt: slidesPrompt,
          expectJson: true,
        }),
      runGemini: async () => {
        const ai = getGeminiClient();
        const response = await runWithResilience((model) =>
          ai.models.generateContent({
            model,
            contents: slidesPrompt,
            config: {
              systemInstruction: slidesSystem,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  slides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        layout: {
                          type: Type.STRING,
                          description: 'cover | bullets | quote | two-column | activity | closing',
                        },
                        sectionId: { type: Type.STRING },
                        kicker: { type: Type.STRING },
                        title: { type: Type.STRING },
                        subtitle: { type: Type.STRING },
                        bullets: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        rightColumnTitle: { type: Type.STRING },
                        rightColumnBullets: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        quoteText: { type: Type.STRING },
                        quoteAttribution: { type: Type.STRING },
                        speakerNotes: { type: Type.STRING },
                        sourceJustification: { type: Type.STRING },
                      },
                      required: ['layout', 'kicker', 'title', 'bullets', 'speakerNotes', 'sourceJustification'],
                    },
                  },
                },
                required: ['slides'],
              },
            },
          }),
        );
        return response.text || '{}';
      },
    });

    const parsed = parseGeminiJson<{ slides?: unknown[] }>(rawSlides || '{}');
    const slides = normalizeSlides((parsed.slides || []) as never[], theme.title);

    res.json({
      deck: {
        id: `deck-${Date.now()}`,
        themeTitle: theme.title,
        deckTheme: deckTheme || 'lapis_liturgico',
        generatedAt: new Date().toISOString(),
        slides,
      },
    });
  } catch (err) {
    const friendly = getFriendlyGeminiError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

// ============================================================================
// Biblioteca San José (https://biblioteca-san-jos.vercel.app/) Catalog Search & Import
// ============================================================================

const BIBLIOTECA_MEGA_URL = 'https://mega.nz/folder/dMoARKSI#m-9nknJmsMT-pHoVjzmrSw';
const BIBLIOTECA_DRIVE_CATALOG_URL =
  'https://biblioteca-san-jos.vercel.app/api/drive/catalog?url=' +
  encodeURIComponent('https://drive.google.com/drive/folders/1UOebmXCpCdayOq8pn8jT4vn16F7RZmX1');

interface BibliotecaCache {
  fetchedAt: number;
  items: BibliotecaCatalogItem[];
  faculties: string[];
  megaNodesById: Map<string, MegaFile>;
}

let bibliotecaCache: BibliotecaCache | null = null;
let bibliotecaPendingPromise: Promise<BibliotecaCache> | null = null;
const BIBLIOTECA_TTL_MS = 15 * 60 * 1000;

async function getBibliotecaCatalog(forceRefresh = false): Promise<BibliotecaCache> {
  if (!forceRefresh && bibliotecaCache && Date.now() - bibliotecaCache.fetchedAt < BIBLIOTECA_TTL_MS) {
    return bibliotecaCache;
  }
  if (bibliotecaPendingPromise) {
    return bibliotecaPendingPromise;
  }

  bibliotecaPendingPromise = (async () => {
    const items: BibliotecaCatalogItem[] = [];
    const facultiesSet = new Set<string>();
    const megaNodesById = new Map<string, MegaFile>();

    // 1. Load Mega.nz Academic Theology Library
    try {
      const root = MegaFile.fromURL(BIBLIOTECA_MEGA_URL);
      await root.loadAttributes();
      let counter = 0;

      const walk = (node: MegaFile, folderPath: string[]) => {
        if (node.directory) {
          const nextPath = node === root ? [] : [...folderPath, node.name || 'Carpeta'];
          for (const child of node.children || []) {
            walk(child, nextPath);
          }
        } else {
          counter += 1;
          const fileName = node.name || `Documento_${counter}`;
          const extMatch = /\.([a-z0-9]{2,5})$/i.exec(fileName);
          const extension = extMatch ? extMatch[1].toLowerCase() : 'archivo';
          const faculty = folderPath[0] || 'Archivo General';
          const id = `mega-${node.nodeId || counter}`;
          facultiesSet.add(faculty);
          megaNodesById.set(id, node);

          items.push({
            id,
            origin: 'mega',
            title: cleanBibliotecaTitle(fileName),
            fileName,
            folderPath,
            faculty,
            extension,
            sizeBytes: Number(node.size) || 0,
            externalUrl: 'https://biblioteca-san-jos.vercel.app/',
          });
        }
      };

      walk(root, []);
    } catch {
      // Continue with Drive catalog if Mega temporarily fails
    }

    // 2. Load Drive Liturgical Catalog from biblioteca-san-jos.vercel.app
    try {
      const resp = await fetch(BIBLIOTECA_DRIVE_CATALOG_URL);
      if (resp.ok) {
        const data = (await resp.json()) as {
          items?: Array<{
            id: string;
            name: string;
            cleanTitle?: string;
            faculty?: string;
            folderPath?: string[];
            extension?: string;
            size?: number;
            driveUrl?: string;
          }>;
        };
        for (const item of data.items || []) {
          const faculty = item.faculty || item.folderPath?.[0] || 'Cantos Litúrgicos';
          facultiesSet.add(faculty);
          items.push({
            id: `drive-${item.id}`,
            origin: 'drive',
            title: item.cleanTitle || cleanBibliotecaTitle(item.name),
            fileName: item.name,
            folderPath: item.folderPath || [faculty],
            faculty,
            extension: (item.extension || 'pdf').toLowerCase(),
            sizeBytes: Number(item.size) || 0,
            externalUrl: item.driveUrl || `https://drive.google.com/file/d/${encodeURIComponent(item.id)}/view`,
          });
        }
      }
    } catch {
      // Non-fatal
    }

    const cache: BibliotecaCache = {
      fetchedAt: Date.now(),
      items,
      faculties: Array.from(facultiesSet).sort((a, b) => a.localeCompare(b, 'es')),
      megaNodesById,
    };
    bibliotecaCache = cache;
    return cache;
  })();

  try {
    return await bibliotecaPendingPromise;
  } finally {
    bibliotecaPendingPromise = null;
  }
}

app.get('/api/biblioteca/search', async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const repository = (String(req.query.repository || 'all') as 'all' | 'mega' | 'drive');
    const faculty = String(req.query.faculty || '');
    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 5), 80);
    const refresh = req.query.refresh === '1';

    const catalog = await getBibliotecaCatalog(refresh);
    const matches = filterBibliotecaItems(catalog.items, q, repository, faculty);

    res.json({
      totalCatalog: catalog.items.length,
      totalMatches: matches.length,
      faculties: catalog.faculties,
      items: matches.slice(0, limit),
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? `No se pudo consultar Biblioteca San José: ${err.message}`
          : 'No se pudo consultar Biblioteca San José.',
    });
  }
});

app.post('/api/biblioteca/import', async (req, res) => {
  try {
    const { id } = req.body as { id: string };
    if (!id) {
      res.status(400).json({ error: 'Falta el identificador del recurso de Biblioteca San José.' });
      return;
    }

    const catalog = await getBibliotecaCatalog(false);
    const entry = catalog.items.find((item) => item.id === id);
    if (!entry) {
      res.status(404).json({ error: 'No se encontró ese recurso en el catálogo actual.' });
      return;
    }

    const MAX_DOWNLOAD_BYTES = 12 * 1024 * 1024;
    let extractedText = '';
    let base64Data: string | undefined;

    if (entry.origin === 'mega') {
      const node = catalog.megaNodesById.get(entry.id);
      if (node && entry.extension === 'pdf' && entry.sizeBytes > 0 && entry.sizeBytes <= MAX_DOWNLOAD_BYTES) {
        try {
          const buffer = await node.downloadBuffer({});
          const b64 = Buffer.from(buffer).toString('base64');
          if (getActiveEngine().provider !== 'none') {
            extractedText = await extractPdfTextWithActiveAi(
              b64,
              entry.fileName,
              `Extrae de forma estructurada las tesis principales, citas teológicas/bíblicas/magisteriales y temas clave del documento "${entry.title}" de la Biblioteca San José para usarlas como fuente pastoral en español.`,
            );
          }
          if (extractedText.length < 200) {
            base64Data = b64;
          }
        } catch {
          // Fallback to rich bibliographic source entry if download/extract fails
          base64Data = undefined;
        }
      }
    } else if (entry.origin === 'drive') {
      const rawDriveId = entry.id.replace(/^drive-/, '');
      if (entry.extension === 'pdf') {
        try {
          const fileUrl = `https://biblioteca-san-jos.vercel.app/api/drive/file?id=${encodeURIComponent(rawDriveId)}&name=${encodeURIComponent(entry.fileName)}`;
          const fileResp = await fetch(fileUrl);
          if (fileResp.ok) {
            const arrBuf = await fileResp.arrayBuffer();
            if (arrBuf.byteLength > 0 && arrBuf.byteLength <= MAX_DOWNLOAD_BYTES) {
              const b64 = Buffer.from(arrBuf).toString('base64');
              if (getActiveEngine().provider !== 'none') {
                extractedText = await extractPdfTextWithActiveAi(
                  b64,
                  entry.fileName,
                  `Extrae de forma fiel el contenido y referencias principales de "${entry.title}" para uso pastoral.`,
                );
              }
              if (extractedText.length < 200) {
                base64Data = b64;
              }
            }
          }
        } catch {
          base64Data = undefined;
        }
      }
    }

    if (!extractedText) {
      extractedText = [
        `Fuente bibliográfica localizada en Biblioteca San José (https://biblioteca-san-jos.vercel.app/).`,
        `Título: ${entry.title}`,
        `Archivo original: ${entry.fileName}`,
        `Colección / Facultad: ${entry.folderPath.join(' / ') || entry.faculty}`,
        `Formato: ${entry.extension.toUpperCase()}`,
        entry.sizeBytes > MAX_DOWNLOAD_BYTES
          ? `Nota: El PDF supera los 12 MB para lectura directa completa en memoria; cita este título y colección como fuente bibliográfica verificada.`
          : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    const source: PastoralSource = {
      id: `src-bsj-${Date.now()}`,
      title: `${entry.title} (Biblioteca San José)`,
      kind: 'file',
      fileName: entry.fileName,
      mimeType: entry.extension === 'pdf' ? 'application/pdf' : 'text/plain',
      sizeBytes: entry.sizeBytes,
      url: entry.externalUrl,
      content: extractedText,
      base64Data,
      addedAt: new Date().toISOString(),
    };

    res.json({ source });
  } catch (err) {
    const friendly = getFriendlyGeminiError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

// ============================================================================
// Reflections Generator Endpoint (/api/reflections/generate)
// ============================================================================

app.post('/api/reflections/generate', async (req, res) => {
  try {
    const { topicPrompt, format, length, audience, sources } = req.body as {
      topicPrompt: string;
      format: ReflectionFormat;
      length: ReflectionLength;
      audience: string;
      sources?: PastoralSource[];
    };

    if (!topicPrompt?.trim()) {
      res.status(400).json({ error: 'Escribe el tema, pasaje bíblico o intención de la reflexión.' });
      return;
    }

    const engine = getActiveEngine();
    if (engine.provider === 'none') {
      res.status(500).json({ error: 'No hay un motor de IA configurado en el servidor.' });
      return;
    }

    const safeSources = Array.isArray(sources) ? sources : [];
    const pdfSources = safeSources.filter(
      (s) =>
        s.kind === 'file' &&
        s.base64Data &&
        s.mimeType === 'application/pdf' &&
        (!s.content || s.content.length < 200 || s.content.startsWith('Documento PDF cargado')),
    );
    const sourceDigest = buildSourceDigestForPrompt(safeSources);

    const formatLabel =
      format === 'homilia_exhortacion'
        ? 'Homilía o exhortación pastoral para proclamación comunitaria'
        : format === 'hora_santa_retiro'
          ? 'Reflexión contemplativa para Hora Santa o retiro espiritual'
          : format === 'mensaje_comunidad'
            ? 'Mensaje pastoral escrito para boletín parroquial o comunidad'
            : 'Meditación breve estilo Lectio Divina';

    const lengthInstruction =
      length === 'extensa'
        ? 'Extensión amplia (5 a 7 párrafos profundos, desarrollo doctrinal y espiritual abundante).'
        : length === 'profunda'
          ? 'Extensión media-profunda (4 a 5 párrafos claros y densos).'
          : 'Extensión breve y directa (2 a 3 párrafos precisos, listos para leer en 3–5 minutos).';

    const promptText = `Redacta una reflexión pastoral profunda en español en formato JSON.
Tema, pasaje o intención: "${topicPrompt.trim()}"
Formato: ${formatLabel}
Público destinatario: ${audience}
${lengthInstruction}

FUENTES APORTADAS POR EL EXPOSITOR:
${sourceDigest}

REQUISITO DE USO DE FUENTES Y JUSTIFICACIÓN:
${
  safeSources.length > 0
    ? '- PRIORIDAD OBLIGATORIA: Basa y enriquece directamente la reflexión con las fuentes aportadas ([F1], [F2]...). Cita sus ideas o textos en el cuerpo de la reflexión e inclúyelas en "citations" con sourceType="uploaded" (o "url" si es enlace) indicando con precisión qué parte de la fuente respalda la reflexión.'
    : '- Fundamenta la reflexión en Sagrada Escritura, Padres de la Iglesia y Magisterio.'
}
- Indica con total transparencia de dónde se obtuvo cada idea y cita en "citations" y "overallJustification" (fuentes subidas [F1]..., Sagrada Escritura con libro/capítulo/versículo, Padres de la Iglesia o Magisterio con numeral exacto).

ESTRUCTURA JSON OBLIGATORIA:
{
  "title": "string",
  "biblicalQuote": "string",
  "biblicalReference": "string",
  "body": "string",
  "reflectionQuestions": ["string"],
  "closingPrayer": "string",
  "overallJustification": "string",
  "citations": [
    {
      "id": "C1",
      "sourceTitle": "string",
      "sourceType": "uploaded | url | scripture | tradition | magisterium | web",
      "reference": "string",
      "excerptOrBasis": "string",
      "justification": "string"
    }
  ]
}`;

    const reflSystem =
      'Eres un director espiritual y teólogo pastoral católico/cristiano. Redactas reflexiones profundas, cálidas, fieles a la Escritura y al Magisterio, con justificación documental completa en formato JSON.';

    const rawReflection = await runWithActiveAi({
      runOpenAI: () => {
        const pdfAttachments = pdfSources
          .filter((p) => p.base64Data && p.base64Data.length < 10_000_000)
          .slice(0, 2)
          .map((p) => ({ fileName: p.fileName || `${p.title}.pdf`, base64Data: p.base64Data! }));

        return callOpenAIChat({
          systemInstruction: reflSystem,
          userPrompt: promptText,
          pdfAttachments,
          expectJson: true,
        });
      },
      runGemini: async () => {
        const ai = getGeminiClient();
        const parts: Array<Record<string, unknown>> = [];
        let attachedBytes = 0;
        for (const pdf of pdfSources) {
          if (pdf.base64Data && attachedBytes + pdf.base64Data.length < 10_000_000) {
            attachedBytes += pdf.base64Data.length;
            parts.push({ inlineData: { mimeType: 'application/pdf', data: pdf.base64Data } });
          }
        }
        parts.push({ text: promptText });

        const response = await runWithResilience((model) =>
          ai.models.generateContent({
            model,
            contents: { parts: parts as never },
            config: {
              systemInstruction: reflSystem,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  biblicalQuote: { type: Type.STRING },
                  biblicalReference: { type: Type.STRING },
                  body: { type: Type.STRING },
                  reflectionQuestions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  closingPrayer: { type: Type.STRING },
                  overallJustification: { type: Type.STRING },
                  citations: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        sourceTitle: { type: Type.STRING },
                        sourceType: { type: Type.STRING },
                        reference: { type: Type.STRING },
                        excerptOrBasis: { type: Type.STRING },
                        justification: { type: Type.STRING },
                      },
                      required: ['id', 'sourceTitle', 'sourceType', 'reference', 'excerptOrBasis', 'justification'],
                    },
                  },
                },
                required: [
                  'title',
                  'biblicalQuote',
                  'biblicalReference',
                  'body',
                  'reflectionQuestions',
                  'closingPrayer',
                  'overallJustification',
                  'citations',
                ],
              },
            },
          }),
        );
        return response.text || '{}';
      },
    });

    const parsed = parseGeminiJson<Partial<PastoralReflection>>(rawReflection || '{}');
    const reflection: PastoralReflection = {
      id: `refl-${Date.now()}`,
      title: (parsed.title || topicPrompt).trim(),
      topicPrompt: topicPrompt.trim(),
      format: format || 'meditacion_lectio',
      length: length || 'profunda',
      audience,
      biblicalQuote: (parsed.biblicalQuote || '').trim(),
      biblicalReference: (parsed.biblicalReference || '').trim(),
      body: (parsed.body || '').trim(),
      reflectionQuestions: Array.isArray(parsed.reflectionQuestions)
        ? parsed.reflectionQuestions.filter(Boolean)
        : [],
      closingPrayer: (parsed.closingPrayer || '').trim(),
      overallJustification: (parsed.overallJustification || '').trim(),
      citations: Array.isArray(parsed.citations)
        ? parsed.citations.map((c, idx) => ({
            id: c.id || `C${idx + 1}`,
            sourceTitle: c.sourceTitle || 'Fuente pastoral',
            sourceType: normalizeCitationOrigin(c.sourceType),
            reference: c.reference || 'Referencia',
            excerptOrBasis: c.excerptOrBasis || '',
            justification: c.justification || 'Sustenta el mensaje espiritual de la reflexión.',
          }))
        : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    res.json({ reflection });
  } catch (err) {
    const friendly = getFriendlyGeminiError(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Verbum Pastoral server listening on http://localhost:${PORT}`);
  });
}

startServer();
