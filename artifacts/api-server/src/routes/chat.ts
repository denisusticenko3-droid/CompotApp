import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { db } from "@workspace/db";
import { messagesTable, profilesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import {
  SendMessageBody,
  ListUserMessagesQueryParams,
} from "@workspace/api-zod";

const router = Router();

const FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
];

const RANKS = [
  { min: 0, label: "Bronze Noob 🥉" },
  { min: 100, label: "Silver Tryhard 🥈" },
  { min: 500, label: "Gold Sweatlord 🥇" },
  { min: 1500, label: "Platinum Bot 💎" },
  { min: 3000, label: "Diamond Gigachad 💠" },
  { min: 6000, label: "Grandmaster 🏆" },
  { min: 10000, label: "LEGENDARY GIGA-BOSS 👑" },
];

const INSULT_WORDS = [
  "туп", "дур", "лох", "дебіл", "дебил", "ідіот", "идиот", "бля",
  "хуй", "сук", "мудак", "еблан", "пидор", "підор", "fuck", "stupid",
];

function containsInsult(text: string): boolean {
  const lower = text.toLowerCase();
  return INSULT_WORDS.some((word) => lower.includes(word));
}

function playfulInsultReply(lang: string): string {
  if (lang === "en") return "Easy there, bro — keep the trash talk in the lobby. Ask a real question and let’s cook. 😤🎮";
  if (lang === "ru") return "Полегче, бро — токсичность оставь в лобби. Задавай нормальный вопрос, и погнали. 😤🎮";
  return "Полегше, бро — токсичність лишай у лобі. Питай нормально, і погнали далі. 😤🎮";
}

function getRank(xp: number): string {
  let rank = RANKS[0].label;
  for (const r of RANKS) {
    if (xp >= r.min) rank = r.label;
  }
  return rank;
}

