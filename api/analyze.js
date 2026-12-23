// Vercel serverless function: screenshot analysis with Google Gemini (free tier).
// The API key lives ONLY in the Vercel environment variable GEMINI_API_KEY.
// Never put the key in frontend code or in this file.

const MODELS = process.env.GROQ_API_KEY ? [] : (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : ["gemini-3.8-flash", "gemini-3-flash-preview", "gemini-2.5-flash-lite"]);

const PROMPT = `You are analyzing a screenshot of a website section so it can be recreated as an Elementor section.
Look at the image carefully and return ONLY valid JSON with this exact shape:
{
  "layout": one of "hero-split","hero-centered","services-list","services-list-2col","features","pricing","testimonials","faq","stats","cta",
  "description": "one short sentence describing the section",
  "heading": "main heading text exactly as shown, or empty string",
  "subheading": "subtitle / intro line exactly as shown, or empty string",
  "buttonText": "main button text, or empty string if none",
  "items": [ { "title": "item/card title", "desc": "item description, price line, or empty string", "price": "price if pricing, else empty" } ],
  "columns": number of columns in one row (1-6),
  "numbered": true if items have numbered badges (1,2,3),
  "arrows": true if arrows appear between items,
  "headingLines": true if decorative lines flank the heading,
  "iconRow": true if items are icon + label only with no card boxes and no descriptions,
  "splitBackground": true if section background is two-tone split (e.g. dark top half, white bottom half, cards overlapping the split),
  "eyebrow": "small label above heading exactly as shown, or empty string",
  "headingFont": "closest Google Font name for the heading style, e.g. Playfair Display, Poppins, Inter, Montserrat, Lora, Roboto",
  "bodyFont": "closest Google Font name for body text, e.g. Inter, Roboto, Open Sans, Lato",
  "fontStyle": "serif" if heading has serifs, else "sans",
  "background": "light" or "dark",
  "colors": { "bg": "#hex section background (top color if split)", "bg2": "#hex bottom background color if split, else empty", "card": "#hex card/item surface", "text": "#hex main heading text color", "accent": "#hex accent color: badges, icons, arrows, buttons, lines" }
}
Rules:
- Copy words exactly as they appear. Do not invent text.
- A stacked list of bold titles with one-line descriptions is "services-list" (or "services-list-2col" if two columns).
- Cards in a row with titles/descriptions is "features". Icon + label only in a row is also "features" with iconRow true.
- Price cards are "pricing". Quotes with names are "testimonials". Questions/answers are "faq".
- Big numbers with labels are "stats". A banner with heading + button is "cta".
- Heading + text + button + image side by side is "hero-split"; centered heading/text/button is "hero-centered".
- columns must equal the number of items in one row as seen in the screenshot.
- colors: read the actual colors from the image as hex. text is the dark heading color (e.g. deep navy), not grey anti-aliasing. accent is the saturated brand color (e.g. gold badges), not a pale tint.
- Return JSON only, no markdown fences.`;

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY is not set. Add it in Vercel Project Settings > Environment Variables.",
    });
  }
  try {
    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return res.status(400).json({ error: "Missing imageBase64" });
    }
    if (imageBase64.length > 8 * 1024 * 1024) {
      return res.status(413).json({ error: "Image too large. Please use a screenshot under ~6MB." });
    }
    let geminiRes = null;
    let data = {};
    let lastError = "";
    for (const model of MODELS) {
      const url =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent?key=" +
        encodeURIComponent(apiKey);
      geminiRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inline_data: { mime_type: mimeType || "image/png", data: imageBase64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
        }),
      });
      data = await geminiRes.json().catch(() => ({}));
      if (geminiRes.ok) break;
      lastError =
        (data && data.error && data.error.message) || "Gemini API error (" + geminiRes.status + ")";
      // Retry next model on busy/limit/deprecated; stop on auth errors.
      if (![400, 404, 429, 500, 503].includes(geminiRes.status)) break;
    }
    if (!geminiRes || !geminiRes.ok) {
      // Fallback: Groq free vision (set GROQ_API_KEY in Vercel env, no card needed)
      const groqKey = process.env.GROQ_API_KEY;
      if (groqKey) {
        try {
          const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + groqKey },
            body: JSON.stringify({
              model: process.env.GROQ_MODEL || "qwen/qwen3.8-27b",
              temperature: 0.1,
              response_format: { type: "json_object" },
              messages: [{
                role: "user",
                content: [
                  { type: "text", text: PROMPT },
                  { type: "image_url", image_url: { url: "data:" + (mimeType || "image/png") + ";base64," + imageBase64 } },
                ],
              }],
            }),
          });
          const groqData = await groqRes.json().catch(() => ({}));
          const groqText = groqData && groqData.choices && groqData.choices[0] &&
            groqData.choices[0].message && groqData.choices[0].message.content;
          if (groqRes.ok && groqText) {
            data = { candidates: [{ content: { parts: [{ text: groqText }] } }] };
            geminiRes = { ok: true };
          } else {
            lastError = (groqData && groqData.error && groqData.error.message) || lastError;
          }
        } catch (e) { /* keep Gemini error */ }
      }
    }
    if (!geminiRes || !geminiRes.ok) {
      const hint = geminiRes && geminiRes.status === 429
        ? " Free tier limit reached for now — wait a minute and try again."
        : " Please try again in a moment.";
      return res.status(502).json({ error: (lastError || "Gemini API error") + hint });
    }

    const text =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts.map((p) => p.text || "").join("");

    if (!text) return res.status(502).json({ error: "Gemini returned no analysis. Try again." });

    let analysis;
    try {
      analysis = JSON.parse(text.replace(/```json|```/g, "").trim());
    } catch (e) {
      return res.status(502).json({ error: "Could not parse analysis. Try again." });
    }

    // Normalize
    const layouts = [
      "hero-split", "hero-centered", "services-list", "services-list-2col",
      "features", "pricing", "testimonials", "faq", "stats", "cta",
    ];
    if (!layouts.includes(analysis.layout)) analysis.layout = "features";
    analysis.items = Array.isArray(analysis.items)
      ? analysis.items.slice(0, 12).map((i) => ({
          title: String((i && i.title) || ""),
          desc: String((i && i.desc) || ""),
          price: String((i && i.price) || ""),
        }))
      : [];
    analysis.columns = Math.max(1, Math.min(6, parseInt(analysis.columns, 10) || analysis.items.length || 3));
    analysis.heading = String(analysis.heading || "");
    analysis.subheading = String(analysis.subheading || "");
    analysis.buttonText = String(analysis.buttonText || "");
    analysis.description = String(analysis.description || "");
    analysis.numbered = !!analysis.numbered;
    analysis.arrows = !!analysis.arrows;
    analysis.headingLines = !!analysis.headingLines;
    analysis.iconRow = !!analysis.iconRow;
    analysis.background = analysis.background === "dark" ? "dark" : "light";
    analysis.splitBackground = !!analysis.splitBackground;
    analysis.eyebrow = String(analysis.eyebrow || "").slice(0, 60);
    const fontOk = (v) => /^[A-Za-z][A-Za-z0-9 ]{1,40}$/.test(String(v || "").trim()) ? String(v).trim() : "";
    analysis.headingFont = fontOk(analysis.headingFont);
    analysis.bodyFont = fontOk(analysis.bodyFont);
    analysis.fontStyle = analysis.fontStyle === "serif" ? "serif" : "sans";
    const hexOk = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim());
    const ac = analysis.colors || {};
    analysis.colors = {
      bg: hexOk(ac.bg) ? ac.bg.trim().toLowerCase() : "",
      card: hexOk(ac.card) ? ac.card.trim().toLowerCase() : "",
      text: hexOk(ac.text) ? ac.text.trim().toLowerCase() : "",
      accent: hexOk(ac.accent) ? ac.accent.trim().toLowerCase() : "",
      bg2: hexOk(ac.bg2) ? ac.bg2.trim().toLowerCase() : "",
    };

    return res.status(200).json({ analysis });
  } catch (err) {
    return res.status(500).json({ error: "Analysis failed: " + (err && err.message ? err.message : "unknown error") });
  }
};
