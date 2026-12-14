import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASTORAL_SECTIONS,
  buildSourceDigestForPrompt,
  calculateThemeMetrics,
  cleanBibliotecaTitle,
  filterBibliotecaItems,
  getEffectiveSectionsForExport,
  normalizeCitationOrigin,
  normalizeSlides,
  prepareSourcesForRequest,
  resolveActiveAiEngine,
  sortSectionsCanonically,
  validateGenerationInput,
  validateReflectionInput,
} from './pastoralLogic';
import type { PastoralTheme } from '../types/pastoral';

test('PASTORAL_SECTIONS contains all 13 requested pastoral sections', () => {
  assert.equal(PASTORAL_SECTIONS.length, 13);
  const titles = PASTORAL_SECTIONS.map((s) => s.title);
  assert.ok(titles.includes('Oración inicial'));
  assert.ok(titles.includes('Objetivo'));
  assert.ok(titles.includes('Pregunta rompe hielos'));
  assert.ok(titles.includes('Dinámica de integración'));
  assert.ok(titles.includes('Profundización'));
  assert.ok(titles.includes('Iluminación Bíblica'));
  assert.ok(titles.includes('Iluminación de la Tradición de la Iglesia'));
  assert.ok(titles.includes('Iluminación del magisterio de la Iglesia'));
  assert.ok(titles.includes('Trabajo en clase'));
  assert.ok(titles.includes('Conclusiones'));
  assert.ok(titles.includes('Oración final'));
  assert.ok(titles.includes('Bibliografía para el expositor'));
  assert.ok(titles.includes('Esquema para el expositor'));
});

