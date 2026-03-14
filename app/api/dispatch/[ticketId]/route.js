import { getSupabaseAdmin } from '@/lib/supabase-server';
import { dispatchServices } from '@/lib/dispatch';
import { NextResponse } from 'next/server';

async function getMemoryStore() {
  try {
    const mod = await import('@/app/api/vapi-webhook/route');
    return mod.memoryStore;
  } catch {
    return [];
  }
}

export async function POST(request, { params }) {
  try {
    const { ticketId } = await params;
    const body = await request.json();
    const supabase = getSupabaseAdmin();
    
    // Get the ticket
    let ticket;
    
    if (supabase) {
      const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .eq('id', ticketId)
        .single();
      
      if (error) throw error;
      ticket = data;
    } else {
      const store = await getMemoryStore();
      ticket = store.find(t => t.id === ticketId);
    }
    
    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }
    
    if (ticket.status !== 'approved') {
      return NextResponse.json(
        { error: 'Ticket must be approved before dispatch' },
        { status: 400 }
      );
    }
    
    // Determine services to dispatch
    const services = body.services || ticket.ai_recommended_dispatch || ['police'];
    
    // Build emergency details for the call
    const locationStr = ticket.caller_location 
      ? `Lat ${ticket.caller_location.lat}, Lng ${ticket.caller_location.lng}${ticket.caller_location.address ? `, ${ticket.caller_location.address}` : ''}`
      : 'Unknown location';
    
    const emergencyDetails = {
      classification: ticket.ai_classification,
      severity: ticket.ai_severity,
      summary: ticket.ai_summary,
      location: locationStr,
    };
    
    // Place dispatch calls
    console.log(`[Dispatch] Dispatching services for ticket ${ticketId}:`, services);
    const results = await dispatchServices(services, emergencyDetails);
    
    // Update ticket
    const updates = {
      status: 'dispatched',
      dispatch_log: results,
      updated_at: new Date().toISOString(),
    };
    
    if (supabase) {
      await supabase
        .from('tickets')
        .update(updates)
        .eq('id', ticketId);
    } else {
      const store = await getMemoryStore();
      const index = store.findIndex(t => t.id === ticketId);
      if (index !== -1) {
        store[index] = { ...store[index], ...updates };
      }
    }
    
    return NextResponse.json({ 
      success: true, 
      dispatched: services, 
      results 
    });
    
  } catch (error) {
    console.error('[Dispatch API] Error:', error);
    return NextResponse.json(
      { error: 'Dispatch failed', details: error.message },
      { status: 500 }
    );
  }
}
