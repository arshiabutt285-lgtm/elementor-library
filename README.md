# Elementor Section Library — Company / Team Version

Shared team tool: section + template library, screenshot-to-section generator,
Elementor JSON copy/download. Sab free tiers par chalta hai — card nahi lagta.

**Stack:** Vercel (live link + serverless API) · Supabase (database + login) · Google Gemini API free tier (screenshot analysis)

---

## Setup — step by step

### Step 1: Supabase project banao (free)
1. https://supabase.com par login karo → **New Project**
2. Naam: `elementor-library` · Region: **Asia** wala choose karo (Mumbai/Singapore — Pakistan se qareeb, fast chalega)
3. Database password set karke project banne do (2 minute lagte hain)

### Step 2: SQL run karo
1. Supabase Dashboard → **SQL Editor** → New query
2. Is folder ki `supabase-schema.sql` file ka poora code paste karo → **Run**
3. "Success" ana chahiye. Ye profiles + sections tables, roles aur security (RLS) bana deta hai.

### Step 3: Supabase keys index.html mein dalo
1. Supabase → **Project Settings → API**
2. **Project URL** aur **anon / publishable key** copy karo
3. `index.html` ke top par ye do lines hain, wahan paste karo:
   ```js
   const SUPABASE_URL = "PASTE_SUPABASE_URL_HERE";
   const SUPABASE_ANON_KEY = "PASTE_SUPABASE_ANON_KEY_HERE";
   ```
   Anon key frontend mein safe hai (RLS data protect karta hai).
   **service_role key kabhi yahan mat dalna.**

### Step 4: Free Gemini API key lo (card nahi lagta)
1. https://aistudio.google.com/apikey par jao (Google account se login)
2. **Create API key** → key copy kar lo
3. Ye key sirf Vercel mein lagegi (Step 6). Code mein ya chat mein kabhi mat likho.

### Step 5: GitHub par push + Vercel import
1. GitHub par naya repo banao, maslan `elementor-section-library`
2. Is folder ki files push karo (`index.html`, `api/analyze.js`, `supabase-schema.sql`, `README.md`)
3. https://vercel.com → **Add New → Project** → apna GitHub repo import karo
4. Framework preset: **Other** (static) — koi build command nahi chahiye

### Step 6: Gemini key Vercel mein lagao
1. Vercel Project → **Settings → Environment Variables**
2. Name: `GEMINI_API_KEY` · Value: Step 4 wali key → Save
3. **Deploy** karo (ya Redeploy). Live link mil jayega, maslan `elementor-section-library.vercel.app`

### Step 7: Khud ko Admin banao
1. Live link kholo → **Register** karo apni email se
2. Email mein confirmation link click karo (spam/junk bhi check karo), phir Login
3. Supabase → SQL Editor mein ye run karo (apni email likho):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@company.com';
   ```
4. Tool refresh karo — ab tum Admin ho.

### Step 8: Team ko add karo
1. Team ko live link bhejo, har banda Register kare
2. Admin unko Editor approve kare (Supabase SQL Editor):
   ```sql
   update public.profiles set role = 'editor' where email = 'teammate@company.com';
   ```
3. Editors shared library dekh sakte hain, sections add kar sakte hain, apne sections edit/delete kar sakte hain. Admin sab kuch kar sakta hai. Pending (customer) accounts ko shared library nahi dikhti.

---

## Roz ka use

- **Library:** search, filter, favorite, Preview (desktop/tablet/mobile), **Copy JSON / Download JSON** → WordPress mein **Templates → Import Templates**
- **Import JSON:** Elementor template file import karo — template ek hi item banta hai (Templates category), sections mein divide nahi hota. Wahi file dobara import karne par duplicate nahi banta.
- **Screenshot to Section:** screenshot upload karo, tool khud analyze karega (layout, words, colors), design recreate hoga. Edit karke **Save to Library** ya **Download JSON**.
- **Export:** poori library ka backup file download.

## Cost

| Cheez | Cost |
|---|---|
| Vercel | Free |
| Supabase | Free |
| GitHub | Free |
| Gemini API | Free tier (roz ki limit hoti hai; limit khatam ho to kuch dair baad phir chal jata hai) |

Baad mein use barh jaye to Gemini paid par sirf key badalni hai, tool dobara nahi banana.

## Notes / honest limits

- Screenshot se layout, colors aur text recreate hota hai — pixel-perfect clone nahi. Images, fonts aur animations Elementor mein apni lagani hongi.
- Gemini model `gemini-2.0-flash` hai (`api/analyze.js`). Model badalna ho to Vercel env var `GEMINI_MODEL` set kar do.
- `index.html` ko local file ki tarah kholne par screenshot analysis nahi chalega (`/api/analyze` sirf Vercel par hai). Library local mode mein browser mein save hogi jab tak Supabase configure na ho.
