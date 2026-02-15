import React, { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';

// Set up the worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface Highlight {
  page: number;
  text: string;
}

interface PdfViewerProps {
  pdfUrl: string;
  highlights: Highlight[];
  currentPage: number;
  onPageChange: (page: number) => void;
}

const PdfViewer: React.FC<PdfViewerProps> = ({ pdfUrl, highlights, currentPage, onPageChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [scale, setScale] = useState(1.5);
  const [rects, setRects] = useState<{ x: number, y: number, w: number, h: number }[]>([]);

  useEffect(() => {
    const loadPdf = async () => {
      try {
        const loadingTask = pdfjs.getDocument(pdfUrl);
        const resolvedPdf = await loadingTask.promise;
        setPdf(resolvedPdf);
      } catch (err) {
        console.error("Error loading PDF:", err);
      }
    };
    loadPdf();
  }, [pdfUrl]);

  useEffect(() => {
    if (!pdf) return;

    const renderPage = async () => {
      const page = await pdf.getPage(currentPage);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      if (!canvas) return;

      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };

      await page.render(renderContext).promise;

      const textContent = await page.getTextContent();
      let fullText = "";
      const itemRanges: { start: number, end: number, item: any }[] = [];
      
      textContent.items.forEach((item: any) => {
        const start = fullText.length;
        fullText += item.str;
        const end = fullText.length;
        itemRanges.push({ start, end, item });
        fullText += " "; 
      });

      const pageHighlights = highlights.filter(h => h.page === currentPage);
      const newRects: { x: number, y: number, w: number, h: number }[] = [];

      pageHighlights.forEach(h => {
        const sanitize = (str: string) => str.toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
        const cleanSnippet = sanitize(h.text.replace(/\.\.\./g, ''));
        if (cleanSnippet.length < 2) return;

        const sanitizedFullText = sanitize(fullText);
        const matchIdxSanitized = sanitizedFullText.indexOf(cleanSnippet);
        
        if (matchIdxSanitized !== -1) {
            const snippetWords = cleanSnippet.split(' ');
            let foundAny = false;
            textContent.items.forEach((item: any) => {
                const itemClean = sanitize(item.str);
                if (snippetWords.some(word => word.length > 2 && itemClean.includes(word))) {
                    const [scaleX, skewY, skewX, scaleY, tx, ty] = item.transform;
                    const viewportPoint = viewport.convertToViewportPoint(tx, ty);
                    newRects.push({
                        x: viewportPoint[0],
                        y: viewportPoint[1] - Math.abs(item.height * scale),
                        w: item.width * scale,
                        h: Math.abs(item.height * scale)
                    });
                    foundAny = true;
                }
            });
            if (foundAny) return; 
        }
      });
      
      const uniqueRects = newRects.filter((rect, index, self) =>
        index === self.findIndex((t) => (
          t.x === rect.x && t.y === rect.y && t.w === rect.w && t.h === rect.h
        ))
      );
      
      setRects(uniqueRects);
    };

    renderPage();
  }, [pdf, currentPage, scale, highlights]);

  return (
    <div className="pdf-container">
      <div className="pdf-toolbar">
        <div className="pdf-controls-group">
          <button onClick={() => onPageChange(Math.max(1, currentPage - 1))} disabled={currentPage <= 1}>
            <ChevronLeft size={18} />
          </button>
          <span className="page-info">
            {currentPage} / {pdf?.numPages || '-'}
          </span>
          <button onClick={() => onPageChange(Math.min(pdf?.numPages || 1, currentPage + 1))} disabled={currentPage >= (pdf?.numPages || 1)}>
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="pdf-controls-group">
          <button onClick={() => setScale(s => Math.max(0.5, s - 0.2))}>
            <ZoomOut size={18} />
          </button>
          <button onClick={() => setScale(1.5)}>
            <Maximize2 size={16} />
          </button>
          <button onClick={() => setScale(s => Math.min(3, s + 0.2))}>
            <ZoomIn size={18} />
          </button>
        </div>
      </div>
      <div className="pdf-viewport" ref={containerRef}>
        <div className="pdf-page-wrapper" style={{ width: canvasRef.current?.width, height: canvasRef.current?.height }}>
          <canvas ref={canvasRef} />
          <div className="highlight-layer">
            {rects.map((r, i) => (
              <div 
                key={i} 
                className="highlight-rect" 
                style={{ 
                  left: r.x, 
                  top: r.y, 
                  width: r.w, 
                  height: r.h 
                }} 
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PdfViewer;
