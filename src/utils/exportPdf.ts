import { jsPDF } from 'jspdf';
import type { PastoralReflection, PastoralTheme } from '../types/pastoral';
import { formatCitationTypeLabel, getEffectiveSectionsForExport } from './pastoralLogic';

export function exportThemeToPdf(theme: PastoralTheme): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const maxWidth = pageWidth - marginX * 2;
  let y = 20;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 18) {
      doc.addPage();
      y = 20;
    }
  };

  const addWrappedText = (
    text: string,
    fontSize: number,
    options?: { bold?: boolean; italic?: boolean; color?: [number, number, number]; lineHeight?: number; indent?: number },
  ) => {
    const style = options?.bold && options?.italic ? 'bolditalic' : options?.bold ? 'bold' : options?.italic ? 'italic' : 'normal';
    doc.setFont('helvetica', style);
    doc.setFontSize(fontSize);
    const [r, g, b] = options?.color ?? [28, 25, 23];
    doc.setTextColor(r, g, b);

    const indent = options?.indent ?? 0;
    const lineHeight = options?.lineHeight ?? fontSize * 0.45;
    const paragraphs = text.split('\n');

    for (const paragraph of paragraphs) {
      if (!paragraph.trim()) {
        y += lineHeight * 0.6;
        continue;
      }
      const lines = doc.splitTextToSize(paragraph, maxWidth - indent) as string[];
      for (const line of lines) {
        checkPageBreak(lineHeight + 2);
        doc.text(line, marginX + indent, y);
        y += lineHeight;
      }
      y += 1.5;
    }
  };

  // Cover Header
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.7);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 8;

  addWrappedText('VERBUM PASTORAL · DOSSIER FORMATIVO', 9, {
    bold: true,
    color: [30, 58, 138],
    lineHeight: 4.5,
  });

  addWrappedText(theme.title, 20, {
    bold: true,
    color: [28, 25, 23],
    lineHeight: 8.5,
  });

  if (theme.subtitle) {
    addWrappedText(theme.subtitle, 11, {
      italic: true,
      color: [87, 83, 78],
      lineHeight: 5.5,
    });
  }

  y += 2;
  addWrappedText(
    `Público: ${theme.audience}  |  Duración: ${theme.durationMinutes} min  |  Contexto: ${theme.context}`,
    9.5,
    { color: [87, 83, 78], lineHeight: 4.5 },
  );

  doc.setDrawColor(214, 206, 190);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  // Global source summary
  if (theme.sourceSummary) {
    addWrappedText('Fundamentación y trazabilidad de fuentes', 10.5, {
      bold: true,
      color: [120, 53, 15],
      lineHeight: 5,
    });
    addWrappedText(theme.sourceSummary, 9.5, {
      color: [68, 64, 60],
      lineHeight: 4.8,
    });
    y += 4;
  }

  const sections = getEffectiveSectionsForExport(theme);

  sections.forEach((sec, index) => {
    checkPageBreak(22);
    y += 3;
    doc.setDrawColor(229, 223, 211);
    doc.setLineWidth(0.3);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 6;

    const timingLabel = sec.estimatedMinutes > 0 ? ` (${sec.estimatedMinutes} min)` : '';
    addWrappedText(`${String(index + 1).padStart(2, '0')}. ${sec.title}${timingLabel}`, 14, {
      bold: true,
      color: [30, 58, 138],
      lineHeight: 6.5,
    });

    if (sec.subtitle) {
      addWrappedText(sec.subtitle, 9.5, {
        italic: true,
        color: [120, 113, 108],
        lineHeight: 4.5,
      });
    }

    y += 1;
    addWrappedText(sec.content, 10, {
      color: [28, 25, 23],
      lineHeight: 5.1,
    });

    if (sec.keyPoints && sec.keyPoints.length > 0) {
      y += 1.5;
      addWrappedText('Puntos clave:', 9.5, { bold: true, color: [68, 64, 60], lineHeight: 4.5 });
      for (const kp of sec.keyPoints) {
        addWrappedText(`• ${kp}`, 9.5, { color: [68, 64, 60], lineHeight: 4.6, indent: 3 });
      }
    }

    if (sec.overallJustification || (sec.citations && sec.citations.length > 0)) {
      y += 2;
      addWrappedText('Justificación y origen de la información:', 9.5, {
        bold: true,
        color: [120, 53, 15],
        lineHeight: 4.5,
      });
      if (sec.overallJustification) {
        addWrappedText(sec.overallJustification, 9, {
          italic: true,
          color: [87, 83, 78],
          lineHeight: 4.4,
          indent: 2,
        });
      }
      for (const cit of sec.citations || []) {
        const origin = formatCitationTypeLabel(cit.sourceType);
        addWrappedText(
          `[${cit.id}] ${cit.sourceTitle} (${origin} · ${cit.reference}): ${cit.justification}`,
          8.5,
          { color: [87, 83, 78], lineHeight: 4.2, indent: 4 },
        );
      }
    }
  });

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 113, 108);
    doc.text(`${theme.title.slice(0, 62)}`, marginX, pageHeight - 10);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 10, { align: 'right' });
  }

  const slug = theme.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);

  doc.save(`${slug || 'tema-pastoral'}.pdf`);
}

