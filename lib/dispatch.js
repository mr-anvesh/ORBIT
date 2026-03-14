/**
 * Vapi + Twilio — Outbound Dispatch Calls
 *
 * Uses Vapi's Create Call API (POST https://api.vapi.ai/call) to place
 * AI-powered outbound calls to emergency services (police, fire, ambulance).
 *
 * Each call uses a transient assistant with an emergency dispatch persona
 * that relays the incident details, powered by Vapi's managed AI voice.
 *
 * Requires:
 *   VAPI_PRIVATE_KEY        — Server-side API key from https://dashboard.vapi.ai
 *   VAPI_PHONE_NUMBER_ID    — ID of your Twilio number imported into Vapi
 */

const VAPI_API = 'https://api.vapi.ai/call';

const DISPATCH_NUMBERS = {
  police: process.env.DISPATCH_POLICE_NUMBER || '+1234567890',
  ambulance: process.env.DISPATCH_AMBULANCE_NUMBER || '+1234567890',
  fire: process.env.DISPATCH_FIRE_NUMBER || '+1234567890',
};

export function getDispatchNumber(serviceType) {
  return DISPATCH_NUMBERS[serviceType] || DISPATCH_NUMBERS.police;
}

/**
 * Build the transient assistant config for the outbound dispatch call.
 * The assistant introduces itself, relays the emergency details, and
 * confirms receipt before ending the call.
 */
function buildAssistant(emergencyDetails) {
  const locationStr = emergencyDetails.location || 'Unknown location';

  return {
    model: {
      provider: 'google',
      model: 'gemini-3-flash-preview',
      messages: [
        {
          role: 'system',
          content:
            `You are an AI emergency dispatch operator for the ORBIT 911 Dispatch System. ` +
            `You are making an outbound call to an emergency service (police, fire department, or ambulance). ` +
            `Your job is:\n` +
            `1. Introduce yourself: "This is the ORBIT AI Emergency Dispatch System."\n` +
            `2. State the nature of the emergency clearly and concisely.\n` +
            `3. Provide the severity level, classification, a brief summary of the incident, and the location.\n` +
            `4. Confirm with the recipient that they have received the information.\n` +
            `5. Thank them and end the call.\n\n` +
            `Be professional, calm, and concise. Speak clearly. ` +
            `If the recipient asks questions, answer them based on the information you have. ` +
            `If you don't have certain information, say "That information is not available at this time."\n\n` +
            `IMPORTANT: You are relaying emergency information. Be direct and efficient. ` +
            `Do not engage in small talk. Every second counts.\n\n` +
            `--- EMERGENCY DETAILS ---\n` +
            `Classification: ${emergencyDetails.classification}\n` +
            `Severity: ${emergencyDetails.severity}\n` +
            `Summary: ${emergencyDetails.summary}\n` +
            `Location: ${locationStr}\n` +
            `--- END DETAILS ---`,
        },
      ],
    },
    voice: {
      provider: '11labs',
      voiceId: 'sarah',
    },
    firstMessage:
      `This is the ORBIT AI Emergency Dispatch System. ` +
      `I am calling to relay an emergency incident report. ` +
      `Classification: ${emergencyDetails.classification}. ` +
      `Severity: ${emergencyDetails.severity}. ` +
      `${emergencyDetails.summary}. ` +
      `Location: ${locationStr}. ` +
      `Please confirm you have received this information.`,
    firstMessageMode: 'assistant-speaks-first',
    endCallMessage:
      'Thank you for receiving this dispatch. The ORBIT system will follow up if additional information becomes available. Goodbye.',
    maxDurationSeconds: 120,
  };
}

/**
 * Place a single outbound call via Vapi's Create Call API.
 * The call uses the existing Twilio number (imported into Vapi)
 * and a transient AI assistant to relay emergency details.
 */
export async function placeDispatchCall(phoneNumber, emergencyDetails) {
  const isDemoMode = process.env.DEMO_MODE !== 'false';
  const vapiKey = process.env.VAPI_PRIVATE_KEY;
  const phoneNumberId = process.env.VAPI_PHONE_NUMBER_ID;

  if (isDemoMode || !vapiKey) {
    console.log(`[DEMO MODE] Would call ${phoneNumber} via Vapi AI`);
    console.log(`  Emergency: ${emergencyDetails.summary}`);
    console.log(`  Classification: ${emergencyDetails.classification}`);
    console.log(`  Severity: ${emergencyDetails.severity}`);
    console.log(`  Location: ${emergencyDetails.location || 'Unknown'}`);

    return {
      success: true,
      demo: true,
      sid: `DEMO_VAPI_${Date.now()}`,
      to: phoneNumber,
      message: `Demo call logged to ${phoneNumber}`,
      provider: 'vapi',
    };
  }

  if (!phoneNumberId) {
    throw new Error(
      'VAPI_PHONE_NUMBER_ID is not configured. ' +
        'Import your Twilio number into Vapi at https://dashboard.vapi.ai/phone-numbers ' +
        'and set the phone number ID in .env'
    );
  }

  const assistant = buildAssistant(emergencyDetails);

  try {
    const response = await fetch(VAPI_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${vapiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assistant,
        phoneNumberId,
        customer: {
          number: phoneNumber,
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Vapi API error ${response.status}: ${errBody}`);
    }

    const data = await response.json();

    return {
      success: true,
      demo: false,
      sid: data.id || `VAPI_${Date.now()}`,
      to: phoneNumber,
      status: data.status || 'initiated',
      provider: 'vapi',
    };
  } catch (error) {
    console.error('[Vapi] Call error:', error);
    throw error;
  }
}

/**
 * Dispatch multiple services — each gets its own outbound call.
 * The Vapi AI assistant handles each call separately,
 * relaying the emergency details to each service.
 */
export async function dispatchServices(services, emergencyDetails) {
  const results = [];

  for (const service of services) {
    const number = getDispatchNumber(service);
    try {
      const result = await placeDispatchCall(number, emergencyDetails);
      results.push({ service, number, ...result });
    } catch (error) {
      results.push({ service, number, success: false, error: error.message });
    }
  }

  return results;
}
