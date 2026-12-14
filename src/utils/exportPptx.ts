import PptxGenJS from 'pptxgenjs';
import type { DeckThemeId, SlideDeck } from '../types/pastoral';

interface DeckPalette {
  bg: string;
  surface: string;
  accent: string;
  secondaryAccent: string;
  text: string;
  muted: string;
  coverBg: string;
  coverText: string;
}

export const DECK_PALETTES: Record<DeckThemeId, DeckPalette> = {
  lapis_liturgico: {
    bg: 'FBF9F5',
    surface: 'F3EFE6',
    accent: '1E3A8A',
    secondaryAccent: '9A3412',
    text: '1C1917',
    muted: '57534E',
    coverBg: '172554',
    coverText: 'FBF9F5',
  },
  pergamino_clasico: {
    bg: 'FAF6EE',
    surface: 'EFE8D8',
    accent: '78350F',
    secondaryAccent: '1E3A8A',
    text: '292524',
    muted: '57534E',
    coverBg: '292524',
    coverText: 'FAF6EE',
  },
  oliva_pastoral: {
    bg: 'F8FAF8',
    surface: 'EBF1EC',
    accent: '14532D',
    secondaryAccent: '854D0E',
    text: '1C1917',
    muted: '52525B',
    coverBg: '14532D',
    coverText: 'F8FAF8',
  },
};

