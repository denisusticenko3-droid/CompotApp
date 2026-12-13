import { useState, useRef, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Send, Loader2, Bot, Mic, MicOff, ImagePlus, Globe, X } from "lucide-react";
import {
  useListUserMessages,
  useSendMessage,
  getListUserMessagesQueryKey,
  getGetProfileQueryKey,
} from "@workspace/api-client-react";
import type { ChatMessage } from "@workspace/api-client-react";
import { LANGUAGES, useTelegram } from "@/components/telegram-provider";
import { LANGUAGE_LABELS, t } from "@/lib/i18n";
import sillySticker from "@assets/sticker_1785346077714_1786992957001.webp";

export default function ChatPage() {
  const { user, language: lang, setLanguage } = useTelegram();
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState("");
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null); // base64
  const [pendingImageThumb, setPendingImageThumb] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const telegramId = user?.id.toString() || "0";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: messages = [], isLoading } = useListUserMessages(
    { telegramId, limit: 50 },
    { query: { enabled: !!user?.id } } as any
  );

  const sendMessageMutation = useSendMessage({
    mutation: {
      onMutate: async ({ data }) => {
        await queryClient.cancelQueries({ queryKey: getListUserMessagesQueryKey({ telegramId, limit: 50 }) });
        const prev = queryClient.getQueryData<ChatMessage[]>(getListUserMessagesQueryKey({ telegramId, limit: 50 })) || [];
        const optimistic: ChatMessage = {
          id: Date.now(),
          telegramId,
          role: "user",
          text: data.text || (pendingImage ? "[фото]" : ""),
          createdAt: new Date().toISOString(),
        };
        queryClient.setQueryData<ChatMessage[]>(
          getListUserMessagesQueryKey({ telegramId, limit: 50 }),
          (old) => old ? [...old, optimistic] : [optimistic]
        );
        return { prev };
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUserMessagesQueryKey({ telegramId, limit: 50 }) });
        queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey(telegramId) });
      },
      onError: (_err, _v, context: any) => {
        if (context?.prev) queryClient.setQueryData(getListUserMessagesQueryKey({ telegramId, limit: 50 }), context.prev);
      },
    },
  });

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, sendMessageMutation.isPending]);

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && !pendingImage) || !user) return;

    sendMessageMutation.mutate({
      data: {
        telegramId,
        text: input.trim() || (pendingImage ? t(lang, "photoPrompt") : ""),
        lang: lang as any,
        firstName: user.first_name,
        imageBase64: pendingImage ?? null,
      },
    });

    setInput("");
    setPendingImage(null);
    setPendingImageThumb(null);
  };

  // Voice recording via Web Speech API
  const toggleRecording = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert(`${t(lang, "speechUnsupported")} 😢`);
      return;
    }
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const recognition = new SR();
    recognition.lang = lang === "uk" ? "uk-UA" : lang === "ru" ? "ru-RU" : lang === "en" ? "en-US" : lang === "de" ? "de-DE" : lang === "fr" ? "fr-FR" : lang === "es" ? "es-ES" : lang === "pl" ? "pl-PL" : "uk-UA";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput((prev) => prev + (prev ? " " : "") + transcript);
      inputRef.current?.focus();
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    recognition.start();
    recognitionRef.current = recognition;
    setIsRecording(true);
  };

  // Compress photos before putting them into the chat request. This keeps the
  // request fast and avoids the API body limit for camera originals.
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const maxSide = 1600;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", 0.82);
      setPendingImage(result);
      setPendingImageThumb(result);
      URL.revokeObjectURL(objectUrl);
    };
    image.onerror = () => URL.revokeObjectURL(objectUrl);
    image.src = objectUrl;
    e.target.value = "";
  };

  const currentLang = LANGUAGE_LABELS[lang];
  const isSillyQuestion = (text?: string | null) => {
    if (!text) return false;
    const value = text.trim().toLowerCase();
    return value.length < 18 || /^(шо|що|а що|ну|хто|де|коли|чому|what|why|who|where|lol|кек|хаха)\b/.test(value);
  };

  if (!user) return null;

  return (
    <div className="flex flex-col h-full min-h-0 bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border/50 bg-background/95 backdrop-blur-sm shrink-0">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-600 to-purple-900 flex items-center justify-center text-lg shadow-md">
          🍹
        </div>
        <div className="flex-1">
          <h1 className="font-bold text-sm leading-tight">Компот</h1>
           <p className="text-[10px] text-green-400 font-medium">● {t(lang, "onlineNow")}</p>
        </div>
        {/* Language picker trigger */}
        <button
          onClick={() => setShowLangPicker((v) => !v)}
          className="flex items-center gap-1 px-2 py-1 rounded-full bg-secondary border border-border/50 text-xs font-medium transition-all active:scale-95"
        >
          <span className="text-base leading-none">{currentLang.flag}</span>
           <Globe className="w-3 h-3 text-muted-foreground" aria-label={t(lang, "language")} />
        </button>
      </div>

      {/* Language picker dropdown */}
      {showLangPicker && (
        <div className="absolute top-[60px] right-3 z-50 bg-card border border-border rounded-2xl shadow-2xl overflow-hidden w-52 animate-slide-in">
           {LANGUAGES.map((code) => {
             const l = LANGUAGE_LABELS[code];
             return (
            <button
              key={code}
              onClick={() => { setLanguage(code); setShowLangPicker(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-secondary transition-colors
                ${lang === code ? "bg-primary/10 text-primary font-semibold" : "text-foreground"}`}
            >
              <span className="text-lg">{l.flag}</span>
              {l.label}
              {lang === code && <span className="ml-auto text-xs">✓</span>}
            </button>
           );
           })}
        </div>
      )}

      {/* Messages */}
      <div
        className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-3 py-3 space-y-2"
        ref={scrollRef}
        onClick={() => setShowLangPicker(false)}
      >
        {isLoading ? (
          <div className="flex justify-center items-center h-full">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-60 animate-slide-in pb-8">
            <div className="w-20 h-20 bg-gradient-to-br from-violet-600/30 to-purple-900/30 rounded-full flex items-center justify-center text-4xl">
              🍹
            </div>
            <div>
              <p className="font-bold text-base">{t(lang, "hello")}</p>
              <p className="text-xs text-muted-foreground mt-1">{t(lang, "startChat")}</p>
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
               <div
                key={msg.id || idx}
                className={`flex w-full ${isUser ? "justify-end" : "justify-start"} animate-slide-in`}
                style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-600 to-purple-900 flex items-center justify-center text-sm mr-1.5 mt-auto shrink-0">
                    🍹
                  </div>
                )}
                 {!isUser && idx > 0 && isSillyQuestion(messages[idx - 1]?.text) && (
                   <img src={sillySticker} alt="" className="w-16 h-16 object-contain self-end mb-1 mr-1 opacity-90" />
                 )}
                 <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-[14.5px] leading-relaxed shadow-sm
                    ${isUser
                      ? "bg-primary text-primary-foreground rounded-br-md"
                      : "bg-secondary text-secondary-foreground rounded-bl-md border border-border/40"
                    }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}

        {sendMessageMutation.isPending && (
          <div className="flex w-full justify-start animate-slide-in">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-600 to-purple-900 flex items-center justify-center text-sm mr-1.5 shrink-0">
              🍹
            </div>
            <div className="rounded-2xl px-4 py-3 bg-secondary border border-border/40 flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
              <div className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
              <div className="w-2 h-2 rounded-full bg-primary animate-bounce" />
            </div>
          </div>
        )}
      </div>

      {/* Input area — sticky at bottom */}
       <div className="shrink-0 px-3 pb-3 pt-2 bg-background/95 backdrop-blur-sm border-t border-border/30">
        {/* Pending image preview */}
        {pendingImageThumb && (
          <div className="relative inline-flex mb-2 ml-1">
            <img src={pendingImageThumb} alt="" className="w-16 h-16 rounded-xl object-cover border border-border" />
            <button
              onClick={() => { setPendingImage(null); setPendingImageThumb(null); }}
              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-destructive rounded-full flex items-center justify-center"
            >
              <X className="w-3 h-3 text-white" />
            </button>
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-2 bg-secondary rounded-2xl border border-border/40 px-2 py-1.5">
          {/* Attachment */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors active:scale-90 shrink-0"
          >
             <ImagePlus className="w-4 h-4" aria-label={t(lang, "sendPhoto")} />
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

          {/* Text input */}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
             placeholder={t(lang, "writeToKompot")}
            className="flex-1 bg-transparent py-2 text-[15px] text-foreground placeholder:text-muted-foreground outline-none min-w-0"
          />

          {/* Voice */}
          <button
            type="button"
            onClick={toggleRecording}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0
              ${isRecording ? "bg-destructive text-white animate-pulse" : "text-muted-foreground hover:text-foreground"}`}
          >
            {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Send */}
          <button
            type="submit"
            disabled={(!input.trim() && !pendingImage) || sendMessageMutation.isPending}
            className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 transition-all active:scale-90 disabled:opacity-40 disabled:active:scale-100 shadow-md"
          >
            {sendMessageMutation.isPending
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <Send className="w-4 h-4 ml-0.5" />}
          </button>
        </form>
      </div>
    </div>
  );
}
