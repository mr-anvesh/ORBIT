# 🏗️ ORBIT — System Architecture

This document describes the system architecture of the **ORBIT AI 911 Dispatch & Emergency Response System**, including data flow diagrams, component relationships, and the database schema.

---

## 1. High-Level System Overview

```mermaid
graph TB
    subgraph Caller["📞 Caller Side"]
        PHONE["Caller Phone"]
        WEB_CALLER["Web Caller\n(Vapi Widget)"]
    end

    subgraph Vapi["🎙️ Vapi Voice AI Platform"]
        VAPI_AGENT["Voice AI Agent\n(Inbound Call Handler)"]
        VAPI_TRANSCRIPT["Call Transcript\n& End-of-Call Report"]
    end

    subgraph ORBIT["🚀 ORBIT Next.js Application"]
        WEBHOOK["POST /api/vapi-webhook\n(Entry Point)"]
        GEMINI_AI["Gemini AI Orchestrator\n(lib/gemini.js)"]
        TICKETS_API["Tickets API\n(/api/tickets)"]
        DISPATCH_API["Dispatch API\n(/api/dispatch/[ticketId])"]
        RESPONDERS_API["Responders API\n(/api/responders)"]
    end

    subgraph Admin["🖥️ Admin Dashboard"]
        MAP["Real-Time Incident Map\n(Leaflet.js)"]
        TICKET_LIST["Ticket Queue\n& Detail View"]
        RESPONDER_VIEW["Responder Tracker"]
    end

    subgraph Dispatch["📡 Emergency Services"]
        VAPI_OUTBOUND["Vapi Outbound Call\n(AI Dispatch Operator)"]
        POLICE["🚔 Police Unit"]
        AMBULANCE["🚑 Ambulance Unit"]
        FIRE["🚒 Fire Unit"]
    end

    subgraph DB["🗄️ Supabase"]
        TICKETS_TABLE[("tickets table")]
        RESPONDERS_TABLE[("responders table")]
        REALTIME["Supabase Realtime\n(WebSocket)"]
    end

    PHONE --> VAPI_AGENT
    WEB_CALLER --> VAPI_AGENT
    VAPI_AGENT --> VAPI_TRANSCRIPT
    VAPI_TRANSCRIPT -->|"end-of-call-report webhook"| WEBHOOK
    WEBHOOK --> GEMINI_AI
    GEMINI_AI -->|"analysis JSON"| WEBHOOK
    WEBHOOK --> TICKETS_TABLE

    TICKETS_TABLE --> REALTIME
    REALTIME -->|"live updates"| TICKET_LIST
    REALTIME -->|"live updates"| MAP

    TICKET_LIST -->|"Admin: Approve"| DISPATCH_API
    DISPATCH_API --> VAPI_OUTBOUND
    DISPATCH_API --> TICKETS_TABLE

    VAPI_OUTBOUND --> POLICE
    VAPI_OUTBOUND --> AMBULANCE
    VAPI_OUTBOUND --> FIRE

    RESPONDERS_API <-->|"GPS ping"| RESPONDER_VIEW
    RESPONDERS_API --> RESPONDERS_TABLE
    RESPONDERS_TABLE --> REALTIME
    REALTIME --> MAP
```

---

## 2. Call Ingestion & Ticket Creation Flow

The core lifecycle of an emergency call from receipt to dispatch.

```mermaid
sequenceDiagram
    actor Caller
    participant Vapi as Vapi Voice AI
    participant Webhook as POST /api/vapi-webhook
    participant Gemini as Gemini AI (lib/gemini.js)
    participant Supabase as Supabase DB

    Caller->>Vapi: Places emergency 911 call
    Vapi->>Vapi: Handles call, records transcript
    Vapi->>Webhook: Send end-of-call-report webhook
    Webhook->>Webhook: Parse transcript & caller info
    Webhook->>Gemini: analyzeEmergency(transcript, location)
    Gemini->>Gemini: Classify severity, type, dispatch list
    Gemini-->>Webhook: Return JSON analysis
    Webhook->>Supabase: INSERT ticket (status: 'ai_analyzed')
    Supabase-->>Webhook: Return saved ticket
    Webhook-->>Vapi: 200 OK { success: true, ticket }
```

---

## 3. Admin Review & Dispatch Flow

How an admin reviews an AI-analyzed ticket and triggers emergency service dispatch.

