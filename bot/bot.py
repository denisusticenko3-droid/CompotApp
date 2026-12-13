import asyncio
import json
import logging
import os
import subprocess
import tempfile
import time
from pathlib import Path

from google import genai
from google.genai import types
from telegram import Update
from telegram.constants import ChatAction
from telegram.ext import ApplicationBuilder, CommandHandler, ContextTypes, MessageHandler, filters

try:
    from openai import AsyncOpenAI
except ImportError:
    AsyncOpenAI = None

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger("kompot")

TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
if not TOKEN:
    raise RuntimeError("TELEGRAM_BOT_TOKEN is not set")
if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY is not set")

gemini = genai.Client(api_key=GEMINI_API_KEY)
openai = (
    AsyncOpenAI(api_key=OPENAI_API_KEY, max_retries=1, timeout=45)
    if AsyncOpenAI and OPENAI_API_KEY
    else None
)
BOT_NAME = "Компот"
LANGUAGE_FILE = Path("bot_user_languages.json")
SUPPORTED_LANGUAGES = {
    "en": "English", "uk": "Ukrainian", "ru": "Russian", "de": "German",
    "fr": "French", "es": "Spanish", "pl": "Polish", "cs": "Czech",
    "be": "Belarusian", "kk": "Kazakh",
}
LANGUAGE_ALIASES = {
    "ua": "uk",
    "ukrainian": "uk",
    "українська": "uk",
    "українську": "uk",
    "українською": "uk",
    "украинский": "uk",
    "украинский язык": "uk",
    "русский": "ru",
    "російська": "ru",
    "english": "en",
    "английский": "en",
    "англійська": "en",
}

try:
    USER_LANGUAGES = {
        int(user_id): language
        for user_id, language in json.loads(LANGUAGE_FILE.read_text(encoding="utf-8")).items()
    }
except (FileNotFoundError, ValueError, TypeError):
    USER_LANGUAGES: dict[int, str] = {}

CONVERSATIONS: dict[int, list[dict[str, str]]] = {}
LAST_REQUEST_AT: dict[int, float] = {}
AI_SEMAPHORE = asyncio.Semaphore(3)
GEMINI_MODELS = ("gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-flash-lite-latest")


def get_language(user_id: int) -> str:
    return USER_LANGUAGES.get(user_id, "en")


def set_language(user_id: int, language: str) -> None:
    if language not in SUPPORTED_LANGUAGES:
        return
    USER_LANGUAGES[user_id] = language
    LANGUAGE_FILE.write_text(
        json.dumps({str(key): value for key, value in USER_LANGUAGES.items()}),
        encoding="utf-8",
    )


def normalize_language(value: str) -> str | None:
    normalized = value.strip().lower().lstrip("/")
    normalized = LANGUAGE_ALIASES.get(normalized, normalized)
    return normalized if normalized in SUPPORTED_LANGUAGES else None


def language_requested_in_text(text: str) -> str | None:
    value = text.lower()
    language_triggers = (
        "мов", "язык", "language", "speak", "говор",
        "перейди", "переключ", "зміни", "измени", "switch", "set",
    )
    has_trigger = any(marker in value for marker in language_triggers)
    for alias, language in LANGUAGE_ALIASES.items():
        if alias in value and has_trigger:
            return language
    for language in SUPPORTED_LANGUAGES:
        if language in value and has_trigger:
            return language
    return None


def system_prompt(language: str) -> str:
    return (
        f"You are {BOT_NAME}, a warm, conversational and lively Telegram media assistant. "
        f"Reply only in {SUPPORTED_LANGUAGES.get(language, 'English')}. "
        "Talk naturally like a friendly person, use light humor when it fits, and avoid canned phrases. "
        "You can understand text, voice transcripts, photos, videos and video notes. "
        "Describe what you see accurately. For homework or calculations, show clear steps. "
        "Do not pretend to see details that are not present. Do not use gamer slang or gaming persona. "
        "Be concise but useful; ask one clarifying question when the request is ambiguous."
    )


def history_for(user_id: int) -> list[dict[str, str]]:
    return CONVERSATIONS.setdefault(user_id, [])


def add_history(user_id: int, role: str, content: str) -> None:
    history = history_for(user_id)
    history.append({"role": role, "content": content})
    del history[:-12]


async def ask_gemini(text: str, language: str, media: bytes | None = None, mime_type: str | None = None) -> str:
    contents: str | list[types.Content]
    if media and mime_type:
        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part(text=text or "Describe and analyze this media."),
                    types.Part(inline_data=types.Blob(data=media, mime_type=mime_type)),
                ],
            )
        ]
    else:
        contents = text
    last_error: Exception | None = None
    for model in GEMINI_MODELS:
        for attempt in range(2):
            try:
                response = await asyncio.to_thread(
                    gemini.models.generate_content,
                    model=model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_prompt(language),
                        max_output_tokens=1200,
                    ),
                )
                if not response.text:
                    raise RuntimeError("Gemini returned an empty response")
                return response.text
            except Exception as error:
                last_error = error
                logger.warning(
                    "Gemini model %s attempt %s failed: %s",
                    model,
                    attempt + 1,
                    str(error)[:140],
                )
                if attempt == 0:
                    await asyncio.sleep(1.5)
    raise last_error or RuntimeError("All Gemini models failed")


