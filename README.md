# 🌍 VoiceTravel — Smart Travel Translator

A voice-only travel translator that understands meaning, context, and cultural nuances. Speak in **Arabic**, **English**, or **Spanish** and get instant smart translations spoken aloud.

## Architecture

```
┌──────────────────────────────────────────────────┐
│  Browser (Next.js)                               │
│                                                  │
│  🎙  Web Speech API (STT)                        │
│       ↓ text                                     │
│  📡  POST /api/translate  ──→  Gemini 2.0 Flash  │
│       ↓ translated text                          │
│  🔊  POST /api/tts        ──→  Edge TTS          │
│       ↓ audio (mp3)                              │
│  🔈  Auto-play in browser                        │
└──────────────────────────────────────────────────┘
```

## Tech Stack

| Layer    | Technology           |
| -------- | -------------------- |
| Frontend | Next.js 14, Tailwind CSS, Framer Motion |
| Backend  | Python, FastAPI      |
| AI       | Google Gemini 2.0 Flash (smart translation) |
| TTS      | Microsoft Edge TTS   |
| STT      | Browser Web Speech API |

## Quick Start

### 1. Backend Setup

```bash
cd backend

# Install dependencies
pip install -r requirements.txt

# Create .env file from example
cp .env.example .env

# Edit .env and add your Google AI Studio API key
# GEMINI_API_KEY=your_actual_api_key_here

# Start the server
python main.py
```

Backend runs on **http://localhost:8000**

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on **http://localhost:3000**

### 3. Open & Use

1. Open **http://localhost:3000** in Chrome or Edge
2. Select your source language and target language
3. Tap the microphone 🎙 and speak
4. Tap again to stop — translation plays automatically

## Features

- **Smart Translation** — Not word-by-word. Understands meaning, idioms, slang, and cultural context.
- **Voice Only** — No typing required. Tap, speak, listen.
- **3 Languages** — Arabic (🇸🇦), English (🇺🇸), Spanish (🇪🇸)
- **Dark Theme** — Sleek glassmorphism UI with smooth animations
- **Chat History** — See all your translations in a chat-like view
- **Replay** — Tap the speaker icon to replay any translation
