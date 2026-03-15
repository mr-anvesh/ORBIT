import { getSupabaseAdmin } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';

// Fallback in-memory store for demo mode
let responderStore = [];

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();

    if (supabase) {
      const { data, error } = await supabase
        .from('responders')
        .select('*')
        .order('unit_id', { ascending: true });

      if (error) throw error;
      return NextResponse.json({ responders: data || [] });
    } else {
      // Demo mode
      return NextResponse.json({ responders: responderStore });
    }
  } catch (error) {
    console.error('[Responders API] GET Error:', error);
    return NextResponse.json({ error: 'Failed to fetch responders' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { unit_id, service_type, location, status } = body;

    if (!unit_id) {
      return NextResponse.json({ error: 'unit_id is required' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();

    const responderData = {
      unit_id,
      service_type,
      location,
      status,
      last_ping: now,
      updated_at: now,
    };

    if (supabase) {
      // Upsert based on unit_id
      const { data, error } = await supabase
        .from('responders')
        .upsert(responderData, { onConflict: 'unit_id' })
        .select()
        .single();

      if (error) throw error;
      return NextResponse.json({ success: true, responder: data });
    } else {
      // Demo mode: update memory store
      const index = responderStore.findIndex(r => r.unit_id === unit_id);
      if (index > -1) {
        responderStore[index] = { ...responderStore[index], ...responderData };
      } else {
        responderStore.push({ id: crypto.randomUUID(), ...responderData });
      }
      return NextResponse.json({ success: true, responder: responderData });
    }
  } catch (error) {
    console.error('[Responders API] POST Error:', error);
    return NextResponse.json({ error: 'Failed to update responder' }, { status: 500 });
  }
}
