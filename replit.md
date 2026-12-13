# Telegram Bot

A Python Telegram bot built with python-telegram-bot v21, running via polling.

## Run & Operate

- `python bot/bot.py` — run the Telegram bot (managed via the "Telegram Bot" workflow)
- Required secret: `TELEGRAM_BOT_TOKEN` — your bot token from @BotFather

## Stack

- Python 3.11
- python-telegram-bot v21 (polling mode)

## Where things live

- `bot/bot.py` — main bot file with all command handlers

## Commands

- `/start` — welcome message
- `/help` — list all commands
- `/echo <text>` — repeat text back
- `/time` — show current date and time
- `/about` — info about the bot
- Any plain text message — echoed back with a hint

## Architecture decisions

- Polling mode (no webhook needed) — simpler to run and works in any environment
- Single-file structure — easy to extend by adding new `CommandHandler` entries in `main()`

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- The bot token must be set as the `TELEGRAM_BOT_TOKEN` secret
- Only one polling instance can run at a time per bot token