```mermaid
sequenceDiagram
    actor Admin
    participant Dashboard as Admin Dashboard
    participant ApproveAPI as POST /api/tickets/[id]/approve
    participant DispatchAPI as POST /api/dispatch/[ticketId]
    participant DispatchLib as lib/dispatch.js
    participant Vapi as Vapi Outbound Call API
    participant Supabase as Supabase DB

    Dashboard->>Dashboard: Receives real-time ticket via Supabase Realtime
    Admin->>Dashboard: Reviews ticket, clicks "Approve & Dispatch"
    Dashboard->>ApproveAPI: POST (status → 'approved')
    ApproveAPI->>Supabase: UPDATE ticket status = 'approved'
    ApproveAPI-->>Dashboard: Return updated ticket

    Dashboard->>DispatchAPI: POST (services: ['police', 'ambulance'])
    DispatchAPI->>Supabase: Fetch ticket details
    DispatchAPI->>DispatchLib: dispatchServices(services, emergencyDetails)
    loop For each service
        DispatchLib->>Vapi: POST /call (AI outbound dispatch call)
        Vapi-->>DispatchLib: Call initiated { id, status }
    end
    DispatchLib-->>DispatchAPI: Return dispatch results
    DispatchAPI->>Supabase: UPDATE ticket status = 'dispatched', dispatch_log = results
    DispatchAPI-->>Dashboard: Return { success, dispatched, results }
```

---

## 4. Responder Geolocation Tracking Flow

How real-time responder location updates from the field reach the admin map.

```mermaid
sequenceDiagram
    actor Responder as Responder (Mobile Browser)
    participant ResponderPage as /responder Duty Page
    participant GeoAPI as Browser Geolocation API
    participant RespondersAPI as POST /api/responders
    participant Supabase as Supabase DB
    participant AdminMap as Admin Dashboard Map

    Responder->>ResponderPage: Opens Duty page & goes "On Duty"
    loop Every 10 seconds
        ResponderPage->>GeoAPI: navigator.geolocation.getCurrentPosition()
        GeoAPI-->>ResponderPage: { lat, lng }
        ResponderPage->>RespondersAPI: POST { unit_id, service_type, location, status }
        RespondersAPI->>Supabase: UPSERT responders ON CONFLICT unit_id
        Supabase->>AdminMap: Realtime broadcast → update responder marker
    end
```

---

## 5. Database Schema

### `tickets` Table

| Column | Type | Description |
|---|---|---|
| `id` | `UUID` (PK) | Auto-generated ticket identifier |
| `caller_phone` | `TEXT` | Phone number of the caller |
| `caller_location` | `JSONB` | `{ lat, lng, address }` |
| `transcript` | `TEXT` | Full call transcript |
| `call_id` | `TEXT` | Vapi call identifier |
| `ai_classification` | `TEXT` | `police` \| `ambulance` \| `fire` \| `multiple` |
| `ai_severity` | `TEXT` | `critical` \| `high` \| `medium` \| `low` |
| `ai_summary` | `TEXT` | 1-2 sentence AI-generated incident summary |
| `ai_recommended_dispatch` | `JSONB` | Array of services: `["police", "ambulance"]` |
| `ai_notes` | `TEXT` | Additional notes from Gemini analysis |
| `status` | `TEXT` | `new` → `ai_analyzed` → `approved` → `dispatched` → `resolved` \| `rejected` |
| `admin_notes` | `TEXT` | Notes added by the admin |
| `dispatch_log` | `JSONB` | Log of outbound dispatch call results |
| `created_at` | `TIMESTAMPTZ` | Ticket creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | Last update timestamp (auto-updated by trigger) |

### `responders` Table

| Column | Type | Description |
|---|---|---|
| `id` | `UUID` (PK) | Auto-generated responder identifier |
| `unit_id` | `TEXT` (UNIQUE) | Human-readable unit identifier e.g. `POLICE-42` |
| `service_type` | `TEXT` | `police` \| `ambulance` \| `fire` |
| `location` | `JSONB` | `{ lat, lng }` — latest GPS position |
| `status` | `TEXT` | `off-duty` \| `on-duty` \| `dispatched` |
| `last_ping` | `TIMESTAMPTZ` | Timestamp of last GPS update |
| `updated_at` | `TIMESTAMPTZ` | Last update timestamp |

---

## 6. Ticket Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> new : Vapi webhook received
    new --> ai_analyzed : Gemini analysis complete
    ai_analyzed --> approved : Admin approves
    ai_analyzed --> rejected : Admin rejects
    approved --> dispatched : Dispatch API called
    dispatched --> resolved : Admin marks resolved
    rejected --> [*]
    resolved --> [*]
```