test('validateGenerationInput rejects empty topic or zero selected sections', () => {
  const emptyTopic = validateGenerationInput({
    topic: '  ',
    selectedSectionIds: ['oracion_inicial'],
    durationMinutes: 60,
  });
  assert.equal(emptyTopic.valid, false);
  assert.ok(emptyTopic.errors.length >= 1);

  const noSections = validateGenerationInput({
    topic: 'La Misericordia en el Evangelio de Lucas',
    selectedSectionIds: [],
    durationMinutes: 60,
  });
  assert.equal(noSections.valid, false);

  const valid = validateGenerationInput({
    topic: 'La Esperanza Cristiana',
    selectedSectionIds: ['oracion_inicial', 'iluminacion_biblica'],
    durationMinutes: 90,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);
});

test('sortSectionsCanonically orders sections regardless of API return order', () => {
  const sorted = sortSectionsCanonically([
    {
      id: 'esquema_expositor',
      title: 'Esquema',
      subtitle: '',
      estimatedMinutes: 0,
      content: 'Guion',
      keyPoints: [],
      citations: [],
      overallJustification: 'ok',
    },
    {
      id: 'oracion_inicial',
      title: 'Oración',
      subtitle: '',
      estimatedMinutes: 5,
      content: 'Señor...',
      keyPoints: [],
      citations: [],
      overallJustification: 'ok',
    },
  ]);

  assert.equal(sorted[0].id, 'oracion_inicial');
  assert.equal(sorted[1].id, 'esquema_expositor');
});

test('calculateThemeMetrics computes words, duration, and justification coverage', () => {
  const theme: PastoralTheme = {
    id: 't1',
    title: 'La Esperanza',
    subtitle: 'Sub',
    audience: 'Jóvenes',
    context: 'Parroquia',
    durationMinutes: 60,
    depthLevel: 'profundo',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    selectedSectionIds: ['oracion_inicial', 'iluminacion_biblica'],
    sourceSummary: 'Resumen',
    webGroundingSources: [],
    sections: [
      {
        id: 'oracion_inicial',
        title: 'Oración inicial',
        subtitle: '',
        estimatedMinutes: 5,
        content: 'Señor Jesús danos esperanza firme hoy.',
        keyPoints: ['Confianza'],
        overallJustification: 'Inspirada en Rm 15,13.',
        citations: [
          {
            id: 'C1',
            sourceTitle: 'Romanos 15,13',
            sourceType: 'scripture',
            reference: 'Rm 15,13',
            excerptOrBasis: 'El Dios de la esperanza os colme...',
            justification: 'Sustenta la invocación inicial.',
          },
        ],
      },
      {
        id: 'iluminacion_biblica',
        title: 'Iluminación Bíblica',
        subtitle: '',
        estimatedMinutes: 15,
        content: 'Lectura y comentario de Romanos ocho.',
        keyPoints: ['Ancla del alma'],
        overallJustification: 'Basada en documento subido F1.',
        citations: [
          {
            id: 'C2',
            sourceTitle: 'Documento Parroquial',
            sourceType: 'uploaded',
            reference: 'F1 p.2',
            excerptOrBasis: 'La esperanza no defrauda.',
            justification: 'Extraído directamente de la fuente subida por el usuario.',
          },
        ],
      },
    ],
  };

  const metrics = calculateThemeMetrics(theme);
  assert.equal(metrics.totalSections, 2);
  assert.equal(metrics.totalMinutes, 20);
  assert.equal(metrics.totalWords, 12);
  assert.equal(metrics.totalCitations, 2);
  assert.equal(metrics.justifiedSectionRatio, 100);
  assert.equal(metrics.uploadedSourceMatches, 1);
});

test('normalizeCitationOrigin and buildSourceDigestForPrompt handle source metadata accurately', () => {
  assert.equal(normalizeCitationOrigin('Archivo subido'), 'uploaded');
  assert.equal(normalizeCitationOrigin('Sagrada Escritura'), 'scripture');
  assert.equal(normalizeCitationOrigin('Magisterio CIC'), 'magisterium');

  const emptyDigest = buildSourceDigestForPrompt([]);
  assert.ok(emptyDigest.includes('Sagrada Escritura'));

  const filledDigest = buildSourceDigestForPrompt([
    {
      id: 's1',
      title: 'Carta Pastoral',
      kind: 'text',
      content: 'Contenido de prueba sobre la caridad pastoral.',
      addedAt: '2026-01-01',
    },
  ]);
  assert.ok(filledDigest.includes('[F1]'));
  assert.ok(filledDigest.includes('Carta Pastoral'));
});

test('normalizeSlides and getEffectiveSectionsForExport enforce valid deck and export subset', () => {
  const slides = normalizeSlides(
    [
      { title: 'Bienvenida', layout: 'cover', bullets: ['Punto 1', '', 'Punto 2'] },
      { title: 'Cita Bíblica', layout: 'quote', quoteText: 'Yo soy la vid', quoteAttribution: 'Jn 15,5' },
    ],
    'La Vid y los Sarmientos',
  );
  assert.equal(slides.length, 2);
  assert.equal(slides[0].order, 1);
  assert.deepEqual(slides[0].bullets, ['Punto 1', 'Punto 2']);
  assert.equal(slides[1].quoteText, 'Yo soy la vid');

  const theme: PastoralTheme = {
    id: 't2',
    title: 'Test',
    subtitle: '',
    audience: 'Adultos',
    context: '',
    durationMinutes: 45,
    depthLevel: 'esencial',
    createdAt: '',
    updatedAt: '',
    selectedSectionIds: ['objetivo'],
    sourceSummary: '',
    webGroundingSources: [],
    sections: [
      {
        id: 'oracion_inicial',
        title: 'Oración inicial',
        subtitle: '',
        estimatedMinutes: 5,
        content: 'A',
        keyPoints: [],
        citations: [],
        overallJustification: 'J',
      },
      {
        id: 'objetivo',
        title: 'Objetivo',
        subtitle: '',
        estimatedMinutes: 5,
        content: 'B',
        keyPoints: [],
        citations: [],
        overallJustification: 'J',
      },
    ],
  };

  const exported = getEffectiveSectionsForExport(theme);
  assert.equal(exported.length, 1);
  assert.equal(exported[0].id, 'objetivo');
});

test('validateReflectionInput validates topicPrompt length', () => {
  assert.equal(validateReflectionInput({ topicPrompt: '' }).valid, false);
  assert.equal(validateReflectionInput({ topicPrompt: 'ab' }).valid, false);
  assert.equal(validateReflectionInput({ topicPrompt: 'El buen samaritano' }).valid, true);
});

test('cleanBibliotecaTitle and filterBibliotecaItems clean concatenated titles and match tokens', () => {
  assert.equal(
    cleanBibliotecaTitle('HerderElEspírituSantoCongar1991SegundaEdición.pdf'),
    'Herder El Espíritu Santo Congar 1991 Segunda Edición',
  );

  const items = [
    {
      title: 'El Espíritu Santo Congar',
      fileName: 'HerderElEspírituSantoCongar1991.pdf',
      faculty: 'Facultad de Teologia',
      folderPath: ['Facultad de Teologia', 'Dogmática'],
      origin: 'mega',
    },
    {
      title: '11 Cantos Eucaristicos',
      fileName: '11 Cantos Eucaristicos.pdf',
      faculty: 'Eucarísticos-Adoración',
      folderPath: ['Eucarísticos-Adoración'],
      origin: 'drive',
    },
  ];

  const byText = filterBibliotecaItems(items, 'espiritu congar', 'all');
  assert.equal(byText.length, 1);
  assert.equal(byText[0].origin, 'mega');

  const byRepo = filterBibliotecaItems(items, '', 'drive');
  assert.equal(byRepo.length, 1);
  assert.equal(byRepo[0].faculty, 'Eucarísticos-Adoración');
});

test('resolveActiveAiEngine prefers OpenAI when OPENAI_API_KEY is configured and prepares sources cleanly', () => {
  const openaiEngine = resolveActiveAiEngine({
    openaiApiKey: 'sk-test-1234567890',
    geminiApiKey: 'gem-123',
  });
  assert.equal(openaiEngine.provider, 'openai');
  assert.equal(openaiEngine.model, 'gpt-4o-mini');

  const customOpenai = resolveActiveAiEngine({
    openaiApiKey: 'sk-test-1234567890',
    openaiModel: 'gpt-4o',
  });
  assert.equal(customOpenai.provider, 'openai');
  assert.equal(customOpenai.model, 'gpt-4o');

  const geminiEngine = resolveActiveAiEngine({
    geminiApiKey: 'gem-123',
  });
  assert.equal(geminiEngine.provider, 'gemini');

  const urlNotAKey = resolveActiveAiEngine({
    openaiApiKey: 'https://chatgpt.com/',
    geminiApiKey: 'gem-123',
  });
  assert.equal(urlNotAKey.provider, 'gemini');

  const placeholderNotAKey = resolveActiveAiEngine({
    openaiApiKey: 'MY_OPENAI_API_KEY',
    geminiApiKey: 'gem-123',
  });
  assert.equal(placeholderNotAKey.provider, 'gemini');

  const prepared = prepareSourcesForRequest([
    {
      id: 'p1',
      title: 'Manual PDF',
      kind: 'file',
      mimeType: 'application/pdf',
      content: 'A'.repeat(250),
      base64Data: 'JVBERi0xLjQ=',
      addedAt: '2026-01-01',
    },
  ]);
  assert.equal(prepared[0].base64Data, undefined);
});