export async function exportDeckToPptx(deck: SlideDeck): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 inches
  pptx.author = 'Verbum Pastoral';
  pptx.title = deck.themeTitle;

  const palette = DECK_PALETTES[deck.deckTheme] || DECK_PALETTES.lapis_liturgico;

  for (const slideData of deck.slides) {
    const slide = pptx.addSlide();

    if (slideData.layout === 'cover') {
      slide.background = { color: palette.coverBg };

      slide.addShape(pptx.ShapeType.line, {
        x: 0.9,
        y: 1.1,
        w: 1.6,
        h: 0,
        line: { color: 'D6CEBE', width: 2 },
      });

      slide.addText(slideData.kicker.toUpperCase(), {
        x: 0.9,
        y: 1.35,
        w: 11.4,
        h: 0.4,
        fontFace: 'Calibri',
        fontSize: 12,
        bold: true,
        color: 'D6CEBE',
        charSpacing: 2,
      });

      slide.addText(slideData.title, {
        x: 0.9,
        y: 2.0,
        w: 11.2,
        h: 2.1,
        fontFace: 'Georgia',
        fontSize: 40,
        bold: true,
        color: palette.coverText,
        valign: 'top',
      });

      if (slideData.subtitle) {
        slide.addText(slideData.subtitle, {
          x: 0.9,
          y: 4.3,
          w: 10.5,
          h: 1.0,
          fontFace: 'Calibri',
          fontSize: 18,
          color: 'E7E5E4',
          valign: 'top',
        });
      }

      slide.addText(`Fuente: ${slideData.sourceJustification}`, {
        x: 0.9,
        y: 6.75,
        w: 11.4,
        h: 0.4,
        fontFace: 'Calibri',
        fontSize: 9.5,
        italic: true,
        color: 'D6CEBE',
      });
    } else {
      slide.background = { color: palette.bg };

      // Top subtle rule
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 13.33,
        h: 0.12,
        fill: { color: palette.accent },
      });

      // Kicker
      slide.addText(slideData.kicker, {
        x: 0.85,
        y: 0.55,
        w: 10.5,
        h: 0.35,
        fontFace: 'Calibri',
        fontSize: 11.5,
        bold: true,
        color: palette.secondaryAccent,
      });

      // Slide index top-right
      slide.addText(`${String(slideData.order).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`, {
        x: 11.4,
        y: 0.55,
        w: 1.1,
        h: 0.35,
        align: 'right',
        fontFace: 'Consolas',
        fontSize: 11,
        color: palette.muted,
      });

      // Title
      slide.addText(slideData.title, {
        x: 0.85,
        y: 0.95,
        w: 11.6,
        h: 0.85,
        fontFace: 'Georgia',
        fontSize: 28,
        bold: true,
        color: palette.text,
      });

      if (slideData.subtitle && slideData.layout !== 'quote') {
        slide.addText(slideData.subtitle, {
          x: 0.85,
          y: 1.78,
          w: 11.6,
          h: 0.4,
          fontFace: 'Calibri',
          fontSize: 14,
          italic: true,
          color: palette.muted,
        });
      }

      if (slideData.layout === 'quote') {
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.85,
          y: 2.15,
          w: 11.6,
          h: 3.7,
          fill: { color: palette.surface },
          line: { color: 'D6CEBE', width: 1 },
        });

        slide.addText(slideData.quoteText || slideData.bullets.join('\n'), {
          x: 1.35,
          y: 2.5,
          w: 10.6,
          h: 2.35,
          fontFace: 'Georgia',
          fontSize: 22,
          italic: true,
          color: palette.text,
          valign: 'middle',
        });

        if (slideData.quoteAttribution) {
          slide.addText(`— ${slideData.quoteAttribution}`, {
            x: 1.35,
            y: 5.05,
            w: 10.6,
            h: 0.45,
            fontFace: 'Calibri',
            fontSize: 14,
            bold: true,
            color: palette.accent,
            align: 'right',
          });
        }
      } else if (slideData.layout === 'two-column') {
        // Left Column
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.85,
          y: 2.35,
          w: 5.55,
          h: 4.05,
          fill: { color: 'FFFFFF' },
          line: { color: 'E5DFD3', width: 1 },
        });
        slide.addText(
          slideData.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 1.15,
            y: 2.65,
            w: 4.95,
            h: 3.5,
            fontFace: 'Calibri',
            fontSize: 15.5,
            color: palette.text,
            valign: 'top',
            paraSpaceAfter: 10,
          },
        );

        // Right Column
        slide.addShape(pptx.ShapeType.rect, {
          x: 6.9,
          y: 2.35,
          w: 5.55,
          h: 4.05,
          fill: { color: palette.surface },
          line: { color: 'D6CEBE', width: 1 },
        });
        if (slideData.rightColumnTitle) {
          slide.addText(slideData.rightColumnTitle, {
            x: 7.2,
            y: 2.6,
            w: 4.95,
            h: 0.45,
            fontFace: 'Georgia',
            fontSize: 18,
            bold: true,
            color: palette.accent,
          });
        }
        const rightBullets = slideData.rightColumnBullets || [];
        slide.addText(
          rightBullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 7.2,
            y: 3.15,
            w: 4.95,
            h: 3.0,
            fontFace: 'Calibri',
            fontSize: 15.5,
            color: palette.text,
            valign: 'top',
            paraSpaceAfter: 10,
          },
        );
      } else {
        // bullets / activity / closing
        if (slideData.layout === 'activity' || slideData.layout === 'closing') {
          slide.addShape(pptx.ShapeType.rect, {
            x: 0.85,
            y: 2.3,
            w: 11.6,
            h: 4.1,
            fill: { color: palette.surface },
            line: { color: 'D6CEBE', width: 1 },
          });
        }

        const bulletRows = slideData.bullets.map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true },
        }));

        slide.addText(bulletRows, {
          x: slideData.layout === 'activity' || slideData.layout === 'closing' ? 1.25 : 0.95,
          y: 2.5,
          w: 10.8,
          h: 3.8,
          fontFace: 'Calibri',
          fontSize: 17.5,
          color: palette.text,
          valign: 'top',
          paraSpaceAfter: 12,
        });
      }

      // Source justification footer on every slide
      slide.addShape(pptx.ShapeType.line, {
        x: 0.85,
        y: 6.72,
        w: 11.6,
        h: 0,
        line: { color: 'E5DFD3', width: 0.75 },
      });
      slide.addText(`Justificación y fuente: ${slideData.sourceJustification}`, {
        x: 0.85,
        y: 6.8,
        w: 11.6,
        h: 0.4,
        fontFace: 'Calibri',
        fontSize: 9.5,
        italic: true,
        color: palette.muted,
      });
    }

    if (slideData.speakerNotes) {
      slide.addNotes(slideData.speakerNotes);
    }
  }

  const slug = deck.themeTitle
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);

  await pptx.writeFile({ fileName: `${slug || 'presentacion-pastoral'}.pptx` });
}
