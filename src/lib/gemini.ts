import { GoogleGenAI } from "@google/genai";

let ai: any = null;

export const initGemini = (apiKey: string) => {
  ai = new GoogleGenAI({ apiKey });
};

export const queryDocument = async (pdfBase64: string, question: string, textMapping: string) => {
  if (!ai) throw new Error("Gemini not initialized. Please provide an API key.");

  const prompt = `
    You are an expert document analyzer. 
    
    CRITICAL INSTRUCTION:
    I am providing you with two things:
    1. The visual PDF document.
    2. A "Frontend Text View" which is how my computer's OCR/Parser sees the text.
    
    The "Frontend Text View" may contain garbled characters (like @, symbols, or broken words) due to font encoding. 
    
    YOUR TASK:
    - Answer the question based on the visual PDF.
    - However, when you provide "evidence" snippets, you MUST copy the text EXACTLY as it appears in the "Frontend Text View" below, even if it looks garbled or has typos.
    
    Frontend Text View:
    \"\"\"
    ${textMapping}
    \"\"\"
    
    Return the response as a JSON object:
    {
      "answer": "Clear, concise answer",
      "evidence": [
        { "text": "EXACT SNIPPET FROM FRONTEND TEXT VIEW", "page": 5 }
      ]
    }
    
    Question: ${question}
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: pdfBase64,
                mimeType: "application/pdf"
              }
            },
            {
              text: prompt
            }
          ]
        }
      ]
    });

    const responseText = response.text;
    
    // Clean potential markdown code blocks
    const cleanJson = responseText.replace(/```json|```/g, "").trim();
    
    try {
      return JSON.parse(cleanJson);
    } catch (e) {
      console.warn("Failed to parse JSON, returning raw text", e);
      return {
        answer: responseText,
        evidence: []
      };
    }
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
