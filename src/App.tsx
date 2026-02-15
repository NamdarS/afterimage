import React, { useState, useEffect } from 'react';
import PdfViewer from './components/PdfViewer';
import { initGemini, queryDocument } from './lib/gemini';
import { Send, Upload, Loader2, FileText, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as pdfjs from 'pdfjs-dist';

// Set up worker for text extraction
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface Message {
  role: 'user' | 'ai';
  content: string;
  evidence?: { text: string; page: number }[];
}

const App: React.FC = () => {
  const [apiKey, setApiKey] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [highlights, setHighlights] = useState<{ text: string; page: number }[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [docTextMapping, setDocTextMapping] = useState<string>('');

  // Initialize from env if available
  useEffect(() => {
    const envKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (envKey && envKey !== 'your_api_key_here') {
      initGemini(envKey);
      setIsInitialized(true);
    }
  }, []);

  // Load the sample PDF as base64 for Gemini if selected
  useEffect(() => {
    if (pdfUrl === '/sample.pdf' && !pdfBase64) {
      fetch('/sample.pdf')
        .then(res => res.arrayBuffer())
        .then(async buffer => {
          // Set base64
          const base64 = btoa(
            new Uint8Array(buffer)
              .reduce((data, byte) => data + String.fromCharCode(byte), '')
          );
          setPdfBase64(base64);

          // Extract text mapping
          const pdf = await pdfjs.getDocument(new Uint8Array(buffer)).promise;
          let fullDocText = "";
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const pageText = content.items.map((item: any) => item.str).join(' ');
            fullDocText += `--- PAGE ${i} ---\n${pageText}\n\n`;
          }
          setDocTextMapping(fullDocText);
        });
    }
  }, [pdfUrl, pdfBase64]);

  const handleInit = () => {
    if (apiKey.trim()) {
      initGemini(apiKey);
      setIsInitialized(true);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || !pdfBase64 || isLoading) return;

    const userQuestion = input;
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userQuestion }]);
    setIsLoading(true);

    try {
      const result = await queryDocument(pdfBase64, userQuestion, docTextMapping);
      
      const newAiMessage: Message = {
        role: 'ai',
        content: result.answer,
        evidence: result.evidence
      };
      
      setMessages(prev => [...prev, newAiMessage]);
      
      if (result.evidence && result.evidence.length > 0) {
        setHighlights(result.evidence);
        // Automatically jump to the first evidence page
        setCurrentPage(result.evidence[0].page);
      }
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'ai', content: "Sorry, I encountered an error analyzing the document." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setPdfUrl(url);
      
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = (reader.result as string).split(',')[1];
        setPdfBase64(base64);
        
        // Extract all text for Gemini
        try {
          const typedArray = new Uint8Array(reader.result as ArrayBuffer);
          const pdf = await pdfjs.getDocument(typedArray).promise;
          let fullDocText = "";
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const pageText = content.items.map((item: any) => item.str).join(' ');
            fullDocText += `--- PAGE ${i} ---\n${pageText}\n\n`;
          }
          setDocTextMapping(fullDocText);
        } catch (e) {
          console.error("Text extraction failed", e);
        }
      };
      reader.readAsArrayBuffer(file);
      setMessages([]);
      setHighlights([]);
    }
  };

  // if (!pdfUrl && isInitialized) {
  if (!pdfUrl) {
    return (
      <div className="upload-overlay">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="upload-card glass-effect"
        >
          <div style={{ marginBottom: '2rem' }}>
            <div style={{ width: '64px', height: '64px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
              <FileText size={32} color="var(--primary)" />
            </div>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.75rem', marginBottom: '0.5rem' }}>Ready to Analyze</h2>
            <p style={{ color: 'var(--text-muted)' }}>Upload a medical record or any PDF to start grounded Q&A with Gemini 3 Flash.</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <label className="upload-btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              <Upload size={18} />
              <span>Upload PDF</span>
              <input type="file" accept="application/pdf" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
            
            <button 
              onClick={() => {
                setPdfUrl('/sample.pdf');
                // Component will handle fetching sample base64 in its own effect if it sees /sample.pdf
              }}
              style={{ background: 'transparent', border: '1px solid var(--border)', color: 'white', padding: '12px', borderRadius: '12px', cursor: 'pointer', fontSize: '0.9rem' }}
            >
              Use Sample Document
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Sidebar */}
      <div className="chat-panel glass-effect">
        <header className="chat-header">
          <h1>Afterimage AI</h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Document Intelligence</p>
        </header>

        <div className="messages-container">
          {messages.length === 0 && (
            <div style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--text-muted)' }}>
              <FileText size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
              <p>Ask anything about the document.</p>
              <p style={{ fontSize: '0.8rem' }}>e.g., "Who signed the discharge?"</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`message ${m.role}`}>
              {m.content}
              {m.evidence && m.evidence.length > 0 && (
                <div style={{ marginTop: '0.75rem', fontSize: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '0.5rem' }}>
                  <span style={{ fontWeight: 600, display: 'block', marginBottom: '4px' }}>Found on pages: {Array.from(new Set(m.evidence.map(e => e.page))).join(', ')}</span>
                  {m.evidence.map((ev, idx) => (
                    <div 
                      key={idx} 
                      onClick={() => setCurrentPage(ev.page)}
                      style={{ cursor: 'pointer', background: 'rgba(255,255,255,0.05)', padding: '4px 8px', borderRadius: '4px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <ChevronRight size={12} />
                      <span style={{ fontStyle: 'italic' }}>"{ev.text.substring(0, 40)}..."</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {isLoading && (
            <div className="message ai">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="loading-pulse"></span>
                <span style={{ color: 'var(--text-muted)' }}>Analyzing document...</span>
              </div>
            </div>
          )}
        </div>

        <div className="input-area">
          <div className="input-wrapper">
            <input 
              type="text" 
              placeholder="Ask a question..." 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            />
            <button className="send-btn" onClick={handleSend} disabled={isLoading}>
              {isLoading ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
            </button>
          </div>
          <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <Upload size={14} />
              <span>Change PDF</span>
              <input type="file" accept="application/pdf" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          </div>
        </div>
      </div>

      {/* Main Viewport */}
      <PdfViewer 
        pdfUrl={pdfUrl} 
        highlights={highlights} 
        currentPage={currentPage}
        onPageChange={setCurrentPage}
      />
    </div>
  );
};

export default App;