async def ask_openai(
    user_id: int,
    text: str,
    language: str,
    image_bytes: bytes | None = None,
) -> str:
    if not openai:
        raise RuntimeError("OPENAI_API_KEY is not configured")
    user_content: str | list[dict] = text
    if image_bytes:
        import base64
        encoded = base64.b64encode(image_bytes).decode("ascii")
        user_content = [
            {"type": "text", "text": text or "Describe and analyze this image."},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{encoded}"}},
        ]
    response = await openai.chat.completions.create(
        model="gpt-4o-mini",
        max_tokens=8192,
        messages=[
            {"role": "system", "content": system_prompt(language)},
            *history_for(user_id)[:-1],
            {"role": "user", "content": user_content},
        ],
    )
    answer = response.choices[0].message.content
    if not answer:
        raise RuntimeError("OpenAI returned an empty response")
    return answer


async def answer(user_id: int, text: str, media: bytes | None = None, mime_type: str | None = None) -> str:
    language = get_language(user_id)
    now = time.monotonic()
    wait_for = 0.8 - (now - LAST_REQUEST_AT.get(user_id, 0))
    if wait_for > 0:
        await asyncio.sleep(wait_for)
    LAST_REQUEST_AT[user_id] = time.monotonic()
    add_history(user_id, "user", text or "[media]")
    async with AI_SEMAPHORE:
        try:
            reply = await ask_gemini(text, language, media, mime_type)
            logger.info("Gemini answered user %s", user_id)
        except Exception as gemini_error:
            logger.warning("Gemini failed for user %s: %s", user_id, str(gemini_error)[:180])
            if media:
                reply = {
                    "uk": "Медіа-модель зараз уперлася в ліміт. Спробуй надіслати файл ще раз через кілька секунд.",
                    "ru": "Медиа-модель сейчас упёрлась в лимит. Попробуй отправить файл ещё раз через несколько секунд.",
                }.get(language, "The media model is temporarily rate-limited. Please send the file again in a few seconds.")
            else:
                try:
                    reply = await ask_openai(user_id, text, language)
                    logger.info("OpenAI fallback answered user %s", user_id)
                except Exception as openai_error:
                    logger.error("OpenAI fallback failed for user %s: %s", user_id, str(openai_error)[:180])
                    reply = {
                        "uk": "Обидва AI-провайдери зараз зайняті. Спробуй ще раз через кілька секунд.",
                        "ru": "Оба AI-провайдера сейчас заняты. Попробуй ещё раз через несколько секунд.",
                    }.get(language, "Both AI providers are busy right now. Please try again in a few seconds.")
    add_history(user_id, "assistant", reply)
    return reply


async def download_message_media(update: Update, context: ContextTypes.DEFAULT_TYPE) -> tuple[bytes, str]:
    message = update.effective_message
    if message.photo:
        telegram_file = await context.bot.get_file(message.photo[-1].file_id)
        mime_type = "image/jpeg"
    elif message.video:
        telegram_file = await context.bot.get_file(message.video.file_id)
        mime_type = message.video.mime_type or "video/mp4"
    elif message.video_note:
        telegram_file = await context.bot.get_file(message.video_note.file_id)
        mime_type = "video/mp4"
    else:
        raise ValueError("Unsupported media")
    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as temp_file:
        temp_path = temp_file.name
    try:
        await telegram_file.download_to_drive(temp_path)
        return Path(temp_path).read_bytes(), mime_type
    finally:
        Path(temp_path).unlink(missing_ok=True)


def extract_video_frame(video_bytes: bytes) -> bytes | None:
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "source.mp4"
        frame = Path(directory) / "frame.jpg"
        source.write_bytes(video_bytes)
        try:
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(source), "-frames:v", "1", str(frame)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=20,
            )
            return frame.read_bytes()
        except (FileNotFoundError, subprocess.SubprocessError, OSError):
            return None


def wants_voice_reply(text: str) -> bool:
    value = text.lower()
    return any(
        marker in value
        for marker in (
            "голос", "озвуч", "запиши", "записуй", "скажи голосом",
            "voice", "audio", "speak", "read aloud",
        )
    )


async def run_with_chat_action(
    bot,
    message,
    operation,
    action: str = ChatAction.TYPING,
):
    stop = asyncio.Event()

    async def pulse() -> None:
        while not stop.is_set():
            try:
                await bot.send_chat_action(chat_id=message.chat_id, action=action)
            except Exception as error:
                logger.debug("Could not send chat action: %s", str(error)[:120])
            try:
                await asyncio.wait_for(stop.wait(), timeout=4)
            except asyncio.TimeoutError:
                continue

    task = asyncio.create_task(pulse())
    try:
        return await operation()
    finally:
        stop.set()
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