export function exportReflectionToPdf(reflection: PastoralReflection): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const maxWidth = pageWidth - marginX * 2;
  let y = 20;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 18) {
      doc.addPage();
      y = 20;
    }
  };

  const addWrapped = (
    text: string,
    fontSize: number,
    options?: { bold?: boolean; italic?: boolean; color?: [number, number, number]; lineHeight?: number; indent?: number },
  ) => {
    const style = options?.bold && options?.italic ? 'bolditalic' : options?.bold ? 'bold' : options?.italic ? 'italic' : 'normal';
    doc.setFont('helvetica', style);
    doc.setFontSize(fontSize);
    const [r, g, b] = options?.color ?? [28, 25, 23];
    doc.setTextColor(r, g, b);

    const indent = options?.indent ?? 0;
    const lineHeight = options?.lineHeight ?? fontSize * 0.45;
    for (const paragraph of text.split('\n')) {
      if (!paragraph.trim()) {
        y += lineHeight * 0.6;
        continue;
      }
      const lines = doc.splitTextToSize(paragraph, maxWidth - indent) as string[];
      for (const line of lines) {
        checkPageBreak(lineHeight + 2);
        doc.text(line, marginX + indent, y);
        y += lineHeight;
      }
      y += 1.5;
    }
  };

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.7);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 8;

  addWrapped('VERBUM PASTORAL · REFLEXIÓN PASTORAL', 9, {
    bold: true,
    color: [30, 58, 138],
    lineHeight: 4.5,
  });

  addWrapped(reflection.title, 20, { bold: true, lineHeight: 8.5 });
  addWrapped(`Público: ${reflection.audience}`, 9.5, { color: [87, 83, 78], lineHeight: 4.5 });

  y += 3;
  if (reflection.biblicalQuote) {
    addWrapped(`«${reflection.biblicalQuote}» — ${reflection.biblicalReference}`, 10.5, {
      italic: true,
      color: [30, 58, 138],
      lineHeight: 5.2,
    });
    y += 3;
  }

  addWrapped(reflection.body, 10.5, { lineHeight: 5.4 });

  if (reflection.reflectionQuestions.length > 0) {
    y += 3;
    addWrapped('Preguntas para la interiorización:', 11, { bold: true, color: [120, 53, 15], lineHeight: 5.5 });
    reflection.reflectionQuestions.forEach((q, idx) => {
      addWrapped(`${idx + 1}. ${q}`, 10, { lineHeight: 5, indent: 3 });
    });
  }

  if (reflection.closingPrayer) {
    y += 3;
    addWrapped('Oración final:', 11, { bold: true, color: [30, 58, 138], lineHeight: 5.5 });
    addWrapped(reflection.closingPrayer, 10, { italic: true, lineHeight: 5.1 });
  }

  if (reflection.overallJustification || reflection.citations.length > 0) {
    y += 4;
    doc.setDrawColor(229, 223, 211);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 6;
    addWrapped('Justificación y origen de la información:', 10, { bold: true, color: [120, 53, 15], lineHeight: 5 });
    if (reflection.overallJustification) {
      addWrapped(reflection.overallJustification, 9, { italic: true, color: [87, 83, 78], lineHeight: 4.4 });
    }
    for (const cit of reflection.citations) {
      addWrapped(
        `[${cit.id}] ${cit.sourceTitle} (${formatCitationTypeLabel(cit.sourceType)} · ${cit.reference}): ${cit.justification}`,
        8.5,
        { color: [87, 83, 78], lineHeight: 4.2, indent: 3 },
      );
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 113, 108);
    doc.text(`${reflection.title.slice(0, 62)}`, marginX, pageHeight - 10);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 10, { align: 'right' });
  }

  const slug = reflection.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);

  doc.save(`${slug || 'reflexion-pastoral'}.pdf`);
}

