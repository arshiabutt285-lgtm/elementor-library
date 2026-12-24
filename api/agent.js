// Elementor Agent: goal in words -> section design (Groq free, key in Vercel env only)
const PROMPT = `You are an Elementor section design agent. The user gives a goal in any language (often Roman Urdu/English mix).
Plan and design ONE website section. Return ONLY valid JSON:
{
 "plan": ["step 1 short", "step 2 short", "step 3 short"],
 "name": "short section name",
 "category": "Pricing|Features|Services|Testimonials|FAQ|Stats|CTA|Hero|Team",
 "layout": "features|pricing|testimonials|faq|stats|cta|hero-centered|services-list",
 "heading": "main heading in English",
 "subheading": "one line",
 "eyebrow": "small label or empty",
 "buttonText": "button text or empty",
 "items": [{"title":"...","desc":"...","price":"price or empty"}],
 "columns": 3,
 "numbered": false, "arrows": false, "headingLines": false, "iconRow": false, "splitBackground": false,
 "headingFont": "closest Google Font", "bodyFont": "Inter", "fontStyle": "serif or sans",
 "colors": {"bg":"#hex","bg2":"","card":"#hex","text":"#hex heading color","accent":"#hex"},
 "check": "one line: what you checked (contrast, readability, completeness) and fixed if needed"
}
Rules: words in English, realistic for the business. Colors must match the goal; text must contrast strongly with bg; card must contrast with bg.
Pricing items need prices. Items count = columns. Return JSON only.`;
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: "GROQ_API_KEY is not set in Vercel env." });
  try {
    const goal = String((req.body || {}).goal || "").slice(0, 500);
    if (!goal.trim()) return res.status(400).json({ error: "Goal likho pehle." });
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model: process.env.GROQ_TEXT_MODEL || "qwen/qwen3.8-27b",
        temperature: 0.4, response_format: { type: "json_object" },
        messages: [{ role: "system", content: PROMPT }, { role: "user", content: goal }],
      }),
    });
    const data = await r.json().catch(() => ({}));
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!r.ok || !text) return res.status(502).json({ error: (data.error && data.error.message) || "Agent AI busy hai, dobara try karo." });
    let a; try { a = JSON.parse(text); } catch (e) { return res.status(502).json({ error: "Agent jawab samajh nahi aya, dobara try karo." }); }
    const hexOk = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim());
    const c = a.colors || {};
    a.colors = { bg: hexOk(c.bg) ? c.bg.toLowerCase() : "#ffffff", bg2: hexOk(c.bg2) ? c.bg2.toLowerCase() : "",
      card: hexOk(c.card) ? c.card.toLowerCase() : "#f6f7fb", text: hexOk(c.text) ? c.text.toLowerCase() : "#16243d",
      accent: hexOk(c.accent) ? c.accent.toLowerCase() : "#d30c5c" };
    a.items = Array.isArray(a.items) ? a.items.slice(0, 6).map(i => ({ title: String(i.title || ""), desc: String(i.desc || ""), price: String(i.price || "") })) : [];
    a.columns = Math.max(1, Math.min(6, a.items.length || 3));
    return res.status(200).json({ agent: a });
  } catch (e) { return res.status(500).json({ error: "Agent failed: " + e.message }); }
};