async def synthesize_voice(text: str) -> Path | None:
    if not openai:
        return None
    audio_path = Path(tempfile.mkstemp(suffix=".ogg")[1])
    try:
        response = await openai.audio.speech.create(
            model="tts-1",
            voice="alloy",
            input=text[:4000],
            response_format="opus",
        )
        audio_path.write_bytes(await response.aread())
        return audio_path
    except Exception as error:
        logger.warning("Voice synthesis unavailable: %s", str(error)[:180])
        audio_path.unlink(missing_ok=True)
        return None


async def send_answer(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
    prompt: str,
    media: bytes | None = None,
    mime_type: str | None = None,
    force_voice: bool = False,
) -> None:
    message = update.effective_message
    reply = await run_with_chat_action(
        context.bot,
        message,
        lambda: answer(update.effective_user.id, prompt, media, mime_type),
    )
    if force_voice or wants_voice_reply(prompt):
        voice_path = await run_with_chat_action(
            context.bot,
            message,
            lambda: synthesize_voice(reply),
            ChatAction.RECORD_VOICE,
        )
        if voice_path:
            try:
                with voice_path.open("rb") as voice_file:
                    await message.reply_voice(voice=voice_file)
            finally:
                voice_path.unlink(missing_ok=True)
            return
    await message.reply_text(reply)


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.effective_message.reply_text(
        "Привіт! Я Компот — розмовний AI-помічник.\n\n"
        "Надсилай текст, голосове, фото, відео або Telegram-кружок — я розберу зміст, "
        "поясню, перекладу, допоможу з ідеєю чи просто поспілкуюся.\n\n"
        "Можеш попросити мене відповісти голосом — окрема команда для цього не потрібна.\n"
        "Напиши /help, щоб побачити всі можливості."
    )


async def help_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.effective_message.reply_text(
        "Що вміє Компот:\n"
        "• текст — відповідає та підтримує контекст розмови;\n"
        "• голосові — розшифровує та відповідає;\n"
        "• фото — описує, читає та пояснює побачене;\n"
        "• відео й кружки — аналізує доступний зміст і кадр;\n"
        "• «відповідай голосом» — надсилає voice-відповідь, якщо доступний аудіосервіс.\n\n"
        "Команди:\n"
        "/start — запустити Компот\n"
        "/help — ця довідка\n"
        "/lang en — змінити мову (en, uk, ru, de, fr, es, pl, cs, be, kk)\n"
        "/reset — очистити контекст поточної розмови"
    )


async def language_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    user_id = update.effective_user.id
    language = normalize_language(context.args[0]) if context.args else None
    if not language:
        await update.effective_message.reply_text(
            "Вкажи мову: uk, ua, en, ru, de, fr, es, pl, cs, be або kk."
        )
        return
    set_language(user_id, language)
    await update.effective_message.reply_text(
        f"Language saved: {SUPPORTED_LANGUAGES[language]}."
    )


async def reset_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    CONVERSATIONS.pop(update.effective_user.id, None)
    await update.effective_message.reply_text("Conversation cleared.")


async def text_handler(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    await send_answer(update, context, message.text or "")


async def media_handler(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    try:
        media, mime_type = await download_message_media(update, context)
        prompt = message.caption or "Describe this media and answer any request in the caption."
        if mime_type.startswith("video/") and len(media) > 8 * 1024 * 1024:
            frame = await asyncio.to_thread(extract_video_frame, media)
            media, mime_type = (frame, "image/jpeg") if frame else (media, mime_type)
        await send_answer(update, context, prompt, media, mime_type)
    except Exception:
        logger.exception("Media handler failed")
        await message.reply_text(
            "Не зміг прочитати цей медіафайл. Спробуй коротше відео або чіткіше фото."
        )


async def voice_handler(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    user_id = update.effective_user.id
    try:
        telegram_file = await context.bot.get_file(message.voice.file_id)
        with tempfile.NamedTemporaryFile(suffix=".ogg", delete=False) as temp_file:
            audio_path = Path(temp_file.name)
        await telegram_file.download_to_drive(str(audio_path))
        audio_bytes = audio_path.read_bytes()
        await send_answer(
            update,
            context,
            "Transcribe this voice message first, then answer the user's request. "
            "Clearly label the transcription.",
            audio_bytes,
            "audio/ogg",
            force_voice=True,
        )
    except Exception:
        logger.exception("Voice handler failed")
        await message.reply_text(
            "Voice processing is temporarily unavailable. Please send the message as text."
        )
    finally:
        if "audio_path" in locals():
            audio_path.unlink(missing_ok=True)


def main() -> None:
    application = ApplicationBuilder().token(TOKEN).build()
    application.add_handler(CommandHandler("start", start))
    application.add_handler(CommandHandler("help", help_command))
    application.add_handler(CommandHandler("lang", language_command))
    application.add_handler(CommandHandler("language", language_command))
    application.add_handler(CommandHandler("reset", reset_command))
    application.add_handler(MessageHandler(filters.VOICE, voice_handler))
    application.add_handler(MessageHandler(filters.PHOTO | filters.VIDEO | filters.VIDEO_NOTE, media_handler))
    application.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, text_handler))
    logger.info("Bot %s started with Gemini primary and OpenAI fallback", BOT_NAME)
    application.run_polling(drop_pending_updates=False)


if __name__ == "__main__":
    main()