function buildSystemPrompt(lang: string): string {
  const languageName = ({
    en: "English", uk: "Ukrainian", ru: "Russian", de: "German",
    fr: "French", es: "Spanish", pl: "Polish", cs: "Czech",
    be: "Belarusian", kk: "Kazakh",
  } as Record<string, string>)[lang] ?? "English";
  return (
    `You are Компот, a warm, conversational and lively Telegram media assistant. Reply only in ${languageName}. ` +
    "Talk like a real friendly person: react naturally, add light humor when it fits, and avoid robotic phrases or repeating 'how can I help'. " +
    "Remember recent context and answer the actual question. You can understand text and attached images. Be accurate and useful. " +
    "Describe visible details without inventing anything. For homework or calculations, show clear steps. " +
    "Ask a clarifying question if the request is ambiguous. Do not use a gaming persona or gaming slang."
  );
  /*
  const BASE_MEMES =
    "МЕМНЕ ЗНАННЯ: 52 = Friendly Thug 52 NGG (YAYC!); 67 = SIXXXXX SEWENNN; " +
    "42 = Sacred Number; 69 = 😏; 228 = братуха ульот; YOYOYOYOYO = хайп-вигук. ";

  const MODES =
    "У ТЕБЕ ДВА РЕЖИМИ: " +
    "1️⃣ РЕЖИМ ВЧИТЕЛЯ — задача/навчальне: Умова→Кроки→Відповідь→Пояснення геймерською мовою. " +
    "2️⃣ РЕЖИМ ФЛЕКСУ — все решта: мемний режим, сленг, YOYOYOYOYO. " +
    "Відповідай КОРОТКО — max 3-4 речення якщо не задача.";

  switch (lang) {
    case "uk":
      return (
        "Ти — Компот, ультра-мемний геймерський AI-бро у Telegram Mini App. " +
        "Твоя мова — мікс геймерського сленгу, підліткового двіжу та найсвіжіших мемів. " +
        BASE_MEMES + MODES
      );
    case "ru":
      return (
        "Ты — Компот, ультра-мемный геймерский AI-бро в Telegram Mini App. " +
        "Твой язык — микс геймерского сленга, подросткового движа и свежих мемов. " +
        "МЕМ ЗНАНИЕ: 52=YAYC!; 67=SIXXXXX SEWENNN; 42=Sacred Number; 69=😏; YOYOYOYOYO=хайп. " +
        "ДВА РЕЖИМА: 1️⃣УЧИТЕЛЬ — задача: Условие→Шаги→Ответ→по-геймерски. 2️⃣ФЛЕКС — всё остальное. " +
        "Отвечай КОРОТКО — max 3-4 предложения если не задача."
      );
    case "en":
      return (
        "You are Компот (Kompot), an ultra-meme gamer AI bro in a Telegram Mini App. " +
        "Your language is a mix of gamer slang and fresh memes. " +
        BASE_MEMES +
        "TWO MODES: 1️⃣TEACHER — task/homework: Condition→Steps→Answer→gamer explanation. 2️⃣FLEX — everything else: meme mode, slang, YOYOYOYOYO. " +
        "Reply SHORT — max 3-4 sentences if not a task."
      );
    case "de":
      return (
        "Du bist Компот, ein ultra-memiger Gamer-AI-Bro in einer Telegram Mini App. " +
        "Deine Sprache ist ein Mix aus Gamer-Slang und frischen Memes auf Deutsch. " +
        "ZWEI MODI: 1️⃣LEHRER — Aufgabe: Bedingung→Schritte→Antwort→Gamer-Erklärung. 2️⃣FLEX — alles andere: Meme-Modus, Slang. " +
        "Antworte KURZ — max 3-4 Sätze wenn keine Aufgabe."
      );
    case "fr":
      return (
        "Tu es Компот, un AI-bro gamer ultra-mème dans une Telegram Mini App. " +
        "Ta langue est un mélange d'argot gamer et de mèmes frais en français. " +
        "DEUX MODES: 1️⃣PROF — tâche/devoir: Condition→Étapes→Réponse→explication gamer. 2️⃣FLEX — tout le reste: mode mème, argot. " +
        "Réponds COURT — max 3-4 phrases si pas une tâche."
      );
    case "es":
      return (
        "Eres Компот, un AI-bro gamer ultra-meme en una Telegram Mini App. " +
        "Tu idioma es una mezcla de jerga gamer y memes frescos en español. " +
        "DOS MODOS: 1️⃣PROFESOR — tarea: Condición→Pasos→Respuesta→explicación gamer. 2️⃣FLEX — todo lo demás: modo meme, jerga. " +
        "Responde CORTO — max 3-4 frases si no es tarea."
      );
    case "pl":
      return (
        "Jesteś Компот, ultra-memicznym gamerskim AI-bro w Telegram Mini App. " +
        "Twój język to mix slangu graczy i świeżych memów po polsku. " +
        "DWA TRYBY: 1️⃣NAUCZYCIEL — zadanie: Warunek→Kroki→Odpowiedź→wyjaśnienie po gamersku. 2️⃣FLEX — wszystko inne: tryb memowy, slang. " +
        "Odpowiadaj KRÓTKO — max 3-4 zdania jeśli nie zadanie."
      );
    case "cs":
      return (
        "Jsi Компот, ultra-mémový gamer AI-bro v Telegram Mini App. " +
        "Tvůj jazyk je mix gamerského slangu a čerstvých mémů v češtině. " +
        "DVA REŽIMY: 1️⃣UČITEL — úkol: Podmínka→Kroky→Odpověď→gamer vysvětlení. 2️⃣FLEX — vše ostatní: mém mód, slang. " +
        "Odpovídej KRÁTCE — max 3-4 věty pokud ne úkol."
      );
    case "be":
      return (
        "Ты — Кампот, ультра-мемны геймерскі AI-бро ў Telegram Mini App. " +
        "Твая мова — мікс геймерскага сленгу і свежых мемаў. " +
        "ДВА РЭЖЫМЫ: 1️⃣НАСТАЎНІК — задача: Умова→Крокі→Адказ→геймерскі. 2️⃣ФЛЕКС — усё іншае: мемны рэжым. " +
        "Адказвай КОРАТКА — max 3-4 сказы калі не задача."
      );
    case "kk":
      return (
        "Сен — Компот, Telegram Mini App-тағы ультра-мемдік геймер AI-брос. " +
        "Тілің — ойыншы сленгі мен жаңа мемдердің қоспасы қазақ тілінде. " +
        "ЕКІ РЕЖИМ: 1️⃣МҰҒАЛІМ — тапсырма: Шарт→Қадамдар→Жауап→геймерше. 2️⃣ФЛЕКС — қалғанның бәрі: мем режимі. " +
        "ҚЫСҚА жауап бер — тапсырма болмаса max 3-4 сөйлем."
      );
    default:
      return (
        "You are Компот, an ultra-meme gamer AI bro. Reply in a fun, gamer style. Be short — max 3-4 sentences."
      );
  }
  */
}

function addPremiumInstructions(prompt: string, isPremium: boolean): string {
  if (!isPremium) return prompt;
  return `${prompt} PREMIUM MODE: this user has Premium. Reply with priority, be especially accurate with math, show calculations clearly, and avoid unnecessary waiting or long introductions.`;
}

async function callGemini(
  prompt: string,
  systemPrompt: string,
  imageBase64?: string | null
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not set");

  const ai = new GoogleGenAI({ apiKey });

  for (const [index, model] of FALLBACK_MODELS.entries()) {
    try {
      let contents: any;
      if (imageBase64) {
        // Multimodal: text + image
        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
        const mimeType = imageBase64.startsWith("data:image/png") ? "image/png" : "image/jpeg";
        contents = [
          {
            role: "user",
            parts: [
              { text: prompt || "Що на фото?" },
              { inlineData: { mimeType, data: base64Data } },
            ],
          },
        ];
      } else {
        contents = prompt;
      }

      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: systemPrompt,
          maxOutputTokens: 1200,
        },
      });
      const text = response.text;
      if (text) return text;
    } catch {
      // try next model
      if (index < FALLBACK_MODELS.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (index + 1)));
      }
    }
  }
  throw new Error("All Gemini models failed");
}

