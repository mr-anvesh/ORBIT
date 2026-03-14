import { getSupabaseAdmin } from '@/lib/supabase-server';
import { analyzeEmergency } from '@/lib/gemini';
import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';

// In-memory store for demo mode (when Supabase is not configured)
const memoryStore = [];

export async function POST(request) {
  try {
    const body = await request.json();
    
    // Extract data from VAPI webhook payload
    // VAPI sends different webhook events — we care about "end-of-call-report"
    const {
      message,
      call,
      transcript: directTranscript,
      caller_location,
    } = body;

    let transcript = '';
    let callerPhone = '';
    let callId = '';
    let location = caller_location || null;

    // Handle VAPI end-of-call-report format
    if (message?.type === 'end-of-call-report' || body.type === 'end-of-call-report') {
      const report = message || body;
      transcript = report.artifact?.transcript || report.transcript || '';
      callerPhone = report.call?.customer?.number || report.customer?.number || 'Web Caller';
      callId = report.call?.id || report.callId || uuidv4();
    } else {
      // Fallback for direct/manual submissions
      transcript = directTranscript || body.artifact?.transcript || body.summary || 'No transcript available';
      callerPhone = body.caller_phone || body.phone || 'Web Caller';
      callId = body.call_id || uuidv4();
    }

    if (!transcript || transcript === 'No transcript available') {
      return NextResponse.json(
        { error: 'No transcript provided' },
        { status: 400 }
      );
    }

    // Create ticket
    const ticketId = uuidv4();
    const now = new Date().toISOString();
    
    const ticketData = {
      id: ticketId,
      caller_phone: callerPhone,
      caller_location: location,
      transcript: transcript,
      status: 'new',
      created_at: now,
      updated_at: now,
      call_id: callId,
    };

    // Analyze with Gemini AI
    console.log(`[VAPI Webhook] Analyzing emergency for ticket ${ticketId}...`);
    const analysis = await analyzeEmergency(transcript, location);
    
    const enrichedTicket = {
      ...ticketData,
      ai_classification: analysis.classification,
      ai_severity: analysis.severity,
      ai_summary: analysis.summary,
      ai_recommended_dispatch: analysis.recommendedDispatch,
      ai_notes: analysis.notes,
      status: 'ai_analyzed',
    };

    // Save to Supabase or memory
    const supabase = getSupabaseAdmin();
    
    if (supabase) {
      const { data, error } = await supabase
        .from('tickets')
        .insert([enrichedTicket])
        .select()
        .single();
      
      if (error) {
        console.error('Supabase insert error:', error);
        throw error;
      }
      
      console.log(`[VAPI Webhook] Ticket ${ticketId} created and analyzed.`);
      return NextResponse.json({ success: true, ticket: data });
    } else {
      // Demo mode: store in memory
      memoryStore.push(enrichedTicket);
      console.log(`[VAPI Webhook] Ticket ${ticketId} created in memory (demo mode).`);
      return NextResponse.json({ success: true, ticket: enrichedTicket });
    }
    
  } catch (error) {
    console.error('[VAPI Webhook] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
}

// Export memory store for demo mode access
export { memoryStore };
