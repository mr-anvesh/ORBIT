# 🚨 ORBIT — AI 911 Dispatch & Emergency Response System

ORBIT is an AI-assisted emergency response platform that helps intake 911 calls, analyze incident details, and coordinate responder dispatch through a real-time operations dashboard.

## Overview

ORBIT connects voice-call intake, AI analysis, dispatcher review, and responder tracking in one workflow:

1. **Call intake** via Vapi voice AI.
2. **Incident analysis** with Gemini to classify severity and recommended services.
3. **Ticket creation** in Supabase.
4. **Admin approval and dispatch** from the ORBIT dashboard.
5. **Responder location updates** streamed to the dashboard map in real time.

## Key Features

- **AI-powered call processing** for transcript parsing and incident summarization.
- **Live operations dashboard** for incident triage and ticket management.
- **Emergency service dispatch orchestration** for police, ambulance, and fire services.
- **Real-time responder tracking** with GPS-based location updates.
- **Structured incident lifecycle** from `new` to `resolved` with audit-friendly state transitions.

## Tech Stack

- **Frontend**: Next.js (App Router), React, CSS Modules, React-Leaflet.
- **Backend**: Next.js API routes.
- **Database & Realtime**: Supabase.
- **AI Services**: Vapi (voice handling), Google Gemini (incident intelligence).
- **Communications**: Vapi outbound calls, Twilio utilities.

## Prerequisites

- Node.js 18+
- A Supabase project
- A Vapi account
- A Google Gemini API key
- (Optional) Twilio credentials

## Setup

1. **Clone and install**

   ```bash
   git clone <repository-url>
   cd ORBIT
   npm install
   ```

2. **Configure environment variables**

   Create a `.env` file and set the required variables:

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_VAPI_PUBLIC_KEY`
   - `NEXT_PUBLIC_VAPI_ASSISTANT_ID`
   - `VAPI_PRIVATE_KEY`
   - `VAPI_PHONE_NUMBER_ID`

   Optional dispatch/demo variables:

   - `DEMO_MODE`
   - `DISPATCH_POLICE_NUMBER`
   - `DISPATCH_AMBULANCE_NUMBER`
   - `DISPATCH_FIRE_NUMBER`
   - `TWILIO_ACCOUNT_SID`
   - `TWILIO_AUTH_TOKEN`
   - `TWILIO_PHONE_NUMBER`

3. **Initialize database schema**

   Run `/home/runner/work/ORBIT/ORBIT/supabase-schema.sql` in your Supabase SQL editor.

4. **Run locally**

   ```bash
   npm run dev
   ```

   App runs at `http://localhost:3000`.

## Project Documentation

- `/home/runner/work/ORBIT/ORBIT/ARCHITECTURE.md` — architecture diagrams, flows, and schema.
- `/home/runner/work/ORBIT/ORBIT/API_REFERENCE.md` — endpoint-by-endpoint API documentation.

## Scripts

- `npm run dev` — start development server
- `npm run build` — production build
- `npm run start` — start production server
- `npm run lint` — run ESLint

## License

This project is licensed under the MIT License.
