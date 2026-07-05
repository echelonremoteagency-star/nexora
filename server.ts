import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const isProduction = process.env.NODE_ENV === "production";
const PORT = 3000;

// Initialize Gemini API Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();
  app.use(express.json());

  // API endpoints FIRST

  // 1. Portfolio Advisor / strategist endpoint
  app.post("/api/advisor", async (req, res) => {
    try {
      const { portfolio, userProfile } = req.body;
      
      if (!portfolio || !Array.isArray(portfolio) || portfolio.length === 0) {
        return res.status(400).json({ 
          error: "Portfolio is empty or invalid. Please add some assets to get started." 
        });
      }

      const riskTolerance = userProfile?.riskTolerance || "Balanced";
      const timeline = userProfile?.timeline || "Medium-term (3-5 years)";
      const experience = userProfile?.experience || "Intermediate";

      // Formulate a structured prompt for Gemini
      const portfolioText = portfolio.map((item: any) => 
        `- Asset: ${item.symbol} (${item.type || 'unknown'}), Quantity: ${item.quantity}, Average Buy Price: $${item.buyPrice}, Current Simulated Price: $${item.currentPrice}`
      ).join("\n");

      const promptText = `
        You are Nexora's Senior AI Portfolio Strategist, a world-class financial intelligence advisor.
        Provide a premium, highly personalized, and strategically deep portfolio audit for a client with the following profile:
        - Risk Tolerance: ${riskTolerance}
        - Investment Horizon: ${timeline}
        - Financial Experience level: ${experience}

        Their current virtual asset portfolio consists of:
        ${portfolioText}

        Please analyze this portfolio and generate your response in fully formatted, beautiful Markdown.
        Include the following distinct sections:
        1. ### Executive Summary: A sophisticated overview of the portfolio's current standing, highlights, and primary strengths.
        2. ### Risk & Volatility Rating: Scale of 1 to 10 (with visual representation like progress bar style or symbols), analyzing whether the current holdings align with their self-proclaimed "${riskTolerance}" profile.
        3. ### Asset Allocation & Diversification Score: Analyze how their funds are split (e.g. Crypto vs Stocks vs Cash/Other), identifying concentration risks or under-diversification.
        4. ### Strategic Recommendations & Rebalancing Action Plan: Specific, actionable, percentage-based adjustments they should consider (e.g., reallocating 10% from BTC to Cash or Gold to hedge, etc.) to match their goals.
        5. ### Macro Outlook & Tactical Insights: A highly intelligent market commentary relevant to these asset classes, mentioning current global themes.

        Write in a sophisticated, calm, reassuring, and highly professional tone (like a private wealth manager at a tier-1 firm). Do not give formal, registered financial advice (include a elegant professional disclaimer at the very end).
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: promptText,
      });

      res.json({ analysis: response.text });
    } catch (error: any) {
      console.error("Gemini advisor error:", error);
      res.status(500).json({ 
        error: "Our financial strategist is currently re-calibrating. Please try again shortly.",
        details: error?.message || "" 
      });
    }
  });

  // 2. In-memory data store for contact messages and reviews
  interface ContactMessage {
    id: string;
    name: string;
    email: string;
    subject: string;
    message: string;
    category: string;
    priority: string;
    timestamp: string;
  }

  interface Review {
    id: string;
    name: string;
    email: string;
    rating: number;
    comment: string;
    timestamp: string;
  }

  const contactMessages: ContactMessage[] = [
    {
      id: "msg-1",
      name: "Marcus Aurelius",
      email: "marcus@philosophy.org",
      subject: "Hardware wallets integration",
      message: "Is it possible to integrate my SafePal cold storage directly with Nexora's tracker?",
      category: "General Inquiry",
      priority: "Medium",
      timestamp: new Date().toISOString().replace("T", " ").substring(0, 16)
    }
  ];

  const reviews: Review[] = [
    {
      id: "rev-1",
      name: "Sarah J.",
      email: "sarah.j@gmail.com",
      rating: 5,
      comment: "I absolute love tracking my crypto purchases with Nexora. Specifying the purchase time and year is exactly what I was looking for!",
      timestamp: "2026-07-02 14:45"
    },
    {
      id: "rev-2",
      name: "Marcus Aurelius",
      email: "marcus@philosophy.org",
      rating: 4,
      comment: "An elegant, well-designed layout. Very secure and highly visual for checking my daily portfolio trends.",
      timestamp: "2026-07-03 10:12"
    }
  ];

  // 3. Automated Smart Contact Support / Triage
  app.post("/api/triage-contact", async (req, res) => {
    const { name, email, subject, message } = req.body;
    try {
      if (!message || message.trim() === "") {
        return res.status(400).json({ error: "Message content cannot be empty." });
      }

      const promptText = `
        You are Nexora's Intelligent Help Desk Auto-Assistant. 
        We have received a contact form submission from a user.
        - Sender: ${name || "Anonymous"} (${email || "No Email Provided"})
        - Subject: ${subject || "No Subject"}
        - Message: "${message}"

        Please evaluate this inquiry, categorize it, and construct a warm, personalized, and professional instant reply.
        
        Generate the response strictly as a JSON object with the following fields:
        - "category": Choose from ["General Inquiry", "Portfolio Technical Support", "Wealth Advisory Inquiry", "Partnership Proposal"]
        - "priority": Choose from ["Low", "Medium", "High"] based on complexity or urgency
        - "autoResponse": A beautifully formatted markdown response of about 150-200 words. Address the user by name if available, explain that their message has been logged, provide a highly intelligent initial thought or advice on their topic (for example, if they ask about portfolio security, briefly reassure them with high-grade key points; if they ask about premium services, introduce them elegantly), and mention that our concierge team will follow up within 24 hours.

        Ensure the output is valid JSON matching this schema. No extra text or markdown code blocks around the JSON.
      `;

      let category = "General Inquiry";
      let priority = "Medium";
      let autoResponse = "";

      try {
        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: promptText,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                priority: { type: Type.STRING },
                autoResponse: { type: Type.STRING },
              },
              required: ["category", "priority", "autoResponse"],
            },
          },
        });

        const result = JSON.parse(response.text || "{}");
        category = result.category || "General Inquiry";
        priority = result.priority || "Medium";
        autoResponse = result.autoResponse || "";
      } catch (geminiErr) {
        console.error("Gemini failed, using default fallback text", geminiErr);
        autoResponse = `### Inquiry Received Successfully\n\nThank you for reaching out to **Nexora**. We have successfully logged your message regarding "${subject || "your inquiry"}".\n\nOur concierge team has been notified and is currently reviewing your submission. You can expect a personalized response from a senior team member in your inbox within 24 hours.\n\nWarm regards,\n*The Nexora Client Relations Team*`;
      }

      // Add to server messages list so Admin can see it
      const newMsg: ContactMessage = {
        id: "msg-" + Date.now(),
        name: name || "Anonymous",
        email: email || "No Email Provided",
        subject: subject || "No Subject",
        message: message,
        category,
        priority,
        timestamp: new Date().toISOString().replace("T", " ").substring(0, 16)
      };
      contactMessages.push(newMsg);

      res.json({
        category,
        priority,
        autoResponse
      });
    } catch (error: any) {
      console.error("Contact triage error:", error);
      res.status(500).json({ error: "Unable to parse request" });
    }
  });

  // 4. Admin messages API endpoints
  app.get("/api/admin/messages", (req, res) => {
    res.json(contactMessages);
  });

  app.delete("/api/admin/messages/:id", (req, res) => {
    const id = req.params.id;
    const index = contactMessages.findIndex(m => m.id === id);
    if (index !== -1) {
      contactMessages.splice(index, 1);
      return res.json({ success: true });
    }
    res.status(404).json({ error: "Message not found" });
  });

  // 5. Public Reviews API endpoints
  app.get("/api/reviews", (req, res) => {
    res.json(reviews);
  });

  app.post("/api/reviews", (req, res) => {
    const { name, email, rating, comment } = req.body;
    if (!comment || !rating) {
      return res.status(400).json({ error: "Rating and comment are required." });
    }
    
    const newReview: Review = {
      id: "rev-" + Date.now(),
      name: name || "Anonymous User",
      email: email || "unknown@user.com",
      rating: Number(rating),
      comment: comment,
      timestamp: new Date().toISOString().replace("T", " ").substring(0, 16)
    };

    reviews.push(newReview);
    res.json(newReview);
  });

  app.delete("/api/reviews/:id", (req, res) => {
    const id = req.params.id;
    const index = reviews.findIndex(r => r.id === id);
    if (index !== -1) {
      reviews.splice(index, 1);
      return res.json({ success: true });
    }
    res.status(404).json({ error: "Review not found" });
  });

  // Handle Vite middleware
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Nexora backend server listening on port ${PORT} (NODE_ENV=${process.env.NODE_ENV || 'development'})`);
  });
}

startServer();