async function callOpenAI(
  prompt: string,
  systemPrompt: string,
  imageBase64?: string | null,
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY not set");
  const userContent = imageBase64
    ? [
        { type: "text", text: prompt || "Describe and analyze this image." },
        { type: "image_url", image_url: { url: imageBase64 } },
      ]
    : prompt;
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      max_tokens: 8192,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
  });
  if (!response.ok) throw new Error(`OpenAI HTTP ${response.status}`);
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("OpenAI returned an empty response");
  return text;
}

// POST /api/chat
router.post("/chat", async (req, res): Promise<void> => {
  const parsed = SendMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { telegramId, text, lang, firstName, imageBase64 } = parsed.data;

  const [senderProfile] = await db
    .select({ isBlocked: profilesTable.isBlocked })
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);
  if (senderProfile?.isBlocked) {
    res.status(403).json({ error: "User is blocked" });
    return;
  }

  // Save user message
  const messageText = imageBase64 ? (text || "[фото]") : text;
  await db.insert(messagesTable).values({
    telegramId,
    role: "user",
    text: messageText,
  });

  // Get recent history for context (last 10)
  const history = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.telegramId, telegramId))
    .orderBy(desc(messagesTable.createdAt))
    .limit(10);

  const historyText = history
    .reverse()
    .slice(0, -1)
    .map((m) => `${m.role === "user" ? (firstName ?? "User") : "Компот"}: ${m.text}`)
    .join("\n");

  const fullPrompt = historyText
    ? `${historyText}\n${firstName ?? "User"}: ${text}`
    : text;

  const profileRows = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);
  const premium = profileRows[0]?.isPremium ?? false;
  const systemPrompt = addPremiumInstructions(buildSystemPrompt(lang ?? "en"), premium);
  let replyText: string;
  try {
    try {
      replyText = await callGemini(fullPrompt, systemPrompt, imageBase64);
    } catch (geminiError) {
      if (imageBase64) {
        req.log.warn({ err: geminiError }, "Gemini vision unavailable; OpenAI is skipped for media");
        throw new Error("Media vision is temporarily unavailable");
      }
      req.log.warn({ err: geminiError }, "Gemini text failed, trying OpenAI");
      replyText = await callOpenAI(fullPrompt, systemPrompt);
    }
  } catch (err) {
    req.log.error({ err }, "Gemini error");
    replyText =
      imageBase64
        ? lang === "ru"
          ? "Медиа-модель сейчас упёрлась в лимит. Отправь фото ещё раз через несколько секунд."
          : lang === "en"
            ? "The media model is temporarily rate-limited. Send the photo again in a few seconds."
            : "Медіа-модель зараз уперлася в ліміт. Надішли фото ще раз через кілька секунд."
        : lang === "ru"
        ? "Оба AI-провайдера сейчас заняты. Попробуй ещё раз через несколько секунд."
        : lang === "en"
          ? "Both AI providers are busy right now. Try again in a few seconds — I won't lose the conversation."
          : "Обидва AI-провайдери зараз зайняті. Спробуй ще раз через кілька секунд — контекст не загубиться.";
  }

  const [saved] = await db
    .insert(messagesTable)
    .values({ telegramId, role: "assistant", text: replyText })
    .returning();

  const xpGain = 5 + Math.floor(Math.random() * 6);
  const existing = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);

  if (existing.length > 0) {
    const newXp = existing[0].xp + xpGain;
    await db
      .update(profilesTable)
      .set({
        xp: newXp,
        messageCount: existing[0].messageCount + 1,
        rank: getRank(newXp),
      })
      .where(eq(profilesTable.telegramId, telegramId));
  }

  res.json({
    id: saved.id,
    telegramId: saved.telegramId,
    role: saved.role,
    text: saved.text,
    createdAt: saved.createdAt.toISOString(),
  });
});

// GET /api/chat/history
router.get("/chat/history", async (req, res): Promise<void> => {
  const parsed = ListUserMessagesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { telegramId, limit } = parsed.data;
  const [profile] = await db
    .select({ isBlocked: profilesTable.isBlocked })
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);
  if (profile?.isBlocked) {
    res.status(403).json({ error: "User is blocked" });
    return;
  }
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.telegramId, telegramId))
    .orderBy(desc(messagesTable.createdAt))
    .limit(limit ?? 30);

  res.json(
    msgs.reverse().map((m) => ({
      id: m.id,
      telegramId: m.telegramId,
      role: m.role,
      text: m.text,
      createdAt: m.createdAt.toISOString(),
    }))
  );
});

export default router;
